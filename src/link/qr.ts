/** Parser for the desktop pairing QR code (`unyra://pair?host=...&port=...&token=...`). */

export interface PairQrPayload {
  host: string;
  port: number;
  token: string;
  serverId?: string;
  serverName?: string;
}

function decodeQuery(query: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of query.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const rawKey = eq >= 0 ? part.slice(0, eq) : part;
    const rawValue = eq >= 0 ? part.slice(eq + 1) : '';
    try {
      const key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
      const value = decodeURIComponent(rawValue.replace(/\+/g, ' '));
      if (key) map.set(key, value);
    } catch {
      // Ignore malformed escapes
    }
  }
  return map;
}

export function parsePairQrPayload(raw: string): PairQrPayload | null {
  const trimmed = raw.trim();
  const match = /^unyra:\/\/pair\?(.+)$/i.exec(trimmed) || /^unyra:\/\/pair\/(.+)$/i.exec(trimmed);
  if (!match) return null;
  const params = decodeQuery(match[1]);
  const host = (params.get('host') || '').trim();
  const port = Number(params.get('port') || '');
  const token = (params.get('token') || '').trim();
  if (!host || host.length > 80 || !/^[A-Za-z0-9.\-:\[\]]+$/.test(host)) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(token)) return null;
  return {
    host,
    port,
    token,
    ...(params.get('sid') ? { serverId: params.get('sid') || undefined } : {}),
    ...(params.get('name') ? { serverName: params.get('name') || undefined } : {}),
  };
}