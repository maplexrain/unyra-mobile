/**
 * Authenticated requests against the desktop LinkServer: chat lists/threads/send, media,
 * goals management and user profiles. All calls reuse the paired session (host / port / bearer
 * token) owned by linkClient and pass through an AbortController timeout so a sleeping PC never
 * blocks the UI.
 */
import { linkClient } from './client';
import { baseUrl } from './discovery';
import type {
  LinkAccountSwitchResponse,
  LinkChatListResponse,
  LinkChatSendResponse,
  LinkChatThreadResponse,
  LinkChatUpload,
  LinkGoalListResponse,
  LinkGoalUpdateResponse,
  LinkGlossListResponse,
  LinkMediaResponse,
  LinkProfileListResponse,
  LinkProfileUpdateResponse,
  LinkResourceContentResponse,
  LinkResourceListResponse,
  LinkUserProfile,
} from './chatProtocol';

export interface ChatResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  unauthorized?: boolean;
  offline?: boolean;
}

const ERROR_LABELS: Record<string, string> = {
  desktop_unavailable: '电脑端界面尚未就绪，请确认电脑端应用已打开',
  missing_chat_id: '缺少会话标识',
  empty_message: '消息内容不能为空',
  payload_too_large: '请求内容过大',
  message_too_long: '消息太长了（最多 4000 字）',
  not_found: '电脑端找不到这个会话',
  unauthorized: '登录令牌已失效，请重新配对',
  missing_rel: '缺少图片标识',
  invalid_goal_update: '目标管理参数无效',
  missing_goal_id: '缺少目标标识',
  missing_user_id: '缺少用户标识',
  invalid_ask_action: '确认表单操作无效',
  invalid_ask_answers: '确认表单答案格式无效',
  upload_too_large: '附件过大或数量过多',
  invalid_attachment: '附件数据无效，请重新选择',
  attachment_failed: '附件处理失败，请重试',
};

export function humanizeChatError(code: string): string {
  if (!code) return '请求失败';
  return ERROR_LABELS[code] || code;
}

