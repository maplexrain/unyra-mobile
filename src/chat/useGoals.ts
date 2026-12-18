import { useCallback, useEffect, useRef, useState } from 'react';
import { linkClient, type LinkClientState } from '../link/client';
import { fetchGoals, updateGoal as updateGoalRequest } from '../link/chatClient';
import type { LinkGoal } from '../link/chatProtocol';
import { loadSelectedGoal, saveSelectedGoal } from '../link/storage';

const POLL_MS = 5000;

interface GoalsData {
  key: string | null;
  goals: LinkGoal[];
  activeGoalId: string | null;
  selectedGoalId: string | null;
  loaded: boolean;
  error: string | null;
}

const EMPTY: GoalsData = {
  key: null,
  goals: [],
  activeGoalId: null,
  selectedGoalId: null,
  loaded: false,
  error: null,
};

function chooseSelected(
  goals: LinkGoal[],
  activeGoalId: string | null,
  ...candidates: (string | null | undefined)[]
): string | null {
  for (const candidate of candidates) {
    if (candidate && goals.some((g) => g.id === candidate)) return candidate;
  }
  if (activeGoalId && goals.some((g) => g.id === activeGoalId)) return activeGoalId;
  return goals[0]?.id ?? null;
}

/**
 * Mobile target (goal) manager state. The selected goal is a local sync scope: chat lists only
 * request that goal's conversations, while the desktop active goal stays untouched unless the
 * user explicitly manages goals here.
 */
export function useGoals(linkState: LinkClientState) {
  const [state, setState] = useState<{ data: GoalsData; busy: boolean }>({ data: EMPTY, busy: false });
  const session = linkState.session;
  const desktopId = session?.desktopId ?? null;
  const token = session?.token ?? null;
  const online = linkState.online;
  const connected = Boolean(session) && online;
  const savedRef = useRef<{ desktopId: string; loaded: boolean; goalId: string | null }>({
    desktopId: '',
    loaded: false,
    goalId: null,
  });
  const requestEpochRef = useRef(0);

  useEffect(() => {
    if (!desktopId) {
      savedRef.current = { desktopId: '', loaded: true, goalId: null };
      return;
    }
    let alive = true;
    const epoch = ++requestEpochRef.current;
    savedRef.current = { desktopId, loaded: false, goalId: null };
    void loadSelectedGoal(desktopId).then((goalId) => {
      if (!alive) return;
      savedRef.current = { desktopId, loaded: true, goalId };
      setState((prev) => {
        if (prev.data.key !== desktopId) return prev;
        const selected = chooseSelected(prev.data.goals, prev.data.activeGoalId, prev.data.selectedGoalId, goalId);
        if (selected === prev.data.selectedGoalId) return prev;
        if (selected) void saveSelectedGoal(desktopId, selected);
        return { ...prev, data: { ...prev.data, selectedGoalId: selected } };
      });
    });
    void epoch;
    return () => {
      alive = false;
    };
  }, [desktopId]);

  const applyGoals = useCallback(
    (
      key: string,
      goals: LinkGoal[],
      activeGoalId: string | null,
      error: string | null,
      resetOnKey: boolean,
      preferGoalId?: string,
    ) => {
      setState((prev) => {
        const base =
          resetOnKey || prev.data.key !== key
            ? { ...EMPTY, key, loaded: true }
            : prev.data;
        const saved = savedRef.current.desktopId === key && savedRef.current.loaded ? savedRef.current.goalId : null;
        const selected = chooseSelected(
          goals,
          activeGoalId,
          preferGoalId,
          prev.data.key === key ? prev.data.selectedGoalId : null,
          saved,
        );
        if (selected && selected !== prev.data.selectedGoalId) void saveSelectedGoal(key, selected);
        return {
          ...prev,
          data: {
            ...base,
            goals,
            activeGoalId,
            selectedGoalId: selected,
            loaded: true,
            error,
          },
        };
      });
    },
    [],
  );

  const refresh = useCallback(async () => {
    const current = linkClient.getState().session;
    if (!current || !linkClient.getState().online) return;
    const key = current.desktopId;
    const res = await fetchGoals();
    if (linkClient.getState().session?.desktopId !== key) return;
    if (!res.ok || !res.data) {
      setState((prev) => {
        if (prev.data.key !== key && prev.data.key !== null) return prev;
        return {
          ...prev,
          data: {
            ...(prev.data.key === key ? prev.data : { ...EMPTY, key }),
            loaded: true,
            error: res.error ?? '无法获取目标列表',
          },
        };
      });
      return;
    }
    const desktopIdNow = key;
    const goals = res.data.goals ?? [];
    const active = res.data.activeGoalId ?? null;
    applyGoals(desktopIdNow, goals, active, null, false);
  }, [applyGoals]);

  useEffect(() => {
    if (!connected || !desktopId) return;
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
  }, [connected, desktopId, token, refresh]);

  const selectGoal = useCallback(
    (goalId: string) => {
      if (!desktopId) return;
      setState((prev) => {
        if (!prev.data.goals.some((g) => g.id === goalId)) return prev;
        void saveSelectedGoal(desktopId, goalId);
        return { ...prev, data: { ...prev.data, selectedGoalId: goalId } };
      });
    },
    [desktopId],
  );

  const mutateGoal = useCallback(
    async (
      goalId: string,
      action: 'create' | 'rename' | 'delete',
      title?: string,
    ): Promise<{ ok: boolean; error?: string; goalId?: string }> => {
      if (!desktopId) return { ok: false, error: '尚未连接电脑' };
      setState((prev) => ({ ...prev, busy: true }));
      const res = await updateGoalRequest(goalId, action, title);
      setState((prev) => ({ ...prev, busy: false }));
      if (!res.ok || !res.data) return { ok: false, error: res.error ?? '操作失败' };
      const createdGoalId = res.data.createdGoalId;
      applyGoals(desktopId, res.data.goals ?? [], res.data.activeGoalId ?? null, null, false, createdGoalId);
      return { ok: true, ...(createdGoalId ? { goalId: createdGoalId } : {}) };
    },
    [desktopId, applyGoals],
  );

  const data = state.data;
  const selectedGoal = data.goals.find((g) => g.id === data.selectedGoalId) ?? null;

  return {
    goals: data.goals,
    activeGoalId: data.activeGoalId,
    selectedGoalId: data.selectedGoalId,
    selectedGoal,
    loaded: data.loaded,
    error: data.error,
    busy: state.busy,
    refresh,
    selectGoal,
    createGoal: (title: string) => mutateGoal('', 'create', title),
    renameGoal: (goalId: string, title: string) => mutateGoal(goalId, 'rename', title),
    deleteGoal: (goalId: string) => mutateGoal(goalId, 'delete'),
  };
}