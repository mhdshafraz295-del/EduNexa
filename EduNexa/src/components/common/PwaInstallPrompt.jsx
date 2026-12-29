import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { usePwaInstall } from '../../context/PwaContext';
import { X, Download, Share } from 'lucide-react';

const PUBLIC_OR_AUTH_ROUTES = new Set([
  '/',
  '/login',
  '/register',
  '/register-institute',
  '/about',
  '/forgot-password',
]);

export default function PwaInstallPrompt() {
  const { user } = useAuth();
  const location = useLocation();
  const {
    appName,
    logoUrl,
    isInstalled,
    isIos,
    canPrompt,
    dismissed,
    dismissPrompt,
    promptInstall,
  } = usePwaInstall();

  const [showIosTip, setShowIosTip] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  const handleInstallClick = async () => {
    const result = await promptInstall();
    if (result === 'ios') {
      setShowIosTip((prev) => !prev);
    }
  };

  const handleDismiss = () => {
    setShowIosTip(false);
    dismissPrompt();
  };

  const isPublicOrAuthRoute = PUBLIC_OR_AUTH_ROUTES.has(location.pathname);

  // Only render when authenticated, NOT on public/auth routes, not installed/dismissed, and prompt/iOS is available
  if (!user || isPublicOrAuthRoute || isInstalled || dismissed || !canPrompt) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-label={`Install ${appName}`}
      className="fixed bottom-20 md:bottom-5 inset-x-3 md:left-auto md:right-5 md:max-w-sm z-50"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Institute / EduNexa Logo Thumbnail */}
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg border border-slate-100 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center p-1">
            <img
              src={imgError ? '/logo.png' : logoUrl}
              alt={appName}
              onError={() => setImgError(true)}
              className="w-full h-full object-contain rounded-md"
            />
          </div>

          {/* Title & Subtitle */}
          <div className="flex-1 min-w-0">
            <h4 className="text-[13px] sm:text-sm font-semibold text-slate-900 tracking-tight leading-tight line-clamp-1">
              Install {appName}
            </h4>
            <p className="text-[11px] sm:text-xs text-slate-500 leading-snug mt-0.5 line-clamp-1">
              Add to your phone for quick app access
            </p>
          </div>

          {/* Install Button + Close X */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#FFD978]" />
              <span>Install App</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install banner"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* iOS Safari Mini Instruction Tooltip */}
        {showIosTip && isIos && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2 leading-relaxed">
            <Share className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Tap the <strong>Share</strong> button in Safari, then choose{' '}
              <strong>&apos;Add to Home Screen&apos;</strong>.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
