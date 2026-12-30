import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type { ControlAction, PartnersMatchConfig } from './constants.ts';
import { MqttWssRelay, RELAY_BROKERS } from './wssRelay.ts';

const PEER_PREFIX = 'chalkchase-v1-';
const RELAY_TOPIC_PREFIX = 'chalk-and-chase/v1/';
const TURN_API_KEY_STORAGE = 'chalk_and_chase_turn_url_v1';

export type NetStatus = 'idle' | 'connecting' | 'waiting' | 'connected' | 'error';

export type NetMessage =
  | { type: 'lobby_config'; config: Omit<PartnersMatchConfig, 'isHost'> }
  | { type: 'start_match'; config: Omit<PartnersMatchConfig, 'isHost'> }
  | { type: 'match_ready'; matchId: number }
  | { type: 'match_go'; matchId: number; countdownMs: number }
  | { type: 'player_name'; name: string; studentId: string; cycleId: string }
  | { type: 'input_action'; action: ControlAction }
  | {
      type: 'player_state';
      matchId: number;
      seq: number;
      distance: number;
      speed: number;
      x: number;
      y: number;
      lane: 0 | 1 | 2;
      sliding: boolean;
      alive: boolean;
      score: number;
      coins: number;
      danger: number;
    }
  | {
      type: 'shared_state';
      matchId: number;
      seq: number;
      runTime: number;
      speed: number;
      distance: number;
      score: number;
      coins: number;
      x: number;
      y: number;
      vy: number;
      lane: 0 | 1 | 2;
      sliding: boolean;
      boostTimer: number;
      stumbleTimer: number;
      danger: number;
      alive: boolean;
      catchReason: 'crash' | 'caught' | 'none';
      turnCount: number;
      oddOwner: 'host' | 'guest' | null;
      guideHidden: boolean;
      guideHiddenCountdown: number;
    }
  | { type: 'rematch' }
  | { type: 'leave' };

type RelayEnvelope =
  | { v: 1; s: string; c: 'hello' | 'ack' | 'ping' | 'leave' }
  | { v: 1; s: string; c: 'tping' | 'tpong'; t0: number }
  | { v: 1; s: string; m: NetMessage };

export interface VoiceState {
  enabled: boolean;
  muted: boolean;
  partnerConnected: boolean;
  selfSpeaking: boolean;
  partnerSpeaking: boolean;
  error: string;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

function makeSenderId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 8; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

export class PartnersNet {
  private peer: Peer | null = null;
  private dataConn: DataConnection | null = null;
  private mediaConn: MediaConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteAudio: HTMLAudioElement;
  private audioCtx: AudioContext | null = null;
  private selfAnalyser: AnalyserNode | null = null;
  private remoteAnalyser: AnalyserNode | null = null;
  private levelTimer = 0;
  private voiceTimeout = 0;
  private reconnectTimer = 0;
  private peerReconnectTimer = 0;
  private relayHeartbeatTimer = 0;
  private relayHelloTimer = 0;
  private relaySearchTimer = 0;
  private p2pPingTimer = 0;
  private relay: MqttWssRelay | null = null;
  private senderId = makeSenderId();
  private partnerSenderId = '';
  private lastPartnerSeenAt = 0;
  private lastP2pRxAt = 0;
  private estimatedOneWayMs = 95;
  private hasRttSample = false;
  private guestBrokersTried = new Set<number>();
  private hostBrokerFailures = 0;
  private sessionSeq = 0;
  private destroyedByUser = false;
  private customIceServers: RTCIceServer[] | null = null;
  private visHandler: () => void;
  private onlineHandler: () => void;

  roomCode = '';
  brokerIndex = 0;
  isHost = false;
  status: NetStatus = 'idle';
  statusText = '';
  partnerConnected = false;
  natBlocked = false;
  transportMode: 'none' | 'relay' | 'p2p' = 'none';

  voice: VoiceState = {
    enabled: false,
    muted: false,
    partnerConnected: false,
    selfSpeaking: false,
    partnerSpeaking: false,
    error: '',
  };

  onStatusChange: (status: NetStatus, text: string) => void = () => {};
  onMessage: (msg: NetMessage) => void = () => {};
  onVoiceChange: (voice: VoiceState) => void = () => {};

