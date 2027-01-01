import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquare,
  Bell,
  ShieldCheck,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Activity,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import ConnectAutopilotSettingsCard from '../../components/admin/ConnectAutopilotSettingsCard';
import AgentBhaiMascot from '../../components/admin/AgentBhaiMascot';

function formatActivityTime(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    const diffMin = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export default function ConnectAutopilotPage() {
  const [activity, setActivity] = useState({
    linked: false,
    autoRepliedToday: 0,
    needsAdminReply: 0,
    recentActivities: [],
  });
  const [loadingActivity, setLoadingActivity] = useState(true);

  const loadActivity = useCallback(async () => {
    setLoadingActivity(true);
    try {
      const res = await apiRequest('/ai/admin/connect-activity');
      if (res?.success && res.data) {
        setActivity({
          linked: Boolean(res.data.linked),
          autoRepliedToday: Number(res.data.autoRepliedToday || 0),
          needsAdminReply: Number(res.data.needsAdminReply || 0),
          recentActivities: Array.isArray(res.data.recentActivities)
            ? res.data.recentActivities
            : [],
        });
      }
    } catch {
      // non-blocking
    } finally {
      setLoadingActivity(false);
    }
  }, []);

  useEffect(() => {
    loadActivity();
    const onLinkChanged = () => loadActivity();
    window.addEventListener('edunexa:connect-link-changed', onLinkChanged);
    return () => window.removeEventListener('edunexa:connect-link-changed', onLinkChanged);
  }, [loadActivity]);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#0B132B] border border-[#A78BFA]/40 flex items-center justify-center shadow-xs shrink-0 overflow-hidden">
            <AgentBhaiMascot state="idle" size="sm" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-tight">Connect Auto-Pilot</h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Link your EduNexa Connect teacher account for instant AI inquiry replies, booking SMS confirmations, and 24-hour lead follow-ups.
            </p>
          </div>
        </div>
      </div>

      {/* Main Connect Link & Auto-Pilot Controls Card */}
      <ConnectAutopilotSettingsCard />

      {/* Live Recent AI Activity Log (100% Real DB Data) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent AI Activity</h2>
              <p className="text-xs text-slate-500">
                Live Auto-Pilot replies and inquiries flagged for your attention.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
              <CheckCircle2 className="w-3 h-3" />
              {activity.autoRepliedToday} Auto-Replied Today
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              <AlertTriangle className="w-3 h-3" />
              {activity.needsAdminReply} Needs Admin Reply
            </span>
            <button
              type="button"
              onClick={loadActivity}
              disabled={loadingActivity}
              className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh activity"
              aria-label="Refresh AI activity"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingActivity ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loadingActivity && activity.recentActivities.length === 0 ? (
          <div className="space-y-2.5 py-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : activity.recentActivities.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <p className="text-xs font-semibold text-slate-700">
              {activity.linked ? 'No AI Auto-Pilot activity yet' : 'Link your Connect account to track AI activity'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {activity.linked
                ? 'When students message you on EduNexa Connect, Agent Bhai replies and handoff alerts will appear here in real time.'
                : 'Once linked and enabled, every automated reply and admin handoff request will be logged here.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {activity.recentActivities.map((item) => {
              const needsReply = item.status === 'Needs Admin Reply';
              return (
                <div
                  key={`${item.studentId}-${item.timestamp}`}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">{item.studentName}</span>
                      {item.district && (
                        <span className="text-[10px] font-medium text-slate-500">
                          • {item.district}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                        <Clock className="w-2.5 h-2.5" />
                        {formatActivityTime(item.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      &ldquo;{item.querySnippet}&rdquo;
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                        needsReply
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {needsReply ? (
                        <AlertTriangle className="w-3 h-3" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3" />
                      )}
                      {item.status}
                    </span>

                    <a
                      href="/connect"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold whitespace-nowrap transition-colors"
                      title="Open in EduNexa Connect"
                    >
                      <span>Open Chat</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* How Auto-Pilot Works */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <MessageSquare className="w-4 h-4 text-violet-600 shrink-0" />
            <span>Instant AI Inquiry Replies</span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Automatically answers student questions on EduNexa Connect using your real institute subjects, fees, and weekly schedule.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <Bell className="w-4 h-4 text-amber-500 shrink-0" />
            <span>Booking SMS &amp; Push Alerts</span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Sends an instant GSM-7 confirmation SMS to the student and a push notification alert to your admin dashboard on every new booking.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Take Over Anytime</span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Complex or discount requests are flagged as <strong>Needs Admin Reply</strong>, and you can pause AI in any chat thread with one tap.
          </p>
        </div>
      </div>
    </div>
  );
}
