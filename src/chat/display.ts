/** Small formatting helpers shared by the chat list / chat detail UI. */

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function dayDiff(ts: number, now: number): number {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return Number.POSITIVE_INFINITY;
  return Math.round((startOfDay(new Date(now)) - startOfDay(d)) / 86_400_000);
}

export function formatClockTime(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Conversation-row timestamp in a traditional chat style: HH:mm / 昨天 / 星期X / M月D日 / YYYY/M/D */
export function formatListTime(ts: number, now = Date.now()): string {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const diff = dayDiff(ts, now);
  if (diff <= 0) return formatClockTime(ts);
  if (diff === 1) return '昨天';
  if (diff > 1 && diff < 7) return WEEKDAYS[d.getDay()] ?? '';
  const currentYear = new Date(now).getFullYear();
  if (d.getFullYear() === currentYear) return `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

/** Centered separator between bubbles when there is a noticeable time gap */
export function formatMessageTime(ts: number, now = Date.now()): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const diff = dayDiff(ts, now);
  const clock = formatClockTime(ts);
  if (diff <= 0) return clock;
  if (diff === 1) return `昨天 ${clock}`;
  if (diff > 1 && diff < 7) return `${WEEKDAYS[d.getDay()] ?? ''} ${clock}`;
  const currentYear = new Date(now).getFullYear();
  const datePart =
    d.getFullYear() === currentYear
      ? `${d.getMonth() + 1}月${d.getDate()}日`
      : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  return `${datePart} ${clock}`;
}

export function shouldShowTime(prevTs: number | undefined, ts: number): boolean {
  if (!prevTs) return false;
  if (ts < prevTs) return true;
  return ts - prevTs > 5 * 60 * 1000;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function settingStatusLabel(status: string | undefined): string {
  if (status === 'pending') return '待应用';
  if (status === 'applied') return '已应用';
  if (status === 'failed') return '失败';
  return '';
}

const AVATAR_PALETTE = [
  '#5B8DEF',
  '#E07A5F',
  '#7A6BD6',
  '#3FA37C',
  '#D98B3A',
  '#4A9C9C',
  '#B55B8A',
  '#6B7A99',
];

export function colorForKey(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % AVATAR_PALETTE.length;
  return AVATAR_PALETTE[index] ?? AVATAR_PALETTE[0]!;
}

export function avatarInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const first = Array.from(trimmed)[0] ?? '?';
  return /[a-z]/.test(first) ? first.toUpperCase() : first;
}

export function deliveryActionMeta(action: string): { symbol: string; label: string; color: string } {
  if (action === 'created') return { symbol: '+', label: '新建', color: '#15803D' };
  if (action === 'updated') return { symbol: '~', label: '更新', color: '#B45309' };
  if (action === 'deleted') return { symbol: '-', label: '删除', color: '#B91C1C' };
  return { symbol: '·', label: action || '变更', color: '#6B665C' };
}