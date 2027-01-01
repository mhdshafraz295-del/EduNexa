import React, { useEffect, useState, useCallback, useRef, lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import ConnectSplashScreen from '../../components/connect/ConnectSplashScreen';
import ConnectOnboarding from '../../components/connect/ConnectOnboarding';
import ConnectBottomNav from '../../components/connect/ConnectBottomNav';
import ConnectHomeTab from '../../components/connect/ConnectHomeTab';
import ConnectSearchTab from '../../components/connect/ConnectSearchTab';
import ConnectChatTab from '../../components/connect/ConnectChatTab';
import ConnectBookingsTab from '../../components/connect/ConnectBookingsTab';
import ConnectProfileTab from '../../components/connect/ConnectProfileTab';
import {
  ConnectDesktopLeftSidebar,
  ConnectDesktopRightSidebar,
} from '../../components/connect/ConnectDesktopSidebars';
import {
  connectRequest,
  getConnectToken,
  setConnectToken,
} from '../../components/connect/connectApi';
import {
  isConnectPushSupported,
  getConnectNotificationPermission,
  subscribeConnectPush,
  playNotificationChime,
} from '../../components/connect/connectPush';
import { Download, Bell, X, Volume2 } from 'lucide-react';

// Code-split heavy modals so /connect initial bundle loads fast
const ConnectAuthView = lazy(() => import('../../components/connect/ConnectAuthView'));
const ConnectTeacherProfileModal = lazy(() =>
  import('../../components/connect/ConnectTeacherProfileModal')
);
const ConnectBookingModal = lazy(() => import('../../components/connect/ConnectBookingModal'));
const ConnectNotesVaultModal = lazy(() =>
  import('../../components/connect/ConnectNotesVaultModal')
);
const ConnectCircleChatModal = lazy(() =>
  import('../../components/connect/ConnectCircleChatModal')
);

const SPLASH_SESSION_KEY = 'connect_splash_shown';
const ONBOARDED_STORAGE_KEY = 'connect_onboarded';

function readConnectCache(key, fallback = []) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeConnectCache(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Isolated root shell for EduNexa Connect (/connect).
 * - Mounted completely outside SaaS AuthProvider, PwaProvider, and SubscriptionProvider.
 * - Wired to isolated /api/connect/* endpoints with zero fake/mock data.
 */
export default function ConnectApp() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDistrict = (searchParams.get('district') || '').trim();
  const initialTeacherId = (searchParams.get('teacher') || '').trim();
  const initialTabParam = (searchParams.get('tab') || '').trim().toLowerCase();
  const validInitialTab = ['home', 'search', 'chat', 'bookings', 'profile'].includes(initialTabParam)
    ? initialTabParam
    : '';

  const [selectedDistrict, setSelectedDistrict] = useState(initialDistrict);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMedium, setSelectedMedium] = useState('All');
  const [activeTab, setActiveTab] = useState(validInitialTab || (initialDistrict ? 'search' : 'home'));

  // Instant open on /connect (splash only shown when explicitly replayed from Profile)
  const [showSplash, setShowSplash] = useState(false);
  const [splashRunId, setSplashRunId] = useState(0);

  const [showOnboarding, setShowOnboarding] = useState(() => {
    if (initialDistrict || initialTeacherId) return false;
    try {
      return localStorage.getItem(ONBOARDED_STORAGE_KEY) !== '1';
    } catch {
      return false;
    }
  });

  // Auth & Modal state
  const [currentUser, setCurrentUser] = useState(null);
  const [authModalMode, setAuthModalMode] = useState(null); // null | 'login' | 'register-student' | 'apply-teacher'
  const [selectedTeacherProfile, setSelectedTeacherProfile] = useState(null);
  const [loadingTeacherProfile, setLoadingTeacherProfile] = useState(false);
  const [bookingModalTeacher, setBookingModalTeacher] = useState(null);
  const [bookingInitialSlot, setBookingInitialSlot] = useState(null);
  const [notesVaultOpen, setNotesVaultOpen] = useState(false);
  const [sidebarChatCircle, setSidebarChatCircle] = useState(null);

  // Notifications & Heads-Up Sound Banner state
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pushPerm, setPushPerm] = useState(() => getConnectNotificationPermission());
  const [pushBannerDismissed, setPushBannerDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('connect_push_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [enablingPush, setEnablingPush] = useState(false);
  const [headsUpToast, setHeadsUpToast] = useState(null); // { title, body, linkTab }
  const headsUpTimerRef = useRef(null);
  const prevLatestNotifIdRef = useRef(null);

  const showHeadsUpBanner = useCallback((item) => {
    if (!item?.title) return;
    playNotificationChime();
    if (headsUpTimerRef.current) clearTimeout(headsUpTimerRef.current);
    setHeadsUpToast({
      title: item.title,
      body: item.body || '',
      linkTab: item.linkTab || 'home',
    });
    headsUpTimerRef.current = setTimeout(() => {
      setHeadsUpToast(null);
      headsUpTimerRef.current = null;
    }, 4500);
  }, []);

  const handleEnableSoundNotifications = async () => {
    if (enablingPush) return;
    setEnablingPush(true);
    try {
      await subscribeConnectPush();
      setPushPerm(getConnectNotificationPermission());
      playNotificationChime();
      showToast('Sound notifications enabled');
    } catch (err) {
      setPushPerm(getConnectNotificationPermission());
      showToast(err?.message || 'Could not enable notifications', 'error');
    } finally {
      setEnablingPush(false);
    }
  };

  // Live API Data (hydrated from session cache for instant tab rendering)
  const [feedFilter, setFeedFilter] = useState('all'); // 'all' | 'following'
  const [feedSubject, setFeedSubject] = useState('All');
  const [posts, setPosts] = useState(() => readConnectCache('connect_cache_posts', []));
  const [loadingPosts, setLoadingPosts] = useState(false);

  const [circles, setCircles] = useState(() => readConnectCache('connect_cache_circles', []));
  const [loadingCircles, setLoadingCircles] = useState(false);

  const [teachers, setTeachers] = useState(() => readConnectCache('connect_cache_teachers', []));
  const [loadingTeachers, setLoadingTeachers] = useState(false);

  const [bookings, setBookings] = useState([]);
  const [loadingBookings, setLoadingBookings] = useState(false);

  const [threads, setThreads] = useState(() => readConnectCache('connect_cache_threads', []));
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [activePeer, setActivePeer] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // In-flight guards to prevent overlapping background polls
  const threadsInFlightRef = useRef(false);
  const notifsInFlightRef = useRef(false);
  const activeMsgInFlightRef = useRef(false);
  const activePeerIdRef = useRef(null);
  const postSendTimersRef = useRef([]);
  activePeerIdRef.current = activeTab === 'chat' ? activePeer?.id || null : null;
  const postsLenRef = useRef(posts.length);
  const circlesLenRef = useRef(circles.length);
  const teachersLenRef = useRef(teachers.length);
  const threadsLenRef = useRef(threads.length);
  postsLenRef.current = posts.length;
  circlesLenRef.current = circles.length;
  teachersLenRef.current = teachers.length;
  threadsLenRef.current = threads.length;

  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);

  // Bottom floating monochrome toast
  const [toast, setToast] = useState(null); // { message, type: 'success' | 'error' }
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'success') => {
    if (!message) return;
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (headsUpTimerRef.current) clearTimeout(headsUpTimerRef.current);
    };
  }, []);

  // Listen for foreground push messages from sw.js to play chime + show top heads-up toast
  useEffect(() => {
    if (!isConnectPushSupported()) return;
    const onSwMessage = (event) => {
      if (event?.data?.type === 'EDUNEXA_PUSH_RECEIVED' && event.data.payload) {
        const p = event.data.payload;
        let linkTab = 'home';
        if (typeof p.url === 'string' && p.url.includes('tab=')) {
          const m = p.url.match(/tab=([a-z]+)/i);
          if (m?.[1]) linkTab = m[1].toLowerCase();
        }
        showHeadsUpBanner({ title: p.title, body: p.body, linkTab });
        fetchNotifications();
      }
    };
    navigator.serviceWorker?.addEventListener?.('message', onSwMessage);
    return () => navigator.serviceWorker?.removeEventListener?.('message', onSwMessage);
  }, [showHeadsUpBanner]);

  // Sync deep-link ?district=, ?tab=, and ?teacher=
  useEffect(() => {
    const paramDistrict = (searchParams.get('district') || '').trim();
    const paramTab = (searchParams.get('tab') || '').trim().toLowerCase();
    if (['home', 'search', 'chat', 'bookings', 'profile'].includes(paramTab)) {
      setActiveTab(paramTab);
      setShowOnboarding(false);
    }
    if (paramDistrict) {
      setSelectedDistrict(paramDistrict);
      if (!paramTab) setActiveTab('search');
      setShowOnboarding(false);
    }
  }, [searchParams]);

  useEffect(() => {
    const paramTeacher = (searchParams.get('teacher') || '').trim();
    if (!paramTeacher) return;
    const tid = parseInt(paramTeacher, 10);
    if (isNaN(tid)) return;
    setShowOnboarding(false);
    setLoadingTeacherProfile(true);
    connectRequest(`/teachers/${tid}`)
      .then((res) => {
        if (res.success && res.data) {
          setSelectedTeacherProfile(res.data);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingTeacherProfile(false));
  }, [searchParams]);

  // Fetch notifications when logged in (non-overlapping, pauses when tab hidden)
  const fetchNotifications = useCallback(async () => {
    if (!currentUser) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    if (notifsInFlightRef.current) return;
    notifsInFlightRef.current = true;
    try {
      const res = await connectRequest('/notifications');
      if (res.success && res.data) {
        const list = res.data.notifications || [];
        const newestUnread = list.find((n) => !n.isRead);
        if (
          prevLatestNotifIdRef.current !== null &&
          newestUnread &&
          newestUnread.id !== prevLatestNotifIdRef.current
        ) {
          showHeadsUpBanner({
            title: newestUnread.title,
            body: newestUnread.body,
            linkTab: newestUnread.linkTab || 'home',
          });
        }
        prevLatestNotifIdRef.current = newestUnread?.id || (list[0]?.id ?? 0);
        setNotifications(list);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch {
      // silent
    } finally {
      notifsInFlightRef.current = false;
    }
  }, [currentUser?.id]);

  useEffect(() => {
    fetchNotifications();
    if (!currentUser) return;
    const timer = setInterval(() => {
      if (!document.hidden) fetchNotifications();
    }, 30000);
    const onVisible = () => {
      if (!document.hidden) fetchNotifications();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchNotifications, currentUser?.id]);

  const handleMarkAllNotifsRead = async () => {
    try {
      await connectRequest('/notifications/read-all', { method: 'PUT' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  // Swap manifest, theme-color, apple-touch-icon, and title ONLY while on /connect
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'EduNexa Connect';

    let manifestLink = document.querySelector('link[rel="manifest"]');
    const createdManifest = !manifestLink;
    const prevManifestHref = manifestLink?.getAttribute('href') || null;
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.setAttribute('rel', 'manifest');
      document.head.appendChild(manifestLink);
    }
    manifestLink.setAttribute('href', '/manifest-connect.json');

    let themeMeta = document.querySelector('meta[name="theme-color"]');
    const createdTheme = !themeMeta;
    const prevThemeColor = themeMeta?.getAttribute('content') || null;
    if (!themeMeta) {
      themeMeta = document.createElement('meta');
      themeMeta.setAttribute('name', 'theme-color');
      document.head.appendChild(themeMeta);
    }
    themeMeta.setAttribute('content', '#F5B700');

    let appleIcon = document.querySelector('link[rel="apple-touch-icon"]');
    const createdAppleIcon = !appleIcon;
    const prevAppleIconHref = appleIcon?.getAttribute('href') || null;
    if (!appleIcon) {
      appleIcon = document.createElement('link');
      appleIcon.setAttribute('rel', 'apple-touch-icon');
      document.head.appendChild(appleIcon);
    }
    appleIcon.setAttribute('href', '/icons/connect-icon-192.png');

    return () => {
      document.title = prevTitle;
      if (createdManifest) manifestLink?.remove();
      else if (prevManifestHref) manifestLink?.setAttribute('href', prevManifestHref);
      if (createdTheme) themeMeta?.remove();
      else if (prevThemeColor) themeMeta?.setAttribute('content', prevThemeColor);
      if (createdAppleIcon) appleIcon?.remove();
      else if (prevAppleIconHref) appleIcon?.setAttribute('href', prevAppleIconHref);
    };
  }, []);

  // Isolated PWA install prompt
  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true;
    if (standalone) setIsInstalled(true);

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Hydrate Connect session on mount
  const fetchMe = useCallback(async () => {
    if (!getConnectToken()) {
      setCurrentUser(null);
      return;
    }
    try {
      const res = await connectRequest('/auth/me');
      if (res.success) setCurrentUser(res.user);
    } catch {
      setConnectToken('');
      setCurrentUser(null);
    }
  }, []);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  // Fetch Posts (Home — silent refresh if cache already populated)
  const fetchPosts = useCallback(async () => {
    const showSpinner = postsLenRef.current === 0;
    try {
      if (showSpinner) setLoadingPosts(true);
      const params = new URLSearchParams({ filter: feedFilter });
      if (feedSubject && feedSubject !== 'All') params.set('subject', feedSubject);
      const res = await connectRequest(`/posts?${params.toString()}`);
      if (res.success) {
        const list = res.data || [];
        setPosts(list);
        if (feedFilter === 'all' && (!feedSubject || feedSubject === 'All')) {
          writeConnectCache('connect_cache_posts', list.slice(0, 20));
        }
      }
    } catch {
      if (showSpinner) setPosts([]);
    } finally {
      if (showSpinner) setLoadingPosts(false);
    }
  }, [feedFilter, feedSubject, currentUser?.id]);

  // Fetch Study Circles (Home — silent refresh if cache already populated)
  const fetchCircles = useCallback(async () => {
    const showSpinner = circlesLenRef.current === 0;
    try {
      if (showSpinner) setLoadingCircles(true);
      const res = await connectRequest('/circles');
      if (res.success) {
        const list = res.data || [];
        setCircles(list);
        writeConnectCache('connect_cache_circles', list.slice(0, 20));
      }
    } catch {
      if (showSpinner) setCircles([]);
    } finally {
      if (showSpinner) setLoadingCircles(false);
    }
  }, [currentUser?.id]);

  // Fetch Approved Teachers (Search — silent refresh if cache already populated)
  const fetchTeachers = useCallback(async () => {
    const isUnfiltered = !selectedDistrict && (!selectedMedium || selectedMedium === 'All') && !searchQuery.trim();
    const showSpinner = teachersLenRef.current === 0;
    try {
      if (showSpinner) setLoadingTeachers(true);
      const params = new URLSearchParams();
      if (selectedDistrict) params.set('district', selectedDistrict);
      if (selectedMedium && selectedMedium !== 'All') params.set('medium', selectedMedium);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const qs = params.toString();
      const res = await connectRequest(`/teachers${qs ? `?${qs}` : ''}`);
      if (res.success) {
        const list = res.data || [];
        setTeachers(list);
        if (isUnfiltered) {
          writeConnectCache('connect_cache_teachers', list.slice(0, 25));
        }
      }
    } catch {
      if (showSpinner) setTeachers([]);
    } finally {
      if (showSpinner) setLoadingTeachers(false);
    }
  }, [selectedDistrict, selectedMedium, searchQuery, currentUser?.id]);

  // Fetch Bookings
  const fetchBookings = useCallback(async () => {
    if (!currentUser) {
      setBookings([]);
      return;
    }
    try {
      setLoadingBookings(true);
      const res = await connectRequest('/bookings');
      if (res.success) setBookings(res.data || []);
    } catch {
      setBookings([]);
    } finally {
      setLoadingBookings(false);
    }
  }, [currentUser]);

  // Silent, non-overlapping sync for the currently open chat thread (marks read on backend + clears unread badge)
  const syncActiveThreadMessages = useCallback(async (peerId) => {
    if (!peerId || !getConnectToken()) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (activeMsgInFlightRef.current) return;
    activeMsgInFlightRef.current = true;
    try {
      const res = await connectRequest(`/messages/${peerId}`);
      if (!res?.success || activePeerIdRef.current !== peerId) return;
      const incoming = Array.isArray(res.data?.messages) ? res.data.messages : [];
      setMessages((prev) => {
        const pending = prev.filter((m) => m?.isPending);
        const serverIds = new Set(incoming.map((m) => m.id));
        const prevReal = prev.filter((m) => !m?.isPending);
        const sameLength = prevReal.length === incoming.length;
        const sameLast =
          sameLength &&
          (prevReal.length === 0 ||
            prevReal[prevReal.length - 1]?.id === incoming[incoming.length - 1]?.id);
        if (sameLast && pending.length === 0) return prev;
        const merged = [...incoming, ...pending.filter((p) => !serverIds.has(p.id))];
        return merged;
      });
      // Immediately clear unread badge for the open conversation
      setThreads((prev) =>
        prev.map((t) =>
          t.peer?.id === peerId
            ? {
                ...t,
                unreadCount: 0,
                lastMessage: incoming.length ? incoming[incoming.length - 1] : t.lastMessage,
              }
            : t
        )
      );
    } catch {
      // non-blocking silent poll
    } finally {
      activeMsgInFlightRef.current = false;
    }
  }, []);

  // Poll the currently open chat thread every 2.5s while visible so incoming & Auto-Pilot replies appear instantly
  useEffect(() => {
    if (!currentUser || activeTab !== 'chat' || !activePeer?.id) return;
    const peerId = activePeer.id;
    const timer = setInterval(() => {
      if (!document.hidden) syncActiveThreadMessages(peerId);
    }, 2500);
    const onVisible = () => {
      if (!document.hidden) syncActiveThreadMessages(peerId);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      postSendTimersRef.current.forEach((id) => clearTimeout(id));
      postSendTimersRef.current = [];
    };
  }, [currentUser?.id, activeTab, activePeer?.id, syncActiveThreadMessages]);

  // Fetch Message Threads (non-overlapping, silent refresh if cache populated)
  const fetchThreads = useCallback(
    async (silent = false) => {
      if (!currentUser) {
        setThreads([]);
        return;
      }
      if (silent && typeof document !== 'undefined' && document.hidden) return;
      if (threadsInFlightRef.current) return;
      threadsInFlightRef.current = true;
      const showSpinner = !silent && threadsLenRef.current === 0;
      try {
        if (showSpinner) setLoadingThreads(true);
        const res = await connectRequest('/messages/threads');
        if (res.success) {
          const openPeerId = activePeerIdRef.current;
          const rawList = res.data || [];
          let openPeerHadUnread = false;
          const list = rawList.map((t) => {
            if (openPeerId && t.peer?.id === openPeerId) {
              if (t.unreadCount > 0) openPeerHadUnread = true;
              return { ...t, unreadCount: 0 };
            }
            return t;
          });
          setThreads(list);
          writeConnectCache('connect_cache_threads', list.slice(0, 20));
          if (openPeerHadUnread && openPeerId) {
            syncActiveThreadMessages(openPeerId);
          }
        }
      } catch {
        if (showSpinner) setThreads([]);
      } finally {
        threadsInFlightRef.current = false;
        if (showSpinner) setLoadingThreads(false);
      }
    },
    [currentUser, syncActiveThreadMessages]
  );

  // Smart DM polling: 12s on Chat tab, 20s on other tabs; pauses when tab hidden
  useEffect(() => {
    if (!currentUser) return;
    fetchThreads(true);
    const intervalMs = activeTab === 'chat' ? 12000 : 20000;
    const timer = setInterval(() => fetchThreads(true), intervalMs);
    const onVisible = () => {
      if (!document.hidden) fetchThreads(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [currentUser, activeTab, fetchThreads]);

  useEffect(() => {
    if (activeTab === 'home') {
      Promise.allSettled([fetchPosts(), fetchCircles()]);
    }
  }, [activeTab, fetchPosts, fetchCircles]);

  // Pre-hydrate circles & teachers asynchronously on mount so desktop right sidebar is populated immediately
  useEffect(() => {
    Promise.allSettled([fetchCircles(), fetchTeachers()]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeTab === 'search') fetchTeachers();
  }, [activeTab, fetchTeachers]);

  useEffect(() => {
    if (activeTab === 'bookings') fetchBookings();
  }, [activeTab, fetchBookings]);

  useEffect(() => {
    if (activeTab === 'chat') fetchThreads();
  }, [activeTab, fetchThreads]);

  // Open direct chat with a specific peer
  const openChatWithPeer = async (peer) => {
    if (!currentUser) {
      setAuthModalMode('login');
      return;
    }
    setActivePeer(peer);
    setActiveTab('chat');
    // Optimistically clear unread badge for this conversation immediately
    setThreads((prev) =>
      prev.map((t) => (t.peer?.id === peer.id ? { ...t, unreadCount: 0 } : t))
    );
    try {
      setLoadingMessages(true);
      const res = await connectRequest(`/messages/${peer.id}`);
      if (res.success) {
        setActivePeer(res.data.peer || peer);
        setMessages(res.data.messages || []);
      }
    } catch {
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

  // Handlers
  const requireAuthOr = (fn, mode = 'login') => {
    if (!currentUser) {
      setAuthModalMode(mode);
      return;
    }
    fn();
  };

  const handleCreatePost = async (content, subjectTag, linkUrl = '') => {
    try {
      const res = await connectRequest('/posts', {
        method: 'POST',
        body: JSON.stringify({
          content,
          subjectTag,
          linkUrl: linkUrl || null,
        }),
      });
      if (res.success && res.data) {
        setPosts((prev) => [res.data, ...prev]);
        fetchMe();
        showToast('Post published');
      }
    } catch (err) {
      showToast(err.message || 'Could not publish post', 'error');
      throw err;
    }
  };

  const handleCreateCircle = async ({ name, subject, district }) => {
    try {
      const res = await connectRequest('/circles', {
        method: 'POST',
        body: JSON.stringify({ name, subject, district }),
      });
      if (res.success && res.data) {
        setCircles((prev) => [res.data, ...prev]);
        showToast(`Created ${res.data.name}`);
      }
    } catch (err) {
      showToast(err.message || 'Could not create study circle', 'error');
      throw err;
    }
  };

  const handleToggleJoinCircle = (circleId) =>
    requireAuthOr(async () => {
      try {
        const target = circles.find((c) => c.id === circleId);
        const res = await connectRequest(`/circles/${circleId}/toggle-join`, { method: 'POST' });
        if (res.success && res.data) {
          setCircles((prev) =>
            prev.map((c) =>
              c.id === circleId
                ? { ...c, isJoined: res.data.isJoined, membersCount: res.data.membersCount }
                : c
            )
          );
          const label = target?.name || 'Study Circle';
          showToast(res.data.isJoined ? `Joined ${label}` : `Left ${label}`);
        }
      } catch (err) {
        showToast(err.message || 'Action failed', 'error');
      }
    });

  const handlePostCommentsCountChange = (postId, commentsCount) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, commentsCount } : p))
    );
  };

  const handleDeletePost = async (postId) => {
    try {
      const res = await connectRequest(`/posts/${postId}`, { method: 'DELETE' });
      if (res.success) {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        fetchMe();
        showToast('Post deleted');
      }
    } catch (err) {
      showToast(err.message || 'Could not delete post', 'error');
    }
  };

  const handleToggleLike = (postId) =>
    requireAuthOr(async () => {
      try {
        const res = await connectRequest(`/posts/${postId}/like`, { method: 'POST' });
        if (res.success && res.data) {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === postId
                ? { ...p, isLiked: res.data.isLiked, likesCount: res.data.likesCount }
                : p
            )
          );
        }
      } catch (err) {
        showToast(err.message || 'Could not update upvote', 'error');
      }
    });

  const handleToggleBookmark = ({ postId, teacherId }) =>
    requireAuthOr(async () => {
      try {
        const res = await connectRequest('/bookmarks/toggle', {
          method: 'POST',
          body: JSON.stringify({ postId: postId || null, teacherId: teacherId || null }),
        });
        if (res.success && res.data) {
          const { isBookmarked } = res.data;
          if (postId) {
            setPosts((prev) =>
              prev.map((p) => (p.id === postId ? { ...p, isBookmarked } : p))
            );
          }
          if (teacherId) {
            setTeachers((prev) =>
              prev.map((t) => (t.id === teacherId ? { ...t, isBookmarked } : t))
            );
          }
          showToast(isBookmarked ? 'Saved to bookmarks' : 'Removed from saved');
        }
      } catch (err) {
        showToast(err.message || 'Could not update bookmark', 'error');
      }
    });

  const handleToggleReaction = (postId, emoji) =>
    requireAuthOr(async () => {
      try {
        const res = await connectRequest(`/posts/${postId}/react`, {
          method: 'POST',
          body: JSON.stringify({ emoji }),
        });
        if (res.success && res.data) {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === postId ? { ...p, reactions: res.data.reactions || [] } : p
            )
          );
        }
      } catch (err) {
        showToast(err.message || 'Could not update reaction', 'error');
      }
    });

  const handleOpenTeacherProfile = useCallback(async (teacherSummary) => {
    if (!teacherSummary?.id) return;
    setSelectedTeacherProfile(teacherSummary);
    setLoadingTeacherProfile(true);
    try {
      const res = await connectRequest(`/teachers/${teacherSummary.id}`);
      if (res.success && res.data) {
        setSelectedTeacherProfile(res.data);
      }
    } catch {
      // keep initial summary if full hydration fails
    } finally {
      setLoadingTeacherProfile(false);
    }
  }, []);

  const handleToggleFollow = (teacherId) =>
    requireAuthOr(async () => {
      if (!teacherId) return;
      try {
        const targetTeacher =
          teachers.find((t) => t.id === teacherId) ||
          posts.find((p) => p.author?.id === teacherId)?.author ||
          (selectedTeacherProfile?.id === teacherId ? selectedTeacherProfile : null);
        const res = await connectRequest(`/teachers/${teacherId}/follow`, { method: 'POST' });
        if (res.success && res.data) {
          const { isFollowing, followersCount } = res.data;
          setTeachers((prev) =>
            prev.map((t) => (t.id === teacherId ? { ...t, isFollowing, followersCount } : t))
          );
          setPosts((prev) =>
            prev.map((p) =>
              p.author?.id === teacherId ? { ...p, isFollowingAuthor: isFollowing } : p
            )
          );
          setSelectedTeacherProfile((prev) =>
            prev && prev.id === teacherId ? { ...prev, isFollowing, followersCount } : prev
          );
          const name = targetTeacher?.name || 'Teacher';
          showToast(isFollowing ? `Following ${name}` : `Unfollowed ${name}`);
        }
      } catch (err) {
        showToast(err.message || 'Could not update follow status', 'error');
      }
    });

  const handleBookTeacher = (teacher, slot = null) =>
    requireAuthOr(async () => {
      if (!teacher?.id) return;
      setBookingInitialSlot(slot || null);
      setBookingModalTeacher(teacher);
    });

  const handleConfirmBooking = async ({ teacherId, subject, mode, scheduledAt, slipUrl, saveOnly = false }) => {
    try {
      const res = await connectRequest('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          teacherId,
          subject,
          mode,
          scheduledAt,
          slipUrl: saveOnly ? null : slipUrl || null,
          saveOnly,
        }),
      });
      if (res.success && res.data) {
        setBookings((prev) => [res.data, ...prev]);
        setActiveTab('bookings');
        fetchMe();
        showToast(
          saveOnly
            ? 'Added to Bookings'
            : slipUrl
            ? 'Receipt uploaded successfully! Waiting for teacher approval.'
            : 'Booking request sent!',
          'success'
        );
        return true;
      }
      return false;
    } catch (err) {
      showToast(err.message || 'Could not create booking', 'error');
      throw err;
    }
  };

  const handleSaveBooking = (teacher) =>
    requireAuthOr(async () => {
      if (!teacher?.id) return;
      try {
        await handleConfirmBooking({
          teacherId: teacher.id,
          subject: teacher.subjects || 'General Session',
          mode: teacher.isOnline === false ? 'PHYSICAL' : 'ONLINE',
          saveOnly: true,
        });
      } catch {
        // toast already shown
      }
    });

  const handleUploadBookingReceipt = async (bookingId, slipUrl) => {
    try {
      const res = await connectRequest(`/bookings/${bookingId}/upload-receipt`, {
        method: 'PUT',
        body: JSON.stringify({ slipUrl }),
      });
      if (res.success && res.data) {
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? res.data : b)));
        showToast('Receipt uploaded successfully! Waiting for teacher approval.');
        return true;
      }
      return false;
    } catch (err) {
      showToast(err.message || 'Could not upload receipt', 'error');
      return false;
    }
  };

  const handleApproveBooking = async (bookingId) => {
    try {
      const res = await connectRequest(`/bookings/${bookingId}/approve`, {
        method: 'PUT',
      });
      if (res.success && res.data) {
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? res.data : b)));
        showToast('Booking approved & invite links released');
      }
    } catch (err) {
      showToast(err.message || 'Could not approve booking', 'error');
    }
  };

  const handleRejectBooking = async (bookingId, approvalNote = '') => {
    try {
      const res = await connectRequest(`/bookings/${bookingId}/reject`, {
        method: 'PUT',
        body: JSON.stringify({ approvalNote }),
      });
      if (res.success && res.data) {
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? res.data : b)));
        showToast('Booking receipt rejected');
      }
    } catch (err) {
      showToast(err.message || 'Could not reject booking', 'error');
    }
  };

  const handleUpdateBookingStatus = async (bookingId, status) => {
    try {
      const res = await connectRequest(`/bookings/${bookingId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (res.success && res.data) {
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? res.data : b)));
        showToast('Booking updated');
      }
    } catch (err) {
      showToast(err.message || 'Could not update booking', 'error');
    }
  };

  const handleSendMessage = async (receiverId, payloadOrBody) => {
    const payload =
      typeof payloadOrBody === 'string'
        ? { body: payloadOrBody, linkUrl: '', imageUrl: '' }
        : {
            body: payloadOrBody?.body || '',
            linkUrl: payloadOrBody?.linkUrl || '',
            imageUrl: payloadOrBody?.imageUrl || '',
          };
    const tempId = `temp-dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimistic = {
      id: tempId,
      senderId: currentUser?.id,
      receiverId,
      body: payload.body,
      linkUrl: payload.linkUrl,
      imageUrl: payload.imageUrl,
      imageExpiresAt: payload.imageUrl
        ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
        : null,
      imageExpired: false,
      createdAt: new Date().toISOString(),
      isPending: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    try {
      const res = await connectRequest('/messages', {
        method: 'POST',
        body: JSON.stringify({
          receiverId,
          body: payload.body,
          linkUrl: payload.linkUrl || null,
          imageUrl: payload.imageUrl || null,
        }),
      });
      if (res.success && res.data) {
        setMessages((prev) => prev.map((m) => (m.id === tempId ? res.data : m)));
        fetchThreads(true);
        // Fast burst syncs at 1.5s, 3s, and 5s so Agent Bhai Auto-Pilot replies appear immediately
        postSendTimersRef.current.forEach((id) => clearTimeout(id));
        postSendTimersRef.current = [1500, 3000, 5000].map((delay) =>
          setTimeout(() => {
            if (activePeerIdRef.current === receiverId) {
              syncActiveThreadMessages(receiverId);
            }
          }, delay)
        );
      } else {
        throw new Error('Failed to send message');
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      showToast(err.message || 'Failed to send message', 'error');
      throw err;
    }
  };

  const handleSaveProfile = async (payload) => {
    const res = await connectRequest('/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (res.success && res.user) {
      setCurrentUser(res.user);
    }
  };

  const handleLogout = () => {
    setConnectToken('');
    setCurrentUser(null);
    setBookings([]);
    setThreads([]);
    setActivePeer(null);
    setMessages([]);
  };

  const handleSplashComplete = useCallback(() => {
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {}
    setShowSplash(false);
  }, []);

  const handleReplaySplash = () => {
    try {
      sessionStorage.removeItem(SPLASH_SESSION_KEY);
    } catch {}
    setSplashRunId((n) => n + 1);
    setShowSplash(true);
  };

  const handleOnboardingComplete = useCallback(() => {
    try {
      localStorage.setItem(ONBOARDED_STORAGE_KEY, '1');
    } catch {}
    setShowOnboarding(false);
  }, []);

  const handleReplayOnboarding = () => {
    try {
      localStorage.removeItem(ONBOARDED_STORAGE_KEY);
    } catch {}
    setShowOnboarding(true);
  };

  const handleChangeDistrict = (district) => {
    setSelectedDistrict(district);
    const next = new URLSearchParams(searchParams);
    if (district) next.set('district', district);
    else next.delete('district');
    setSearchParams(next, { replace: true });
  };

  const handleInstallConnect = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try {
      await deferredPrompt.userChoice;
    } finally {
      setDeferredPrompt(null);
    }
  };

  if (showSplash) {
    return <ConnectSplashScreen key={splashRunId} onComplete={handleSplashComplete} />;
  }

  if (showOnboarding) {
    return <ConnectOnboarding onComplete={handleOnboardingComplete} />;
  }

  const safePosts = Array.isArray(posts) ? posts : [];
  const safeThreads = Array.isArray(threads) ? threads : [];
  const safeCircles = Array.isArray(circles) ? circles : [];
  const safeTeachers = Array.isArray(teachers) ? teachers : [];
  const ownPosts = currentUser ? safePosts.filter((p) => p?.author?.id === currentUser.id) : [];
  const totalChatUnread = safeThreads.reduce((sum, t) => sum + (t?.unreadCount || 0), 0);

  const handleSwitchTab = (nextTab) => {
    if (nextTab !== 'chat') setActivePeer(null);
    setActiveTab(nextTab);
  };

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#F8FAFC] flex justify-center text-[#0F172A]">
      <div className="w-full md:max-w-md lg:max-w-7xl h-[100dvh] overflow-hidden relative flex flex-col lg:grid lg:grid-cols-[240px_minmax(0,1fr)_300px] xl:grid-cols-[256px_minmax(0,1fr)_320px] lg:gap-5 lg:px-5">
        {/* Desktop Left Navigation Sidebar (>= 1024px) */}
        <ConnectDesktopLeftSidebar
          activeTab={activeTab}
          onChangeTab={handleSwitchTab}
          onOpenNotesVault={() => setNotesVaultOpen(true)}
          chatUnreadCount={totalChatUnread}
          currentUser={currentUser}
          unreadNotifCount={unreadCount}
          onToggleNotifs={() => {
            setNotifOpen((v) => !v);
            if (!notifOpen) fetchNotifications();
          }}
          onOpenAuth={setAuthModalMode}
          showInstall={Boolean(deferredPrompt && !isInstalled)}
          onInstall={handleInstallConnect}
        />

        {/* Center Column (Full mobile shell < 1024px; centered feed column >= 1024px) */}
        <div className="w-full flex-1 min-w-0 h-[100dvh] overflow-hidden bg-white md:border-x md:border-slate-200 relative flex flex-col">
        {/* Permanently Pinned Top Bar (Mobile / Tablet only; Desktop uses Left Sidebar) */}
        <header className="lg:hidden shrink-0 z-30 bg-white border-b border-slate-200 px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icons/connect-icon-192.png"
              alt="EduNexa Connect"
              className="w-8 h-8 rounded-lg border border-slate-200 shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-bold tracking-tight text-[#0F172A] truncate">
                  EduNexa Connect
                </h1>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700] shrink-0" />
              </div>
              <p className="text-[10px] font-medium text-[#64748B] truncate">
                Teachers &amp; Students • Sri Lanka
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {deferredPrompt && !isInstalled && (
              <button
                type="button"
                onClick={handleInstallConnect}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-[#0F172A] font-semibold text-[11px] hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
            )}
            {currentUser ? (
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  if (!notifOpen) fetchNotifications();
                }}
                className="relative p-2 rounded-lg border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F5B700] ring-2 ring-white" />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalMode('login')}
                className="px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-semibold text-[11px]"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        {/* Notifications Dropdown Sheet */}
        {notifOpen && currentUser && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
            <div className="absolute right-3 top-14 z-40 w-[calc(100%-1.5rem)] max-w-sm rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0F172A]">
                  Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
                </span>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllNotifsRead}
                      className="text-[11px] font-semibold text-[#0F172A] hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="p-1 rounded text-[#64748B] hover:text-[#0F172A]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <p className="p-5 text-center text-xs text-[#64748B]">No notifications yet.</p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        if (n.linkTab) setActiveTab(n.linkTab);
                      }}
                      className={`w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-start gap-2.5 ${
                        !n.isRead ? 'bg-[#F8FAFC]' : 'bg-white'
                      }`}
                    >
                      <span
                        className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                          !n.isRead ? 'bg-[#F5B700]' : 'bg-slate-300'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#0F172A] leading-snug">{n.title}</p>
                        {n.body && (
                          <p className="text-[11px] text-[#64748B] line-clamp-2 mt-0.5">{n.body}</p>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {/* Sleek Top Foreground Heads-Up Notification Toast (with Chime) */}
        {headsUpToast && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-md px-1 pointer-events-auto">
            <div
              onClick={() => {
                if (headsUpToast.linkTab) setActiveTab(headsUpToast.linkTab);
                setHeadsUpToast(null);
              }}
              role="status"
              className="rounded-2xl bg-[#0B1221] text-white border border-slate-700/80 shadow-2xl px-3.5 py-3 flex items-start gap-2.5 cursor-pointer"
            >
              <img
                src="/icons/connect-icon-192.png"
                alt="EduNexa Connect"
                className="w-8 h-8 rounded-lg shrink-0 border border-white/15"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white leading-snug truncate">
                  {headsUpToast.title}
                </p>
                {headsUpToast.body && (
                  <p className="text-[11px] text-slate-300 line-clamp-2 mt-0.5 leading-snug">
                    {headsUpToast.body}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setHeadsUpToast(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* One-Tap Enable Sound Notifications Bar (only when logged in & permission === 'default') */}
        {currentUser && pushPerm === 'default' && !pushBannerDismissed && (
          <div className="shrink-0 bg-[#0F172A] text-white px-3.5 py-2 flex items-center justify-between gap-2 border-b border-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <Volume2 className="w-3.5 h-3.5 text-[#F5B700] shrink-0" />
              <span className="text-[11px] font-medium text-slate-200 truncate">
                Get instant phone alerts with sound for messages &amp; bookings
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={enablingPush}
                onClick={handleEnableSoundNotifications}
                className="px-2.5 py-1 rounded-lg bg-[#F5B700] hover:bg-amber-400 text-[#0F172A] text-[10px] font-extrabold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {enablingPush ? 'Enabling...' : 'Enable Sound Notifications'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPushBannerDismissed(true);
                  try {
                    sessionStorage.setItem('connect_push_banner_dismissed', '1');
                  } catch {}
                }}
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Only Middle Content Scrolls (Full-Viewport when Active Chat is open) */}
        <main
          className={
            activeTab === 'chat' && activePeer
              ? 'flex-1 min-h-0 overflow-hidden flex flex-col bg-white'
              : 'flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 pb-6 bg-[#F8FAFC]'
          }
        >
          {activeTab === 'home' && (
            <ConnectHomeTab
              currentUser={currentUser}
              feedFilter={feedFilter}
              onChangeFeedFilter={setFeedFilter}
              feedSubject={feedSubject}
              onChangeFeedSubject={setFeedSubject}
              posts={posts}
              loading={loadingPosts}
              circles={circles}
              loadingCircles={loadingCircles}
              onCreatePost={handleCreatePost}
              onDeletePost={handleDeletePost}
              onToggleLike={handleToggleLike}
              onToggleReaction={handleToggleReaction}
              onToggleBookmark={handleToggleBookmark}
              onOpenNotesVault={() => setNotesVaultOpen(true)}
              onToggleFollow={handleToggleFollow}
              onCreateCircle={handleCreateCircle}
              onToggleJoinCircle={handleToggleJoinCircle}
              onPostCommentsCountChange={handlePostCommentsCountChange}
              onOpenTeacherProfile={handleOpenTeacherProfile}
              onOpenAuth={setAuthModalMode}
              showToast={showToast}
            />
          )}

          {activeTab === 'search' && (
            <ConnectSearchTab
              teachers={teachers}
              loading={loadingTeachers}
              selectedDistrict={selectedDistrict}
              onChangeDistrict={handleChangeDistrict}
              searchQuery={searchQuery}
              onChangeSearchQuery={setSearchQuery}
              selectedMedium={selectedMedium}
              onChangeMedium={setSelectedMedium}
              onToggleFollow={handleToggleFollow}
              onToggleBookmark={handleToggleBookmark}
              onMessageTeacher={openChatWithPeer}
              onBookTeacher={handleBookTeacher}
              onOpenTeacherProfile={handleOpenTeacherProfile}
              showToast={showToast}
            />
          )}

          {activeTab === 'chat' && (
            <ConnectChatTab
              currentUser={currentUser}
              threads={threads}
              loadingThreads={loadingThreads}
              activePeer={activePeer}
              messages={messages}
              loadingMessages={loadingMessages}
              onSelectPeer={openChatWithPeer}
              onClosePeer={() => {
                setActivePeer(null);
                fetchThreads();
              }}
              onSendMessage={handleSendMessage}
              onOpenTeacherProfile={handleOpenTeacherProfile}
              onOpenAuth={setAuthModalMode}
              onGoToSearch={() => setActiveTab('search')}
              showToast={showToast}
            />
          )}

          {activeTab === 'bookings' && (
            <ConnectBookingsTab
              currentUser={currentUser}
              bookings={bookings}
              loading={loadingBookings}
              onContactUser={openChatWithPeer}
              onUploadReceipt={handleUploadBookingReceipt}
              onApproveBooking={handleApproveBooking}
              onRejectBooking={handleRejectBooking}
              onUpdateBookingStatus={handleUpdateBookingStatus}
              onOpenAuth={setAuthModalMode}
              onGoToSearch={() => setActiveTab('search')}
              showToast={showToast}
            />
          )}

          {activeTab === 'profile' && (
            <ConnectProfileTab
              currentUser={currentUser}
              ownPosts={ownPosts}
              onSaveProfile={handleSaveProfile}
              onDeletePost={handleDeletePost}
              onLogout={handleLogout}
              onOpenAuth={setAuthModalMode}
              onReplayOnboarding={handleReplayOnboarding}
              onReplaySplash={handleReplaySplash}
              onOpenTeacherProfile={handleOpenTeacherProfile}
              onToggleBookmark={handleToggleBookmark}
              onGoToHome={() => setActiveTab('home')}
              showToast={showToast}
            />
          )}
        </main>

        {/* Bottom Floating Monochrome Toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 max-w-[90%]"
          >
            <div
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold shadow-lg whitespace-nowrap ${
                toast.type === 'error'
                  ? 'bg-red-600 text-white'
                  : 'bg-[#0F172A] text-white'
              }`}
            >
              {toast.type !== 'error' && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700] shrink-0" />
              )}
              <span className="truncate">{toast.message}</span>
            </div>
          </div>
        )}

        {/* Sticky 5-Tab Bottom Navigation (Mobile / Tablet only; Desktop uses Left Sidebar) */}
        <div className="lg:hidden shrink-0">
          <ConnectBottomNav
            activeTab={activeTab}
            chatUnreadCount={totalChatUnread}
            onChangeTab={handleSwitchTab}
          />
        </div>
        </div>

        {/* Desktop Right Sidebar (>= 1024px): Study Circles + Real Active Subjects & Districts */}
        <ConnectDesktopRightSidebar
          circles={safeCircles}
          loadingCircles={loadingCircles}
          posts={safePosts}
          teachers={safeTeachers}
          onToggleJoinCircle={handleToggleJoinCircle}
          onOpenCircleChat={(circle) => setSidebarChatCircle(circle)}
          onSelectSubject={(sub) => {
            setFeedSubject(sub);
            setActiveTab('home');
          }}
          onSelectDistrict={(dist) => {
            handleChangeDistrict(dist);
            setActiveTab('search');
          }}
        />
      </div>

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {/* Study Circle Group Chat Modal (triggered from Desktop Right Sidebar) */}
        {sidebarChatCircle && (
          <ConnectCircleChatModal
            circle={sidebarChatCircle}
            currentUser={currentUser}
            onClose={() => setSidebarChatCircle(null)}
            onOpenTeacherProfile={handleOpenTeacherProfile}
            showToast={showToast}
          />
        )}
        {/* Public Teacher Profile Modal */}
        {selectedTeacherProfile && (
          <ConnectTeacherProfileModal
            teacher={selectedTeacherProfile}
            loading={loadingTeacherProfile}
            currentUser={currentUser}
            onClose={() => setSelectedTeacherProfile(null)}
            onToggleFollow={handleToggleFollow}
            onMessageTeacher={openChatWithPeer}
            onBookTeacher={handleBookTeacher}
            onSaveBooking={handleSaveBooking}
            showToast={showToast}
          />
        )}

        {/* Booking Modal with Optional Bank Slip Upload */}
        {bookingModalTeacher && (
          <ConnectBookingModal
            teacher={bookingModalTeacher}
            initialSlot={bookingInitialSlot}
            onClose={() => {
              setBookingModalTeacher(null);
              setBookingInitialSlot(null);
            }}
            onConfirmBooking={handleConfirmBooking}
          />
        )}

        {/* Free Past Papers & Notes Vault Modal */}
        {notesVaultOpen && (
          <ConnectNotesVaultModal
            currentUser={currentUser}
            onClose={() => setNotesVaultOpen(false)}
            showToast={showToast}
          />
        )}

        {/* PickMe-Style Connect Auth Modal */}
        {authModalMode && (
          <ConnectAuthView
            initialMode={authModalMode}
            onClose={() => setAuthModalMode(null)}
            onAuthSuccess={(user, opts) => {
              setCurrentUser(user);
              if (!opts?.keepModalOpen) {
                setAuthModalMode(null);
              }
            }}
          />
        )}
      </Suspense>
    </div>
  );
}
