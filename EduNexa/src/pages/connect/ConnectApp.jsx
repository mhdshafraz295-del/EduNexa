import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import ConnectSplashScreen from '../../components/connect/ConnectSplashScreen';
import ConnectOnboarding from '../../components/connect/ConnectOnboarding';
import ConnectBottomNav from '../../components/connect/ConnectBottomNav';
import {
  MapPin,
  Download,
  RotateCcw,
  Sparkles,
  Home,
  Search,
  MessageSquare,
  CalendarCheck,
  User,
  X,
  RefreshCw,
} from 'lucide-react';

const SPLASH_SESSION_KEY = 'connect_splash_shown';
const ONBOARDED_STORAGE_KEY = 'connect_onboarded';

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

  // Isolated PWA install prompt handler (never touches SaaS PwaContext)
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
      // ignore private browsing storage errors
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

  const handleClearDistrict = () => {
    setSelectedDistrict('');
    if (searchParams.has('district')) {
      const next = new URLSearchParams(searchParams);
      next.delete('district');
      setSearchParams(next, { replace: true });
    }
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

  // Show Splash first, then First-Time Onboarding before entering the 5-tab App Shell
  if (showSplash) {
    return <ConnectSplashScreen key={splashRunId} onComplete={handleSplashComplete} />;
  }

  if (showOnboarding) {
    return <ConnectOnboarding onComplete={handleOnboardingComplete} />;
  }

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] flex justify-center text-[#0F172A]">
      {/* Responsive Mobile-First App Container (edge-to-edge on mobile, centered max-w-md on desktop) */}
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

        {/* Scrollable App Body */}
        <main className="flex-1 overflow-y-auto px-4 py-5 pb-20 space-y-4">
          {activeTab === 'home' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#5B21B6]/10 text-[#5B21B6] flex items-center justify-center">
                  <Home className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5B21B6]">
                    Home Feed
                  </span>
                  <h2 className="text-base font-black text-[#0F172A]">Welcome to EduNexa Connect</h2>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Step 4 will populate the Home feed with Featured Verified Tutors, 15-Minute Free Demo
                highlights, Exam Countdown, Daily Quiz Streak card, and Subject Quick-Picks.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('search')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] text-white font-bold text-xs"
              >
                <Search className="w-3.5 h-3.5 text-[#F5B700]" />
                <span>Explore Tutors by District</span>
              </button>
            </div>
          )}

          {activeTab === 'search' && (
            <div className="space-y-3">
              {selectedDistrict && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F5B700]/15 border border-[#F5B700]/40 text-[#7A5900]">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>Selected District: {selectedDistrict}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearDistrict}
                    className="p-1 rounded-md hover:bg-[#F5B700]/25 transition-colors"
                    aria-label="Clear selected district"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#F5B700]/15 text-[#B48200] flex items-center justify-center">
                    <Search className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#B48200]">
                      Tutor Discovery
                    </span>
                    <h2 className="text-base font-black text-[#0F172A]">
                      {selectedDistrict ? `Tutors in ${selectedDistrict}` : 'Search Verified Tutors'}
                    </h2>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Step 4 will populate live district, subject, medium (Sinhala / Tamil / English),
                  class mode (Online / Physical), and rating filters with verified tutor cards.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                    Connect Messages
                  </span>
                  <h2 className="text-base font-black text-[#0F172A]">Direct Tutor Chat</h2>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Step 4 will populate student-to-tutor inquiries, demo slot confirmations, and quick
                messages — completely isolated from institute SaaS chat.
              </p>
            </div>
          )}

          {activeTab === 'bookings' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                    Sessions &amp; Demos
                  </span>
                  <h2 className="text-base font-black text-[#0F172A]">My Bookings</h2>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Step 4 will populate upcoming 15-minute free demos, booked online/physical classes,
                and session history.
              </p>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#0F172A] flex items-center justify-center">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Connect Account
                  </span>
                  <h2 className="text-base font-black text-[#0F172A]">Student / Tutor Profile</h2>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Step 4 will populate Connect sign-in, student/tutor role switcher, saved districts,
                and verified tutor badge settings.
              </p>

              {/* Step 3 Testing Controls */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Preview &amp; Testing
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleReplayOnboarding}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#5B21B6]" />
                    <span>Replay Onboarding</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleReplaySplash}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#D99B00]" />
                    <span>Replay Splash</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Subtle isolation status footer */}
          <div className="flex items-center justify-center gap-1.5 pt-2 text-[11px] font-medium text-slate-400">
            <Sparkles className="w-3 h-3 text-[#D99B00]" />
            <span>Step 3 Shell Ready • Isolated Connect PWA</span>
          </div>
        </main>

        {/* Fixed 5-Tab Pill Bottom Navigation */}
        <ConnectBottomNav activeTab={activeTab} onChangeTab={setActiveTab} />
      </div>
    </div>
  );
}
