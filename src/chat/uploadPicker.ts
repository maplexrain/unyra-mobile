/**
 * Mobile attachment pickers: album / camera / document picker → base64 payloads ready for the
 * desktop link send API. Native document reads go through expo-file-system's File API; web uses
 * the picker-provided base64 or a Blob read.
 */
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

export interface PendingUpload {
  id: string;
  name: string;
  mime: string;
  size: number;
  base64: string;
  previewUri?: string;
}

export const MAX_UPLOADS = 6;
export const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;
export const MAX_UPLOAD_TOTAL_BYTES = 10 * 1024 * 1024;

export interface PickOptions {
  remainingCount: number;
  remainingBytes: number;
}

export interface PickResult {
  items: PendingUpload[];
  error?: string;
}

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  heic: 'image/heic',
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  zip: 'application/zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function mimeFromName(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

function extFromMime(mime: string): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/gif') return 'gif';
  return 'jpg';
}

function base64Size(base64: string): number {
  const clean = base64.replace(/\s+/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const value = typeof reader.result === 'string' ? reader.result : '';
      const comma = value.indexOf(',');
      resolve(comma >= 0 ? value.slice(comma + 1) : value);
    };
    reader.readAsDataURL(blob);
  });
}

async function readBase64(uri: string, provided?: string | null): Promise<string> {
  if (provided) return provided;
  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    return await blobToBase64(await res.blob());
  }
  const { File } = await import('expo-file-system');
  const file = new File(uri);
  return await file.base64();
}

function makeId(): string {
  return `up-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const LIMIT_MESSAGE = '单个附件最多 6MB，合计最多 10MB，最多 6 个';
const READ_ERROR = '读取附件失败，请重新选择';

async function ingest(
  items: {
    uri: string;
    name: string;
    mime: string;
    declaredSize?: number;
    base64?: string | null;
    previewUri?: string;
  }[],
  opts: PickOptions,
): Promise<PickResult> {
  const out: PendingUpload[] = [];
  let leftCount = Math.max(0, opts.remainingCount);
  let leftBytes = Math.max(0, opts.remainingBytes);
  let skipped = false;
  for (const item of items) {
    if (leftCount <= 0) {
      skipped = true;
      break;
    }
    const declared = typeof item.declaredSize === 'number' && item.declaredSize > 0 ? item.declaredSize : 0;
    if (declared > leftBytes || declared > MAX_UPLOAD_BYTES) {
      skipped = true;
      continue;
    }
    let base64 = item.base64 ?? '';
    if (!base64) {
      try {
        base64 = await readBase64(item.uri);
      } catch {
        skipped = true;
        continue;
      }
    }
    if (!base64) {
      skipped = true;
      continue;
    }
    const size = declared || base64Size(base64);
    if (size > leftBytes || size > MAX_UPLOAD_BYTES) {
      skipped = true;
      continue;
    }
    out.push({
      id: makeId(),
      name: item.name,
      mime: item.mime,
      size,
      base64,
      ...(item.previewUri ? { previewUri: item.previewUri } : {}),
    });
    leftCount -= 1;
    leftBytes -= size;
  }
  if (!out.length) {
    return { items: [], error: skipped ? LIMIT_MESSAGE : READ_ERROR };
  }
  return { items: out, ...(skipped ? { error: `已跳过超出限制的附件（${LIMIT_MESSAGE}）` } : {}) };
}

export async function pickFromAlbum(opts: PickOptions): Promise<PickResult> {
  if (opts.remainingCount <= 0) return { items: [], error: `最多添加 ${MAX_UPLOADS} 个附件` };
  try {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: opts.remainingCount,
      quality: 0.75,
      base64: true,
    });
    if (res.canceled) return { items: [] };
    const assets = (res.assets ?? []).slice(0, opts.remainingCount).map((asset) => {
      const mime = asset.mimeType || mimeFromName(asset.fileName ?? asset.uri) || 'image/jpeg';
      const name = asset.fileName || `图片-${Date.now()}.${extFromMime(mime)}`;
      return {
        uri: asset.uri,
        name,
        mime,
        declaredSize: asset.fileSize,
        base64: asset.base64,
        previewUri: asset.uri,
      };
    });
    return await ingest(assets, opts);
  } catch {
    return { items: [], error: '打开相册失败，请重试' };
  }
}

export async function captureWithCamera(opts: PickOptions): Promise<PickResult> {
  if (opts.remainingCount <= 0) return { items: [], error: `最多添加 ${MAX_UPLOADS} 个附件` };
  try {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      return { items: [], error: '没有相机权限，请在系统设置中允许访问相机' };
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.75,
      base64: true,
    });
    if (res.canceled) return { items: [] };
    const asset = res.assets?.[0];
    if (!asset) return { items: [], error: READ_ERROR };
    const mime = asset.mimeType || 'image/jpeg';
    const name = asset.fileName || `拍摄-${Date.now()}.${extFromMime(mime)}`;
    return await ingest(
      [
        {
          uri: asset.uri,
          name,
          mime,
          declaredSize: asset.fileSize,
          base64: asset.base64,
          previewUri: asset.uri,
        },
      ],
      opts,
    );
  } catch {
    return { items: [], error: '打开相机失败，请重试' };
  }
}

export async function pickDocuments(opts: PickOptions): Promise<PickResult> {
  if (opts.remainingCount <= 0) return { items: [], error: `最多添加 ${MAX_UPLOADS} 个附件` };
  try {
    const res = await DocumentPicker.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true,
      base64: Platform.OS === 'web',
    });
    if (res.canceled) return { items: [] };
    const assets = (res.assets ?? []).slice(0, opts.remainingCount).map((asset) => {
      const mime = asset.mimeType || mimeFromName(asset.name);
      return {
        uri: asset.uri,
        name: asset.name || '文件',
        mime,
        declaredSize: asset.size,
        base64: asset.base64,
        previewUri: mime.startsWith('image/') ? asset.uri : undefined,
      };
    });
    return await ingest(assets, opts);
  } catch {
    return { items: [], error: '打开文件选择器失败，请重试' };
  }
}