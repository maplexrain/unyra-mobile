import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { BackHandler, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { PairingModal } from './src/components/PairingModal';
import { BottomTabBar, type MainTab } from './src/components/chat/BottomTabBar';
import { ChatListScreen } from './src/components/chat/ChatListScreen';
import { ChatScreen } from './src/components/chat/ChatScreen';
import { DocumentScreen } from './src/components/chat/DocumentScreen';
import { GlossScreen } from './src/components/chat/GlossScreen';
import { GoalsScreen } from './src/components/chat/GoalsScreen';
import { KeepAlivePane } from './src/components/chat/KeepAlivePane';
import { MeScreen } from './src/components/chat/MeScreen';
import { ProfileEditScreen } from './src/components/chat/ProfileEditScreen';
import { QrScanScreen } from './src/components/chat/QrScanScreen';
import { ResourceScreen } from './src/components/chat/ResourceScreen';
import { ScreenTransition } from './src/components/chat/ScreenTransition';
import { SettingsScreen } from './src/components/chat/SettingsScreen';
import { WebScreen } from './src/components/chat/WebScreen';
import { useChats } from './src/chat/useChats';
import { useGoals } from './src/chat/useGoals';
import { useMessagePush } from './src/push/useMessagePush';
import { subscribeNotificationTaps } from './src/push/notifications';
import { useProfile } from './src/profile/useProfile';
import { linkClient } from './src/link/client';
import type { LinkChatSummary, LinkResourceNode } from './src/link/chatProtocol';
import { useLinkClient } from './src/link/useLinkClient';
import { colors } from './src/theme';

type SubScreen =
  | { kind: 'chat'; chat: LinkChatSummary }
  | { kind: 'goals' }
  | { kind: 'editProfile' }
  | { kind: 'qrScan' }
  | { kind: 'settings' }
  | { kind: 'document'; node: LinkResourceNode }
  | { kind: 'web'; url: string; title: string }
  | null;

const TAB_ORDER: Record<MainTab, number> = { chats: 0, gloss: 1, resource: 2, me: 3 };

export default function App() {
  const state = useLinkClient();
  const goals = useGoals(state);
  const profile = useProfile(state);
  const chatCtrl = useChats(state, goals.selectedGoalId);
  const { markRead } = chatCtrl;
  const push = useMessagePush({ chats: chatCtrl.chats, unreadByChat: chatCtrl.unreadByChat });

  const [tab, setTab] = useState<MainTab>('chats');
  const [tabDirection, setTabDirection] = useState<'forward' | 'back'>('forward');
  const [stack, setStack] = useState<SubScreen>(null);
  const [stackDirection, setStackDirection] = useState<'forward' | 'back'>('forward');
  const [stackNonce, setStackNonce] = useState(0);

  const activeChatId = stack?.kind === 'chat' ? stack.chat.id : null;
  const activeChat =
    stack?.kind === 'chat'
      ? chatCtrl.chats.find((c) => c.id === stack.chat.id) ?? stack.chat
      : null;

  const connected = Boolean(state.session && state.online);
  const sessionKey = state.session
    ? `${state.session.desktopId}:${state.session.host}:${state.session.port}`
    : '';
  const [connectedNotice, setConnectedNotice] = useState(false);
  const prevConnRef = useRef({ connected: false, key: '' });

  // Show the Home "已连接" banner once per false → true connection transition (never on plain
  // Home remounts / tab switches); auto-dismiss after 3s.
  useEffect(() => {
    const prev = prevConnRef.current;
    prevConnRef.current = { connected, key: sessionKey };
    if (!connected || !sessionKey) return;
    if (prev.connected && prev.key === sessionKey) return;
    const showTimer = setTimeout(() => setConnectedNotice(true), 0);
    const hideTimer = setTimeout(() => setConnectedNotice(false), 3000);
    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, [connected, sessionKey]);

  const openSub = useCallback((next: Exclude<SubScreen, null>) => {
    setStackDirection('forward');
    setStackNonce((n) => n + 1);
    setStack(next);
  }, []);

  const closeSub = useCallback(() => {
    setStackDirection('back');
    setTabDirection('back');
    setStack(null);
  }, []);

  // Switching the synchronized goal leaves any open private/group thread from the old goal.
  useEffect(() => {
    setStack((prev) => (prev && prev.kind === 'chat' ? null : prev));
  }, [goals.selectedGoalId]);

  useEffect(() => {
    if (stack?.kind !== 'chat') return;
    const summary = chatCtrl.chats.find((c) => c.id === stack.chat.id);
    if (summary) markRead(stack.chat.id, summary.messageCount);
  }, [stack, chatCtrl.chats, markRead]);

  useEffect(() => {
    if (!stack || stack.kind === 'chat') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeSub();
      return true;
    });
    return () => sub.remove();
  }, [stack, closeSub]);

  const openChat = useCallback(
    (chat: LinkChatSummary) => {
      markRead(chat.id, chat.messageCount);
      openSub({ kind: 'chat', chat });
    },
    [markRead, openSub],
  );

  const changeTab = useCallback(
    (next: MainTab) => {
      if (next === tab) return;
      setTabDirection(TAB_ORDER[next] >= TAB_ORDER[tab] ? 'forward' : 'back');
      setTab(next);
    },
    [tab],
  );

  const openSettings = useCallback(() => {
    openSub({ kind: 'settings' });
  }, [openSub]);

  // Tapping a chat notification jumps straight into that thread.
  const chatsRef = useRef(chatCtrl.chats);
  chatsRef.current = chatCtrl.chats;
  useEffect(
    () =>
      subscribeNotificationTaps((chatId) => {
        const chat = chatsRef.current.find((c) => c.id === chatId);
        if (chat) openChat(chat);
      }),
    [openChat],
  );

  const handleSeen = useCallback(
    (seenCount?: number) => {
      if (!activeChatId) return;
      markRead(activeChatId, seenCount);
    },
    [activeChatId, markRead],
  );

  const handleSelectGoal = useCallback(
    (goalId: string) => {
      goals.selectGoal(goalId);
      closeSub();
    },
    [goals, closeSub],
  );

  const handleSwitchAccount = useCallback(
    async (userId: string) => {
      const res = await profile.switchAccount(userId);
      if (res.ok) {
        setStack(null);
        setTab('me');
        void goals.refresh();
        void chatCtrl.refresh();
      }
      return res;
    },
    [profile, goals, chatCtrl],
  );

  const userAvatar = profile.activeProfile?.avatar ?? null;
  const darkStatusBar = stack?.kind === 'qrScan';

  const renderSub = () => {
    if (!stack) return null;
    if (stack.kind === 'settings') {
      return <SettingsScreen state={state} push={push} onBack={closeSub} />;
    }
    if (stack.kind === 'chat' && activeChat) {
      return (
        <ChatScreen
          chat={activeChat}
          linkState={state}
          userAvatar={userAvatar}
          onBack={closeSub}
          onSeen={handleSeen}
        />
      );
    }
    if (stack.kind === 'goals') {
      return (
        <GoalsScreen
          linkState={state}
          goals={goals.goals}
          activeGoalId={goals.activeGoalId}
          selectedGoalId={goals.selectedGoalId}
          loaded={goals.loaded}
          error={goals.error}
          busy={goals.busy}
          onBack={closeSub}
          onRefresh={() => void goals.refresh()}
          onSelect={handleSelectGoal}
          onCreate={goals.createGoal}
          onRename={goals.renameGoal}
          onDelete={goals.deleteGoal}
        />
      );
    }
    if (stack.kind === 'editProfile' && profile.activeProfile) {
      return (
        <ProfileEditScreen
          profile={profile.activeProfile}
          saving={profile.saving}
          onBack={closeSub}
          onSave={profile.saveActiveProfile}
        />
      );
    }
    if (stack.kind === 'qrScan') {
      return (
        <QrScanScreen
          onBack={closeSub}
          onConnected={() => {
            setStackDirection('back');
            setTabDirection('back');
            setStack(null);
            setTab('chats');
          }}
        />
      );
    }
    if (stack.kind === 'document' && goals.selectedGoalId) {
      return (
        <DocumentScreen
          goalId={goals.selectedGoalId}
          nodeId={stack.node.id}
          title={stack.node.title}
          onBack={closeSub}
        />
      );
    }
    if (stack.kind === 'web') {
      return <WebScreen url={stack.url} title={stack.title} onBack={closeSub} />;
    }
    return null;
  };

  return (
    <SafeAreaProvider>
      <StatusBar style={darkStatusBar ? 'light' : 'dark'} />
      <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
        <View style={styles.body}>
          <KeepAlivePane active={!stack && tab === 'chats'} direction={tabDirection}>
            <ChatListScreen
              linkState={state}
              chats={chatCtrl.chats}
              unreadByChat={chatCtrl.unreadByChat}
              totalUnread={chatCtrl.totalUnread}
              pinnedIds={chatCtrl.pinnedIds}
              selectedGoalTitle={goals.selectedGoal?.title ?? null}
              loading={
                chatCtrl.loading || (Boolean(state.session && state.online) && !goals.loaded)
              }
              refreshing={chatCtrl.refreshing}
              error={chatCtrl.error}
              showConnectedNotice={connected && connectedNotice}
              onRefresh={() => void chatCtrl.refresh()}
              onOpenChat={openChat}
              onOpenSettings={openSettings}
              onOpenGoals={() => openSub({ kind: 'goals' })}
              onOpenScanner={() => openSub({ kind: 'qrScan' })}
              onMarkUnread={(chatId) => chatCtrl.markUnread(chatId)}
              onTogglePin={(chatId) => chatCtrl.togglePin(chatId)}
            />
          </KeepAlivePane>
          <KeepAlivePane active={!stack && tab === 'gloss'} direction={tabDirection}>
            <GlossScreen
              linkState={state}
              goalId={goals.selectedGoalId}
              goalTitle={goals.selectedGoal?.title ?? null}
              active={!stack && tab === 'gloss'}
              onOpenGoals={() => openSub({ kind: 'goals' })}
              onOpenSettings={openSettings}
            />
          </KeepAlivePane>
          <KeepAlivePane active={!stack && tab === 'resource'} direction={tabDirection}>
            <ResourceScreen
              linkState={state}
              goalId={goals.selectedGoalId}
              goalTitle={goals.selectedGoal?.title ?? null}
              active={!stack && tab === 'resource'}
              onOpenGoals={() => openSub({ kind: 'goals' })}
              onOpenSettings={openSettings}
              onOpenDocument={(node) => openSub({ kind: 'document', node })}
              onOpenWeb={(node) =>
                openSub({ kind: 'web', url: node.url ?? '', title: node.title })
              }
            />
          </KeepAlivePane>
          <KeepAlivePane active={!stack && tab === 'me'} direction={tabDirection}>
            <MeScreen
              linkState={state}
              profiles={profile.profiles}
              activeUserId={profile.activeUserId}
              activeProfile={profile.activeProfile}
              loaded={profile.loaded}
              error={profile.error}
              switching={profile.switching}
              onRefresh={profile.refresh}
              onSwitchAccount={handleSwitchAccount}
              onEdit={() => openSub({ kind: 'editProfile' })}
              onOpenSettings={openSettings}
            />
          </KeepAlivePane>
          {stack ? (
            <ScreenTransition
              key={`sub:${stack.kind}:${stackNonce}`}
              direction={stackDirection}
            >
              {renderSub()}
            </ScreenTransition>
          ) : null}
        </View>

        {!stack ? (
          <SafeAreaView edges={['bottom']} style={styles.tabSafe}>
            <BottomTabBar active={tab} unreadTotal={chatCtrl.totalUnread} onChange={changeTab} />
          </SafeAreaView>
        ) : null}
      </SafeAreaView>

      <PairingModal
        request={state.pairingRequest}
        busy={state.pairingBusy}
        error={state.pairingError}
        onSubmit={(code) => linkClient.submitPairingCode(code)}
        onCancel={() => linkClient.cancelPairing()}
      />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.headerBg,
  },
  body: {
    flex: 1,
  },
  tabSafe: {
    backgroundColor: colors.headerBg,
  },
});