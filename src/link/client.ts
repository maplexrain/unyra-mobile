/**
 * Mobile LAN link client.
 *
 * State machine:
 *  - unpaired: actively discovers desktops on the LAN and keeps a presence WebSocket open so
 *    the desktop lists this device; a pairing_request from the desktop opens the code prompt.
 *  - paired: stores the bearer token in secure storage, validates it against /api/link/me,
 *    reconnects automatically and sends authenticated requests with Authorization: Bearer.
 */
import type { DiscoveredDesktop, KnownDesktop, LinkMeResponse, LinkPresenceServerMessage, PairingRequestState, StoredSession } from './protocol';
import { LINK_PROTOCOL } from './protocol';
import {
  baseUrl,
  discoverDesktops,
  getLocalIpv4,
  parseManualAddress,
  probeDesktop,
  wsUrl,
} from './discovery';
import {
  clearSession,
  getDeviceModel,
  getDeviceName,
  getOrCreateDeviceId,
  getPlatform,
  loadKnownDesktops,
  loadSession,
  saveKnownDesktops,
  saveSession,
} from './storage';
import { parsePairQrPayload } from './qr';

export type LinkPhase = 'starting' | 'exposing' | 'connected' | 'reconnecting';

export interface ExposedDesktop extends DiscoveredDesktop {
  acked?: boolean;
}

export interface LinkClientState {
  ready: boolean;
  phase: LinkPhase;
  localIp: string | null;
  deviceId: string;
  deviceName: string;
  deviceModel?: string;
  exposedDesktops: ExposedDesktop[];
  session: StoredSession | null;
  online: boolean;
  pairingRequest: PairingRequestState | null;
  pairingBusy: boolean;
  pairingError: string | null;
  scanning: boolean;
  lastError: string | null;
  pingBusy: boolean;
  pingResult: string | null;
}

interface PresenceEntry {
  ws: WebSocket;
  desktop: KnownDesktop;
  acked: boolean;
  closed: boolean;
  pingTimer: ReturnType<typeof setInterval> | null;
  withToken: boolean;
}

interface HttpResult<T> {
  status: 'ok' | 'unauthorized' | 'offline' | 'error';
  data?: T;
}

function initialDeviceId(): string {
  return '';
}

