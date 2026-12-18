/** Mobile-side mirror of the desktop LinkChat* protocol (see desktop shared/link.ts). */

export type LinkChatKind = 'group' | 'private';

export interface LinkChatSummary {
  /** `group:<goalId>` or `private:<conversationId>` */
  id: string;
  kind: LinkChatKind;
  title: string;
  goalId: string;
  goalTitle: string;
  roleId?: string;
  conversationId?: string;
  avatarId?: string;
  memberAvatarIds?: string[];
  memberCount?: number;
  preview: string;
  previewSender?: string;
  lastMessageAt: number;
  messageCount: number;
  running: boolean;
}

export interface LinkChatImage {
  id: string;
  rel: string;
  name: string;
  mime: string;
  bytes: number;
  width?: number;
  height?: number;
}

export interface LinkChatFile {
  name: string;
  bytes: number;
  chars?: number;
  binary?: boolean;
  truncated?: boolean;
}

export type LinkChatMessageKind = 'text' | 'setting' | 'ask' | 'delivery';

export type LinkChatAskQuestionType = 'single' | 'multiple' | 'short' | 'slider' | 'dual_slider' | 'upload';

export interface LinkChatAskOption {
  id: string;
  label: string;
}

export interface LinkChatAskQuestion {
  id: string;
  type: LinkChatAskQuestionType;
  prompt: string;
  options: LinkChatAskOption[];
  when?: { id: string; oneOf: string[] } | null;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  defaultValue?: number | [number, number];
  accept?: string;
  multipleFiles?: boolean;
  maxSizeMb?: number;
}

export interface LinkChatAskAnswer {
  id: string;
  type: LinkChatAskQuestionType;
  prompt: string;
  picked?: string[];
  pickedIds?: string[];
  other?: string;
  text?: string;
  value?: number;
  rangeValue?: [number, number];
  files?: { name: string; size: number; type: string }[];
}

export interface LinkChatAsk {
  id: string;
  title: string;
  questions: LinkChatAskQuestion[];
  status: 'pending' | 'answered' | 'cancelled' | 'expired';
  expiresAt?: number;
  openedAt?: number;
  settledAt?: number;
  answers?: LinkChatAskAnswer[];
}

export interface LinkChatMessage {
  id: string;
  sender: 'user' | 'agent' | 'system';
  senderId: string;
  senderName: string;
  roleId?: string;
  avatarId?: string;
  ts: number;
  kind: LinkChatMessageKind;
  text: string;
  detail?: string;
  title?: string;
  badge?: string;
  status?: 'pending' | 'applied' | 'failed' | 'answered' | 'cancelled' | 'expired';
  ask?: LinkChatAsk;
  images?: LinkChatImage[];
  files?: LinkChatFile[];
  suggestions?: string[];
  delivery?: {
    files: { path: string; action: string; note?: string }[];
    sources: { title: string; url: string }[];
  };
  extra?: { title: string; text: string; format?: 'text' | 'markdown' | 'json' };
  streaming?: boolean;
}

export interface LinkChatThread {
  chatId: string;
  kind: LinkChatKind;
  title: string;
  messages: LinkChatMessage[];
  running: boolean;
  streamingText?: string;
  updatedAt: number;
  hasMore?: boolean;
}

export interface LinkChatListResponse {
  ok: true;
  chats: LinkChatSummary[];
  desktopTime: number;
}

export interface LinkChatThreadResponse {
  ok: true;
  thread: LinkChatThread;
}

export interface LinkChatSendResponse {
  ok: true;
  chatId: string;
  ts: number;
}

export interface LinkGoal {
  id: string;
  title: string;
  question?: string;
  createdAt: number;
  updatedAt: number;
  nodeCount: number;
  active: boolean;
}

export interface LinkGoalListResponse {
  ok: true;
  goals: LinkGoal[];
  activeGoalId: string | null;
  desktopTime: number;
}

export interface LinkGoalUpdateResponse {
  ok: true;
  goals: LinkGoal[];
  activeGoalId: string | null;
  createdGoalId?: string;
}

export type LinkGlossKind = 'word' | 'sentence';
export type LinkGlossSource = 'ai' | 'manual';

export interface LinkGlossTurn {
  role: 'user' | 'assistant';
  content: string;
  at: number;
}

export interface LinkGloss {
  id: string;
  body: string;
  kind: LinkGlossKind;
  source: LinkGlossSource;
  createdAt?: number;
  thread: LinkGlossTurn[];
}

export interface LinkGlossEntry {
  id: string;
  term: string;
  annotationId: string;
  sourceNodeId?: string;
  sourceTitle?: string;
  createdAt: number;
  updatedAt: number;
  primaryGlossId?: string;
  glosses: LinkGloss[];
}

export interface LinkGlossListResponse {
  ok: true;
  goalId: string;
  entries: LinkGlossEntry[];
  desktopTime: number;
}

export interface LinkChatUpload {
  name: string;
  mime: string;
  size: number;
  base64: string;
}

export type LinkProfileGender = 'male' | 'female' | 'other' | 'undisclosed';

export interface LinkUserProfile {
  id: string;
  nickname: string;
  age: number | null;
  gender: LinkProfileGender;
  language: string;
  education: string;
  major: string;
  role: string;
  experience: string;
  skills: string;
  avatar?: string | null;
}

export interface LinkProfileListResponse {
  ok: true;
  activeUserId: string | null;
  profiles: LinkUserProfile[];
}

export interface LinkProfileUpdateResponse {
  ok: true;
  profile: LinkUserProfile;
  activeUserId: string | null;
}

export interface LinkAccountSwitchResponse {
  ok: true;
  activeUserId: string | null;
}

export interface LinkMediaResponse {
  ok: true;
  dataUrl: string;
}

export type LinkResourceFormat = 'markdown' | 'text' | 'tex' | 'docx' | 'html';

/**
 * One node of the selected goal's topology, flattened for mobile. `parentId` mirrors the desktop
 * topology edges so the mobile resource page can rebuild the same nesting without its own layout
 * logic.
 */
export interface LinkResourceNode {
  id: string;
  parentId: string | null;
  kind: string;
  title: string;
  ext?: string;
  format?: LinkResourceFormat;
  bytes?: number;
  updatedAt: number;
  childCount: number;
  subtitle?: string;
  url?: string;
}

export interface LinkResourceListResponse {
  ok: true;
  goalId: string;
  goalTitle: string;
  nodes: LinkResourceNode[];
  desktopTime: number;
}

export interface LinkResourceContentResponse {
  ok: true;
  nodeId: string;
  title: string;
  format: LinkResourceFormat;
  text: string;
  truncated?: boolean;
  desktopTime: number;
}