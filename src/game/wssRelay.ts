/**
 * Tiny zero-dependency MQTT 3.1.1 over Secure WebSocket (WSS) relay client.
 * Enables instant, zero-config NAT-proof room sync across Indian 4G/5G (Jio/Airtel/Vi)
 * and Wi-Fi networks using free public multi-region brokers (no signup or API keys).
 */

export interface RelayBroker {
  readonly name: string;
  readonly url: string;
}

export const RELAY_BROKERS: readonly RelayBroker[] = [
  { name: 'EMQX Global', url: 'wss://broker.emqx.io:8084/mqtt' },
  { name: 'HiveMQ Public', url: 'wss://broker.hivemq.com:8884/mqtt' },
];

export interface WssRelayOptions {
  brokerIndex: number;
  subTopic: string;
  pubTopic: string;
  willTopic?: string;
  willPayload?: string;
  onReady: () => void;
  onMessage: (topic: string, payloadText: string) => void;
  onClose: (intentional: boolean, reason: string) => void;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function encodeUtf8String(value: string): Uint8Array {
  const bytes = textEncoder.encode(value);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeRemainingLength(length: number): Uint8Array {
  const out: number[] = [];
  let x = length;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return new Uint8Array(out);
}

function buildPacket(fixedHeader: number, parts: Uint8Array[]): Uint8Array {
  let bodyLen = 0;
  for (const p of parts) bodyLen += p.length;
  const rem = encodeRemainingLength(bodyLen);
  const packet = new Uint8Array(1 + rem.length + bodyLen);
  packet[0] = fixedHeader;
  packet.set(rem, 1);
  let offset = 1 + rem.length;
  for (const p of parts) {
    packet.set(p, offset);
    offset += p.length;
  }
  return packet;
}

function makeClientId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id = 'cc';
  for (let i = 0; i < 14; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.length === 0) return b;
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

export class MqttWssRelay {
  private ws: WebSocket | null = null;
  private rxBuf: Uint8Array = new Uint8Array(0);
  private pingTimer = 0;
  private handshakeTimer = 0;
  private closed = false;
  private intentional = false;
  private packetId = 1;
  private readyFired = false;
  private readonly opts: WssRelayOptions;
  private readonly broker: RelayBroker;

  isReady = false;

  constructor(opts: WssRelayOptions) {
    this.opts = opts;
    const idx = Math.max(0, Math.min(RELAY_BROKERS.length - 1, opts.brokerIndex));
    this.broker = RELAY_BROKERS[idx];
  }

  get brokerName(): string {
    return this.broker.name;
  }

  connect(timeoutMs = 4500): void {
    if (this.ws) return;
    this.closed = false;
    this.intentional = false;
    this.isReady = false;
    this.readyFired = false;
    this.rxBuf = new Uint8Array(0);

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.broker.url, 'mqtt');
    } catch {
      this.finishClose(false, `Could not open relay socket (${this.broker.name})`);
      return;
    }

    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    this.handshakeTimer = window.setTimeout(() => {
      if (!this.isReady && !this.closed) {
        this.abortWithReason(`${this.broker.name} timed out`);
      }
    }, timeoutMs);

    ws.addEventListener('open', () => {
      if (this.closed || this.ws !== ws) return;
      this.sendConnect();
    });

    ws.addEventListener('message', (ev) => {
      if (this.closed || this.ws !== ws) return;
      if (!(ev.data instanceof ArrayBuffer)) return;
      this.rxBuf = concatBytes(this.rxBuf, new Uint8Array(ev.data));
      this.drainBuffer();
    });

    ws.addEventListener('error', () => {
      if (this.closed || this.ws !== ws) return;
      // 'close' event fires immediately after error on browsers
    });

    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.finishClose(this.intentional, this.intentional ? 'Closed' : `${this.broker.name} disconnected`);
    });
  }

  private sendConnect(): void {
    const clientId = makeClientId();
    const hasWill = Boolean(this.opts.willTopic && this.opts.willPayload);
    // Clean Session (0x02) + optional Will Flag (0x04, QoS 0, retain 0)
    const connectFlags = 0x02 | (hasWill ? 0x04 : 0x00);
    const keepAliveSec = 25;

    const varHeader = new Uint8Array([
      0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, // "MQTT"
      0x04, // Protocol level 4 (MQTT 3.1.1)
      connectFlags,
      (keepAliveSec >> 8) & 0xff,
      keepAliveSec & 0xff,
    ]);

    const parts: Uint8Array[] = [varHeader, encodeUtf8String(clientId)];
    if (hasWill && this.opts.willTopic && this.opts.willPayload) {
      parts.push(encodeUtf8String(this.opts.willTopic));
      parts.push(encodeUtf8String(this.opts.willPayload));
    }

    this.sendRaw(buildPacket(0x10, parts));
  }

  private sendSubscribe(topic: string): void {
    const pid = this.packetId;
    this.packetId = this.packetId >= 0xffff ? 1 : this.packetId + 1;
    const pidBytes = new Uint8Array([(pid >> 8) & 0xff, pid & 0xff]);
    const topicBytes = encodeUtf8String(topic);
    const qosByte = new Uint8Array([0x00]);
    this.sendRaw(buildPacket(0x82, [pidBytes, topicBytes, qosByte]));
  }

  publish(payloadText: string, topic = this.opts.pubTopic): boolean {
    if (!this.isReady || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    const topicBytes = encodeUtf8String(topic);
    const payloadBytes = textEncoder.encode(payloadText);
    return this.sendRaw(buildPacket(0x30, [topicBytes, payloadBytes]));
  }

  private sendRaw(bytes: Uint8Array): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(new Uint8Array(bytes));
      return true;
    } catch {
      return false;
    }
  }

  private drainBuffer(): void {
    while (this.rxBuf.length >= 2) {
      const firstByte = this.rxBuf[0];
      let multiplier = 1;
      let remLen = 0;
      let idx = 1;
      let incomplete = false;

      while (true) {
        if (idx >= this.rxBuf.length) {
          incomplete = true;
          break;
        }
        const digit = this.rxBuf[idx];
        idx += 1;
        remLen += (digit & 0x7f) * multiplier;
        if ((digit & 0x80) === 0) break;
        multiplier *= 128;
        if (multiplier > 128 * 128 * 128) {
          this.abortWithReason('Malformed relay frame');
          return;
        }
      }

      if (incomplete) return;
      const totalLen = idx + remLen;
      if (this.rxBuf.length < totalLen) return;

      const body = this.rxBuf.subarray(idx, totalLen);
      this.rxBuf = this.rxBuf.subarray(totalLen);
      this.handlePacket(firstByte, body);
      if (this.closed) return;
    }
  }

  private handlePacket(firstByte: number, body: Uint8Array): void {
    const packetType = firstByte & 0xf0;

    if (packetType === 0x20) {
      // CONNACK
      if (body.length < 2 || body[1] !== 0x00) {
        this.abortWithReason(`${this.broker.name} refused connection`);
        return;
      }
      this.sendSubscribe(this.opts.subTopic);
      return;
    }

    if (packetType === 0x90) {
      // SUBACK
      if (body.length < 3 || body[2] === 0x80) {
        this.abortWithReason(`${this.broker.name} subscription rejected`);
        return;
      }
      this.clearHandshakeTimer();
      this.isReady = true;
      this.startKeepAlive();
      if (!this.readyFired) {
        this.readyFired = true;
        this.opts.onReady();
      }
      return;
    }

    if (packetType === 0x30) {
      // PUBLISH
      if (body.length < 2) return;
      const topicLen = (body[0] << 8) | body[1];
      let offset = 2 + topicLen;
      if (offset > body.length) return;
      const topic = textDecoder.decode(body.subarray(2, offset));
      const qos = (firstByte >> 1) & 0x03;
      if (qos > 0) offset += 2;
      if (offset > body.length) return;
      const payloadText = textDecoder.decode(body.subarray(offset));
      this.opts.onMessage(topic, payloadText);
      return;
    }

    // PINGRESP (0xD0) requires no action
  }

  private startKeepAlive(): void {
    this.stopKeepAlive();
    this.pingTimer = window.setInterval(() => {
      if (!this.isReady) return;
      this.sendRaw(new Uint8Array([0xc0, 0x00]));
    }, 15000);
  }

  private stopKeepAlive(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = 0;
    }
  }

  private clearHandshakeTimer(): void {
    if (this.handshakeTimer) {
      clearTimeout(this.handshakeTimer);
      this.handshakeTimer = 0;
    }
  }

  private abortWithReason(reason: string): void {
    const ws = this.ws;
    this.finishClose(false, reason);
    if (ws) {
      try { ws.close(); } catch { /* ignore */ }
    }
  }

  close(): void {
    if (this.closed) return;
    this.intentional = true;
    const ws = this.ws;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        // Send MQTT DISCONNECT so broker does NOT trigger our Last Will Testament
        ws.send(new Uint8Array([0xe0, 0x00]));
      } catch {
        // ignore
      }
      try { ws.close(); } catch { /* ignore */ }
    }
    this.finishClose(true, 'Closed');
  }

  private finishClose(intentional: boolean, reason: string): void {
    if (this.closed) return;
    this.closed = true;
    this.isReady = false;
    this.clearHandshakeTimer();
    this.stopKeepAlive();
    this.ws = null;
    this.opts.onClose(intentional, reason);
  }
}
