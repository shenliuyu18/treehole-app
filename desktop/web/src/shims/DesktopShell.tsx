import React, { useContext, useMemo, useState } from 'react';
import { Image, Pressable, Text, View } from './react-native';
import Ionicons from './Ionicons';
import {
  EMPTY_PARAMS,
  FocusedContext,
  InScreenTreeContext,
  RouteKeyContext,
  RouteOptionsContext,
  RouteParamsContext,
  RouterContext,
  screenRegistry,
  tabRegistry,
  type RouteOptionsApi,
} from './router-context';
import { useTheme } from '../m/src/store/prefs';
import { useSession } from '../m/src/store/session';
import { useCategories, useUnreadNotificationCount } from '../m/src/hooks/queries';
import { formatUnreadBadge } from '../m/src/utils/notifications';
import { myListTitle } from '../m/src/utils/myList';
import appIcon from '../m/assets/icon.png';

interface NavItem {
  key: string;
  label: string;
  icon: string;
  kind: 'tab' | 'route';
  badge?: string;
}

const TAB_META: Record<string, { label: string; icon: string }> = {
  index: { label: '时间线', icon: 'home-outline' },
  trend: { label: '热门', icon: 'flame-outline' },
  search: { label: '搜索', icon: 'search-outline' },
  notifications: { label: '通知', icon: 'notifications-outline' },
  profile: { label: '我的', icon: 'person-outline' },
};

function navIconColor(active: boolean, primary: string, secondary: string): string {
  return active ? primary : secondary;
}