const INITIAL_STATE: LinkClientState = {
  ready: false,
  phase: 'starting',
  localIp: null,
  deviceId: initialDeviceId(),
  deviceName: '',
  exposedDesktops: [],
  session: null,
  online: false,
  pairingRequest: null,
  pairingBusy: false,
  pairingError: null,
  scanning: false,
  lastError: null,
  pingBusy: false,
  pingResult: null,
};

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 2500): Promise<Response | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => {
    try {
      controller?.abort();
    } catch {}
  }, timeoutMs);
  try {
    return await fetch(url, { ...init, ...(controller ? { signal: controller.signal } : {}) });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

class LinkClient {
  private state: LinkClientState = { ...INITIAL_STATE };
  private listeners = new Set<(state: LinkClientState) => void>();
  private started = false;
  private destroyed = false;
  private sockets = new Map<string, PresenceEntry>();
  private known = new Map<string, KnownDesktop>();
  private scanTimer: ReturnType<typeof setInterval> | null = null;
  private pairedRetryTimer: ReturnType<typeof setTimeout> | null = null;
  private pairingTimeout: ReturnType<typeof setTimeout> | null = null;
  private discovering = false;
  private scanEpoch = 0;
  private lastScanAt = 0;
  private lastRelocateAt = 0;
  private reconnecting = false;

  getState(): LinkClientState {
    return this.state;
  }

  subscribe(listener: (state: LinkClientState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(patch: Partial<LinkClientState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch {}
    }
  }

  start(): void {
    if (this.started || this.destroyed) return;
    this.started = true;
    void this.bootstrap();
  }

  private async bootstrap(): Promise<void> {
    const [deviceId, savedSession, knownDesktops] = await Promise.all([
      getOrCreateDeviceId(),
      loadSession(),
      loadKnownDesktops(),
    ]);
    for (const d of knownDesktops) this.known.set(d.serverId, d);
    const deviceName = getDeviceName();
    const deviceModel = getDeviceModel();
    this.setState({ deviceId, deviceName, deviceModel });

    if (savedSession) {
      this.known.set(savedSession.desktopId, {
        serverId: savedSession.desktopId,
        serverName: savedSession.desktopName,
        version: savedSession.desktopVersion,
        host: savedSession.host,
        port: savedSession.port,
      });
      this.setState({ session: savedSession, phase: 'reconnecting', ready: true, scanning: true });
      const status = await this.tryValidateSession(savedSession);
      if (this.destroyed) return;
      if (status === 'ok') return;
      if (status === 'unauthorized') {
        await clearSession();
        if (this.destroyed) return;
        this.setState({ session: null, online: false, phase: 'exposing', ready: true, scanning: false });
        this.beginExposure();
        return;
      }
      // Network offline: keep the paired session and retry in the background.
      this.setState({ phase: 'reconnecting', online: false, ready: true, scanning: false });
      this.schedulePairedRetry();
      this.ensurePairedPresence(savedSession);
      return;
    }

    this.setState({ phase: 'exposing', ready: true });
    this.beginExposure();
  }

  private async requestMe(session: StoredSession): Promise<HttpResult<LinkMeResponse>> {
    const res = await fetchWithTimeout(
      `${baseUrl(session.host, session.port)}/api/link/me`,
      { headers: { Authorization: `Bearer ${session.token}`, Accept: 'application/json' } },
      2200,
    );
    if (!res) return { status: 'offline' };
    if (res.status === 401) return { status: 'unauthorized' };
    if (!res.ok) return { status: 'error' };
    try {
      const data = (await res.json()) as LinkMeResponse;
      if (data && data.ok === true) return { status: 'ok', data };
    } catch {}
    return { status: 'error' };
  }

  private async tryValidateSession(session: StoredSession): Promise<'ok' | 'unauthorized' | 'offline'> {
    const result = await this.requestMe(session);
    if (result.status === 'ok' && result.data) {
      const me = result.data;
      const updated: StoredSession = {
        ...session,
        desktopName: me.desktop.name || session.desktopName,
        desktopVersion: me.desktop.version || session.desktopVersion,
        desktopId: me.desktop.id || session.desktopId,
      };
      if (updated.desktopName !== session.desktopName || updated.desktopVersion !== session.desktopVersion) {
        void saveSession(updated);
      }
      const desktop: KnownDesktop = {
        serverId: updated.desktopId,
        serverName: updated.desktopName,
        version: updated.desktopVersion,
        host: updated.host,
        port: updated.port,
      };
      this.known.set(desktop.serverId, desktop);
      this.setState({
        session: updated,
        phase: 'connected',
        online: true,
        ready: true,
        scanning: false,
        lastError: null,
      });
      this.ensurePairedPresence(updated);
      return 'ok';
    }
    if (result.status === 'unauthorized') return 'unauthorized';
    return 'offline';
  }

  private ensurePairedPresence(session: StoredSession): void {
    const desktop: KnownDesktop = {
      serverId: session.desktopId,
      serverName: session.desktopName,
      version: session.desktopVersion,
      host: session.host,
      port: session.port,
    };
    this.connectPresence(desktop, session.token);
  }

  private schedulePairedRetry(delayMs = 4000): void {
    if (this.pairedRetryTimer || this.destroyed) return;
    this.pairedRetryTimer = setTimeout(() => {
      this.pairedRetryTimer = null;
      void this.retryPaired();
    }, delayMs);
  }

  private async retryPaired(): Promise<void> {
    const session = this.state.session;
    if (!session || this.destroyed) return;
    if (this.reconnecting) {
      this.schedulePairedRetry();
      return;
    }
    this.reconnecting = true;
    try {
      const status = await this.tryValidateSession(session);
      if (status === 'ok') return;
      if (status === 'unauthorized') {
        await clearSession();
        this.closeAllSockets();
        this.setState({
          session: null,
          online: false,
          phase: 'exposing',
          exposedDesktops: [],
          pairingRequest: null,
          scanning: false,
        });
        this.beginExposure();
        return;
      }
      this.setState({ phase: 'reconnecting', online: false });
      if (Date.now() - this.lastRelocateAt > 15000) {
        this.lastRelocateAt = Date.now();
        void this.relocatePaired(session);
      }
      this.schedulePairedRetry();
    } finally {
      this.reconnecting = false;
    }
  }

  /** Desktop IP may change after a DHCP lease change: scan for the same serverId and update the session host. */
  private async relocatePaired(session: StoredSession): Promise<void> {
    const localIp = this.state.localIp ?? (await getLocalIpv4());
    if (!localIp || this.destroyed) return;
    const known = [this.known.get(session.desktopId), ...Array.from(this.known.values())].filter(
      (d): d is KnownDesktop => Boolean(d),
    );
    const found: DiscoveredDesktop[] = [];
    await discoverDesktops({
      known,
      localIp,
      timeoutMs: 320,
      onFound: (d) => found.push(d),
      shouldStop: () => this.destroyed || this.state.session?.desktopId !== session.desktopId,
    });
    const current = this.state.session;
    if (!current || current.desktopId !== session.desktopId) return;
    const target = found.find((d) => d.serverId === session.desktopId);
    if (!target) return;
    if (target.host === session.host && target.port === session.port) return;
    const next: StoredSession = {
      ...session,
      host: target.host,
      port: target.port,
      desktopName: target.serverName || session.desktopName,
      desktopVersion: target.version || session.desktopVersion,
    };
    await saveSession(next);
    this.known.set(next.desktopId, {
      serverId: next.desktopId,
      serverName: next.desktopName,
      version: next.desktopVersion,
      host: next.host,
      port: next.port,
    });
    this.setState({ session: next });
    const result = await this.tryValidateSession(next);
    if (result === 'offline') this.schedulePairedRetry(1500);
  }

  private beginExposure(): void {
    if (this.destroyed || this.state.session) return;
    this.startExposureTimer();
    void this.runExposureScan();
  }

  private startExposureTimer(): void {
    if (this.scanTimer) return;
    this.scanTimer = setInterval(() => {
      if (this.destroyed || this.state.session) return;
      const since = Date.now() - this.lastScanAt;
      if (!this.discovering && (this.state.exposedDesktops.length === 0 ? since > 7000 : since > 45000)) {
        void this.runExposureScan();
      }
    }, 3000);
  }

  private stopExposureTimer(): void {
    if (this.scanTimer) {
      clearInterval(this.scanTimer);
      this.scanTimer = null;
    }
  }

  private persistKnown(): void {
    void saveKnownDesktops(Array.from(this.known.values()));
  }

  private addExposedDesktop(desktop: DiscoveredDesktop, acked?: boolean): void {
    this.known.set(desktop.serverId, desktop);
    const existing = this.state.exposedDesktops.find((d) => d.serverId === desktop.serverId);
    const next: ExposedDesktop = {
      ...(existing ?? {}),
      ...desktop,
      ...(acked !== undefined ? { acked } : {}),
    };
    const rest = this.state.exposedDesktops.filter((d) => d.serverId !== desktop.serverId);
    this.setState({ exposedDesktops: [...rest, next] });
  }

  private removeExposedDesktop(serverId: string): void {
    if (!this.state.exposedDesktops.some((d) => d.serverId === serverId)) return;
    this.setState({ exposedDesktops: this.state.exposedDesktops.filter((d) => d.serverId !== serverId) });
  }

  async rescan(): Promise<void> {
    if (this.state.session) {
      await this.retryPaired();
      return;
    }
    await this.runExposureScan();
  }

  private async runExposureScan(): Promise<void> {
    if (this.destroyed || this.discovering || this.state.session) return;
    this.discovering = true;
    const epoch = ++this.scanEpoch;
    this.lastScanAt = Date.now();
    this.setState({ scanning: true, phase: 'exposing' });
    try {
      const localIp = this.state.localIp ?? (await getLocalIpv4());
      if (this.destroyed || epoch !== this.scanEpoch) return;
      if (localIp !== this.state.localIp) this.setState({ localIp });
      const known = Array.from(this.known.values());
      await discoverDesktops({
        known,
        localIp,
        timeoutMs: 420,
        onFound: (desktop) => {
          if (this.destroyed || epoch !== this.scanEpoch || this.state.session) return;
          this.addExposedDesktop(desktop);
          this.connectPresence(desktop);
          this.persistKnown();
        },
        shouldStop: () => this.destroyed || epoch !== this.scanEpoch || this.state.session !== null,
      });
    } finally {
      this.discovering = false;
      if (!this.destroyed && epoch === this.scanEpoch && !this.state.session) {
        this.setState({ scanning: false });
      }
    }
  }

  private connectPresence(desktop: KnownDesktop, token?: string): void {
    if (this.destroyed) return;
    const existing = this.sockets.get(desktop.serverId);
    if (existing && !existing.closed && existing.desktop.host === desktop.host && existing.desktop.port === desktop.port) {
      if (existing.ws.readyState === 0 || existing.ws.readyState === 1) return;
    }
    if (existing) this.closeSocket(existing);

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl(desktop.host, desktop.port));
    } catch {
      return;
    }
    const entry: PresenceEntry = {
      ws,
      desktop,
      acked: false,
      closed: false,
      pingTimer: null,
      withToken: Boolean(token),
    };
    this.sockets.set(desktop.serverId, entry);

    const sendAnnounce = () => {
      if (ws.readyState !== 1) return;
      const session = this.state.session;
      const effectiveToken = token ?? (session && session.desktopId === desktop.serverId ? session.token : undefined);
      ws.send(
        JSON.stringify({
          type: 'presence_announce',
          protocol: LINK_PROTOCOL,
          deviceId: this.state.deviceId,
          deviceName: this.state.deviceName,
          platform: getPlatform(),
          ...(this.state.deviceModel ? { model: this.state.deviceModel } : {}),
          appVersion: '1.0.0',
          ...(effectiveToken ? { token: effectiveToken } : {}),
        }),
      );
    };

    ws.onopen = () => {
      if (entry.closed) return;
      sendAnnounce();
      entry.pingTimer = setInterval(() => {
        if (ws.readyState === 1) {
          try {
            ws.send(JSON.stringify({ type: 'presence_ping', t: Date.now() }));
          } catch {}
        }
      }, 15000);
    };

    ws.onmessage = (event) => {
      if (entry.closed) return;
      let msg: LinkPresenceServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as LinkPresenceServerMessage;
      } catch {
        return;
      }
      void this.handlePresenceMessage(entry, msg);
    };

    const handleClose = () => {
      if (entry.closed) return;
      entry.closed = true;
      if (entry.pingTimer) {
        clearInterval(entry.pingTimer);
        entry.pingTimer = null;
      }
      if (this.sockets.get(desktop.serverId) === entry) this.sockets.delete(desktop.serverId);
      const session = this.state.session;
      if (session && session.desktopId === desktop.serverId) {
        if (this.state.online || this.state.phase === 'connected') {
          this.setState({ online: false, phase: 'reconnecting' });
        }
        this.schedulePairedRetry();
      } else if (!session) {
        this.removeExposedDesktop(desktop.serverId);
      }
    };
    ws.onclose = handleClose;
    ws.onerror = () => {
      // onclose follows onerror; cleanup happens there
    };
  }

  private closeSocket(entry: PresenceEntry): void {
    entry.closed = true;
    if (entry.pingTimer) {
      clearInterval(entry.pingTimer);
      entry.pingTimer = null;
    }
    try {
      entry.ws.close();
    } catch {}
    for (const [id, current] of this.sockets.entries()) {
      if (current === entry) this.sockets.delete(id);
    }
  }

  private closeAllSockets(): void {
    for (const entry of Array.from(this.sockets.values())) this.closeSocket(entry);
    this.sockets.clear();
  }

  private async handlePresenceMessage(entry: PresenceEntry, msg: LinkPresenceServerMessage): Promise<void> {
    if (this.destroyed || entry.closed) return;
    const desktop = entry.desktop;
    switch (msg.type) {
      case 'presence_ack': {
        entry.acked = true;
        const updatedDesktop: KnownDesktop = {
          ...desktop,
          serverId: msg.serverId || desktop.serverId,
          serverName: msg.serverName || desktop.serverName,
          version: msg.serverVersion || desktop.version,
        };
        entry.desktop = updatedDesktop;
        if (this.state.session && this.state.session.desktopId === updatedDesktop.serverId) {
          if (msg.paired === false && entry.withToken) {
            // Token was revoked on the desktop
            await clearSession();
            this.closeAllSockets();
            this.setState({
              session: null,
              online: false,
              phase: 'exposing',
              exposedDesktops: [],
              pairingRequest: null,
              scanning: false,
            });
            this.beginExposure();
          } else {
            this.setState({ online: true, phase: 'connected' });
          }
        } else if (!this.state.session) {
          this.addExposedDesktop({ ...updatedDesktop, lastSeenAt: Date.now() }, true);
          this.known.set(updatedDesktop.serverId, updatedDesktop);
        }
        return;
      }
      case 'pairing_request': {
        this.setState({
          pairingRequest: {
            sessionId: msg.sessionId,
            desktopName: msg.desktopName || desktop.serverName,
            expiresAt: msg.expiresAt,
            host: desktop.host,
            port: desktop.port,
            serverId: desktop.serverId,
          },
          pairingBusy: false,
          pairingError: null,
        });
        return;
      }
      case 'pairing_expired': {
        const req = this.state.pairingRequest;
        if (req && req.sessionId === msg.sessionId) {
          this.clearPairingTimeout();
          this.setState({
            pairingRequest: { ...req, expired: true },
            pairingBusy: false,
            pairingError: '验证码已过期，请在电脑端重新发起连接',
          });
        }
        return;
      }
      case 'pairing_result': {
        this.clearPairingTimeout();
        if (msg.ok) {
          // Also handles re-pairing an already connected desktop: replace the previous token.
          const session: StoredSession = {
            token: msg.token,
            deviceId: msg.deviceId || this.state.deviceId,
            desktopId: msg.desktop.id,
            desktopName: msg.desktop.name,
            desktopVersion: msg.desktop.version,
            host: entry.desktop.host,
            port: entry.desktop.port,
            pairedAt: msg.pairedAt,
          };
          await saveSession(session);
          const knownDesktop: KnownDesktop = {
            serverId: session.desktopId,
            serverName: session.desktopName,
            version: session.desktopVersion,
            host: session.host,
            port: session.port,
          };
          entry.desktop = knownDesktop;
          entry.withToken = true;
          this.known.set(knownDesktop.serverId, knownDesktop);
          this.persistKnown();
          this.scanEpoch++;
          this.stopExposureTimer();
          for (const other of Array.from(this.sockets.values())) {
            if (other !== entry) this.closeSocket(other);
          }
          if (entry.ws.readyState === 1) {
            entry.ws.send(
              JSON.stringify({
                type: 'presence_announce',
                protocol: LINK_PROTOCOL,
                deviceId: this.state.deviceId,
                deviceName: this.state.deviceName,
                platform: getPlatform(),
                ...(this.state.deviceModel ? { model: this.state.deviceModel } : {}),
                appVersion: '1.0.0',
                token: session.token,
              }),
            );
          }
          this.setState({
            session,
            phase: 'connected',
            online: true,
            exposedDesktops: [],
            pairingRequest: null,
            pairingBusy: false,
            pairingError: null,
            scanning: false,
            lastError: null,
            pingResult: null,
          });
          return;
        }
        const req = this.state.pairingRequest;
        const terminal = msg.code !== 'invalid_code';
        this.setState({
          pairingBusy: false,
          pairingError: msg.error || '配对失败，请重试',
          ...(req && terminal ? { pairingRequest: { ...req, expired: true } } : {}),
        });
        return;
      }
      case 'unpaired': {
        if (msg.ok && this.state.session) {
          await clearSession();
          this.closeAllSockets();
          this.setState({
            session: null,
            online: false,
            phase: 'exposing',
            exposedDesktops: [],
            pairingRequest: null,
            scanning: false,
          });
          this.beginExposure();
        }
        return;
      }
      case 'presence_pong':
      default:
        return;
    }
  }

  submitPairingCode(code: string): void {
    const req = this.state.pairingRequest;
    if (!req || this.state.pairingBusy) return;
    const trimmed = code.trim();
    if (!/^\d{4}$/.test(trimmed)) {
      this.setState({ pairingError: '请输入 4 位数字验证码' });
      return;
    }
    if (req.expired) {
      this.setState({ pairingError: '验证码已失效，请在电脑端重新发起连接' });
      return;
    }
    const entry = this.sockets.get(req.serverId);
    if (!entry || entry.closed || entry.ws.readyState !== 1) {
      this.setState({ pairingError: '与电脑的连接已断开，请重新搜索电脑' });
      return;
    }
    this.setState({ pairingBusy: true, pairingError: null });
    entry.ws.send(JSON.stringify({ type: 'pairing_verify', sessionId: req.sessionId, code: trimmed }));
    this.clearPairingTimeout();
    this.pairingTimeout = setTimeout(() => {
      this.pairingTimeout = null;
      if (this.state.pairingBusy) {
        this.setState({ pairingBusy: false, pairingError: '等待电脑响应超时，请重试' });
      }
    }, 8000);
  }

  cancelPairing(): void {
    const req = this.state.pairingRequest;
    this.clearPairingTimeout();
    if (req) {
      const entry = this.sockets.get(req.serverId);
      if (entry && !entry.closed && entry.ws.readyState === 1) {
        try {
          entry.ws.send(JSON.stringify({ type: 'pairing_cancel', sessionId: req.sessionId }));
        } catch {}
      }
    }
    this.setState({ pairingRequest: null, pairingBusy: false, pairingError: null });
  }

  private clearPairingTimeout(): void {
    if (this.pairingTimeout) {
      clearTimeout(this.pairingTimeout);
      this.pairingTimeout = null;
    }
  }

  async addManualDesktop(input: string): Promise<{ ok: boolean; error?: string }> {
    const parsed = parseManualAddress(input);
    if (!parsed) return { ok: false, error: '地址格式不正确，例如 192.168.1.10:51910' };
    const desktop = await probeDesktop(parsed.host, parsed.port, 1800);
    if (!desktop) return { ok: false, error: '未找到该地址上的 Unyra 电脑端，请确认地址与网络' };
    if (this.state.session) return { ok: false, error: '当前已处于配对状态' };
    this.known.set(desktop.serverId, desktop);
    this.persistKnown();
    this.addExposedDesktop({ ...desktop, lastSeenAt: Date.now() });
    this.connectPresence(desktop);
    return { ok: true };
  }

  /** Pair by scanning the desktop QR code: the one-time token itself proves desktop proximity. */
  async pairWithQr(raw: string): Promise<{ ok: boolean; error?: string }> {
    const payload = parsePairQrPayload(raw);
    if (!payload) {
      return { ok: false, error: '无法识别二维码，请扫描电脑端 Unyra 显示的配对二维码' };
    }
    const deviceId = this.state.deviceId || (await getOrCreateDeviceId());
    if (!this.state.deviceId) this.setState({ deviceId });
    const deviceName = this.state.deviceName || getDeviceName();
    const res = await fetchWithTimeout(
      `${baseUrl(payload.host, payload.port)}/api/link/pair/qr`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          token: payload.token,
          deviceId,
          deviceName,
          platform: getPlatform(),
          ...(this.state.deviceModel ? { model: this.state.deviceModel } : {}),
        }),
      },
      7000,
    );
    if (!res) {
      return { ok: false, error: '无法连接电脑，请确认手机与电脑在同一局域网且电脑端 Unyra 正在运行' };
    }
    type QrPairResponse = {
      ok?: boolean;
      error?: string;
      code?: string;
      token?: string;
      deviceId?: string;
      pairedAt?: number;
      desktop?: { id?: string; name?: string; version?: string };
    };
    let body: QrPairResponse | null = null;
    try {
      body = (await res.json()) as QrPairResponse;
    } catch {}
    if (!res.ok || !body?.ok || !body.token || !body.desktop?.id) {
      if (body?.code === 'expired') {
        return { ok: false, error: '二维码已过期，请在电脑端刷新后重新扫码' };
      }
      if (body?.code === 'invalid_token') {
        return { ok: false, error: '二维码已失效，请在电脑端刷新后重新扫码' };
      }
      if (body?.code === 'not_running') {
        return { ok: false, error: '电脑端配对服务尚未启动，请打开电脑端「局域网互联 → 设备配对」' };
      }
      return { ok: false, error: body?.error || '扫码连接失败，请重试' };
    }
    const session: StoredSession = {
      token: body.token,
      deviceId: body.deviceId || deviceId,
      desktopId: body.desktop.id,
      desktopName: body.desktop.name || payload.serverName || 'Unyra 电脑',
      desktopVersion: body.desktop.version || '',
      host: payload.host,
      port: payload.port,
      pairedAt: typeof body.pairedAt === 'number' ? body.pairedAt : Date.now(),
    };
    await saveSession(session);
    const knownDesktop: KnownDesktop = {
      serverId: session.desktopId,
      serverName: session.desktopName,
      version: session.desktopVersion,
      host: session.host,
      port: session.port,
    };
    this.known.set(knownDesktop.serverId, knownDesktop);
    this.persistKnown();
    this.scanEpoch++;
    this.stopExposureTimer();
    this.clearPairingTimeout();
    if (this.pairedRetryTimer) {
      clearTimeout(this.pairedRetryTimer);
      this.pairedRetryTimer = null;
    }
    this.closeAllSockets();
    this.setState({
      session,
      phase: 'connected',
      online: true,
      ready: true,
      exposedDesktops: [],
      pairingRequest: null,
      pairingBusy: false,
      pairingError: null,
      scanning: false,
      lastError: null,
      pingResult: null,
    });
    this.ensurePairedPresence(session);
    return { ok: true };
  }

  async testConnection(): Promise<{ ok: boolean; result?: string; error?: string }> {
    const session = this.state.session;
    if (!session) return { ok: false, error: '尚未与电脑配对' };
    this.setState({ pingBusy: true, pingResult: null });
    const res = await fetchWithTimeout(
      `${baseUrl(session.host, session.port)}/api/link/ping`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ message: 'ping from Unyra mobile' }),
      },
      3000,
    );
    if (!res) {
      const error = '无法连接电脑，请确认电脑端 Unyra 正在运行且在同一局域网';
      this.setState({ pingBusy: false, online: false, phase: 'reconnecting' });
      this.schedulePairedRetry();
      return { ok: false, error };
    }
    if (res.status === 401) {
      await clearSession();
      this.closeAllSockets();
      this.setState({
        session: null,
        online: false,
        phase: 'exposing',
        exposedDesktops: [],
        pingBusy: false,
        pairingRequest: null,
        scanning: false,
      });
      this.beginExposure();
      return { ok: false, error: '登录令牌已失效，请重新配对' };
    }
    try {
      const body = (await res.json()) as { ok?: boolean; desktopName?: string; echo?: string };
      if (body.ok) {
        const result = `${body.desktopName || session.desktopName} 返回 pong（echo: ${body.echo ?? ''}）`;
        this.setState({ pingBusy: false, pingResult: result, online: true, phase: 'connected' });
        return { ok: true, result };
      }
    } catch {}
    const error = '电脑端返回了异常响应';
    this.setState({ pingBusy: false });
    return { ok: false, error };
  }

  /** Called by other authenticated clients (chat) when the desktop rejects the token with 401 */
  async handleUnauthorized(): Promise<void> {
    if (!this.state.session) return;
    await clearSession();
    this.clearPairingTimeout();
    if (this.pairedRetryTimer) {
      clearTimeout(this.pairedRetryTimer);
      this.pairedRetryTimer = null;
    }
    this.closeAllSockets();
    this.setState({
      session: null,
      online: false,
      phase: 'exposing',
      exposedDesktops: [],
      pairingRequest: null,
      pairingBusy: false,
      pairingError: null,
      scanning: false,
      lastError: null,
      pingResult: null,
      pingBusy: false,
    });
    this.beginExposure();
  }

  async unpair(): Promise<void> {
    const session = this.state.session;
    if (session) {
      try {
        await fetchWithTimeout(
          `${baseUrl(session.host, session.port)}/api/link/unpair`,
          { method: 'POST', headers: { Authorization: `Bearer ${session.token}` } },
          1800,
        );
      } catch {}
    }
    await clearSession();
    this.clearPairingTimeout();
    if (this.pairedRetryTimer) {
      clearTimeout(this.pairedRetryTimer);
      this.pairedRetryTimer = null;
    }
    this.closeAllSockets();
    this.setState({
      session: null,
      online: false,
      phase: 'exposing',
      exposedDesktops: [],
      pairingRequest: null,
      pairingBusy: false,
      pairingError: null,
      scanning: false,
      lastError: null,
      pingResult: null,
      pingBusy: false,
    });
    this.beginExposure();
  }

  destroy(): void {
    this.destroyed = true;
    this.stopExposureTimer();
    this.clearPairingTimeout();
    if (this.pairedRetryTimer) {
      clearTimeout(this.pairedRetryTimer);
      this.pairedRetryTimer = null;
    }
    this.closeAllSockets();
    this.listeners.clear();
  }
}

export const linkClient = new LinkClient();