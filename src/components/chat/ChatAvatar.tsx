import { Image, StyleSheet, Text, View } from 'react-native';
import type { LinkChatSummary } from '../../link/chatProtocol';
import { avatarInitial, colorForKey } from '../../chat/display';
import { avatarImageSource, DEFAULT_GROUP_AVATAR_IDS } from '../../chat/avatarAssets';

function Tile({ avatarId, size, fallbackKey, label }: { avatarId?: string; size: number; fallbackKey: string; label?: string }) {
  const source = avatarImageSource(avatarId);
  if (source) {
    return <Image source={source} style={{ width: size, height: size }} resizeMode="cover" />;
  }
  return (
    <View style={[styles.fallbackTile, { width: size, height: size, backgroundColor: colorForKey(fallbackKey) }]}>
      {label ? <Text style={[styles.fallbackText, { fontSize: size * 0.42 }]}>{label}</Text> : null}
    </View>
  );
}

export function ChatAvatar({
  chat,
  size = 48,
}: {
  chat: Pick<LinkChatSummary, 'kind' | 'title' | 'roleId' | 'avatarId' | 'memberAvatarIds'>;
  size?: number;
}) {
  if (chat.kind === 'group') {
    const ids =
      chat.memberAvatarIds && chat.memberAvatarIds.length > 0
        ? chat.memberAvatarIds.slice(0, 4)
        : DEFAULT_GROUP_AVATAR_IDS;
    const tiles = [0, 1, 2, 3].map((index) => ids[index]);
    const tileSize = size / 2;
    return (
      <View style={[styles.groupFrame, { width: size, height: size, borderRadius: size * 0.14 }]}>
        {tiles.map((avatarId, index) => (
          <Tile
            key={index}
            avatarId={avatarId}
            size={tileSize}
            fallbackKey={`${chat.title || 'group'}-tile-${index}`}
          />
        ))}
      </View>
    );
  }

  const source = avatarImageSource(chat.avatarId);
  if (source) {
    return (
      <Image
        source={source}
        style={{ width: size, height: size, borderRadius: size * 0.14, backgroundColor: '#E7E4DC' }}
        resizeMode="cover"
      />
    );
  }
  const key = chat.roleId || chat.avatarId || chat.title || 'agent';
  return (
    <View
      style={[
        styles.singleFrame,
        {
          width: size,
          height: size,
          borderRadius: size * 0.14,
          backgroundColor: colorForKey(key),
        },
      ]}
    >
      <Text style={[styles.singleText, { fontSize: size * 0.42 }]}>{avatarInitial(chat.title)}</Text>
    </View>
  );
}

/** Small square-ish avatar used beside bubbles for a specific sender */
export function SenderAvatar({
  sender,
  senderId,
  avatarId,
  avatarSrc,
  name,
  size = 36,
}: {
  sender: 'user' | 'agent' | 'system';
  senderId?: string;
  avatarId?: string;
  avatarSrc?: string | null;
  name: string;
  size?: number;
}) {
  const source = sender === 'user' ? (avatarSrc ? { uri: avatarSrc } : null) : avatarImageSource(avatarId);
  if (source) {
    return (
      <Image
        source={source}
        style={{ width: size, height: size, borderRadius: size * 0.14, backgroundColor: '#E7E4DC' }}
        resizeMode="cover"
      />
    );
  }
  const key = sender === 'user' ? 'self' : senderId || name || 'agent';
  const bg = sender === 'user' ? '#E68A3E' : colorForKey(key);
  const label = sender === 'user' ? '我' : avatarInitial(name);
  return (
    <View
      style={[
        styles.singleFrame,
        {
          width: size,
          height: size,
          borderRadius: size * 0.14,
          backgroundColor: bg,
        },
      ]}
    >
      <Text style={[styles.singleText, { fontSize: size * 0.42 }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  singleFrame: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  singleText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  fallbackTile: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  groupFrame: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    overflow: 'hidden',
    backgroundColor: '#D8D8D8',
  },
});