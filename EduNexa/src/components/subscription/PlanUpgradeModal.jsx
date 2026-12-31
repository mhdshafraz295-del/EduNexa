import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/api';
import {
  X,
  Crown,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Archive,
  Send,
  AlertTriangle,
  Lock,
} from 'lucide-react';

export default function PlanUpgradeModal({ isOpen, payload, onClose, onRequestSuccess }) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const isFeatureLock = payload?.code === 'FEATURE_NOT_INCLUDED';
  const resource = payload?.resource || payload?.limit || 'accounts';
  const current = payload?.current;
  const maximum = payload?.maximum;
  const remainingSlots = payload?.remainingSlots;
  const requestedCount = payload?.requestedCount;
  const featureName = payload?.feature ? payload.feature.replace(/_/g, ' ') : null;

  const handleRequestUpgrade = async () => {
    try {
      setSubmitting(true);
      setError('');
      const res = await apiRequest('/subscription/upgrade-request', {
        method: 'POST',
        body: JSON.stringify({
          note: note.trim() || `Upgrade requested after hitting ${isFeatureLock ? featureName : resource} limit.`,
        }),
      });
      if (res.success) {
        setSubmitted(true);
        onRequestSuccess?.();
      }
    } catch (err) {
      if (err.status === 409) {
        setSubmitted(true);
      } else {
        setError(err.message || 'Could not submit upgrade request.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setSubmitted(false);
    setError('');
    setNote('');
    onClose?.();
  };

  const percentage =
    typeof current === 'number' && typeof maximum === 'number' && maximum > 0
      ? Math.min(100, Math.round((current / maximum) * 100))
      : 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-[#0B1120] px-6 py-5 text-white flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F5B841]/20 border border-[#F5B841]/40 flex items-center justify-center shrink-0">
              {isFeatureLock ? (
                <Lock className="w-5 h-5 text-[#FFD978]" />
              ) : (
                <Crown className="w-5 h-5 text-[#FFD978]" />
              )}
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#FFD978]">
                <Sparkles className="w-3 h-3" />
                {isFeatureLock ? 'Pro Feature' : 'Plan Limit Reached'}
              </span>
              <h3 className="text-lg font-extrabold text-white mt-0.5">
                {isFeatureLock
                  ? `Unlock ${featureName || 'Pro Features'}`
                  : `Active ${resource.charAt(0).toUpperCase() + resource.slice(1)} Limit Reached`}
              </h3>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Limit status box */}
          <div className="rounded-xl bg-amber-50 border border-amber-200/80 p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-950 flex-1">
                <p className="font-semibold">
                  {payload?.message ||
                    'You have reached your current Free Plan capacity. Existing accounts remain completely active and unaffected.'}
                </p>
                {!isFeatureLock && typeof current === 'number' && typeof maximum === 'number' && (
                  <div className="mt-3">
                    <div className="flex justify-between text-xs font-bold text-amber-900 mb-1">
                      <span>
                        Active {resource}: {current} / {maximum}
                      </span>
                      {requestedCount > 1 && typeof remainingSlots === 'number' && (
                        <span>
                          {remainingSlots} slot{remainingSlots === 1 ? '' : 's'} left (requested {requestedCount})
                        </span>
                      )}
                    </div>
                    <div className="h-2 rounded-full bg-amber-200/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Paid benefits */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              Included with EduNexa Paid / Pro Plans
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-medium text-slate-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Higher or Unlimited Students & Parents
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Unlimited / Expanded Teachers
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Live MCQ Exams & Auto-Grading
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Community Chat, Stories & Daily Quiz
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Advanced Term Report Cards
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Expanded Cloud Storage
              </li>
            </ul>
          </div>

          {/* Archive tip */}
          {!isFeatureLock && (
            <div className="flex items-start gap-2.5 text-xs text-slate-600 bg-slate-50/70 rounded-xl px-3.5 py-2.5 border border-slate-200/60">
              <Archive className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-800">Need a slot right now?</strong> Archive graduated or inactive accounts
                to immediately free active slots without losing any fee, attendance, or exam history.
              </span>
            </div>
          )}

          {/* Request upgrade action */}
          {submitted ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Upgrade Request Submitted!</p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Super Admin has been notified and will activate your Paid plan shortly. You can also complete bank
                  transfer directly on the Subscription page.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note (e.g., expected student count or preferred plan)..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#F5B841]/50 focus:border-[#0B1120]"
              />
              {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
            </div>
          )}

          {/* Footer actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
            <Link
              to="/admin/subscription"
              onClick={handleClose}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-sm transition-colors"
            >
              <span>View Plans</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            {!submitted && (
              <button
                onClick={handleRequestUpgrade}
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1120] hover:bg-slate-800 text-[#FFD978] font-bold text-sm shadow-sm transition-all disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Submitting...' : 'Request 1-Click Upgrade'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
