import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../../services/api';
import { Link2, Unlink, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import AgentBhaiMascot from './AgentBhaiMascot';

export default function ConnectAutopilotSettingsCard() {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState({ linked: false, connectAccount: null, suggestedMatch: null });
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/ai/admin/connect-link');
      if (res?.success && res.data) {
        setStatus(res.data);
        if (!res.data.linked && res.data.suggestedMatch?.email && !identifier) {
          setIdentifier(res.data.suggestedMatch.email);
        }
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  }, [identifier]);

  useEffect(() => {
    loadStatus();
  }, []);

  const handleLink = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!identifier.trim() || !password) {
      setError('Enter your EduNexa Connect teacher email/phone and password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/ai/admin/connect-link', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      if (res?.success) {
        setPassword('');
        setSuccessMsg('EduNexa Connect account linked securely!');
        window.dispatchEvent(new CustomEvent('edunexa:connect-link-changed', { detail: { linked: true } }));
        loadStatus();
      }
    } catch (err) {
      setError(err?.message || 'Failed to link Connect account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAutopilot = async () => {
    if (!status.connectAccount || toggling) return;
    setError('');
    setSuccessMsg('');
    setToggling(true);
    try {
      const nextVal = !status.connectAccount.aiAutoReplyEnabled;
      const res = await apiRequest('/ai/admin/connect-link/autopilot', {
        method: 'PATCH',
        body: JSON.stringify({ enabled: nextVal }),
      });
      if (res?.success) {
        setStatus((prev) => ({
          ...prev,
          connectAccount: prev.connectAccount
            ? { ...prev.connectAccount, aiAutoReplyEnabled: nextVal }
            : null,
        }));
        setSuccessMsg(nextVal ? 'AI Auto-Reply is now ON.' : 'AI Auto-Reply paused.');
      }
    } catch (err) {
      setError(err?.message || 'Could not update AI Auto-Reply setting.');
    } finally {
      setToggling(false);
    }
  };

  const handleUnlink = async () => {
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      await apiRequest('/ai/admin/connect-link', { method: 'DELETE' });
      setSuccessMsg('EduNexa Connect account unlinked.');
      window.dispatchEvent(new CustomEvent('edunexa:connect-link-changed', { detail: { linked: false } }));
      loadStatus();
    } catch (err) {
      setError(err?.message || 'Could not unlink Connect account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#0B132B] border border-[#A78BFA]/40 flex items-center justify-center shrink-0 overflow-hidden">
            <AgentBhaiMascot state="idle" size="sm" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              EduNexa Connect Link &amp; AI Auto-Pilot
            </h2>
            <p className="text-xs text-slate-500">
              Link your Connect teacher profile for instant AI inquiry replies, booking confirmations &amp; 24h lead tracking.
            </p>
          </div>
        </div>
        {status.linked && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Linked
          </span>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="py-4 flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          Checking EduNexa Connect link...
        </div>
      ) : status.linked && status.connectAccount ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900">{status.connectAccount.name}</p>
              <p className="text-xs text-slate-600">
                {status.connectAccount.email} · {status.connectAccount.district} ({status.connectAccount.medium} Medium)
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleUnlink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <Unlink className="w-3.5 h-3.5" />
              Unlink
            </button>
          </div>

          {/* AI Auto-Reply ON/OFF Toggle */}
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-slate-900">AI Auto-Reply for Student Inquiries</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Automatically answers Connect student chats using only your real classes, fees, and schedules (English, Tamil, Tanglish). You can click <strong>Take Over</strong> anytime in Connect Chat.
              </p>
            </div>
            <button
              type="button"
              disabled={toggling}
              onClick={handleToggleAutopilot}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 cursor-pointer disabled:opacity-50 ${
                status.connectAccount.aiAutoReplyEnabled ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
              role="switch"
              aria-checked={Boolean(status.connectAccount.aiAutoReplyEnabled)}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                  status.connectAccount.aiAutoReplyEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleLink} className="space-y-3">
          {status.suggestedMatch && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Suggested Connect account found: <strong>{status.suggestedMatch.name}</strong> ({status.suggestedMatch.email}). Enter its Connect password below to verify and link.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Connect Teacher Email or Phone
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="teacher@example.com or 07X..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:bg-white focus:border-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Connect Account Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Verify ownership"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:bg-white focus:border-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 text-[#F59E0B]" />
              {submitting ? 'Linking...' : 'Link Connect Account'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
