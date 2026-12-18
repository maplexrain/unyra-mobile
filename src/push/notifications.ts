/**
 * Local notification plumbing for chat push.
 *
 * The phone talks to the desktop over the LAN only, and Expo Go cannot receive remote (FCM/APNs)
 * pushes, so "push" here means: while the app is running but not in the foreground, the chat poller
 * keeps checking the desktop and raises a local notification for each chat that gained messages.
 * The OS owns the banner/sound; we own the trigger and the copy.
 */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
/* eslint-disable import/namespace -- expo-notifications re-exports the Android enums from its ESM
   build, which the import resolver cannot see; the values exist at runtime. */
import type { LinkChatSummary } from '../link/chatProtocol';

export type PushPermission = 'unknown' | 'granted' | 'denied' | 'unsupported';

const CHANNEL_ID = 'unyra-messages';

let handlerInstalled = false;

export function pushSupported(): boolean {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

/** Foreground presentation: banners are ours to raise only when the app is backgrounded. */
export function installNotificationHandler(): void {
  if (!pushSupported() || handlerInstalled) return;
  handlerInstalled = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function getPushPermission(): Promise<PushPermission> {
  if (!pushSupported()) return 'unsupported';
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return 'granted';
    if (current.canAskAgain === false) return 'denied';
    return 'unknown';
  } catch {
    return 'unsupported';
  }
}

/** Creates the Android channel and asks for permission when the OS still allows asking. */
export async function requestPushPermission(): Promise<PushPermission> {
  if (!pushSupported()) return 'unsupported';
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: '聊天消息',
        importance: Notifications.AndroidImportance.HIGH,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        sound: 'default',
        vibrationPattern: [0, 220, 120, 220],
      });
    }
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return 'granted';
    if (current.canAskAgain === false) return 'denied';
    const asked = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: true, allowSound: true },
    });
    return asked.granted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

/** Makes sure the channel exists even when permission was granted earlier. */
export async function preparePushChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: '聊天消息',
      importance: Notifications.AndroidImportance.HIGH,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
      vibrationPattern: [0, 220, 120, 220],
    });
  } catch {}
}

function notificationText(chat: LinkChatSummary, added: number): { title: string; body: string } {
  const preview = (chat.preview || '').replace(/\s+/g, ' ').trim();
  const sender = (chat.previewSender || '').trim();
  const head = chat.kind === 'group' && chat.title ? chat.title : chat.title || 'Unyra';
  const body = preview ? (sender ? `${sender}：${preview}` : preview) : '收到新消息';
  return {
    title: head,
    body: added > 1 ? `[${added} 条新消息] ${body}` : body,
  };
}

/** Raises one notification per chat, newest first, capped so a big burst never spams the tray. */
export async function notifyChats(entries: { chat: LinkChatSummary; added: number }[]): Promise<void> {
  if (!pushSupported() || entries.length === 0) return;
  for (const entry of entries.slice(0, 3)) {
    const { title, body } = notificationText(entry.chat, entry.added);
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: 'default',
          data: { chatId: entry.chat.id },
          ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
        },
        trigger: null,
      });
    } catch {}
  }
}

export async function dismissChatNotifications(): Promise<void> {
  if (!pushSupported()) return;
  try {
    await Notifications.dismissAllNotificationsAsync();
  } catch {}
}

/** Taps on a notification carry the chat id; the app routes to that thread. */
export function subscribeNotificationTaps(onChat: (chatId: string) => void): () => void {
  if (!pushSupported()) return () => {};
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const chatId = response.notification.request.content.data?.chatId;
    if (typeof chatId === 'string' && chatId) onChat(chatId);
  });
  return () => subscription.remove();
}