export default function DesktopShell() {
  const router = useContext(RouterContext)!;
  const { colors } = useTheme();
  const guest = useSession((s) => s.guest);
  const token = useSession((s) => s.token);
  const exitGuest = useSession((s) => s.exitGuest);
  const unreadCount = useUnreadNotificationCount();
  const unreadBadge = formatUnreadBadge(unreadCount);
  const categories = useCategories();

  const [mountedTabs, setMountedTabs] = useState<Record<string, boolean>>(() => ({ [router.activeTab]: true }));
  const activeTab = router.activeTab;
  const activeEntryRouteNames = router.entries.map((e) => e.routeName).join('|');
  React.useEffect(() => {
    setMountedTabs((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
  }, [activeTab]);

  const entries = router.entries;
  const topEntry = entries[entries.length - 1];
  const threadEntry = useMemo(() => {
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].routeName === 'thread/[id]') return entries[i];
    }
    return undefined;
  }, [activeEntryRouteNames]); // eslint-disable-line react-hooks/exhaustive-deps

  const pageEntry = useMemo(() => {
    for (let i = entries.length - 1; i >= 0; i--) {
      const n = entries[i].routeName;
      if (n !== '(tabs)' && n !== 'thread/[id]' && n !== 'login') return entries[i];
    }
    return undefined;
  }, [activeEntryRouteNames]); // eslint-disable-line react-hooks/exhaustive-deps

  const isFeedPage = !!pageEntry && (pageEntry.routeName === 'category/[id]' || pageEntry.routeName === 'tag/[id]' || pageEntry.routeName === 'my/[type]');
  const isListDetail = !pageEntry || isFeedPage ? ['index', 'trend', 'search', 'notifications'].includes(activeTab) || isFeedPage : false;

  const sidebarMain: NavItem[] = useMemo(() => {
    const names = guest ? ['index', 'trend', 'search'] : ['index', 'trend', 'search', 'notifications', 'profile'];
    return names.map((name) => ({
      key: name,
      label: TAB_META[name].label,
      icon: TAB_META[name].icon,
      kind: 'tab',
      badge: name === 'notifications' ? unreadBadge : undefined,
    }));
  }, [guest, unreadBadge]);

  const utilityItems: NavItem[] = [
    { key: 'boards', label: '版块目录', icon: 'grid-outline', kind: 'route' },
    { key: 'settings', label: '偏好设置', icon: 'options-outline', kind: 'route' },
  ];

  const activeMainTab = pageEntry
    ? pageEntry.routeName === 'my/[type]' ? 'profile' : (pageEntry.routeName === 'category/[id]' || pageEntry.routeName === 'tag/[id]') ? 'index' : ''
    : activeTab;

  const renderNavItem = (item: NavItem, active: boolean) => (
    <Pressable
      key={`${item.kind}:${item.key}`}
      onPress={() => {
        if (item.kind === 'tab') router.switchTab(item.key);
        else router.push(`/${item.key}`);
      }}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9,
        borderRadius: 10, marginBottom: 3,
        backgroundColor: active ? colors.primarySoft : pressed ? colors.badgeBg : 'transparent',
      })}
    >
      <Ionicons name={item.icon} size={20} color={navIconColor(active, colors.primary, colors.textSecondary)} />
      <Text style={{ flex: 1, fontSize: 14, fontWeight: active ? '600' : '500', color: active ? colors.primary : colors.textSecondary }}>{item.label}</Text>
      {item.badge ? (
        <View style={{ minWidth: 20, height: 19, borderRadius: 10, paddingHorizontal: 6, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#ffffff' }}>{item.badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );

  // Title for full-page non-feed routes (static screen titles)
  const pageTitleMap: Record<string, string> = {
    boards: '版块目录',
    settings: '偏好设置',
    compose: '发布主题帖',
    identities: '身份列表',
    rsa: 'RSA 工具',
  };

  // Dynamic thread detail title reported by ThreadScreen's <Stack.Screen options={{ title }} />
  const [detailTitleMap, setDetailTitleMap] = useState<Record<string, string>>({});
  const detailOptionsCtx: RouteOptionsApi = useMemo(() => ({
    setOptions: (routeKey, opts) => {
      if (typeof opts.title === 'string') {
        setDetailTitleMap((prev) => (prev[routeKey] === opts.title ? prev : { ...prev, [routeKey]: opts.title as string }));
      }
    },
    getOverride: () => undefined,
  }), []);

  if (topEntry?.routeName === 'login' || (!token && !guest)) {
    const LoginComp = screenRegistry['login'];
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'row', justifyContent: 'center', backgroundColor: colors.bg, minHeight: 0 }}>
        <div style={{ width: '100%', maxWidth: 440, display: 'flex', flexDirection: 'column', minHeight: 0, backgroundColor: colors.bg }}>
          {LoginComp ? <LoginComp /> : null}
        </div>
      </div>
    );
  }

  const renderListPaneContent = () => {
    const body = (
      <div style={{ flex: 1, position: 'relative', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {(['index', 'trend', 'search', 'notifications', 'profile'] as const).map((name) => {
          if (!mountedTabs[name]) return null;
          const visible = !pageEntry && isListDetail && activeTab === name;
          const TabComp = tabRegistry[name];
          return (
            <div key={name} style={{ display: visible ? 'flex' : 'none', flexDirection: 'column', flex: 1, minHeight: 0, position: 'relative' }}>
              <FocusedContext.Provider value={visible}>
                <RouteParamsContext.Provider value={EMPTY_PARAMS}>
                  <RouteKeyContext.Provider value={`tab:${name}`}>{TabComp ? <TabComp /> : null}</RouteKeyContext.Provider>
                </RouteParamsContext.Provider>
              </FocusedContext.Provider>
            </div>
          );
        })}
        {pageEntry && isFeedPage ? (() => {
          const PageComp = screenRegistry[pageEntry.routeName];
          return (
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, display: 'flex', flexDirection: 'column' }}>
              <FocusedContext.Provider value={true}>
                <RouteParamsContext.Provider value={pageEntry.params}>
                  <RouteKeyContext.Provider value={pageEntry.key}>
                    <InScreenTreeContext.Provider value={true}>{PageComp ? <PageComp key={pageEntry.key} /> : null}</InScreenTreeContext.Provider>
                  </RouteKeyContext.Provider>
                </RouteParamsContext.Provider>
              </FocusedContext.Provider>
            </div>
          );
        })() : null}
      </div>
    );

    let listTitle = TAB_META[activeTab]?.label ?? '';
    if (pageEntry && isFeedPage) {
      if (pageEntry.routeName === 'my/[type]') listTitle = myListTitle(pageEntry.params.type);
      else if (pageEntry.routeName === 'category/[id]') {
        const cat = (categories.data ?? []).find((c) => c.model?.id === pageEntry.params.id);
        listTitle = cat?.name || '版块';
      } else listTitle = '标签';
    }

    return (
      <div style={{ width: 360, flexShrink: 0, borderRight: `1px solid ${colors.separator}`, display: 'flex', flexDirection: 'column', minHeight: 0, backgroundColor: colors.bg }}>
        <div style={{ minHeight: 54, paddingLeft: 16, paddingRight: 12, boxSizing: 'border-box', display: 'flex', flexDirection: 'row', alignItems: 'center', borderBottom: `1px solid ${colors.separator}`, flexShrink: 0 }}>
          {pageEntry && isFeedPage ? (
            <Pressable onPress={() => router.back()} style={({ pressed }) => ({ padding: 4, marginRight: 6, opacity: pressed ? 0.6 : 1 })}>
              <Ionicons name="chevron-back" size={21} color={colors.primary} />
            </Pressable>
          ) : null}
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text, flex: 1 }} numberOfLines={1}>{listTitle}</Text>
        </div>
        {body}
      </div>
    );
  };

  const renderDetailPane = () => {
    if (!threadEntry) {
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: colors.bg, minHeight: 0 }}>
          <Ionicons name="chatbubbles-outline" size={46} color={colors.textMuted} />
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.textSecondary }}>从左侧选择帖子查看详情</Text>
          <Text style={{ fontSize: 12, color: colors.textMuted }}>支持楼层跳转、回复、点赞收藏与 Markdown 阅读</Text>
        </div>
      );
    }
    const DetailComp = screenRegistry['thread/[id]'];
    const detailKey = threadEntry.key;
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, backgroundColor: colors.bg }}>
        <div style={{ minHeight: 54, paddingLeft: 18, paddingRight: 10, boxSizing: 'border-box', display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8, borderBottom: `1px solid ${colors.separator}`, flexShrink: 0 }}>
          <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.text }} numberOfLines={1}>
            {detailTitleMap[detailKey] || '帖子'}
          </Text>
          <Pressable onPress={() => router.closeThreads()} hitSlop={8} style={({ pressed }) => ({ padding: 6, opacity: pressed ? 0.6 : 1 })}>
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative' }}>
          <RouteOptionsContext.Provider value={detailOptionsCtx}>
            <FocusedContext.Provider value={true}>
              <RouteParamsContext.Provider value={threadEntry.params}>
                <RouteKeyContext.Provider value={detailKey}>
                  <InScreenTreeContext.Provider value={true}>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                      {DetailComp ? <DetailComp key={detailKey} /> : null}
                    </div>
                  </InScreenTreeContext.Provider>
                </RouteKeyContext.Provider>
              </RouteParamsContext.Provider>
            </FocusedContext.Provider>
          </RouteOptionsContext.Provider>
        </div>
      </div>
    );
  };

  const renderMainFullPage = (title: string, params: Record<string, string>, compKey: string, Component: React.ComponentType<unknown> | undefined, maxWidth: number, showBack = true) => (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, backgroundColor: colors.bg }}>
      <div style={{ minHeight: 56, paddingLeft: 20, paddingRight: 20, boxSizing: 'border-box', display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, borderBottom: `1px solid ${colors.separator}`, flexShrink: 0 }}>
        {showBack ? (
          <Pressable onPress={() => router.back()} hitSlop={8} style={({ pressed }) => ({ padding: 6, marginLeft: -6, opacity: pressed ? 0.6 : 1 })}>
            <Ionicons name="chevron-back" size={24} color={colors.primary} />
          </Pressable>
        ) : null}
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>{title}</Text>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'row', justifyContent: 'center', minHeight: 0 }}>
        <div style={{ width: '100%', maxWidth, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative' }}>
          <FocusedContext.Provider value={true}>
            <RouteParamsContext.Provider value={params}>
              <RouteKeyContext.Provider value={compKey}>
                <InScreenTreeContext.Provider value={true}>
                  {Component ? <Component key={compKey} /> : null}
                </InScreenTreeContext.Provider>
              </RouteKeyContext.Provider>
            </RouteParamsContext.Provider>
          </FocusedContext.Provider>
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'row', minWidth: 0, minHeight: 0, backgroundColor: colors.bg }}>
      {/* Sidebar */}
      <div style={{ width: 216, flexShrink: 0, backgroundColor: colors.headerBg, borderRight: `1px solid ${colors.separator}`, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10, padding: '18px 16px 14px' }}>
          <Image source={appIcon} style={{ width: 38, height: 38, borderRadius: 9 }} />
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>亦可赛艇</Text>
            <Text style={{ fontSize: 11, color: colors.textMuted }}>交大树洞 · 桌面端</Text>
          </View>
        </div>
        <div style={{ paddingLeft: 8, paddingRight: 8, paddingTop: 4 }}>
          {sidebarMain.map((item) => renderNavItem(item, activeMainTab === item.key && (!pageEntry || isFeedPage)))}
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ paddingLeft: 8, paddingRight: 8, paddingBottom: 12, borderTop: `1px solid ${colors.separator}`, paddingTop: 10 }}>
          {utilityItems.map((item) => renderNavItem(item, pageEntry?.routeName === item.key))}
          {guest ? (
            <Pressable
              onPress={() => { exitGuest(); router.replace('/login'); }}
              style={({ pressed }) => ({ marginTop: 8, borderRadius: 10, paddingVertical: 10, alignItems: 'center', backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 })}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: '#ffffff' }}>登录完整账号</Text>
            </Pressable>
          ) : null}
        </div>
      </div>

      {/* Right side: banner + content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, position: 'relative' }}>
        {pageEntry && !isFeedPage ? (
          renderMainFullPage(pageTitleMap[pageEntry.routeName] ?? '页面', pageEntry.params, pageEntry.key, screenRegistry[pageEntry.routeName], pageEntry.routeName === 'boards' ? 960 : 760)
        ) : activeTab === 'profile' && !pageEntry ? (
          renderMainFullPage('我的', EMPTY_PARAMS, `tab-profile:${activeTab}`, tabRegistry['profile'], 720, false)
        ) : isListDetail ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'row', minHeight: 0, minWidth: 0 }}>
            {renderListPaneContent()}
            {renderDetailPane()}
          </div>
        ) : (
          renderMainFullPage(TAB_META[activeTab]?.label || '亦可赛艇', EMPTY_PARAMS, `fallback:${activeTab}`, tabRegistry[activeTab], 960)
        )}
      </div>
    </div>
  );
}
