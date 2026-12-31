import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import ConnectSplashScreen from '../../components/connect/ConnectSplashScreen';
import ConnectOnboarding from '../../components/connect/ConnectOnboarding';
import ConnectBottomNav from '../../components/connect/ConnectBottomNav';
import ConnectHomeTab from '../../components/connect/ConnectHomeTab';
import ConnectSearchTab from '../../components/connect/ConnectSearchTab';
import ConnectChatTab from '../../components/connect/ConnectChatTab';
import ConnectBookingsTab from '../../components/connect/ConnectBookingsTab';
import ConnectProfileTab from '../../components/connect/ConnectProfileTab';
import { Download } from 'lucide-react';

// Strictly namespaced connect_* storage keys (zero collision with SaaS app)
const SPLASH_SESSION_KEY = 'connect_splash_shown';
const ONBOARDED_STORAGE_KEY = 'connect_onboarded';
const PROFILE_STORAGE_KEY = 'connect_profile';
const TEACHERS_STORAGE_KEY = 'connect_teachers';
const BOOKINGS_STORAGE_KEY = 'connect_bookings';
const CHAT_THREADS_KEY = 'connect_chat_threads_v2';

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

/**
 * Isolated root shell for EduNexa Connect (/connect).
 * - Mounted completely outside SaaS AuthProvider, PwaProvider, and SubscriptionProvider.
 * - Zero fake/mock data: starts clean and stores only real user-created profiles, bookings, and chats.
 */
