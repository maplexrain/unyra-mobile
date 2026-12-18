import { memo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { LinkChatMessage } from '../../link/chatProtocol';
import type { ChatAskAnswerPayload } from '../../link/chatClient';
import {
  deliveryActionMeta,
  formatFileSize,
  settingStatusLabel,
} from '../../chat/display';
import { colors } from '../../theme';
import { AskCard } from './AskCard';
import { SenderAvatar } from './ChatAvatar';
import { MarkdownText } from './MarkdownText';
import { MessageImages } from './MessageImages';
import { MessageSuggestions } from './MessageSuggestions';

export type BubbleMessage = LinkChatMessage & {
  localId?: string;
  localStatus?: 'sending' | 'sent' | 'failed';
  localError?: string;
};

export type AskSubmitHandler = (
  askId: string,
  answers: ChatAskAnswerPayload[],
) => Promise<{ ok: boolean; error?: string }>;
export type AskCancelHandler = (askId: string) => Promise<{ ok: boolean; error?: string }>;

interface Tone {
  bg: string;
  text: string;
}

function askStatusOf(message: BubbleMessage): string {
  return message.ask?.status || message.status || 'pending';
}

function cardTone(message: BubbleMessage): Tone {
  if (message.kind === 'setting') {
    if (message.status === 'failed') return { bg: colors.dangerSoft, text: colors.danger };
    if (message.status === 'pending') return { bg: colors.accentSoft, text: colors.accent };
    return { bg: colors.successSoft, text: colors.success };
  }
  if (message.kind === 'ask') {
    const status = askStatusOf(message);
    if (status === 'answered') return { bg: colors.successSoft, text: colors.success };
    if (status === 'cancelled' || status === 'expired') return { bg: '#EFEFEF', text: colors.muted };
    return { bg: '#FEF3C7', text: '#B45309' };
  }
  return { bg: '#E8F0FE', text: '#2563EB' };
}

function needsToggle(text: string): boolean {
  return text.length > 120 || text.split('\n').length > 5;
}

function CollapsibleText({
  text,
  label,
  mono,
  moreLabel = '展开详情',
  lessLabel = '收起',
  defaultCollapsed = true,
  light = false,
}: {
  text: string;
  label?: string;
  mono?: boolean;
  moreLabel?: string;
  lessLabel?: string;
  defaultCollapsed?: boolean;
  light?: boolean;
}) {
  const collapsible = needsToggle(text);
  const [expanded, setExpanded] = useState(!collapsible || !defaultCollapsed);
  return (
    <View style={[styles.detailBox, light && styles.detailBoxLight]}>
      {label ? <Text style={styles.detailLabel}>{label}</Text> : null}
      {collapsible && !expanded ? (
        <Text
          style={[styles.detailText, mono && styles.mono, light && styles.detailTextLight]}
          numberOfLines={5}
        >
          {text}
        </Text>
      ) : mono ? (
        <Text style={[styles.detailText, styles.mono, light && styles.detailTextLight]}>{text}</Text>
      ) : (
        <MarkdownText text={text} compact tone="muted" light={light} />
      )}
      {collapsible ? (
        <Pressable onPress={() => setExpanded((v) => !v)} hitSlop={8} accessibilityRole="button">
          <Text style={styles.toggleText}>{expanded ? lessLabel : moreLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function FileChips({ message }: { message: BubbleMessage }) {
  const files = message.files ?? [];
  if (!files.length) return null;
  return (
    <View style={styles.attachments}>
      {files.map((file, index) => (
        <View key={`${file.name}-${index}`} style={styles.chip}>
          <View style={styles.chipIconFile}>
            <Text style={styles.chipIconText}>文</Text>
          </View>
          <View style={styles.chipBody}>
            <Text style={styles.chipName} numberOfLines={1}>
              {file.name}
            </Text>
            <Text style={styles.chipMeta}>
              {formatFileSize(file.bytes)}
              {file.chars ? ` · ${file.chars} 字` : ''}
              {file.truncated ? ' · 内容已截断' : ''}
              {file.binary ? ' · 二进制' : ''}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function splitPath(path: string, note?: string): { name: string; dir: string; detail: string } {
  const cleaned = path.replace(/\\/g, '/').replace(/\/+$/, '');
  const index = cleaned.lastIndexOf('/');
  const name = index >= 0 ? cleaned.slice(index + 1) : cleaned;
  const dir = index >= 0 ? cleaned.slice(0, index) : '';
  const detail = note && note.trim() && note.trim() !== cleaned ? note.trim() : note && note.trim() === cleaned ? '' : note?.trim() ?? '';
  return { name: name || path, dir: dir || (index >= 0 ? '/' : ''), detail: detail === name ? '' : detail };
}

function DeliveryBlock({ message }: { message: BubbleMessage }) {
  const delivery = message.delivery;
  if (!delivery) return null;
  const files = delivery.files ?? [];
  const sources = delivery.sources ?? [];
  if (!files.length && !sources.length) return null;
  return (
    <View style={styles.deliveryBlock}>
      {files.length ? (
        <>
          <Text style={styles.sectionLabel}>交付文件 · {files.length}</Text>
          <View style={styles.deliveryList}>
            {files.map((file, index) => {
              const meta = deliveryActionMeta(file.action);
              const parts = splitPath(file.path, file.note);
              return (
                <View key={`${file.path}-${index}`} style={styles.deliveryRow}>
                  <View style={[styles.deliverySymbol, { backgroundColor: `${meta.color}1A` }]}>
                    <Text style={[styles.deliverySymbolText, { color: meta.color }]}>{meta.symbol}</Text>
                  </View>
                  <View style={styles.deliveryBody}>
                    <View style={styles.deliveryTitleRow}>
                      <Text style={styles.deliveryName} numberOfLines={2}>
                        {parts.name}
                      </Text>
                      <View style={[styles.actionPill, { backgroundColor: `${meta.color}1A` }]}>
                        <Text style={[styles.actionPillText, { color: meta.color }]}>{meta.label}</Text>
                      </View>
                    </View>
                    {parts.dir ? (
                      <Text style={styles.deliveryDir} numberOfLines={2}>
                        {parts.dir}
                      </Text>
                    ) : null}
                    {parts.detail ? (
                      <Text style={[styles.deliveryNote, { color: meta.color }]} numberOfLines={3}>
                        {parts.detail}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </>
      ) : null}
      {sources.length ? (
        <>
          <Text style={[styles.sectionLabel, files.length ? styles.sectionLabelSpaced : null]}>
            参考来源 · {sources.length}
          </Text>
          <View style={styles.deliveryList}>
            {sources.map((source, index) => {
              const url = source.url?.trim() ?? '';
              const clickable = /^https?:\/\//i.test(url);
              return (
                <Pressable
                  key={`${url}-${index}`}
                  onPress={() => {
                    if (clickable) void Linking.openURL(url).catch(() => {});
                  }}
                  disabled={!clickable}
                  style={({ pressed }) => [styles.sourceRow, pressed && clickable ? styles.sourcePressed : null]}
                  accessibilityRole={clickable ? 'link' : undefined}
                >
                  <View style={styles.sourceBody}>
                    <Text style={styles.sourceTitle} numberOfLines={2}>
                      {source.title || url}
                    </Text>
                    {url ? (
                      <Text style={styles.sourceUrl} numberOfLines={1}>
                        {url}
                      </Text>
                    ) : null}
                  </View>
                  {clickable ? <Text style={styles.sourceOpen}>打开</Text> : null}
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}

function CardHeader({ message }: { message: BubbleMessage }) {
  const tone = cardTone(message);
  let badge = message.badge;
  if (!badge) {
    if (message.kind === 'setting') badge = '设置变更';
    else if (message.kind === 'ask') {
      const status = askStatusOf(message);
      badge =
        status === 'answered'
          ? '已确认'
          : status === 'cancelled'
            ? '已取消'
            : status === 'expired'
              ? '已过期'
              : '需要确认';
    } else badge = '工作交付';
  }
  const statusLabel = message.kind === 'setting' ? settingStatusLabel(message.status) : '';
  return (
    <View style={styles.cardHeader}>
      <View style={[styles.badgePill, { backgroundColor: tone.bg }]}>
        <Text style={[styles.badgeText, { color: tone.text }]}>{badge}</Text>
      </View>
      {statusLabel ? (
        <Text
          style={[
            styles.cardStatus,
            { color: message.status === 'failed' ? colors.danger : colors.muted },
          ]}
        >
          {statusLabel}
        </Text>
      ) : null}
    </View>
  );
}

/** Renders the inner content of a message bubble. Shared by MessageBubble and CardStack. */
export const MessageCard = memo(function MessageCard({
  message,
  interactive = true,
  onAskSubmit,
  onAskCancel,
  suppressTitle = false,
}: {
  message: BubbleMessage;
  interactive?: boolean;
  onAskSubmit?: AskSubmitHandler;
  onAskCancel?: AskCancelHandler;
  suppressTitle?: boolean;
}) {
  const isUser = message.sender === 'user';
  const isCard = message.kind === 'setting' || message.kind === 'ask' || message.kind === 'delivery';
  const text = message.text?.trim() ?? '';
  const detail = message.detail?.trim() ?? '';
  const extra = message.extra?.text?.trim() ? message.extra : undefined;
  const ask = message.kind === 'ask' ? message.ask : undefined;
  const askTitle = ask?.title?.trim() || message.title;
  const firstPrompt = ask?.questions?.[0]?.prompt?.trim() ?? '';
  const hideAskText =
    Boolean(ask) &&
    (!text || text === firstPrompt || text === askTitle || text === '请确认以下内容');

  return (
    <>
      {isCard ? <CardHeader message={message} /> : null}
      {!suppressTitle && askTitle && (isCard || !text) ? (
        <MarkdownText
          text={askTitle}
          compact={isCard}
          light={isUser}
          style={styles.cardTitle}
        />
      ) : !suppressTitle && !isCard && message.title ? (
        <MarkdownText
          text={message.title}
          light={isUser}
          style={styles.textTitle}
        />
      ) : null}
      {text && !hideAskText ? (
        <MarkdownText
          text={text}
          light={isUser}
          compact={isCard}
          style={isCard ? styles.cardBodyText : undefined}
        />
      ) : null}
      {message.kind === 'text' && detail ? <CollapsibleText text={detail} light={isUser} /> : null}
      {message.kind === 'ask' && ask ? (
        <AskCard
          ask={ask}
          interactive={interactive && !isUser}
          onSubmit={
            onAskSubmit
              ? (answers) => onAskSubmit(ask.id, answers)
              : undefined
          }
          onCancel={onAskCancel ? () => onAskCancel(ask.id) : undefined}
        />
      ) : null}
      {message.kind === 'ask' && !ask && detail ? (
        <CollapsibleText text={detail} light={isUser} moreLabel="展开问题" />
      ) : null}
      {message.kind === 'setting' && detail ? (
        <CollapsibleText text={detail} mono light={isUser} moreLabel="展开修改" />
      ) : null}
      {message.kind === 'delivery' ? <DeliveryBlock message={message} /> : null}
      <MessageImages images={message.images} />
      <FileChips message={message} />
      {extra ? (
        <CollapsibleText
          text={extra.text}
          label={extra.title}
          moreLabel="展开"
          defaultCollapsed
          light={isUser}
        />
      ) : null}
      {message.streaming ? (
        <View style={styles.streamingTag}>
          <ActivityIndicator size="small" color={colors.chatGreen} />
          <Text style={styles.streamingText}>正在生成…</Text>
        </View>
      ) : null}
    </>
  );
});

export const MessageBubble = memo(function MessageBubble({
  message,
  isGroup,
  showAvatar,
  showName,
  tight,
  interactive = true,
  avatarId,
  userAvatarSrc,
  onSuggestion,
  onAskSubmit,
  onAskCancel,
  onRetry,
}: {
  message: BubbleMessage;
  isGroup: boolean;
  showAvatar: boolean;
  showName: boolean;
  tight?: boolean;
  interactive?: boolean;
  avatarId?: string;
  userAvatarSrc?: string | null;
  onSuggestion?: (text: string) => void;
  onAskSubmit?: AskSubmitHandler;
  onAskCancel?: AskCancelHandler;
  onRetry?: (localId: string) => void;
}) {
  if (message.sender === 'system') {
    return (
      <View style={styles.systemRow}>
        <Text style={styles.systemText}>{message.text || message.title || ''}</Text>
      </View>
    );
  }

  const isUser = message.sender === 'user';
  const isCard = message.kind === 'setting' || message.kind === 'ask' || message.kind === 'delivery';

  return (
    <View style={[styles.row, isUser && styles.rowUser, tight && styles.rowTight]}>
      {!isUser ? (
        showAvatar ? (
          <View style={styles.avatarSlot}>
            <SenderAvatar
              sender="agent"
              senderId={message.roleId || message.senderId}
              name={message.senderName}
              avatarId={message.avatarId || avatarId}
            />
          </View>
        ) : (
          <View style={styles.avatarSpacer} />
        )
      ) : null}

      <View style={[styles.col, isUser && styles.colUser, { maxWidth: isCard ? '84%' : '76%' }]}>
        {isGroup && !isUser && showName ? (
          <Text style={styles.senderName} numberOfLines={1}>
            {message.senderName}
          </Text>
        ) : null}
        <View style={[styles.bubbleWrap, isUser && styles.bubbleWrapUser]}>
          {!isUser ? <View style={styles.tailLeft} /> : null}
          <View
            style={[
              styles.bubble,
              isUser ? styles.bubbleSelf : styles.bubbleOther,
              isCard && styles.cardBubble,
            ]}
          >
            <MessageCard
              message={message}
              interactive={interactive}
              onAskSubmit={onAskSubmit}
              onAskCancel={onAskCancel}
            />
          </View>
          {isUser ? <View style={styles.tailRight} /> : null}
        </View>
        <MessageSuggestions
          suggestions={message.suggestions}
          onSuggestion={onSuggestion}
          interactive={interactive}
          align={isUser ? 'right' : 'left'}
        />

        {message.localStatus === 'sending' ? (
          <View style={[styles.localRow, styles.localRowUser]}>
            <ActivityIndicator size="small" color={colors.muted} />
            <Text style={styles.localText}>发送中…</Text>
          </View>
        ) : null}
        {message.localStatus === 'failed' ? (
          <Pressable
            onPress={() => {
              if (message.localId) onRetry?.(message.localId);
            }}
            style={[styles.localRow, styles.localRowUser]}
            accessibilityRole="button"
          >
            <Text style={styles.failedText}>
              发送失败{message.localError ? `：${message.localError}` : ''} · 点击重试
            </Text>
          </Pressable>
        ) : null}
      </View>

      {isUser ? (
        showAvatar ? (
          <View style={styles.avatarSlot}>
            <SenderAvatar sender="user" name="我" avatarSrc={userAvatarSrc ?? undefined} />
          </View>
        ) : (
          <View style={styles.avatarSpacer} />
        )
      ) : null}
    </View>
  );
});

const monoFont = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  rowUser: {
    justifyContent: 'flex-end',
  },
  rowTight: {
    marginBottom: 4,
  },
  avatarSlot: {
    marginHorizontal: 4,
  },
  avatarSpacer: {
    width: 36,
    marginHorizontal: 4,
  },
  col: {
    flexShrink: 1,
  },
  colUser: {
    alignItems: 'flex-end',
  },
  senderName: {
    fontSize: 11,
    color: colors.muted,
    marginBottom: 3,
    marginLeft: 2,
  },
  bubbleWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  bubbleWrapUser: {
    justifyContent: 'flex-end',
  },
  tailLeft: {
    position: 'absolute',
    left: -5,
    top: 13,
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderRightWidth: 6,
    borderRightColor: colors.bubbleOther,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    zIndex: 1,
  },
  tailRight: {
    position: 'absolute',
    right: -5,
    top: 13,
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftWidth: 6,
    borderLeftColor: colors.bubbleSelf,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    zIndex: 1,
  },
  bubble: {
    flexShrink: 1,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  bubbleSelf: {
    backgroundColor: colors.bubbleSelf,
  },
  bubbleOther: {
    backgroundColor: colors.bubbleOther,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E2E2',
  },
  cardBubble: {
    paddingHorizontal: 11,
    paddingTop: 10,
    paddingBottom: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
    gap: 12,
  },
  badgePill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardStatus: {
    fontSize: 11,
    fontWeight: '600',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 3,
  },
  textTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  cardBodyText: {
    fontSize: 14,
    lineHeight: 20,
  },
  detailBox: {
    marginTop: 7,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.045)',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  detailBoxLight: {
    backgroundColor: 'rgba(0,0,0,0.055)',
  },
  detailLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.muted,
    marginBottom: 3,
  },
  detailText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.muted,
  },
  detailTextLight: {
    color: 'rgba(22,33,13,0.7)',
  },
  mono: {
    fontFamily: monoFont,
    fontSize: 11.5,
  },
  toggleText: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent,
  },
  deliveryBlock: {
    marginTop: 5,
    gap: 4,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.faint,
    letterSpacing: 0.2,
  },
  sectionLabelSpaced: {
    marginTop: 6,
  },
  deliveryList: {
    gap: 6,
  },
  deliveryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 8,
    backgroundColor: '#F7F7F7',
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  deliverySymbol: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  deliverySymbolText: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 15,
  },
  deliveryBody: {
    flex: 1,
    gap: 2,
  },
  deliveryTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  deliveryName: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.text,
  },
  actionPill: {
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    marginTop: 1,
  },
  actionPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  deliveryDir: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.faint,
  },
  deliveryNote: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E1E1E1',
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  sourcePressed: {
    backgroundColor: '#EFEFEF',
  },
  sourceBody: {
    flex: 1,
    gap: 1,
  },
  sourceTitle: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    color: colors.text,
  },
  sourceUrl: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.accent,
  },
  sourceOpen: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.accent,
  },
  attachments: {
    marginTop: 6,
    gap: 5,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 7,
    backgroundColor: 'rgba(0,0,0,0.045)',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  chipIconFile: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#E8E8E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipIconText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
  },
  chipBody: {
    flex: 1,
    gap: 1,
  },
  chipName: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.text,
  },
  chipMeta: {
    fontSize: 11,
    color: colors.muted,
  },
  streamingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  streamingText: {
    fontSize: 12,
    color: colors.chatGreen,
  },
  systemRow: {
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  systemText: {
    fontSize: 11.5,
    color: colors.muted,
    backgroundColor: 'rgba(0,0,0,0.05)',
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  localRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
  },
  localRowUser: {
    justifyContent: 'flex-end',
  },
  localText: {
    fontSize: 11,
    color: colors.muted,
  },
  failedText: {
    fontSize: 11.5,
    color: colors.danger,
  },
});