  constructor() {
    this.remoteAudio = document.createElement('audio');
    this.remoteAudio.autoplay = true;
    this.remoteAudio.setAttribute('playsinline', 'true');

    // Auto-recover both WSS relay and PeerJS signaling when returning from WhatsApp / background tab
    this.visHandler = () => {
      if (document.visibilityState === 'visible' && !this.destroyedByUser && this.roomCode) {
        if ((!this.relay || !this.relay.isReady) && this.sessionSeq > 0) {
          this.startRelay(this.brokerIndex, this.sessionSeq);
        }
        if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
          this.tryReconnectPeerSignaling();
        }
      }
    };
    this.onlineHandler = () => {
      if (!this.destroyedByUser && this.roomCode) {
        if ((!this.relay || !this.relay.isReady) && this.sessionSeq > 0) {
          this.startRelay(this.brokerIndex, this.sessionSeq);
        }
        if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
          this.tryReconnectPeerSignaling();
        }
      }
    };
    document.addEventListener('visibilitychange', this.visHandler);
    window.addEventListener('online', this.onlineHandler);
  }

  isP2pDataOpen(): boolean {
    return Boolean(this.dataConn && this.dataConn.open);
  }

  /**
   * True only when WebRTC DataChannel is open AND confirmed bidirectionally alive
   * within the last 3.2s (protects against silent half-open 4G/5G NAT freezes!).
   */
  isP2pHealthy(): boolean {
    return this.isP2pDataOpen() && Date.now() - this.lastP2pRxAt < 3200;
  }

  getEstimatedOneWayMs(): number {
    return this.estimatedOneWayMs;
  }

  getEstimatedOneWaySec(): number {
    return Math.min(0.32, Math.max(0, this.estimatedOneWayMs / 1000));
  }

  private recordRttSample(rttMs: number): void {
    if (!Number.isFinite(rttMs) || rttMs < 0 || rttMs > 2500) return;
    const oneWay = Math.min(320, Math.max(5, rttMs * 0.5));
    if (!this.hasRttSample) {
      this.hasRttSample = true;
      this.estimatedOneWayMs = oneWay;
    } else {
      this.estimatedOneWayMs = this.estimatedOneWayMs * 0.65 + oneWay * 0.35;
    }
  }

  /**
   * 20Hz over healthy direct WebRTC P2P; ~13.3Hz over zero-config WSS relay for crisp low-jitter sync.
   */
  getSyncIntervalSec(): number {
    return this.isP2pHealthy() ? 0.05 : 0.075;
  }

  getTransportLabel(): string {
    if (!this.partnerConnected) return '';
    if (this.isP2pHealthy()) return 'Direct P2P';
    if (this.relay?.isReady) return 'Auto Relay';
    return 'Connected';
  }

  private generateCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  private setStatus(status: NetStatus, text: string): void {
    this.status = status;
    this.statusText = text;
    this.onStatusChange(status, text);
  }

  private emitVoice(): void {
    this.onVoiceChange({ ...this.voice });
  }

  private clearRelayTimers(): void {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = 0; }
    if (this.relayHeartbeatTimer) { clearInterval(this.relayHeartbeatTimer); this.relayHeartbeatTimer = 0; }
    if (this.relayHelloTimer) { clearInterval(this.relayHelloTimer); this.relayHelloTimer = 0; }
    if (this.relaySearchTimer) { clearTimeout(this.relaySearchTimer); this.relaySearchTimer = 0; }
  }

  private clearPeerTimers(): void {
    if (this.peerReconnectTimer) { clearTimeout(this.peerReconnectTimer); this.peerReconnectTimer = 0; }
    if (this.voiceTimeout) { clearTimeout(this.voiceTimeout); this.voiceTimeout = 0; }
    if (this.p2pPingTimer) { clearInterval(this.p2pPingTimer); this.p2pPingTimer = 0; }
  }

  private updateTransportMode(): void {
    if (this.isP2pHealthy()) this.transportMode = 'p2p';
    else if (this.partnerConnected && this.relay?.isReady) this.transportMode = 'relay';
    else this.transportMode = 'none';
  }

  /**
   * Optional user-provided free Metered TURN REST URL (saved only in browser localStorage).
   * Not required for gameplay sync (handled by zero-config WSS relay), only useful if you want
   * direct WebRTC Voice Chat across strict Indian 4G/5G symmetric NATs.
   */
  getTurnApiUrl(): string {
    try {
      return localStorage.getItem(TURN_API_KEY_STORAGE) || '';
    } catch {
      return '';
    }
  }

  async setTurnApiUrl(url: string): Promise<boolean> {
    const trimmed = url.trim();
    try {
      if (!trimmed) {
        localStorage.removeItem(TURN_API_KEY_STORAGE);
        this.customIceServers = null;
        return true;
      }
      const res = await fetch(trimmed);
      if (!res.ok) return false;
      const servers = (await res.json()) as RTCIceServer[];
      if (!Array.isArray(servers) || servers.length === 0) return false;
      this.customIceServers = servers;
      localStorage.setItem(TURN_API_KEY_STORAGE, trimmed);
      return true;
    } catch {
      return false;
    }
  }

  private async loadIceServersIfNeeded(): Promise<RTCIceServer[]> {
    if (this.customIceServers && this.customIceServers.length > 0) {
      return [...DEFAULT_ICE_SERVERS, ...this.customIceServers];
    }
    const url = this.getTurnApiUrl();
    if (url) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          const servers = (await res.json()) as RTCIceServer[];
          if (Array.isArray(servers) && servers.length > 0) {
            this.customIceServers = servers;
            return [...DEFAULT_ICE_SERVERS, ...servers];
          }
        }
      } catch {
        // fallback cleanly to default STUN
      }
    }
    return DEFAULT_ICE_SERVERS;
  }

  private peerOptions(iceServers: RTCIceServer[]) {
    return {
      host: '0.peerjs.com',
      port: 443,
      secure: true,
      pingInterval: 4000,
      debug: 1,
      config: { iceServers },
    };
  }

  private tryReconnectPeerSignaling(): void {
    if (!this.peer || this.peer.destroyed || this.destroyedByUser) return;
    if (this.peer.disconnected) {
      try {
        this.peer.reconnect();
      } catch {
        // ignore if reconnect already in progress
      }
    }
  }

  private sendEnvelope(env: RelayEnvelope): boolean {
    if (!this.relay || !this.relay.isReady) return false;
    try {
      return this.relay.publish(JSON.stringify(env));
    } catch {
      return false;
    }
  }

  private startRelay(brokerIdx: number, seq: number): void {
    if (this.destroyedByUser || seq !== this.sessionSeq) return;
    this.clearRelayTimers();
    if (this.relay) {
      const old = this.relay;
      this.relay = null;
      old.close();
    }

    this.brokerIndex = Math.max(0, Math.min(RELAY_BROKERS.length - 1, brokerIdx));
    const subTopic = `${RELAY_TOPIC_PREFIX}${this.roomCode}/${this.isHost ? 'to-host' : 'to-guest'}`;
    const pubTopic = `${RELAY_TOPIC_PREFIX}${this.roomCode}/${this.isHost ? 'to-guest' : 'to-host'}`;
    const willPayload = JSON.stringify({ v: 1, s: this.senderId, c: 'leave' } satisfies RelayEnvelope);

    const relay = new MqttWssRelay({
      brokerIndex: this.brokerIndex,
      subTopic,
      pubTopic,
      willTopic: pubTopic,
      willPayload,
      onReady: () => {
        if (this.destroyedByUser || seq !== this.sessionSeq || this.relay !== relay) return;
        this.hostBrokerFailures = 0;
        this.updateTransportMode();

        if (this.isHost) {
          if (this.partnerConnected) {
            this.setStatus('connected', `Connected in room ${this.roomCode} (${this.getTransportLabel()})!`);
          } else {
            this.setStatus('waiting', `Room READY: ${this.roomCode} — share link! Works on 4G/5G & Wi-Fi.`);
          }
          // Announce presence cleanly & keep checking liveness
          this.sendEnvelope({ v: 1, s: this.senderId, c: 'ping' });
          this.startHeartbeat();
        } else {
          if (this.partnerConnected) {
            this.setStatus('connected', `Connected in room ${this.roomCode} (${this.getTransportLabel()})!`);
            this.sendEnvelope({ v: 1, s: this.senderId, c: 'ping' });
            this.startHeartbeat();
          } else {
            this.setStatus('connecting', `Relay ready — joining room ${this.roomCode}...`);
            this.sendEnvelope({ v: 1, s: this.senderId, c: 'hello' });
            this.relayHelloTimer = window.setInterval(() => {
              if (this.partnerConnected || this.destroyedByUser || seq !== this.sessionSeq) {
                if (this.relayHelloTimer) { clearInterval(this.relayHelloTimer); this.relayHelloTimer = 0; }
                return;
              }
              this.sendEnvelope({ v: 1, s: this.senderId, c: 'hello' });
            }, 1050);

            // If no Host reply arrives on this broker within 4.2s, try the backup broker too
            this.guestBrokersTried.add(this.brokerIndex);
            this.relaySearchTimer = window.setTimeout(() => {
              if (this.partnerConnected || this.destroyedByUser || seq !== this.sessionSeq) return;
              const nextIdx = RELAY_BROKERS.findIndex((_, i) => !this.guestBrokersTried.has(i));
              if (nextIdx >= 0) {
                this.setStatus('connecting', `Checking backup relay for room ${this.roomCode}...`);
                this.startRelay(nextIdx, seq);
              } else {
                this.setStatus(
                  'error',
                  `Room ${this.roomCode} not active yet — ask Host to create the room & keep tab open, then tap Join.`,
                );
                if (this.relayHelloTimer) { clearInterval(this.relayHelloTimer); this.relayHelloTimer = 0; }
              }
            }, 4200);
          }
        }
      },
      onMessage: (_topic, payloadText) => {
        if (this.destroyedByUser || seq !== this.sessionSeq || this.relay !== relay) return;
        this.handleRelayPayload(payloadText);
      },
      onClose: (intentional, reason) => {
        if (this.relay !== relay || intentional || this.destroyedByUser || seq !== this.sessionSeq) return;
        this.relay = null;
        this.updateTransportMode();

        if (this.isHost) {
          this.hostBrokerFailures += 1;
          // If Host has not paired yet and primary broker failed, fail over to backup broker
          const nextIdx =
            !this.partnerConnected && this.hostBrokerFailures >= 1
              ? (this.brokerIndex + 1) % RELAY_BROKERS.length
              : this.brokerIndex;
          if (!this.partnerConnected) {
            this.setStatus('connecting', `${reason} — switching relay...`);
          }
          this.reconnectTimer = window.setTimeout(() => this.startRelay(nextIdx, seq), 1200);
        } else {
          this.guestBrokersTried.add(this.brokerIndex);
          if (!this.partnerConnected) {
            const nextIdx = RELAY_BROKERS.findIndex((_, i) => !this.guestBrokersTried.has(i));
            if (nextIdx >= 0) {
              this.setStatus('connecting', `Switching to backup relay for ${this.roomCode}...`);
              this.reconnectTimer = window.setTimeout(() => this.startRelay(nextIdx, seq), 250);
              return;
            }
          }
          this.reconnectTimer = window.setTimeout(() => this.startRelay(this.brokerIndex, seq), 1500);
        }
      },
    });

    this.relay = relay;
    relay.connect(4500);
  }

  private startHeartbeat(): void {
    if (this.relayHeartbeatTimer) clearInterval(this.relayHeartbeatTimer);
    if (this.partnerConnected) {
      this.sendEnvelope({ v: 1, s: this.senderId, c: 'tping', t0: Math.round(performance.now()) });
    }
    this.relayHeartbeatTimer = window.setInterval(() => {
      if (this.destroyedByUser || !this.relay?.isReady) return;
      this.sendEnvelope({ v: 1, s: this.senderId, c: 'tping', t0: Math.round(performance.now()) });
      if (this.partnerConnected && !this.isP2pHealthy() && Date.now() - this.lastPartnerSeenAt > 18000) {
        this.handlePartnerLost('Partner connection timed out.');
      }
    }, 2200);
  }

  private markPartnerConnected(via: 'relay' | 'p2p', senderId?: string): void {
    if (this.relayHelloTimer) { clearInterval(this.relayHelloTimer); this.relayHelloTimer = 0; }
    if (this.relaySearchTimer) { clearTimeout(this.relaySearchTimer); this.relaySearchTimer = 0; }
    this.lastPartnerSeenAt = Date.now();
    const senderChanged = Boolean(senderId && this.partnerSenderId && senderId !== this.partnerSenderId);
    if (senderId) this.partnerSenderId = senderId;

    const wasConnected = this.partnerConnected;
    this.partnerConnected = true;
    this.updateTransportMode();

    if (!wasConnected || senderChanged) {
      if (via === 'relay') this.startHeartbeat();
      this.setStatus('connected', `Connected in room ${this.roomCode} (${this.getTransportLabel()})!`);
    } else if (via === 'p2p' && this.isP2pHealthy()) {
      // Quietly note upgrade to verified lower-latency direct P2P
      this.setStatus('connected', `Connected in room ${this.roomCode} (${this.getTransportLabel()})!`);
    }

    if (via === 'p2p' && this.voice.enabled && this.localStream && !this.mediaConn) {
      this.callPartnerVoice();
    }
  }

  private handlePartnerLost(reason: string): void {
    if (this.isP2pHealthy()) return;
    if (!this.partnerConnected) return;
    this.partnerConnected = false;
    this.partnerSenderId = '';
    this.updateTransportMode();
    this.voice.partnerConnected = false;
    this.voice.partnerSpeaking = false;
    this.emitVoice();
    if (!this.destroyedByUser) {
      this.setStatus('waiting', reason);
    }
  }

  private handleRelayPayload(payloadText: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(payloadText);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== 'object') return;
    const env = parsed as Partial<RelayEnvelope>;
    if (env.v !== 1 || typeof env.s !== 'string' || env.s === this.senderId) return;

    if ('c' in env && typeof env.c === 'string') {
      if (env.c === 'hello') {
        if (this.isHost) {
          this.sendEnvelope({ v: 1, s: this.senderId, c: 'ack' });
          this.markPartnerConnected('relay', env.s);
        }
        return;
      }
      if (env.c === 'ack') {
        this.markPartnerConnected('relay', env.s);
        return;
      }
      if (env.c === 'tping' && typeof env.t0 === 'number') {
        if (this.partnerSenderId && env.s === this.partnerSenderId) {
          this.lastPartnerSeenAt = Date.now();
          this.sendEnvelope({ v: 1, s: this.senderId, c: 'tpong', t0: env.t0 });
        } else if (!this.partnerConnected && !this.isHost) {
          this.sendEnvelope({ v: 1, s: this.senderId, c: 'hello' });
        }
        return;
      }
      if (env.c === 'tpong' && typeof env.t0 === 'number') {
        if (this.partnerSenderId && env.s === this.partnerSenderId) {
          this.lastPartnerSeenAt = Date.now();
          this.recordRttSample(performance.now() - env.t0);
        }
        return;
      }
      if (env.c === 'ping') {
        if (this.partnerSenderId && env.s === this.partnerSenderId) {
          this.lastPartnerSeenAt = Date.now();
        } else if (!this.partnerConnected && !this.isHost) {
          // Host is online on this room — immediately say hello!
          this.sendEnvelope({ v: 1, s: this.senderId, c: 'hello' });
        }
        return;
      }
      if (env.c === 'leave') {
        if (!this.partnerSenderId || env.s === this.partnerSenderId) {
          this.handlePartnerLost('Partner disconnected.');
        }
        return;
      }
    }

    if ('m' in env && env.m && typeof env.m === 'object' && 'type' in env.m) {
      const msg = env.m as NetMessage;
      if (typeof msg.type !== 'string') return;
      if (msg.type === 'leave') {
        if (!this.partnerSenderId || env.s === this.partnerSenderId) {
          this.handlePartnerLost('Partner left the room.');
        }
        return;
      }
      this.markPartnerConnected('relay', env.s);
      // Avoid duplicate delivery only while direct WebRTC P2P is verified healthy
      const isLifecycle =
        msg.type === 'lobby_config' ||
        msg.type === 'start_match' ||
        msg.type === 'match_ready' ||
        msg.type === 'match_go' ||
        msg.type === 'rematch' ||
        msg.type === 'player_name';
      if (!this.isP2pHealthy() || isLifecycle) {
        this.onMessage(msg);
      }
    }
  }

  async hostRoom(): Promise<string> {
    this.disconnect();
    this.destroyedByUser = false;
    this.isHost = true;
    this.natBlocked = false;
    this.hostBrokerFailures = 0;
    this.senderId = makeSenderId();
    this.partnerSenderId = '';
    this.roomCode = this.generateCode();
    this.brokerIndex = 0;
    this.sessionSeq += 1;
    const seq = this.sessionSeq;

    this.setStatus('connecting', 'Creating room on auto relay...');
    this.startRelay(0, seq);

    // Best-effort parallel PeerJS setup for direct low-latency P2P upgrade & Voice Chat
    const iceServers = await this.loadIceServersIfNeeded();
    if (this.destroyedByUser || seq !== this.sessionSeq) return this.roomCode;
    this.startHostPeer(iceServers, seq);

    return this.roomCode;
  }

  private startHostPeer(iceServers: RTCIceServer[], seq: number): void {
    const peer = new Peer(`${PEER_PREFIX}${this.roomCode}`, this.peerOptions(iceServers));
    this.peer = peer;

    peer.on('connection', (conn) => {
      if (seq !== this.sessionSeq) return;
      this.attachDataConn(conn);
    });

    peer.on('call', (call) => {
      if (seq !== this.sessionSeq) return;
      this.handleIncomingCall(call);
    });

    peer.on('error', () => {
      // Never overwrite working WSS relay status with PeerJS P2P errors
      if (this.destroyedByUser || seq !== this.sessionSeq) return;
      this.clearPeerTimers();
      this.peerReconnectTimer = window.setTimeout(() => this.tryReconnectPeerSignaling(), 3000);
    });

    peer.on('disconnected', () => {
      if (this.destroyedByUser || seq !== this.sessionSeq) return;
      this.clearPeerTimers();
      this.peerReconnectTimer = window.setTimeout(() => this.tryReconnectPeerSignaling(), 2000);
    });
  }

  async joinRoom(rawCode: string, preferredBrokerIndex?: number): Promise<void> {
    const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4) {
      this.setStatus('error', 'Enter a valid 6-character room code.');
      return;
    }

    this.disconnect();
    this.destroyedByUser = false;
    this.isHost = false;
    this.natBlocked = false;
    this.guestBrokersTried.clear();
    this.senderId = makeSenderId();
    this.partnerSenderId = '';
    this.roomCode = clean;
    this.brokerIndex =
      typeof preferredBrokerIndex === 'number' && preferredBrokerIndex >= 0 && preferredBrokerIndex < RELAY_BROKERS.length
        ? preferredBrokerIndex
        : 0;
    this.sessionSeq += 1;
    const seq = this.sessionSeq;

    this.setStatus('connecting', `Connecting to room ${clean}...`);
    this.startRelay(this.brokerIndex, seq);

    // Best-effort parallel PeerJS connection for direct P2P upgrade & Voice Chat
    const iceServers = await this.loadIceServersIfNeeded();
    if (this.destroyedByUser || seq !== this.sessionSeq) return;
    this.startGuestPeer(clean, iceServers, seq);
  }

  private startGuestPeer(cleanCode: string, iceServers: RTCIceServer[], seq: number): void {
    const peer = new Peer(this.peerOptions(iceServers));
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyedByUser || seq !== this.sessionSeq) return;
      const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, {
        reliable: true,
        serialization: 'json',
      });
      this.attachDataConn(conn);
    });

    peer.on('call', (call) => {
      if (seq !== this.sessionSeq) return;
      this.handleIncomingCall(call);
    });

    peer.on('error', (err) => {
      if (this.destroyedByUser || seq !== this.sessionSeq) return;
      const eType = (err as { type?: string }).type || '';
      if (eType === 'peer-unavailable' && !this.isP2pDataOpen()) {
        // Host PeerJS may still be registering on 0.peerjs.com — retry quietly once
        this.clearPeerTimers();
        this.peerReconnectTimer = window.setTimeout(() => {
          if (this.destroyedByUser || seq !== this.sessionSeq || this.isP2pDataOpen()) return;
          const retryConn = peer.connect(`${PEER_PREFIX}${cleanCode}`, {
            reliable: true,
            serialization: 'json',
          });
          this.attachDataConn(retryConn);
        }, 2600);
        return;
      }
      // Relay already handles gameplay; only mark NAT note if voice is attempted
      this.natBlocked = true;
    });

    peer.on('disconnected', () => {
      if (this.destroyedByUser || seq !== this.sessionSeq) return;
      this.clearPeerTimers();
      this.peerReconnectTimer = window.setTimeout(() => this.tryReconnectPeerSignaling(), 2000);
    });
  }

  private startP2pPing(conn: DataConnection): void {
    if (this.p2pPingTimer) clearInterval(this.p2pPingTimer);
    const sendProbe = () => {
      if (this.dataConn !== conn || !conn.open) return;
      try {
        conn.send({ __ccPing: 1, t0: Math.round(performance.now()) });
      } catch {
        // ignore transient drop
      }
    };
    sendProbe();
    this.p2pPingTimer = window.setInterval(sendProbe, 1600);
  }

  private attachDataConn(conn: DataConnection): void {
    if (this.dataConn && this.dataConn !== conn) {
      try {
        this.dataConn.close();
      } catch {
        // ignore stale close
      }
    }
    this.dataConn = conn;
    this.lastP2pRxAt = 0;

    const onOpen = () => {
      if (this.dataConn !== conn) return;
      this.natBlocked = false;
      this.startP2pPing(conn);
      // Do NOT mark P2P active until a bidirectional __ccPong returns!
    };

    if (conn.open) onOpen();

    conn.on('open', onOpen);
    conn.on('data', (raw) => {
      if (!raw || typeof raw !== 'object') return;
      this.lastP2pRxAt = Date.now();
      this.lastPartnerSeenAt = Date.now();

      const rec = raw as Record<string, unknown>;
      if (rec.__ccPing === 1 && typeof rec.t0 === 'number') {
        try { conn.send({ __ccPong: 1, t0: rec.t0 }); } catch { /* ignore */ }
        return;
      }
      if (rec.__ccPong === 1 && typeof rec.t0 === 'number') {
        this.recordRttSample(performance.now() - rec.t0);
        this.markPartnerConnected('p2p');
        return;
      }

      if ('type' in rec) {
        this.onMessage(raw as NetMessage);
      }
    });
    conn.on('close', () => {
      if (this.dataConn !== conn) return;
      if (this.p2pPingTimer) { clearInterval(this.p2pPingTimer); this.p2pPingTimer = 0; }
      this.dataConn = null;
      this.lastP2pRxAt = 0;
      this.voice.partnerConnected = false;
      this.voice.partnerSpeaking = false;
      this.emitVoice();
      this.updateTransportMode();
      // Stay connected seamlessly on WSS relay if relay is up!
      if (this.relay?.isReady && this.partnerConnected) {
        this.setStatus('connected', `Connected in room ${this.roomCode} (${this.getTransportLabel()})!`);
      } else {
        this.handlePartnerLost('Partner disconnected.');
      }
    });
    conn.on('error', () => {
      // Keep relay alive silently
    });

    const watchIce = () => {
      const pc = conn.peerConnection;
      if (!pc) return;
      pc.addEventListener('iceconnectionstatechange', () => {
        if (pc.iceConnectionState === 'failed') {
          this.natBlocked = true;
          this.lastP2pRxAt = 0;
          this.updateTransportMode();
          if (this.voice.enabled && !this.voice.partnerConnected) {
            this.voice.error = 'Direct voice blocked by 4G/5G NAT — game sync still works via Auto Relay! Use phone call or Wi-Fi for voice.';
            this.emitVoice();
          }
          // Let UI reveal optional advanced TURN toggle quietly
          if (this.partnerConnected) {
            this.onStatusChange(this.status, this.statusText);
          }
        }
      });
    };
    watchIce();
    window.setTimeout(watchIce, 350);
  }

  send(msg: NetMessage): void {
    const isLifecycle =
      msg.type === 'lobby_config' ||
      msg.type === 'start_match' ||
      msg.type === 'match_ready' ||
      msg.type === 'match_go' ||
      msg.type === 'rematch' ||
      msg.type === 'player_name' ||
      msg.type === 'leave';

    // Always prefer the rock-solid WSS Auto Relay for match lifecycle messages when ready
    if (isLifecycle && this.relay?.isReady) {
      this.sendEnvelope(
        msg.type === 'leave'
          ? { v: 1, s: this.senderId, c: 'leave' }
          : { v: 1, s: this.senderId, m: msg },
      );
      if (msg.type === 'leave' && this.dataConn && this.dataConn.open) {
        try { this.dataConn.send(msg); } catch { /* ignore */ }
      }
      return;
    }

    // Use WebRTC DataChannel strictly when bidirectionally verified healthy (prevents half-open freezes!)
    if (this.isP2pHealthy() && this.dataConn) {
      try {
        this.dataConn.send(msg);
        return;
      } catch {
        this.lastP2pRxAt = 0;
        this.updateTransportMode();
      }
    }

    if (this.relay?.isReady) {
      this.sendEnvelope(
        msg.type === 'leave'
          ? { v: 1, s: this.senderId, c: 'leave' }
          : { v: 1, s: this.senderId, m: msg },
      );
    }
  }

  async enableVoice(): Promise<boolean> {
    if (this.voice.enabled && this.localStream) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.voice.error = 'Microphone not available in this browser.';
      this.emitVoice();
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      this.localStream = stream;
      this.voice.enabled = true;
      this.voice.muted = false;
      this.voice.error = '';
      this.setupAnalyser(stream, true);
      this.emitVoice();

      if (this.isP2pDataOpen()) {
        this.callPartnerVoice();
      } else if (this.natBlocked) {
        this.voice.error = 'Direct P2P voice blocked by 4G/5G NAT — game runs fine via Auto Relay! Use phone call or same Wi-Fi for voice.';
        this.emitVoice();
      } else {
        this.startVoiceWaitTimeout();
      }
      return true;
    } catch {
      this.voice.error = 'Mic permission denied. Voice stays off.';
      this.voice.enabled = false;
      this.emitVoice();
      return false;
    }
  }

  private startVoiceWaitTimeout(): void {
    if (this.voiceTimeout) clearTimeout(this.voiceTimeout);
    this.voiceTimeout = window.setTimeout(() => {
      if (this.voice.enabled && !this.voice.partnerConnected && !this.destroyedByUser) {
        this.natBlocked = true;
        this.voice.error = 'Waiting for direct audio — if on 4G/5G, mobile NAT may block P2P voice (game sync still works!).';
        this.emitVoice();
        if (this.partnerConnected) {
          this.onStatusChange(this.status, this.statusText);
        }
      }
    }, 8000);
  }

  toggleMicMute(): boolean {
    if (!this.localStream) return true;
    this.voice.muted = !this.voice.muted;
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = !this.voice.muted;
    }
    this.emitVoice();
    return this.voice.muted;
  }

  private callPartnerVoice(): void {
    if (!this.peer || !this.localStream || !this.dataConn) return;
    try {
      const call = this.peer.call(this.dataConn.peer, this.localStream);
      this.attachMediaConn(call);
      this.startVoiceWaitTimeout();
    } catch {
      // ignore if peer not ready
    }
  }

  private handleIncomingCall(call: MediaConnection): void {
    if (this.localStream) call.answer(this.localStream);
    else call.answer();
    this.attachMediaConn(call);
  }

  private attachMediaConn(call: MediaConnection): void {
    this.mediaConn = call;
    call.on('stream', (remoteStream) => {
      if (this.voiceTimeout) { clearTimeout(this.voiceTimeout); this.voiceTimeout = 0; }
      this.remoteAudio.srcObject = remoteStream;
      void this.remoteAudio.play().catch(() => {});
      this.voice.partnerConnected = true;
      this.voice.error = '';
      this.setupAnalyser(remoteStream, false);
      this.emitVoice();
    });
    call.on('close', () => {
      this.voice.partnerConnected = false;
      this.voice.partnerSpeaking = false;
      this.emitVoice();
    });
  }

  private setupAnalyser(stream: MediaStream, isSelf: boolean): void {
    try {
      if (!this.audioCtx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.audioCtx = new AudioCtx();
      }
      const src = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      if (isSelf) this.selfAnalyser = analyser;
      else this.remoteAnalyser = analyser;

      if (!this.levelTimer) {
        const buf = new Uint8Array(analyser.frequencyBinCount);
        this.levelTimer = window.setInterval(() => {
          const check = (a: AnalyserNode | null): boolean => {
            if (!a) return false;
            a.getByteFrequencyData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) sum += buf[i];
            return sum / buf.length > 16;
          };
          const ss = this.voice.enabled && !this.voice.muted && check(this.selfAnalyser);
          const ps = this.voice.partnerConnected && check(this.remoteAnalyser);
          if (ss !== this.voice.selfSpeaking || ps !== this.voice.partnerSpeaking) {
            this.voice.selfSpeaking = ss;
            this.voice.partnerSpeaking = ps;
            this.emitVoice();
          }
        }, 120);
      }
    } catch {
      // ignore if audio analyser unavailable
    }
  }

  disconnect(): void {
    if (this.relay?.isReady && this.partnerConnected) {
      this.sendEnvelope({ v: 1, s: this.senderId, c: 'leave' });
    }
    this.destroyedByUser = true;
    this.sessionSeq += 1;
    this.clearRelayTimers();
    this.clearPeerTimers();
    if (this.levelTimer) {
      clearInterval(this.levelTimer);
      this.levelTimer = 0;
    }
    if (this.relay) {
      const r = this.relay;
      this.relay = null;
      r.close();
    }
    if (this.mediaConn) {
      try { this.mediaConn.close(); } catch { /* ignore */ }
      this.mediaConn = null;
    }
    if (this.dataConn) {
      try { this.dataConn.close(); } catch { /* ignore */ }
      this.dataConn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch { /* ignore */ }
      this.peer = null;
    }
    if (this.localStream) {
      for (const t of this.localStream.getTracks()) t.stop();
      this.localStream = null;
    }
    this.remoteAudio.srcObject = null;
    this.partnerConnected = false;
    this.partnerSenderId = '';
    this.lastP2pRxAt = 0;
    this.estimatedOneWayMs = 95;
    this.hasRttSample = false;
    this.natBlocked = false;
    this.transportMode = 'none';
    this.voice = {
      enabled: false,
      muted: false,
      partnerConnected: false,
      selfSpeaking: false,
      partnerSpeaking: false,
      error: '',
    };
    this.emitVoice();
    this.status = 'idle';
    this.statusText = '';
  }

  dispose(): void {
    this.disconnect();
    document.removeEventListener('visibilitychange', this.visHandler);
    window.removeEventListener('online', this.onlineHandler);
  }
}
