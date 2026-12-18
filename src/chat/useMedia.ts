import { useEffect, useState } from 'react';
import { fetchMedia } from '../link/chatClient';

const cache = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

export async function loadMediaDataUrl(rel: string): Promise<string | null> {
  if (!rel) return null;
  const cached = cache.get(rel);
  if (cached) return cached;
  const existing = pending.get(rel);
  if (existing) return existing;
  const task = fetchMedia(rel)
    .then((res) => {
      const url = res.ok && res.data?.dataUrl ? res.data.dataUrl : null;
      if (url) cache.set(rel, url);
      return url;
    })
    .catch(() => null)
    .finally(() => {
      pending.delete(rel);
    });
  pending.set(rel, task);
  return task;
}

export function useMediaDataUrl(rel: string | undefined): { url: string | null; loading: boolean; failed: boolean } {
  const [result, setResult] = useState<{ rel: string; url: string | null; failed: boolean } | null>(null);

  useEffect(() => {
    if (!rel || cache.get(rel)) return;
    let alive = true;
    void loadMediaDataUrl(rel).then((url) => {
      if (!alive) return;
      setResult({ rel, url, failed: !url });
    });
    return () => {
      alive = false;
    };
  }, [rel]);

  if (!rel) return { url: null, loading: false, failed: true };
  const cached = cache.get(rel);
  if (cached) return { url: cached, loading: false, failed: false };
  if (result && result.rel === rel) {
    return { url: result.url, loading: false, failed: result.failed };
  }
  return { url: null, loading: true, failed: false };
}