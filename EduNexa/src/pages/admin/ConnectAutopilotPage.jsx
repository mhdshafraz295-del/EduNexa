import React from 'react';
import { MessageSquare, Bell, ShieldCheck } from 'lucide-react';
import ConnectAutopilotSettingsCard from '../../components/admin/ConnectAutopilotSettingsCard';
import AgentBhaiMascot from '../../components/admin/AgentBhaiMascot';

export default function ConnectAutopilotPage() {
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
