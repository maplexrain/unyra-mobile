import { useEffect, useSyncExternalStore } from 'react';
import { linkClient, type LinkClientState } from './client';

const subscribe = (onStoreChange: () => void) => linkClient.subscribe(onStoreChange);
const getSnapshot = (): LinkClientState => linkClient.getState();

export function useLinkClient(): LinkClientState {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    linkClient.start();
  }, []);

  return state;
}