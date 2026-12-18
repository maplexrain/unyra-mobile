<div align="center">

# Unyra Mobile

**A LAN companion app for your Unyra desktop workspace**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Expo SDK](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=111)](https://reactnative.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[简体中文](README.zh-CN.md) · [Unyra Desktop](https://github.com/maplexrain/unyra) · [Issues](https://github.com/maplexrain/unyra-mobile/issues)

</div>

---

## Overview

**Unyra Mobile** is the official companion app for [Unyra](https://github.com/maplexrain/unyra), the local-first AI learning desktop application. It lets you follow your desktop agents and chat with them from your phone over the local network.

The phone is a **thin client**: models, agents, goals, documents, and conversations stay on the desktop. Mobile only syncs the selected goal's chats, sends messages and attachments, and submits interactive answers back to the desktop. The desktop must be running and reachable on the same LAN.

## Features

### LAN connection and pairing

- **Automatic discovery**: scans the local network for Unyra desktops and exposes the phone to discovered desktops, with a manual `host:port` fallback.
- **Desktop-initiated pairing**: the desktop starts a connection, displays a 4-digit verification code, and the phone asks you to enter it in a confirmation sheet.
- **QR quick pairing**: scan the QR code shown by the desktop (top-right scan button on Home) to connect without typing an address.
- **Secure session storage**: the desktop issues a login token after pairing; it is stored in `expo-secure-store` (Keychain / Android Keystore) on native devices.
- **Automatic reconnect**: paired desktops are remembered, and the WebSocket presence channel tracks online/offline state.

### Chat and messages

- **Private and group chats**: private chats with individual agents and goal-level group chats, with avatars, sender names, running status, unread badges, and pinned chats.
- **Incremental sync and paging**: only the currently selected goal is synced; message history is cached locally and loaded in pages (40 messages at a time) as you scroll or tap "load earlier messages".
- **Rich message rendering**: Markdown text, stacked agent cards, image attachments, file cards, delivery suggestions, and interactive **Ask** forms whose answers are sent back to the desktop agent immediately.
- **Message actions**: long-press a chat row to pin/unpin it or mark it as unread.
- **Navigation animations**: horizontal push/pop transitions between screens and keep-alive panes to avoid unnecessary re-renders.

### Composer

- WeChat-style input bar: emoji button and a plus button that becomes a send button when there is text or an attachment.
- **Emoji panel**: opens from the bottom, pushes the input bar up, and inserts emoji at the current cursor position. The soft keyboard is dismissed and suppressed while an inline panel is open.
- **Attachment menu**: album, camera, and file picker in a two-row grid. Up to 6 attachments per message, 6 MB each, 10 MB total.
- Attachments are uploaded to the desktop and saved into the goal's temp directory; the agent reads them on demand.

### Goals, profile and settings

- **Goal management**: tap the goal title after "Unyra" on Home to switch, create, rename, or delete goals. Sync and chat lists follow the selected goal.
- **Me tab**: view your desktop user profile, edit profile details, or switch between desktop users.
- **Settings**: connection status, paired desktop management, message cache statistics, and cache clearing.
- **QR scanner**: camera-based QR code scanning for desktop pairing.

## How the connection works

1. Start Unyra Desktop and connect the phone and computer to the **same local network**.
2. The phone scans the `/24` subnet for `GET /api/link/info` on port `51910` (default) and exposes itself to discovered desktops through the presence WebSocket. You can also add a desktop manually with `host:port`.
3. Pair in one of two ways:
   - **Code pairing**: the desktop initiates a connection; the phone shows a 4-digit verification sheet; enter the code shown on the desktop.
   - **QR pairing**: open the scanner on Home and scan the desktop's pairing QR code (`unyra://pair?...`).
4. After pairing succeeds, the desktop sends a login token; the phone stores it and uses it for authenticated HTTP requests and WebSocket presence.

## Requirements

- **Unyra Desktop** running on the same LAN with its mobile link server reachable (default port `51910`).
- **Node.js 20+** and npm for local development.
- A phone with **Expo Go** compatible with Expo SDK 58, or an Expo development build. The project also supports a web preview for UI development and manual-address testing.

## Getting started

```bash
git clone git@github.com:maplexrain/unyra-mobile.git
cd unyra-mobile
npm install
npm start
```

Then scan the Expo QR code with your device, or run a platform target:

| Command | Description |
| --- | --- |
| `npm start` | Start the Expo dev server |
| `npm run android` | Open on Android |
| `npm run ios` | Open on iOS |
| `npm run web` | Preview in a web browser |
| `npm run lint` | Run Expo ESLint checks |
| `npx tsc --noEmit` | Run the TypeScript type check |
| `npx expo export --platform web --output-dir dist` | Build the web bundle |

## Project structure

| Path | Responsibility |
| --- | --- |
| `App.tsx` | App shell: tabs, sub-screen stack, keep-alive panes, pairing modal, transitions |
| `src/link/` | Link protocol, LAN discovery/exposure, QR parsing, secure storage, HTTP chat client, link state hook |
| `src/chat/` | Chat list/goal/profile hooks, message cache, display helpers, attachment picker |
| `src/profile/` | Desktop user profile loading, editing and account switching |
| `src/components/` | Connection exposure screen, pairing modal, QR scanner |
| `src/components/chat/` | Chat list, chat screen, bubbles, cards, composer panels, goals, me, profile edit, settings |
| `assets/` | App icons and agent avatars |
| `app.json` | Expo app configuration, permissions and plugins |

## Protocol and security notes

- The mobile client speaks `unyra-link/1` with the desktop link server over HTTP and WebSocket (`/ws/presence`).
- Pairing uses a short-lived 4-digit code session initiated by the desktop, or a pairing QR code containing a one-time token.
- The issued session token is stored in `expo-secure-store` on iOS/Android; the web preview falls back to `localStorage`.
- Traffic between the phone and desktop uses plain HTTP/WebSocket on the local network (cleartext traffic is allowed on Android for LAN use). **Use it only on a trusted local network and never expose the link port to the public internet.**

## Limitations

- Mobile does not run agents or models by itself; the desktop must stay online while you chat or submit answers.
- Only the selected goal's chats are synced at a time.
- The web preview cannot read the native LAN IP and does not scan the subnet automatically; use manual desktop address entry there.
- Attachment limits: 6 files per message, 6 MB per file, 10 MB per message.

## Contributing

Issues and pull requests are welcome at [maplexrain/unyra-mobile](https://github.com/maplexrain/unyra-mobile). Please run `npm run lint` and `npx tsc --noEmit` before opening a pull request.

## License

This project is licensed under the [MIT License](LICENSE).

Copyright © 2026 maplexrain