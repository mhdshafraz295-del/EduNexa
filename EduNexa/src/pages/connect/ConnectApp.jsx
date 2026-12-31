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
import { INITIAL_CHAT_THREADS } from '../../components/connect/connectMockData';
import { Download, RotateCcw } from 'lucide-react';

// Strictly namespaced connect_* storage keys (zero collision with SaaS app)
const SPLASH_SESSION_KEY = 'connect_splash_shown';
const ONBOARDED_STORAGE_KEY = 'connect_onboarded';
const RESERVED_SEATS_KEY = 'connect_reserved_seats';
const BOOKED_DEMOS_KEY = 'connect_booked_demos';
const SAVED_SHEETS_KEY = 'connect_saved_sheets';
const QUIZ_STREAK_KEY = 'connect_quiz_streak';
const QUIZ_DATE_KEY = 'connect_quiz_date';
const CHAT_THREADS_KEY = 'connect_chat_threads';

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
    // ignore quota / private mode errors
  }
}

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Isolated root shell for EduNexa Connect (/connect).
 * - Mounted completely outside SaaS AuthProvider, PwaProvider, and SubscriptionProvider.
 * - Uses strictly `connect_*` storage keys and `/manifest-connect.json`.
 */
export default function ConnectApp() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialDistrict = (searchParams.get('district') || '').trim();

  const [selectedDistrict, setSelectedDistrict] = useState(initialDistrict);
  const [activeTab, setActiveTab] = useState(initialDistrict ? 'search' : 'home');

  const [showSplash, setShowSplash] = useState(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [splashRunId, setSplashRunId] = useState(0);

  const [showOnboarding, setShowOnboarding] = useState(() => {
    if (initialDistrict) return false; // Deep-link straight to Search tab
    try {
      return localStorage.getItem(ONBOARDED_STORAGE_KEY) !== '1';
    } catch {
      return false;
    }
  });

  // Lifted cross-tab client state (persisted strictly under connect_* keys)
  const [reservedSeats, setReservedSeats] = useState(() => readJsonStorage(RESERVED_SEATS_KEY, []));
  const [bookedDemos, setBookedDemos] = useState(() => readJsonStorage(BOOKED_DEMOS_KEY, []));
  const [savedSheets, setSavedSheets] = useState(() => readJsonStorage(SAVED_SHEETS_KEY, ['cs1']));
  const [quizStreak, setQuizStreak] = useState(() => {
    const val = Number(readJsonStorage(QUIZ_STREAK_KEY, 5));
    return Number.isFinite(val) && val >= 0 ? val : 5;
  });
  const [quizCompletedToday, setQuizCompletedToday] = useState(() => {
    try {
      return localStorage.getItem(QUIZ_DATE_KEY) === getTodayKey();
    } catch {
      return false;
    }
  });
  const [chatThreads, setChatThreads] = useState(() =>
    readJsonStorage(CHAT_THREADS_KEY, INITIAL_CHAT_THREADS)
  );
  const [activeChatTutorId, setActiveChatTutorId] = useState(null);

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
      if (createdManifest) {
        manifestLink?.remove();
      } else if (prevManifestHref) {
        manifestLink?.setAttribute('href', prevManifestHref);
      }
      if (createdTheme) {
        themeMeta?.remove();
      } else if (prevThemeColor) {
        themeMeta?.setAttribute('content', prevThemeColor);
      }
      if (createdAppleIcon) {
        appleIcon?.remove();
      } else if (prevAppleIconHref) {
        appleIcon?.setAttribute('href', prevAppleIconHref);
      }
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

  const handleToggleReserveSeat = (batchId) => {
    setReservedSeats((prev) => {
      const next = prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId];
      writeJsonStorage(RESERVED_SEATS_KEY, next);
      return next;
    });
  };

  const handleToggleBookDemo = (tutorId) => {
    setBookedDemos((prev) => {
      const next = prev.includes(tutorId) ? prev.filter((id) => id !== tutorId) : [...prev, tutorId];
      writeJsonStorage(BOOKED_DEMOS_KEY, next);
      return next;
    });
  };

  const handleToggleSaveSheet = (sheetId) => {
    setSavedSheets((prev) => {
      const next = prev.includes(sheetId) ? prev.filter((id) => id !== sheetId) : [...prev, sheetId];
      writeJsonStorage(SAVED_SHEETS_KEY, next);
      return next;
    });
  };

  const handleCompleteDailyQuiz = () => {
    if (quizCompletedToday) return;
    const today = getTodayKey();
    setQuizCompletedToday(true);
    setQuizStreak((prev) => {
      const next = prev + 1;
      writeJsonStorage(QUIZ_STREAK_KEY, next);
      return next;
    });
    try {
      localStorage.setItem(QUIZ_DATE_KEY, today);
    } catch {
      // ignore
    }
  };

  const handleOpenChatWithTutor = (tutorId) => {
    setChatThreads((prev) => {
      const exists = prev.some((th) => th.tutorId === tutorId);
      const next = exists
        ? prev.map((th) => (th.tutorId === tutorId ? { ...th, unread: 0 } : th))
        : [{ tutorId, unread: 0, messages: [] }, ...prev];
      writeJsonStorage(CHAT_THREADS_KEY, next);
      return next;
    });
    setActiveChatTutorId(tutorId);
    setActiveTab('chat');
  };

  const handleSelectThread = (tutorId) => {
    setChatThreads((prev) => {
      const next = prev.map((th) => (th.tutorId === tutorId ? { ...th, unread: 0 } : th));
      writeJsonStorage(CHAT_THREADS_KEY, next);
      return next;
    });
    setActiveChatTutorId(tutorId);
  };

  const handleSendMessage = (tutorId, text) => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newMsg = { id: `m-${Date.now()}`, from: 'me', text, time };
    setChatThreads((prev) => {
      const exists = prev.some((th) => th.tutorId === tutorId);
      const next = exists
        ? prev.map((th) =>
            th.tutorId === tutorId
              ? { ...th, unread: 0, messages: [...th.messages, newMsg] }
              : th
          )
        : [{ tutorId, unread: 0, messages: [newMsg] }, ...prev];
      writeJsonStorage(CHAT_THREADS_KEY, next);
      return next;
    });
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
      <div className="w-full md:max-w-md min-h-screen bg-white md:border-x md:border-slate-200 md:shadow-sm relative flex flex-col">
        {/* Minimal Top App Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icons/connect-icon-192.png"
              alt="EduNexa Connect"
              className="w-8 h-8 rounded-lg border border-[#F5B700]/40 shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <h1 className="text-sm font-black tracking-tight text-[#0F172A] truncate">
                EduNexa <span className="text-[#D99B00]">Connect</span>
              </h1>
              <p className="text-[10px] font-semibold text-slate-400 truncate">
                All 25 Districts • Sri Lanka
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {deferredPrompt && !isInstalled ? (
              <button
                type="button"
                onClick={handleInstallConnect}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-[#F5B700] font-bold text-[11px] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleReplaySplash}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold text-[11px] transition-colors"
                title="Replay splash animation"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Splash</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable 5-Tab App Body */}
        <main className="flex-1 overflow-y-auto px-4 py-4 pb-20 bg-[#F8FAFC]">
          {activeTab === 'home' && (
            <ConnectHomeTab
              reservedSeats={reservedSeats}
              onToggleReserveSeat={handleToggleReserveSeat}
              savedSheets={savedSheets}
              onToggleSaveSheet={handleToggleSaveSheet}
              quizStreak={quizStreak}
              quizCompletedToday={quizCompletedToday}
              onCompleteDailyQuiz={handleCompleteDailyQuiz}
            />
          )}

          {activeTab === 'search' && (
            <ConnectSearchTab
              selectedDistrict={selectedDistrict}
              onChangeDistrict={handleChangeDistrict}
              bookedDemos={bookedDemos}
              onToggleBookDemo={handleToggleBookDemo}
              onOpenChatWithTutor={handleOpenChatWithTutor}
            />
          )}

          {activeTab === 'chat' && (
            <ConnectChatTab
              chatThreads={chatThreads}
              activeChatTutorId={activeChatTutorId}
              onSelectThread={handleSelectThread}
              onCloseThread={() => setActiveChatTutorId(null)}
              onSendMessage={handleSendMessage}
            />
          )}

          {activeTab === 'bookings' && (
            <ConnectBookingsTab
              bookedDemos={bookedDemos}
              onToggleBookDemo={handleToggleBookDemo}
              reservedSeats={reservedSeats}
              onToggleReserveSeat={handleToggleReserveSeat}
              onGoToSearch={() => setActiveTab('search')}
              onGoToHome={() => setActiveTab('home')}
            />
          )}

          {activeTab === 'profile' && (
            <ConnectProfileTab
              savedSheets={savedSheets}
              onToggleSaveSheet={handleToggleSaveSheet}
              quizStreak={quizStreak}
              bookedDemosCount={bookedDemos.length}
              reservedSeatsCount={reservedSeats.length}
              onReplayOnboarding={handleReplayOnboarding}
              onReplaySplash={handleReplaySplash}
            />
          )}
        </main>

        {/* Fixed 5-Tab Pill Bottom Navigation */}
        <ConnectBottomNav
          activeTab={activeTab}
          onChangeTab={(nextTab) => {
            if (nextTab !== 'chat') setActiveChatTutorId(null);
            setActiveTab(nextTab);
          }}
        />
      </div>
    </div>
  );
}
