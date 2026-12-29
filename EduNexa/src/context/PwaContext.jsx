import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import useDynamicManifest from '../hooks/useDynamicManifest';
import { updateAppBadge } from '../utils/appBadge';

const PwaContext = createContext(null);
const SESSION_DISMISS_KEY = 'edunexa_pwa_dismissed_session';

function checkIsStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

function checkIsIos() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua);
}

function readSessionDismissed() {
  try {
    return sessionStorage.getItem(SESSION_DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function PwaProvider({ children }) {
  const { user, institute } = useAuth();
  const { appName, shortName, logoUrl } = useDynamicManifest(institute);

  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(() => checkIsStandalone());
  const [isIos] = useState(() => checkIsIos());
  const [dismissed, setDismissed] = useState(() => readSessionDismissed());
  const prevUserIdRef = useRef(user?.id ?? null);

  // Clear per-session dismiss & app badge whenever user logs out or starts a new login session
  useEffect(() => {
    const currentUserId = user?.id ?? null;
    if (prevUserIdRef.current !== currentUserId) {
      prevUserIdRef.current = currentUserId;
      try {
        sessionStorage.removeItem(SESSION_DISMISS_KEY);
      } catch {
        // ignore storage errors
      }
      setDismissed(false);
    }
    if (!currentUserId) {
      updateAppBadge(0);
    }
  }, [user?.id]);

  // Capture beforeinstallprompt & appinstalled globally
  useEffect(() => {
    if (checkIsStandalone()) {
      setIsInstalled(true);
      return;
    }

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
      setDismissed(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const dismissPrompt = useCallback(() => {
    try {
      sessionStorage.setItem(SESSION_DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setDismissed(true);
  }, []);

  const promptInstall = useCallback(async () => {
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setIsInstalled(true);
          setDismissed(true);
          setDeferredPrompt(null);
          return 'accepted';
        }
        setDeferredPrompt(null);
        return 'dismissed';
      } catch (err) {
        console.warn('PWA install prompt error:', err);
        setDeferredPrompt(null);
        return 'error';
      }
    }

    if (isIos) {
      return 'ios';
    }

    return 'unavailable';
  }, [deferredPrompt, isIos]);

  return (
    <PwaContext.Provider
      value={{
        appName,
        shortName,
        logoUrl,
        isInstalled,
        isIos,
        hasNativePrompt: Boolean(deferredPrompt),
        canPrompt: Boolean(deferredPrompt) || isIos,
        dismissed,
        dismissPrompt,
        promptInstall,
        updateAppBadge,
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}

export function usePwaInstall() {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    throw new Error('usePwaInstall must be used within a PwaProvider');
  }
  return ctx;
}
