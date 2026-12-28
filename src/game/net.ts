import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type { ControlAction, PartnersMatchConfig } from './constants.ts';

const PEER_PREFIX = 'chalkchase-v1-';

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

  roomCode = '';
  isHost = false;
  status: NetStatus = 'idle';
  statusText = '';
  partnerConnected = false;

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

  private peerConfig() {
    return {
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    };
  }

  hostRoom(): string {
    this.disconnect();
    this.isHost = true;
    this.roomCode = this.generateCode();
    this.setStatus('connecting', 'Creating room...');

    const peer = new Peer(`${PEER_PREFIX}${this.roomCode}`, this.peerConfig());
    this.peer = peer;

    peer.on('open', () => {
      this.setStatus('waiting', `Room ready: ${this.roomCode} — waiting for friend...`);
    });

    peer.on('connection', (conn) => {
      this.attachDataConn(conn);
    });

    peer.on('call', (call) => {
      this.handleIncomingCall(call);
    });

    peer.on('error', (err) => {
      this.setStatus('error', err.message || 'Connection error. Try again.');
    });

    peer.on('disconnected', () => {
      if (this.status !== 'idle') this.setStatus('error', 'Signaling disconnected.');
    });

    return this.roomCode;
  }

  joinRoom(rawCode: string): void {
    const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4) {
      this.setStatus('error', 'Enter a valid 6-character room code.');
      return;
    }

    this.disconnect();
    this.isHost = false;
    this.roomCode = clean;
    this.setStatus('connecting', `Joining room ${clean}...`);

    const peer = new Peer(this.peerConfig());
    this.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(`${PEER_PREFIX}${clean}`, { reliable: true });
      this.attachDataConn(conn);
    });

    peer.on('call', (call) => {
      this.handleIncomingCall(call);
    });

    peer.on('error', (err) => {
      this.setStatus('error', `Could not join ${clean}: ${err.message || 'not found'}`);
    });
  }

  private attachDataConn(conn: DataConnection): void {
    this.dataConn = conn;
    conn.on('open', () => {
      this.partnerConnected = true;
      this.setStatus('connected', `Connected in room ${this.roomCode}!`);
      if (this.voice.enabled && this.localStream && !this.mediaConn) {
        this.callPartnerVoice();
      }
    });
    conn.on('data', (raw) => {
      if (raw && typeof raw === 'object' && 'type' in raw) {
        this.onMessage(raw as NetMessage);
      }
    });
    conn.on('close', () => {
      this.partnerConnected = false;
      this.voice.partnerConnected = false;
      this.emitVoice();
      this.setStatus('waiting', 'Partner disconnected.');
    });
    conn.on('error', (err) => {
      this.setStatus('error', err.message || 'Data channel error.');
    });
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
    if (this.localStream) {
      call.answer(this.localStream);
    } else {
      call.answer();
    }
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
}
