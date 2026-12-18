import { useCallback, useEffect, useMemo, useState } from 'react';
import { linkClient, type LinkClientState } from '../link/client';
import {
  fetchProfiles,
  switchUser as switchUserRequest,
  updateProfile as updateProfileRequest,
  type ProfileUpdatePatch,
} from '../link/chatClient';
import type { LinkUserProfile } from '../link/chatProtocol';

const POLL_MS = 12000;

export interface ProfileController {
  profiles: LinkUserProfile[];
  activeUserId: string | null;
  activeProfile: LinkUserProfile | null;
  loaded: boolean;
  error: string | null;
  saving: boolean;
  switching: boolean;
  refresh: () => Promise<void>;
  saveActiveProfile: (patch: ProfileUpdatePatch) => Promise<{ ok: boolean; error?: string }>;
  switchAccount: (userId: string) => Promise<{ ok: boolean; error?: string }>;
}

interface ProfileData {
  key: string;
  profiles: LinkUserProfile[];
  activeUserId: string | null;
  loaded: boolean;
  error: string | null;
}

export function useProfile(linkState: LinkClientState): ProfileController {
  const session = linkState.session;
  const connected = Boolean(session && linkState.online);
  const key = session ? `${session.desktopId}|${session.token}` : '';
  const [data, setData] = useState<ProfileData>({ key: '', profiles: [], activeUserId: null, loaded: false, error: null });
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);

  const active = useMemo<ProfileData>(
    () => (data.key === key && key ? data : { key, profiles: [], activeUserId: null, loaded: false, error: null }),
    [data, key],
  );

  const refresh = useCallback(async () => {
    const current = linkClient.getState().session;
    if (!current || !linkClient.getState().online) return;
    const snapshotKey = `${current.desktopId}|${current.token}`;
    const res = await fetchProfiles();
    const still = linkClient.getState().session;
    if (!still || `${still.desktopId}|${still.token}` !== snapshotKey) return;
    if (!res.ok || !res.data) {
      setData((prev) => {
        const base = prev.key === snapshotKey ? prev : { key: snapshotKey, profiles: [], activeUserId: null, loaded: false, error: null };
        return { ...base, loaded: true, error: res.error ?? '读取用户资料失败' };
      });
      return;
    }
    setData({
      key: snapshotKey,
      profiles: Array.isArray(res.data.profiles) ? res.data.profiles : [],
      activeUserId: res.data.activeUserId ?? null,
      loaded: true,
      error: null,
    });
  }, []);

  useEffect(() => {
    if (!connected || !key) return;
    const kickoff = setTimeout(() => {
      void refresh();
    }, 0);
    const timer = setInterval(() => {
      void refresh();
    }, POLL_MS);
    return () => {
      clearTimeout(kickoff);
      clearInterval(timer);
    };
  }, [connected, key, refresh]);

  const saveActiveProfile = useCallback(
    async (patch: ProfileUpdatePatch): Promise<{ ok: boolean; error?: string }> => {
      const userId = active.activeUserId ?? active.profiles[0]?.id;
      if (!userId) return { ok: false, error: '未找到当前用户' };
      setSaving(true);
      try {
        const res = await updateProfileRequest(userId, patch);
        if (!res.ok || !res.data?.profile) return { ok: false, error: res.error ?? '保存失败' };
        const updated = res.data.profile;
        setData((prev) => {
          if (prev.key !== key) return prev;
          return {
            ...prev,
            profiles: prev.profiles.map((p) => (p.id === updated.id ? updated : p)),
            activeUserId: res.data?.activeUserId ?? prev.activeUserId,
            error: null,
          };
        });
        return { ok: true };
      } finally {
        setSaving(false);
      }
    },
    [active.activeUserId, active.profiles, key],
  );

  const switchAccount = useCallback(
    async (userId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!userId) return { ok: false, error: '缺少用户标识' };
      setSwitching(true);
      try {
        const res = await switchUserRequest(userId);
        if (!res.ok || !res.data) return { ok: false, error: res.error ?? '切换用户失败' };
        const nextActive = res.data.activeUserId ?? userId;
        setData((prev) => {
          if (prev.key !== key) return prev;
          return { ...prev, activeUserId: nextActive };
        });
        // The desktop remounts the study area for the new user; pick up the canonical list shortly after.
        await new Promise<void>((resolve) => setTimeout(resolve, 600));
        if (linkClient.getState().session) await refresh();
        return { ok: true };
      } finally {
        setSwitching(false);
      }
    },
    [key, refresh],
  );

  return {
    profiles: active.profiles,
    activeUserId: active.activeUserId,
    activeProfile: active.profiles.find((p) => p.id === active.activeUserId) ?? active.profiles[0] ?? null,
    loaded: active.loaded,
    error: active.error,
    saving,
    switching,
    refresh,
    saveActiveProfile,
    switchAccount,
  };
}