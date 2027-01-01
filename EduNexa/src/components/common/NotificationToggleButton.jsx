import React, { useState, useEffect } from 'react';
import { Bell, BellOff, Loader2 } from 'lucide-react';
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
  const [hint, setHint] = useState('');

  useEffect(() => {
    let active = true;
    if (!isPushSupported()) return;
    setSupported(true);
    getCurrentPushSubscription().then((sub) => {
      if (active) setEnabled(Boolean(sub));
    });
    return () => {
      active = false;
    };
  }, []);

  if (!supported) return null;

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    setHint('');
    try {
      if (enabled) {
        await disablePushNotifications();
        setEnabled(false);
      } else {
        await enablePushNotifications();
        setEnabled(true);
      }
    } catch (err) {
      setHint(err.message || 'Could not update notifications');
      setTimeout(() => setHint(''), 3500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleToggle}
        disabled={busy}
        title={enabled ? 'Notifications enabled (click to turn off)' : 'Enable class & message notifications'}
        className={`inline-flex items-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
          compact ? 'p-1.5 sm:px-2.5 sm:py-1.5' : 'px-2.5 py-1.5'
        } ${
          enabled
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
        }`}
      >
        {busy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : enabled ? (
          <Bell className="w-3.5 h-3.5 text-emerald-600" />
        ) : (
          <BellOff className="w-3.5 h-3.5 text-slate-500" />
        )}
        <span className={compact ? 'hidden sm:inline' : ''}>
          {enabled ? 'Alerts On' : 'Enable Notifications'}
        </span>
      </button>

      {hint && (
        <div className="absolute right-0 top-full mt-1.5 z-50 w-56 p-2 rounded-lg bg-slate-900 text-white text-[11px] shadow-lg">
          {hint}
        </div>
      )}
    </div>
  );
}
