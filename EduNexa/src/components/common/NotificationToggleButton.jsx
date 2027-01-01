import React, { useState, useEffect, useRef } from 'react';
import { Bell, BellOff, Loader2, X } from 'lucide-react';
import {
  isPushSupported,
  getCurrentPushSubscription,
  enablePushNotifications,
  disablePushNotifications,
} from '../../utils/pushNotifications';

export default function NotificationToggleButton({ compact = false }) {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const timerRef = useRef(null);

  useEffect(() => {
    let active = true;
    if (!isPushSupported()) return;
    setSupported(true);
    getCurrentPushSubscription()
      .then((sub) => {
        if (active) setEnabled(Boolean(sub));
      })
      .catch(() => {});
    return () => {
      active = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!supported) return null;

  const showNotice = (msg) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToastMsg(msg);
    timerRef.current = setTimeout(() => {
      setToastMsg('');
      timerRef.current = null;
    }, 4500);
  };

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    setToastMsg('');
    try {
      if (enabled) {
        await disablePushNotifications();
        setEnabled(false);
      } else {
        await enablePushNotifications();
        setEnabled(true);
      }
    } catch (err) {
      // Only shown when user explicitly taps the bell icon
      showNotice(err?.message || 'Could not update notifications.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleToggle}
        disabled={busy}
        title={enabled ? 'Notifications enabled (click to turn off)' : 'Enable class & message notifications'}
        aria-label={enabled ? 'Disable notifications' : 'Enable notifications'}
        className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
          compact ? 'w-8 h-8 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5' : 'px-2.5 py-1.5'
        } ${
          enabled
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
        }`}
      >
        {busy ? (
          <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin shrink-0" />
        ) : enabled ? (
          <Bell className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-600 shrink-0" />
        ) : (
          <BellOff className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0" />
        )}
        <span className={compact ? 'hidden sm:inline whitespace-nowrap' : 'whitespace-nowrap'}>
          {enabled ? 'Alerts On' : 'Enable Notifications'}
        </span>
      </button>

      {/* Clean, dismissible bottom toast — never auto-shown on load and never covers headers */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] sm:max-w-sm"
        >
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-900 text-white text-xs shadow-lg border border-slate-700">
            <BellOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="leading-snug">{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="p-0.5 rounded text-slate-400 hover:text-white shrink-0 cursor-pointer"
              aria-label="Dismiss notification message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