export default function ConnectApp() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDistrict = (searchParams.get('district') || '').trim();

  const [selectedDistrict, setSelectedDistrict] = useState(initialDistrict);
  const [activeTab, setActiveTab] = useState(initialDistrict ? 'search' : 'home');
  const [profileRoleRequest, setProfileRoleRequest] = useState(null);

  const [showSplash, setShowSplash] = useState(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [splashRunId, setSplashRunId] = useState(0);

  const [showOnboarding, setShowOnboarding] = useState(() => {
    if (initialDistrict) return false;
    try {
      return localStorage.getItem(ONBOARDED_STORAGE_KEY) !== '1';
    } catch {
      return false;
    }
  });

  // Real-only local state (no fake tutors, no fake bookings, no fake messages)
  const [profile, setProfile] = useState(() => readJsonStorage(PROFILE_STORAGE_KEY, null));
  const [teachers, setTeachers] = useState(() => readJsonStorage(TEACHERS_STORAGE_KEY, []));
  const [bookings, setBookings] = useState(() => readJsonStorage(BOOKINGS_STORAGE_KEY, []));
  const [chatThreads, setChatThreads] = useState(() => readJsonStorage(CHAT_THREADS_KEY, []));
  const [activeChatTeacherId, setActiveChatTeacherId] = useState(null);

  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);

  // Sync if ?district= query param changes while mounted
  useEffect(() => {
    const paramDistrict = (searchParams.get('district') || '').trim();
    if (paramDistrict) {
      setSelectedDistrict(paramDistrict);
      setActiveTab('search');
      setShowOnboarding(false);
    }
  }, [searchParams]);

  // Dynamically swap PWA manifest, theme-color, apple-touch-icon, and title ONLY while on /connect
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

  // Isolated PWA install prompt handler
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

  const handleSplashComplete = useCallback(() => {
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setShowSplash(false);
  }, []);

  const handleReplaySplash = () => {
    try {
      sessionStorage.removeItem(SPLASH_SESSION_KEY);
    } catch {
      // ignore
    }
    setSplashRunId((n) => n + 1);
    setShowSplash(true);
  };

  const handleOnboardingComplete = useCallback(() => {
    try {
      localStorage.setItem(ONBOARDED_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    setShowOnboarding(false);
  }, []);

  const handleReplayOnboarding = () => {
    try {
      localStorage.removeItem(ONBOARDED_STORAGE_KEY);
    } catch {
      // ignore
    }
    setShowOnboarding(true);
  };

  const handleChangeDistrict = (district) => {
    setSelectedDistrict(district);
    const next = new URLSearchParams(searchParams);
    if (district) next.set('district', district);
    else next.delete('district');
    setSearchParams(next, { replace: true });
  };

  const handleSaveProfile = (nextProfile) => {
    setProfile(nextProfile);
    writeJsonStorage(PROFILE_STORAGE_KEY, nextProfile);

    if (nextProfile.role === 'teacher') {
      setTeachers((prev) => {
        const exists = prev.some((t) => t.id === nextProfile.id);
        const next = exists
          ? prev.map((t) => (t.id === nextProfile.id ? nextProfile : t))
          : [nextProfile, ...prev];
        writeJsonStorage(TEACHERS_STORAGE_KEY, next);
        return next;
      });
    }
  };

  const handleMessageTeacher = (teacherId) => {
    setChatThreads((prev) => {
      const exists = prev.some((th) => th.teacherId === teacherId);
      const next = exists ? prev : [{ teacherId, messages: [] }, ...prev];
      writeJsonStorage(CHAT_THREADS_KEY, next);
      return next;
    });
    setActiveChatTeacherId(teacherId);
    setActiveTab('chat');
  };

  const handleSendMessage = (teacherId, text) => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const msg = { id: `m-${Date.now()}`, from: 'me', text, time };
    setChatThreads((prev) => {
      const exists = prev.some((th) => th.teacherId === teacherId);
      const next = exists
        ? prev.map((th) =>
            th.teacherId === teacherId ? { ...th, messages: [...th.messages, msg] } : th
          )
        : [{ teacherId, messages: [msg] }, ...prev];
      writeJsonStorage(CHAT_THREADS_KEY, next);
      return next;
    });
  };

  const handleBookTeacher = (teacher) => {
    const newBooking = {
      id: `bk-${Date.now()}`,
      teacherId: teacher.id,
      teacherName: teacher.name,
      teacherAvatarUrl: teacher.avatarUrl || '',
      subject: teacher.subjects || 'General',
      district: teacher.district || 'Colombo',
      mode: teacher.mode || 'Online & Physical',
      dateTimeLabel: 'Pending confirmation',
      status: 'upcoming',
    };
    setBookings((prev) => {
      const next = [newBooking, ...prev];
      writeJsonStorage(BOOKINGS_STORAGE_KEY, next);
      return next;
    });
    setActiveTab('bookings');
  };

  const handleUpdateBookingStatus = (bookingId, nextStatus) => {
    setBookings((prev) => {
      const next = prev.map((b) => (b.id === bookingId ? { ...b, status: nextStatus } : b));
      writeJsonStorage(BOOKINGS_STORAGE_KEY, next);
      return next;
    });
  };

  const handleGoToCreateTeacher = () => {
    setProfileRoleRequest('teacher');
    setActiveTab('profile');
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

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] flex justify-center text-[#0F172A]">
      <div className="w-full md:max-w-md min-h-screen bg-white md:border-x md:border-slate-200 relative flex flex-col">
        {/* Minimal Monochrome Top App Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icons/connect-icon-192.png"
              alt="EduNexa Connect"
              className="w-8 h-8 rounded-lg border border-slate-200 shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <h1 className="text-sm font-bold tracking-tight text-[#0F172A] truncate">
                EduNexa Connect
              </h1>
              <p className="text-[10px] font-medium text-[#64748B] truncate">
                Teachers &amp; Students • Sri Lanka
              </p>
            </div>
          </div>

          {deferredPrompt && !isInstalled && (
            <button
              type="button"
              onClick={handleInstallConnect}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-semibold text-[11px] transition-colors shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install</span>
            </button>
          )}
        </header>

        {/* Scrollable App Body */}
        <main className="flex-1 overflow-y-auto px-4 py-4 pb-20 bg-[#F8FAFC]">
          {activeTab === 'home' && (
            <ConnectHomeTab
              teachers={teachers}
              onGoToSearch={() => setActiveTab('search')}
              onGoToCreateTeacher={handleGoToCreateTeacher}
              onMessageTeacher={handleMessageTeacher}
              onBookTeacher={handleBookTeacher}
            />
          )}

          {activeTab === 'search' && (
            <ConnectSearchTab
              teachers={teachers}
              selectedDistrict={selectedDistrict}
              onChangeDistrict={handleChangeDistrict}
              onMessageTeacher={handleMessageTeacher}
              onBookTeacher={handleBookTeacher}
              onGoToCreateTeacher={handleGoToCreateTeacher}
            />
          )}

          {activeTab === 'chat' && (
            <ConnectChatTab
              teachers={teachers}
              chatThreads={chatThreads}
              activeChatTeacherId={activeChatTeacherId}
              onSelectThread={setActiveChatTeacherId}
              onCloseThread={() => setActiveChatTeacherId(null)}
              onSendMessage={handleSendMessage}
              onGoToSearch={() => setActiveTab('search')}
            />
          )}

          {activeTab === 'bookings' && (
            <ConnectBookingsTab
              bookings={bookings}
              onContactTeacher={handleMessageTeacher}
              onUpdateBookingStatus={handleUpdateBookingStatus}
              onGoToSearch={() => setActiveTab('search')}
            />
          )}

          {activeTab === 'profile' && (
            <ConnectProfileTab
              profile={profile}
              onSaveProfile={handleSaveProfile}
              initialRoleRequest={profileRoleRequest}
              onReplayOnboarding={handleReplayOnboarding}
              onReplaySplash={handleReplaySplash}
            />
          )}
        </main>

        {/* Fixed 5-Tab Bottom Navigation */}
        <ConnectBottomNav
          activeTab={activeTab}
          onChangeTab={(nextTab) => {
            if (nextTab !== 'chat') setActiveChatTeacherId(null);
            if (nextTab !== 'profile') setProfileRoleRequest(null);
            setActiveTab(nextTab);
          }}
        />
      </div>
    </div>
  );
}