async function chatRequest<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 6000,
): Promise<ChatResult<T>> {
  const session = linkClient.getState().session;
  if (!session) return { ok: false, error: '尚未连接电脑', offline: true };

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => {
    try {
      controller?.abort();
    } catch {}
  }, timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${baseUrl(session.host, session.port)}${path}`, {
      ...init,
      ...(controller ? { signal: controller.signal } : {}),
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${session.token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    return { ok: false, error: '无法连接电脑，请确认电脑端应用正在运行且在同一局域网', offline: true };
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401) {
    if (linkClient.getState().session?.token === session.token) {
      void linkClient.handleUnauthorized();
    }
    return { ok: false, error: '登录令牌已失效，请重新配对', unauthorized: true };
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    return { ok: false, error: `电脑端返回了异常响应（${res.status}）` };
  }
  const record = (body && typeof body === 'object' ? body : {}) as {
    ok?: boolean;
    error?: string;
  };
  if (!res.ok || record.ok !== true) {
    return {
      ok: false,
      error: humanizeChatError(typeof record.error === 'string' ? record.error : `请求失败（${res.status}）`),
    };
  }
  return { ok: true, data: body as T };
}

export async function fetchChatList(goalId?: string): Promise<ChatResult<LinkChatListResponse>> {
  const query = goalId ? `?goalId=${encodeURIComponent(goalId)}` : '';
  return chatRequest<LinkChatListResponse>(`/api/link/chats${query}`, { method: 'GET' }, 5000);
}

export interface FetchThreadOptions {
  sinceTs?: number;
  beforeId?: string;
  limit?: number;
}

export async function fetchChatThread(
  chatId: string,
  opts?: number | FetchThreadOptions,
): Promise<ChatResult<LinkChatThreadResponse>> {
  const options: FetchThreadOptions = typeof opts === 'number' ? { sinceTs: opts } : (opts ?? {});
  const queryParts: string[] = [];
  if (options.sinceTs && options.sinceTs > 0) queryParts.push(`since=${Math.floor(options.sinceTs)}`);
  if (options.beforeId) queryParts.push(`before=${encodeURIComponent(options.beforeId)}`);
  if (options.limit && options.limit > 0) queryParts.push(`limit=${Math.floor(options.limit)}`);
  const query = queryParts.length ? `&${queryParts.join('&')}` : '';
  return chatRequest<LinkChatThreadResponse>(
    `/api/link/chats/messages?id=${encodeURIComponent(chatId)}${query}`,
    { method: 'GET' },
    8000,
  );
}

export async function sendChatMessage(
  chatId: string,
  text: string,
  opts?: { roleId?: string; goalId?: string; uploads?: LinkChatUpload[] },
): Promise<ChatResult<LinkChatSendResponse>> {
  const uploads = opts?.uploads?.length ? opts.uploads : undefined;
  return chatRequest<LinkChatSendResponse>(
    '/api/link/chats/send',
    {
      method: 'POST',
      body: JSON.stringify({
        chatId,
        text,
        ...(opts?.roleId ? { roleId: opts.roleId } : {}),
        ...(opts?.goalId ? { goalId: opts.goalId } : {}),
        ...(uploads ? { uploads } : {}),
      }),
    },
    uploads ? 45000 : 8000,
  );
}

export interface ChatAskAnswerPayload {
  id: string;
  type: string;
  prompt: string;
  picked?: string[];
  pickedIds?: string[];
  other?: string;
  text?: string;
  value?: number;
  rangeValue?: [number, number];
  files?: { name: string; size: number; type: string }[];
}

export async function submitAskAnswer(
  askId: string,
  answers: ChatAskAnswerPayload[],
): Promise<ChatResult<{ ok: true }>> {
  return chatRequest<{ ok: true }>(
    '/api/link/chats/ask',
    { method: 'POST', body: JSON.stringify({ askId, action: 'submit', answers }) },
    8000,
  );
}

export async function cancelAskAnswer(askId: string): Promise<ChatResult<{ ok: true }>> {
  return chatRequest<{ ok: true }>(
    '/api/link/chats/ask',
    { method: 'POST', body: JSON.stringify({ askId, action: 'cancel' }) },
    6000,
  );
}

/** Fetch an image as a data URL (authenticated, lazily on first display). */
export async function fetchMedia(rel: string): Promise<ChatResult<LinkMediaResponse>> {
  return chatRequest<LinkMediaResponse>(
    `/api/link/media?rel=${encodeURIComponent(rel)}`,
    { method: 'GET' },
    15000,
  );
}

export async function fetchGoals(): Promise<ChatResult<LinkGoalListResponse>> {
  return chatRequest<LinkGoalListResponse>('/api/link/goals', { method: 'GET' }, 5000);
}

export async function updateGoal(
  goalId: string,
  action: 'create' | 'rename' | 'delete',
  title?: string,
): Promise<ChatResult<LinkGoalUpdateResponse>> {
  return chatRequest<LinkGoalUpdateResponse>(
    '/api/link/goals/update',
    {
      method: 'POST',
      body: JSON.stringify({
        goalId,
        action,
        ...(action === 'create' || action === 'rename' ? { title: title ?? '' } : {}),
      }),
    },
    8000,
  );
}

export async function fetchGlosses(goalId: string): Promise<ChatResult<LinkGlossListResponse>> {
  return chatRequest<LinkGlossListResponse>(
    `/api/link/glosses?goalId=${encodeURIComponent(goalId)}`,
    { method: 'GET' },
    8000,
  );
}

export async function fetchProfiles(): Promise<ChatResult<LinkProfileListResponse>> {
  return chatRequest<LinkProfileListResponse>('/api/link/profile', { method: 'GET' }, 6000);
}

/** Resource tree of the selected goal, ordered by the desktop topology. */
export async function fetchResources(goalId: string): Promise<ChatResult<LinkResourceListResponse>> {
  return chatRequest<LinkResourceListResponse>(
    `/api/link/resources?goalId=${encodeURIComponent(goalId)}`,
    { method: 'GET' },
    10000,
  );
}

/** Document body for one resource node, already converted to Markdown on the desktop side. */
export async function fetchResourceContent(
  goalId: string,
  nodeId: string,
): Promise<ChatResult<LinkResourceContentResponse>> {
  return chatRequest<LinkResourceContentResponse>(
    `/api/link/resources/content?goalId=${encodeURIComponent(goalId)}&nodeId=${encodeURIComponent(nodeId)}`,
    { method: 'GET' },
    20000,
  );
}

export type ProfileUpdatePatch = Partial<
  Pick<LinkUserProfile, 'nickname' | 'age' | 'gender' | 'language' | 'education' | 'major' | 'role' | 'experience' | 'skills'>
>;

export async function updateProfile(
  userId: string,
  patch: ProfileUpdatePatch,
): Promise<ChatResult<LinkProfileUpdateResponse>> {
  return chatRequest<LinkProfileUpdateResponse>(
    '/api/link/profile/update',
    { method: 'POST', body: JSON.stringify({ userId, patch }) },
    8000,
  );
}

export async function switchUser(userId: string): Promise<ChatResult<LinkAccountSwitchResponse>> {
  return chatRequest<LinkAccountSwitchResponse>(
    '/api/link/profile/switch',
    { method: 'POST', body: JSON.stringify({ userId }) },
    20000,
  );
}