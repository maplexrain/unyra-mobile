/** Protocol types shared (duplicated) with the desktop `shared/link.ts`. */
export const LINK_PROTOCOL = 'unyra-link/1'
export const LINK_DEFAULT_PORT = 51910

export type LinkPlatform = 'ios' | 'android' | 'web' | 'unknown'

export interface KnownDesktop {
  serverId: string
  serverName: string
  version: string
  host: string
  port: number
}

export interface DiscoveredDesktop extends KnownDesktop {
  lastSeenAt: number
}

export interface StoredSession {
  token: string
  deviceId: string
  desktopId: string
  desktopName: string
  desktopVersion: string
  host: string
  port: number
  pairedAt: number
}

export interface LinkServerInfo {
  ok: true
  protocol: string
  serverId: string
  serverName: string
  version: string
}

export interface LinkMeResponse {
  ok: true
  desktop: { id: string; name: string; version: string }
  device: { id: string; name: string; platform: string }
  pairedAt: number
}

export interface PairingRequestState {
  sessionId: string
  desktopName: string
  expiresAt: number
  host: string
  port: number
  serverId: string
  expired?: boolean
}

export type LinkPresenceServerMessage =
  | {
      type: 'presence_ack'
      protocol: string
      serverId: string
      serverName: string
      serverVersion: string
      paired: boolean
    }
  | { type: 'presence_pong'; t?: number }
  | { type: 'pairing_request'; sessionId: string; desktopName: string; expiresAt: number }
  | {
      type: 'pairing_result'
      sessionId: string
      ok: true
      token: string
      desktop: { id: string; name: string; version: string }
      deviceId: string
      pairedAt: number
    }
  | {
      type: 'pairing_result'
      sessionId: string
      ok: false
      error: string
      code:
        | 'invalid_code'
        | 'expired'
        | 'too_many_attempts'
        | 'unknown_session'
        | 'device_mismatch'
        | 'bad_request'
      attemptsLeft?: number
    }
  | { type: 'pairing_expired'; sessionId: string }
  | { type: 'unpaired'; ok: boolean }