import React, { useEffect, useState, useCallback } from 'react';
import ConnectSplashScreen from '../../components/connect/ConnectSplashScreen';
import {
  MapPin,
  ShieldCheck,
  Download,
  RotateCcw,
  Sparkles,
  Users,
  GraduationCap,
  CheckCircle2,
} from 'lucide-react';

const SPLASH_SESSION_KEY = 'connect_splash_shown';

/**
 * Isolated root shell for EduNexa Connect (/connect).
 * - Mounted completely outside SaaS AuthProvider, PwaProvider, and SubscriptionProvider.
 * - Uses only `connect_*` storage keys and `/manifest-connect.json`.
 */
export default function ConnectApp() {
  const [showSplash, setShowSplash] = useState(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [splashRunId, setSplashRunId] = useState(0);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);

  // Dynamically swap PWA manifest, theme-color, apple-touch-icon, and title ONLY while on /connect
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'EduNexa Connect';

    // Manifest link
    let manifestLink = document.querySelector('link[rel="manifest"]');
    const createdManifest = !manifestLink;
    const prevManifestHref = manifestLink?.getAttribute('href') || null;
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.setAttribute('rel', 'manifest');
      document.head.appendChild(manifestLink);
    }
    manifestLink.setAttribute('href', '/manifest-connect.json');

    // Theme color meta
    let themeMeta = document.querySelector('meta[name="theme-color"]');
    const createdTheme = !themeMeta;
    const prevThemeColor = themeMeta?.getAttribute('content') || null;
    if (!themeMeta) {
      themeMeta = document.createElement('meta');
      themeMeta.setAttribute('name', 'theme-color');
      document.head.appendChild(themeMeta);
    }
    themeMeta.setAttribute('content', '#F5B700');

    // Apple touch icon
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

  const handleInstallConnect = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try {
      await deferredPrompt.userChoice;
    } finally {
      setDeferredPrompt(null);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#0B1120] flex flex-col">
      {showSplash && (
        <ConnectSplashScreen key={splashRunId} onComplete={handleSplashComplete} />
      )}

      {/* Isolated Connect Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/connect-icon-192.png"
              alt="EduNexa Connect"
              className="w-10 h-10 rounded-xl shadow-xs border border-[#F5B700]/40 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-black text-base sm:text-lg tracking-tight text-[#0B1120] truncate">
                  EduNexa <span className="text-[#D99B00]">Connect</span>
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#F5B700]/20 text-[#8A6500]">
                  Sri Lanka
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-500 truncate">
                Verified Tutor &amp; Student Network
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReplaySplash}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs transition-colors"
              title="Replay native splash screen"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay Splash</span>
            </button>

            {deferredPrompt && !isInstalled && (
              <button
                type="button"
                onClick={handleInstallConnect}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B1120] hover:bg-slate-800 text-[#FFD978] font-bold text-xs shadow-xs transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Install App</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Step 1 Shell */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10 sm:py-16">
        <div className="w-full max-w-3xl text-center space-y-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F5B700]/15 border border-[#F5B700]/40 text-[#7A5900] text-xs font-extrabold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Step 1 Ready • Isolated PWA &amp; Splash Shell</span>
          </div>

          <div className="space-y-3">
            <div className="mx-auto w-20 h-20 rounded-2xl p-0.5 bg-gradient-to-br from-[#FFD966] via-[#F5B700] to-[#D99B00] shadow-lg shadow-[#F5B700]/25">
              <img
                src="/icons/connect-logo.png"
                alt="EduNexa Connect Logo"
                className="w-full h-full rounded-[14px] object-cover"
              />
            </div>

            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-[#0B1120]">
              Find Verified Tutors &amp; Students Across{' '}
              <span className="text-[#D99B00]">All 25 Districts</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto leading-relaxed">
              EduNexa Connect runs as a dedicated, standalone experience—completely isolated from institute
              SaaS workspaces—with its own installable PWA manifest and native launch flow.
            </p>
          </div>

          {/* Step 1 Foundation Status Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-left">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
              <div className="w-9 h-9 rounded-xl bg-[#F5B700]/20 text-[#8A6500] flex items-center justify-center">
                <MapPin className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-extrabold text-[#0B1120]">Islandwide Coverage</h3>
              <p className="text-xs text-slate-500">
                Built for district-based tutor &amp; student discovery across Sri Lanka.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-extrabold text-[#0B1120]">Zero Tenant Coupling</h3>
              <p className="text-xs text-slate-500">
                Runs outside SaaS auth, tenant, and subscription providers with <code className="font-mono text-[11px]">connect_*</code> keys.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
              <div className="w-9 h-9 rounded-xl bg-slate-900 text-[#FFD978] flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-extrabold text-[#0B1120]">Standalone PWA Ready</h3>
              <p className="text-xs text-slate-500">
                Dedicated <code className="font-mono text-[11px]">manifest-connect.json</code> with 192px &amp; 512px maskable icons.
              </p>
            </div>
          </div>

          {/* Preview Role Entry Pills (Step 2 Hook) */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <div className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#0B1120] text-white font-bold text-sm shadow-sm">
              <GraduationCap className="w-4 h-4 text-[#FFD978]" />
              <span>For Students &amp; Parents — Coming in Step 2</span>
            </div>
            <div className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#F5B700]/20 border border-[#F5B700]/50 text-[#0B1120] font-bold text-sm">
              <Users className="w-4 h-4 text-[#8A6500]" />
              <span>For Verified Tutors — Coming in Step 2</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
