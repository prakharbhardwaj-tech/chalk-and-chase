import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type { ControlAction, PartnersMatchConfig } from './constants.ts';

const PEER_PREFIX = 'chalkchase-v1-';
const TURN_API_KEY_STORAGE = 'chalk_and_chase_turn_url_v1';

export type NetStatus = 'idle' | 'connecting' | 'waiting' | 'connected' | 'error';

export type NetMessage =
  | { type: 'lobby_config'; config: Omit<PartnersMatchConfig, 'isHost'> }
  | { type: 'start_match'; config: Omit<PartnersMatchConfig, 'isHost'> }
  | { type: 'player_name'; name: string; studentId: string; cycleId: string }
  | { type: 'input_action'; action: ControlAction }
  | {
      type: 'player_state';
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
  private connectTimeout = 0;
  private reconnectTimer = 0;
  private guestRetryCount = 0;
  private destroyedByUser = false;
  private customIceServers: RTCIceServer[] | null = null;
  private visHandler: () => void;
  private onlineHandler: () => void;

  roomCode = '';
  isHost = false;
  status: NetStatus = 'idle';
  statusText = '';
  partnerConnected = false;
  natBlocked = false;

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

    // Auto-recover signaling WebSocket when Host returns from WhatsApp / background tab!
    this.visHandler = () => {
      if (document.visibilityState === 'visible' && !this.destroyedByUser && this.peer && !this.peer.destroyed) {
        if (this.peer.disconnected) {
          this.tryReconnectSignaling();
        }
      }
    };
    this.onlineHandler = () => {
      if (!this.destroyedByUser && this.peer && !this.peer.destroyed && this.peer.disconnected) {
        this.tryReconnectSignaling();
      }
    };
    document.addEventListener('visibilitychange', this.visHandler);
    window.addEventListener('online', this.onlineHandler);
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

  private clearConnectTimeout(): void {
    if (this.connectTimeout) {
      clearTimeout(this.connectTimeout);
      this.connectTimeout = 0;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = 0;
    }
  }

  /**
   * Optional user-provided free Metered TURN REST URL (saved only in browser localStorage).
   * Enables relay traversal on strict Indian 4G/5G symmetric NATs (Jio/Airtel/Vi).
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
      config: {
        iceServers,
      },
    };
  }

  private tryReconnectSignaling(): void {
    if (!this.peer || this.peer.destroyed || this.destroyedByUser) return;
    if (this.peer.disconnected) {
      this.setStatus('connecting', 'Reconnecting room signal...');
      try {
        this.peer.reconnect();
      } catch {
        // ignore if reconnect already in progress
      }
    }
  }

  async hostRoom(): Promise<string> {
    this.disconnect();
    this.destroyedByUser = false;
    this.isHost = true;
    this.natBlocked = false;
    this.roomCode = this.generateCode();
    this.setStatus('connecting', 'Registering room on server...');

    const iceServers = await this.loadIceServersIfNeeded();
    if (this.destroyedByUser) return this.roomCode;

    const peer = new Peer(`${PEER_PREFIX}${this.roomCode}`, this.peerOptions(iceServers));
    this.peer = peer;

    peer.on('open', () => {
      if (this.partnerConnected) {
        this.setStatus('connected', `Connected in room ${this.roomCode}!`);
      } else {
        this.setStatus('waiting', `Room READY: ${this.roomCode} — share link & keep this tab open!`);
      }
    });

    peer.on('connection', (conn) => {
      this.setStatus('connecting', 'Partner found! Connecting...');
      this.attachDataConn(conn);
    });

    peer.on('call', (call) => {
      this.handleIncomingCall(call);
    });

    peer.on('error', (err) => {
      const eType = (err as { type?: string }).type || '';
      if (eType === 'unavailable-id') {
        void this.hostRoom();
        return;
      }
      if (eType === 'network' || eType === 'server-error' || eType === 'socket-error') {
        this.setStatus('error', 'Server hiccup — retrying room signal...');
        this.clearReconnectTimer();
        this.reconnectTimer = window.setTimeout(() => this.tryReconnectSignaling(), 1800);
        return;
      }
      this.setStatus('error', err.message || 'Connection error. Tap Create Room again.');
    });

    peer.on('disconnected', () => {
      if (this.destroyedByUser) return;
      if (!this.partnerConnected) {
        this.setStatus('connecting', 'Tab paused / network blip — reconnecting room...');
      }
      this.clearReconnectTimer();
      this.reconnectTimer = window.setTimeout(() => this.tryReconnectSignaling(), 1200);
    });

    return this.roomCode;
  }

  async joinRoom(rawCode: string, isRetry = false): Promise<void> {
    const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4) {
      this.setStatus('error', 'Enter a valid 6-character room code.');
      return;
    }

    if (!isRetry) {
      this.guestRetryCount = 0;
    }

    this.disconnect();
    this.destroyedByUser = false;
    this.isHost = false;
    this.natBlocked = false;
    this.roomCode = clean;
    this.setStatus('connecting', isRetry ? `Retrying room ${clean}...` : `Connecting to room ${clean}...`);

    const iceServers = await this.loadIceServersIfNeeded();
    if (this.destroyedByUser) return;

    const peer = new Peer(this.peerOptions(iceServers));
    this.peer = peer;

    peer.on('open', () => {
      this.setStatus('connecting', `Found server — dialing room ${clean}...`);
      const conn = peer.connect(`${PEER_PREFIX}${clean}`, {
        reliable: true,
        serialization: 'json',
      });
      this.attachDataConn(conn);

      this.clearConnectTimeout();
      this.connectTimeout = window.setTimeout(() => {
        if (this.partnerConnected) return;
        if (this.guestRetryCount < 1) {
          this.guestRetryCount += 1;
          void this.joinRoom(clean, true);
        } else {
          this.natBlocked = true;
          this.setStatus(
            'error',
            `Could not finish direct link to ${clean} (mobile 4G/5G NAT blocked). Put both phones on the same Wi-Fi, or add a free TURN relay below!`,
          );
        }
      }, 9500);
    });

    peer.on('call', (call) => {
      this.handleIncomingCall(call);
    });

    peer.on('error', (err) => {
      this.clearConnectTimeout();
      const eType = (err as { type?: string }).type || '';
      if (eType === 'peer-unavailable') {
        this.setStatus(
          'error',
          `Room ${clean} not found — ask Host to keep the game tab open (or create a fresh room).`,
        );
        return;
      }
      this.setStatus('error', `Could not join ${clean}: ${err.message || 'connection failed'}`);
    });

    peer.on('disconnected', () => {
      if (this.destroyedByUser || this.partnerConnected) return;
      this.clearReconnectTimer();
      this.reconnectTimer = window.setTimeout(() => this.tryReconnectSignaling(), 1200);
    });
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

    const markConnected = () => {
      if (this.partnerConnected && this.dataConn === conn) return;
      this.clearConnectTimeout();
      this.natBlocked = false;
      this.partnerConnected = true;
      this.setStatus('connected', `Connected in room ${this.roomCode}!`);
      if (this.voice.enabled && this.localStream && !this.mediaConn) {
        this.callPartnerVoice();
      }
    };

    if (conn.open) markConnected();

    conn.on('open', markConnected);
    conn.on('data', (raw) => {
      if (raw && typeof raw === 'object' && 'type' in raw) {
        this.onMessage(raw as NetMessage);
      }
    });
    conn.on('close', () => {
      if (this.dataConn !== conn) return;
      this.clearConnectTimeout();
      this.partnerConnected = false;
      this.voice.partnerConnected = false;
      this.emitVoice();
      if (!this.destroyedByUser) {
        this.setStatus('waiting', 'Partner disconnected.');
      }
    });
    conn.on('error', (err) => {
      this.clearConnectTimeout();
      this.setStatus('error', err.message || 'Data channel error.');
    });

    // Stack ICE state diagnostics using addEventListener (never overwrite PeerJS handlers!)
    const watchIce = () => {
      const pc = conn.peerConnection;
      if (!pc) return;
      pc.addEventListener('iceconnectionstatechange', () => {
        if (this.partnerConnected) return;
        const st = pc.iceConnectionState;
        if (st === 'checking') {
          this.setStatus('connecting', 'Partner found — negotiating network path...');
        } else if (st === 'failed') {
          this.clearConnectTimeout();
          this.natBlocked = true;
          this.setStatus(
            'error',
            'Direct P2P blocked by mobile network firewall (NAT). Use same Wi-Fi on both phones or add a free TURN relay below.',
          );
        }
      });
    };
    watchIce();
    window.setTimeout(watchIce, 350);
  }

  send(msg: NetMessage): void {
    if (this.dataConn && this.dataConn.open) {
      try {
        this.dataConn.send(msg);
      } catch {
        // ignore transient drop
      }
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

      if (this.partnerConnected) {
        this.callPartnerVoice();
      }
      return true;
    } catch {
      this.voice.error = 'Mic permission denied. Voice stays off.';
      this.voice.enabled = false;
      this.emitVoice();
      return false;
    }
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
      this.remoteAudio.srcObject = remoteStream;
      void this.remoteAudio.play().catch(() => {});
      this.voice.partnerConnected = true;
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
    this.destroyedByUser = true;
    this.clearConnectTimeout();
    this.clearReconnectTimer();
    if (this.levelTimer) {
      clearInterval(this.levelTimer);
      this.levelTimer = 0;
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
    this.natBlocked = false;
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
