/**
 * LAN discovery from the mobile side: finds desktop instances exposing GET /api/link/info on
 * port 51910 inside the current /24 subnet, plus a manual address fallback for emulators/web.
 */
import { Platform } from 'react-native';
import * as Network from 'expo-network';
import { LINK_DEFAULT_PORT, LINK_PROTOCOL, type DiscoveredDesktop, type KnownDesktop, type LinkServerInfo } from './protocol';

export async function fetchJsonWithTimeout<T>(url: string, init: RequestInit = {}, timeoutMs = 1200): Promise<T | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => {
    try {
      controller?.abort();
    } catch {}
  }, timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      ...(controller ? { signal: controller.signal } : {}),
      headers: { Accept: 'application/json', ...(init.headers ?? {}) },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function formatHostForUrl(host: string): string {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}

export function baseUrl(host: string, port: number): string {
  return `http://${formatHostForUrl(host)}:${port}`;
}

export function wsUrl(host: string, port: number): string {
  return `ws://${formatHostForUrl(host)}:${port}/ws/presence`;
}

export async function getLocalIpv4(): Promise<string | null> {
  // On web getIpAddressAsync returns the public IP from ipify, which must not be LAN-scanned.
  if (Platform.OS === 'web') return null;
  try {
    const ip = await Network.getIpAddressAsync();
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(ip) && ip !== '0.0.0.0' && !ip.startsWith('127.')) {
      return ip;
    }
  } catch {}
  return null;
}

export async function probeDesktop(host: string, port: number, timeoutMs = 700): Promise<KnownDesktop | null> {
  const info = await fetchJsonWithTimeout<Partial<LinkServerInfo>>(`${baseUrl(host, port)}/api/link/info`, {}, timeoutMs);
  if (!info || info.ok !== true || info.protocol !== LINK_PROTOCOL || typeof info.serverId !== 'string') return null;
  return {
    serverId: info.serverId,
    serverName: typeof info.serverName === 'string' ? info.serverName : 'Unyra 电脑',
    version: typeof info.version === 'string' ? info.version : '',
    host,
    port,
  };
}

/** Parse "http://192.168.1.10:51910", "192.168.1.10", or "192.168.1.10:51910" */
export function parseManualAddress(input: string): { host: string; port: number } | null {
  let value = input.trim();
  if (!value) return null;
  value = value.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
  value = value.replace(/\/.*$/, '');
  let host = value;
  let port = LINK_DEFAULT_PORT;
  const colon = value.lastIndexOf(':');
  if (colon > 0 && value.indexOf(':') === colon) {
    host = value.slice(0, colon);
    const parsed = Number(value.slice(colon + 1));
    if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) return null;
    port = parsed;
  }
  if (!/^[A-Za-z0-9.-]+$/.test(host)) return null;
  return { host, port };
}

function subnetHosts(localIp: string): string[] {
  const parts = localIp.split('.');
  if (parts.length !== 4) return [];
  const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
  const own = Number(parts[3]);
  const ordered: number[] = [];
  if (own !== 1) ordered.push(1);
  if (own !== 2) ordered.push(2);
  for (let i = 1; i <= 254; i++) {
    if (i !== own && i !== 1 && i !== 2) ordered.push(i);
  }
  return ordered.map((n) => `${prefix}.${n}`);
}

async function scanHosts(
  hosts: string[],
  port: number,
  timeoutMs: number,
  onFound: (desktop: KnownDesktop) => void,
  shouldStop: () => boolean,
): Promise<void> {
  let cursor = 0;
  const workerCount = Math.min(48, hosts.length);
  const worker = async () => {
    while (cursor < hosts.length && !shouldStop()) {
      const host = hosts[cursor++];
      const desktop = await probeDesktop(host, port, timeoutMs);
      if (desktop && !shouldStop()) onFound(desktop);
    }
  };
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
}

export interface DiscoverOptions {
  known: KnownDesktop[];
  localIp: string | null;
  timeoutMs?: number;
  onFound: (desktop: DiscoveredDesktop) => void;
  shouldStop?: () => boolean;
}

/** Probe cached desktops first (fast), then scan the /24 subnet for any exposed desktop. */
export async function discoverDesktops(opts: DiscoverOptions): Promise<DiscoveredDesktop[]> {
  const stop = opts.shouldStop ?? (() => false);
  const found = new Map<string, DiscoveredDesktop>();
  const add = (desktop: KnownDesktop) => {
    if (found.has(desktop.serverId)) return;
    const full: DiscoveredDesktop = { ...desktop, lastSeenAt: Date.now() };
    found.set(desktop.serverId, full);
    opts.onFound(full);
  };

  await Promise.all(
    opts.known.map(async (known) => {
      if (stop()) return;
      const desktop = await probeDesktop(known.host, known.port, 700);
      if (desktop) add(desktop);
    }),
  );

  if (opts.localIp && !stop()) {
    const hosts = subnetHosts(opts.localIp);
    const knownHosts = new Set(opts.known.map((k) => k.host));
    const remaining = hosts.filter((h) => !knownHosts.has(h));
    await scanHosts(remaining, LINK_DEFAULT_PORT, opts.timeoutMs ?? 420, add, stop);
  }

  return Array.from(found.values());
}