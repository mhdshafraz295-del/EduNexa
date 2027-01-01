import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/api';
import {
  Sparkles,
  X,
  Send,
  Loader2,
  Users,
  ExternalLink,
  Crown,
  Check,
  CheckCircle2,
  MessageCircle,
  Bell,
  Calendar,
  Receipt,
  UserCheck,
  RotateCcw,
} from 'lucide-react';

const QUICK_PROMPTS = [
  "Today's classes",
  'Pending fees summary',
  'Draft no-class SMS',
  'Morning briefing & promo post',
];

/**
 * Renders clean inline Markdown (**bold**) without raw asterisks,
 * and keeps time ranges like 18:00 - 19:30 on a single line.
 */
function renderCleanMarkdown(text) {
  const raw = String(text || '');
  const lines = raw.split('\n');
  return lines.map((line, lineIdx) => {
    // Strip leading markdown bullets cleanly
    const cleanLine = line.replace(/^\s*[-*]\s+/, '• ');
    // Split on **bold** segments
    const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
              <strong key={pIdx} className="font-bold">
                {part.slice(2, -2)}
              </strong>
            );
          }
          // Wrap time ranges like 18:00 - 19:30 in whitespace-nowrap
          const timeSegments = part.split(/(\b\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}\b)/g);
          return timeSegments.map((seg, sIdx) =>
            /^\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}$/.test(seg) ? (
              <span key={`${pIdx}-${sIdx}`} className="whitespace-nowrap font-semibold">
                {seg}
              </span>
            ) : (
              <React.Fragment key={`${pIdx}-${sIdx}`}>{seg.replace(/\*\*/g, '')}</React.Fragment>
            )
          );
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export default function AdminAiWidget() {
  const { user, institute } = useAuth();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [usage, setUsage] = useState({ used: 0, limit: 20, remaining: 20 });
  const [limitReached, setLimitReached] = useState(false);

  // Per-card inline action state keyed by unique actionKey (e.g. `sms-2`, `fees-3`, `absent-4`, `class-2-10`, `invite-5-99`)
  // value: { stage: 'idle' | 'confirm' | 'loading' | 'done' | 'error', text?: string }
  const [actionStates, setActionStates] = useState({});

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: "Hi! I'm your EduNexa Admin Operations Agent. Ask me about today's classes, pending fees, attendance, draft & send GSM-7 SMS, or find students in EduNexa Connect (English, Tamil, or Tanglish).",
    },
  ]);

  const scrollRef = useRef(null);
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  useEffect(() => {
    if (!isAdmin || !open) return;
    apiRequest('/ai/admin/usage')
      .then((res) => {
        if (res?.success && res.data) {
          setUsage(res.data);
          setLimitReached(res.data.remaining <= 0);
        }
      })
      .catch(() => {});
  }, [isAdmin, open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, open, actionStates]);

  if (!isAdmin) return null;

  const setCardAction = (key, state) => {
    setActionStates((prev) => ({ ...prev, [key]: state }));
  };

  const sendMessage = async (promptText) => {
    const text = String(promptText ?? input).trim();
    if (!text || sending) return;

    setInput('');
    const historyForApi = messages.slice(-6).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, { role: 'user', text }]);
    setSending(true);

    try {
      const res = await apiRequest('/ai/admin/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          history: historyForApi,
        }),
      });

      if (res?.success && res.data) {
        if (res.data.usage) {
          setUsage(res.data.usage);
          setLimitReached(res.data.usage.remaining <= 0);
        }
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: res.data.reply,
            smsDraft: res.data.smsDraft || null,
            connectStudents: res.data.connectStudents || null,
            todayClasses: res.data.todayClasses || null,
            pendingFees: res.data.pendingFees || null,
            attendanceSummary: res.data.attendanceSummary || null,
          },
        ]);
      }
    } catch (err) {
      if (err?.status === 429 || err?.data?.limitReached) {
        setLimitReached(true);
        if (err?.data) {
          setUsage({
            used: err.data.used ?? usage.limit,
            limit: err.data.limit ?? usage.limit,
            remaining: 0,
          });
        }
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: err?.message || 'Sorry, I could not process that request right now.',
            isError: true,
          },
        ]);
      }
    } finally {
      setSending(false);
    }
  };

  // 1. Direct SMS Broadcast Send (reuses POST /api/sms/bulk — logs to Recent SMS History)
  const executeDirectSmsSend = async (actionKey, smsDraft) => {
    setCardAction(actionKey, { stage: 'loading' });
    try {
      const res = await apiRequest('/sms/bulk', {
        method: 'POST',
        body: JSON.stringify({
          audience: smsDraft.audience || 'ALL_ACTIVE',
          batchId: smsDraft.batchId || undefined,
          message: smsDraft.rawBody || smsDraft.smsText,
        }),
      });
      const sentCount = res?.data?.sent ?? res?.data?.total ?? smsDraft.recipientCount ?? 0;
      const totalCredits = (smsDraft.credits || 1) * (sentCount || 1);
      setCardAction(actionKey, {
        stage: 'done',
        text: `Sent to ${sentCount} ${sentCount === 1 ? 'student' : 'students'}! (${totalCredits} ${
          totalCredits === 1 ? 'credit' : 'credits'
        })`,
      });
    } catch (err) {
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Failed to send SMS.',
      });
    }
  };

  // 2. Direct Class Push Notification
  const executeNotifyClass = async (actionKey, cls) => {
    setCardAction(actionKey, { stage: 'loading' });
    try {
      const res = await apiRequest('/ai/admin/actions/notify-class', {
        method: 'POST',
        body: JSON.stringify({
          classId: cls.classId,
          subject: cls.subject || cls.className,
          startTime: cls.startTime,
        }),
      });
      const count = res?.data?.notifiedStudents ?? 0;
      setCardAction(actionKey, {
        stage: 'done',
        text: `Notified ${count} ${count === 1 ? 'student' : 'students'}!`,
      });
    } catch (err) {
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Failed to notify class.',
      });
    }
  };

  // 3. Direct Unpaid Fee Reminders (reuses POST /api/sms/fee-reminders)
  const executeFeeReminders = async (actionKey) => {
    setCardAction(actionKey, { stage: 'loading' });
    try {
      const res = await apiRequest('/sms/fee-reminders', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const sentCount = res?.data?.sent ?? res?.data?.total ?? 0;
      setCardAction(actionKey, {
        stage: 'done',
        text: `Sent reminders to ${sentCount} ${sentCount === 1 ? 'student' : 'students'}!`,
      });
    } catch (err) {
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Failed to send fee reminders.',
      });
    }
  };

  // 4. Direct Alert Absent Students (SMS + Push)
  const executeAlertAbsent = async (actionKey, date) => {
    setCardAction(actionKey, { stage: 'loading' });
    try {
      const res = await apiRequest('/ai/admin/actions/alert-absent', {
        method: 'POST',
        body: JSON.stringify({ date }),
      });
      const total = res?.data?.total ?? 0;
      setCardAction(actionKey, {
        stage: 'done',
        text: `Alerted ${total} absent ${total === 1 ? 'student' : 'students'}!`,
      });
    } catch (err) {
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Failed to alert absent students.',
      });
    }
  };

  // 5. Direct Connect Student Invite
  const executeInviteConnectStudent = async (actionKey, student) => {
    setCardAction(actionKey, { stage: 'loading' });
    try {
      await apiRequest('/ai/admin/actions/invite-connect-student', {
        method: 'POST',
        body: JSON.stringify({ connectStudentId: student.id }),
      });
      setCardAction(actionKey, { stage: 'done', text: 'Invited!' });
    } catch (err) {
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Invite failed',
      });
    }
  };

  const upgradeWaUrl = `https://wa.me/94768700546?text=${encodeURIComponent(
    `Hi EduNexa team! I would like to upgrade "${institute?.name || 'my institute'}" to EduNexa AI Pro for higher daily AI limits.`
  )}`;

  return (
    <>
      {/* Floating Deep-Navy & Amber Sparkle Launcher */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open EduNexa AI Assistant"
          className="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-[#0F172A] hover:bg-slate-800 text-white shadow-xl border-2 border-[#F5B700]/70 flex items-center justify-center transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer"
        >
          <Sparkles className="w-6 h-6 text-[#F5B700]" />
        </button>
      )}

      {/* Slide-Up Chat Drawer */}
      {open && (
        <div className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:right-5 sm:bottom-5 z-50 sm:w-[410px] max-h-[85dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
          {/* Deep-Navy Header */}
          <div className="shrink-0 bg-[#0F172A] text-white px-4 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/10 border border-[#F5B700]/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-4.5 h-4.5 text-[#F5B700]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate leading-tight">
                  EduNexa AI Assistant
                </h3>
                <p className="text-[11px] text-slate-300 truncate">Admin Operations Agent</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2.5 py-1 rounded-full bg-[#F5B700]/20 border border-[#F5B700]/50 text-[#FFD978] text-[10px] font-bold whitespace-nowrap">
                {usage.remaining}/{usage.limit} left today
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close AI Assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 4 Horizontal Pill Quick-Prompt Chips */}
          <div className="shrink-0 px-3 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending || limitReached}
                onClick={() => sendMessage(prompt)}
                className="px-3 py-1 rounded-full bg-white hover:bg-[#0F172A] hover:text-white border border-slate-200 text-[11px] font-semibold text-slate-700 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Chat Feed */}
          <div
            ref={scrollRef}
            className="flex-1 min-h-[260px] overflow-y-auto overscroll-contain p-3.5 space-y-3 bg-[#F8FAFC]"
          >
            {messages.map((msg, idx) => {
              const smsKey = `sms-${idx}`;
              const smsState = actionStates[smsKey] || { stage: 'idle' };

              const feesKey = `fees-${idx}`;
              const feesState = actionStates[feesKey] || { stage: 'idle' };

              const absentKey = `absent-${idx}`;
              const absentState = actionStates[absentKey] || { stage: 'idle' };

              return (
                <div
                  key={idx}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} space-y-2`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0F172A] text-white rounded-br-sm whitespace-pre-wrap'
                        : msg.isError
                        ? 'bg-rose-50 text-rose-700 border border-rose-200 rounded-bl-sm'
                        : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm shadow-2xs'
                    }`}
                  >
                    {msg.role === 'user' ? msg.text : renderCleanMarkdown(msg.text)}
                  </div>

                  {/* 1. SMS DRAFT CARD (Direct Auto-Send with Inline Confirm) */}
                  {msg.smsDraft && (
                    <div className="w-full max-w-[96%] rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2.5">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <span>GSM-7 SMS Draft</span>
                        <span className="font-mono text-slate-700">
                          {msg.smsDraft.charCount} chars • {msg.smsDraft.credits} credit
                          {msg.smsDraft.credits === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px] font-mono text-slate-900 whitespace-pre-wrap leading-relaxed">
                        {msg.smsDraft.smsText}
                      </div>

                      {smsState.stage === 'done' ? (
                        <div className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{smsState.text}</span>
                        </div>
                      ) : smsState.stage === 'loading' ? (
                        <button
                          type="button"
                          disabled
                          className="w-full py-2 rounded-xl bg-blue-600/80 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                        >
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Sending...</span>
                        </button>
                      ) : smsState.stage === 'confirm' ? (
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                          <p className="text-[11px] font-semibold text-slate-800">
                            Send to{' '}
                            <strong>{msg.smsDraft.recipientCount ?? 0}</strong>{' '}
                            {msg.smsDraft.recipientCount === 1 ? 'recipient' : 'recipients'} (
                            <strong>
                              {(msg.smsDraft.credits || 1) * (msg.smsDraft.recipientCount || 0)}
                            </strong>{' '}
                            credits)?
                          </p>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setCardAction(smsKey, { stage: 'idle' })}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => executeDirectSmsSend(smsKey, msg.smsDraft)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Confirm &amp; Send
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {smsState.stage === 'error' && (
                            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                              <span className="truncate">{smsState.text}</span>
                              <button
                                type="button"
                                onClick={() => executeDirectSmsSend(smsKey, msg.smsDraft)}
                                className="inline-flex items-center gap-1 font-bold underline shrink-0 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Retry
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => setCardAction(smsKey, { stage: 'confirm' })}
                            className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Send SMS Now
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 2. TODAY'S CLASSES CARD (Inline Push & Draft SMS) */}
                  {msg.todayClasses && Array.isArray(msg.todayClasses.classes) && msg.todayClasses.classes.length > 0 && (
                    <div className="w-full max-w-[96%] rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <span className="inline-flex items-center gap-1 text-slate-900">
                          <Calendar className="w-3.5 h-3.5 text-[#F5B700]" />
                          Today&apos;s Classes ({msg.todayClasses.totalClasses})
                        </span>
                        <span>{msg.todayClasses.date}</span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {msg.todayClasses.classes.map((cls, cIdx) => {
                          const clsKey = `class-${idx}-${cls.sessionId || cIdx}`;
                          const clsState = actionStates[clsKey] || { stage: 'idle' };
                          return (
                            <div key={clsKey} className="py-2 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {cls.subject || cls.className}
                                </p>
                                <span className="text-[10px] font-mono font-semibold text-slate-700 whitespace-nowrap shrink-0">
                                  {cls.startTime} - {cls.endTime}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] text-slate-500 truncate">
                                  {cls.className} · {cls.type}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {clsState.stage === 'done' ? (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                      {clsState.text}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={clsState.stage === 'loading'}
                                      onClick={() => executeNotifyClass(clsKey, cls)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-semibold disabled:opacity-50 cursor-pointer"
                                    >
                                      {clsState.stage === 'loading' ? (
                                        <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                      ) : (
                                        <Bell className="w-2.5 h-2.5 text-[#F5B700]" />
                                      )}
                                      Notify Push
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={sending || limitReached}
                                    onClick={() =>
                                      sendMessage(
                                        `Draft a short GSM-7 SMS reminder for ${cls.subject || cls.className} today at ${cls.startTime}.`
                                      )
                                    }
                                    className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-semibold disabled:opacity-50 cursor-pointer"
                                  >
                                    Draft SMS
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3. PENDING FEES CARD (1-Click Auto Fee Reminder) */}
                  {msg.pendingFees && (
                    <div className="w-full max-w-[96%] rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-900">
                        <Receipt className="w-3.5 h-3.5 text-[#F5B700]" />
                        Pending Fees Summary
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                          <div className="text-[10px] text-slate-500">Unpaid Students</div>
                          <div className="text-sm font-bold text-slate-900">
                            {msg.pendingFees.unpaidStudentCount}
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                          <div className="text-[10px] text-slate-500">Total Pending</div>
                          <div className="text-sm font-bold text-slate-900">
                            LKR {Number(msg.pendingFees.totalPendingLkr || 0).toLocaleString()}
                          </div>
                        </div>
                      </div>

                      {msg.pendingFees.unpaidStudentCount > 0 && (
                        <>
                          {feesState.stage === 'done' ? (
                            <div className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{feesState.text}</span>
                            </div>
                          ) : feesState.stage === 'loading' ? (
                            <button
                              type="button"
                              disabled
                              className="w-full py-2 rounded-xl bg-blue-600/80 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                            >
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Sending Reminders...</span>
                            </button>
                          ) : feesState.stage === 'confirm' ? (
                            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-700">
                                Send SMS to {msg.pendingFees.unpaidStudentCount} unpaid?
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setCardAction(feesKey, { stage: 'idle' })}
                                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[10px] font-semibold text-slate-600 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => executeFeeReminders(feesKey)}
                                  className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Confirm &amp; Send
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              {feesState.stage === 'error' && (
                                <p className="text-[11px] text-rose-600 font-medium">{feesState.text}</p>
                              )}
                              <button
                                type="button"
                                onClick={() => setCardAction(feesKey, { stage: 'confirm' })}
                                className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Send Fee Reminders (SMS)
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* 4. ATTENDANCE SUMMARY CARD (1-Click Alert Absent Students) */}
                  {msg.attendanceSummary && (
                    <div className="w-full max-w-[96%] rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2.5">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-900">
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-[#F5B700]" />
                          Attendance ({msg.attendanceSummary.date})
                        </span>
                        <span className="text-slate-500">
                          {msg.attendanceSummary.sessionsMarked} sessions
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                          <div className="text-[10px] text-emerald-700 font-semibold">Present</div>
                          <div className="text-sm font-bold text-emerald-900">
                            {msg.attendanceSummary.presentCount}
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-rose-50/70 border border-rose-200/70">
                          <div className="text-[10px] text-rose-700 font-semibold">Absent</div>
                          <div className="text-sm font-bold text-rose-900">
                            {msg.attendanceSummary.absentCount}
                          </div>
                        </div>
                      </div>

                      {Array.isArray(msg.attendanceSummary.absentNames) &&
                        msg.attendanceSummary.absentNames.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {msg.attendanceSummary.absentNames.slice(0, 8).map((n, nIdx) => (
                              <span
                                key={nIdx}
                                className="px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-medium text-slate-700"
                              >
                                {n}
                              </span>
                            ))}
                          </div>
                        )}

                      {msg.attendanceSummary.absentCount > 0 && (
                        <>
                          {absentState.stage === 'done' ? (
                            <div className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>{absentState.text}</span>
                            </div>
                          ) : absentState.stage === 'loading' ? (
                            <button
                              type="button"
                              disabled
                              className="w-full py-2 rounded-xl bg-blue-600/80 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                            >
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Alerting...</span>
                            </button>
                          ) : absentState.stage === 'confirm' ? (
                            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-700">
                                Alert {msg.attendanceSummary.absentCount} absent?
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setCardAction(absentKey, { stage: 'idle' })}
                                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[10px] font-semibold text-slate-600 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => executeAlertAbsent(absentKey, msg.attendanceSummary.date)}
                                  className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Confirm &amp; Send
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              {absentState.stage === 'error' && (
                                <p className="text-[11px] text-rose-600 font-medium">{absentState.text}</p>
                              )}
                              <button
                                type="button"
                                onClick={() => setCardAction(absentKey, { stage: 'confirm' })}
                                className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Bell className="w-3.5 h-3.5" />
                                Alert Absent Students
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* 5. CONNECT STUDENT RESULTS CARD (Direct Inline Invite) */}
                  {msg.connectStudents && Array.isArray(msg.connectStudents.students) && (
                    <div className="w-full max-w-[96%] rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Users className="w-3.5 h-3.5 text-[#F5B700]" />
                        <span>
                          Found {msg.connectStudents.count} Student
                          {msg.connectStudents.count === 1 ? '' : 's'} in EduNexa Connect
                        </span>
                      </div>
                      {msg.connectStudents.students.length === 0 ? (
                        <p className="text-[11px] text-slate-500">No matching students found yet.</p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {msg.connectStudents.students.map((st) => {
                            const invKey = `invite-${idx}-${st.id}`;
                            const invState = actionStates[invKey] || { stage: 'idle' };
                            return (
                              <div
                                key={st.id}
                                className="py-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 truncate">
                                    {st.name}
                                  </p>
                                  <p className="text-[10px] text-slate-500 truncate">
                                    {st.district} · {st.subject}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {invState.stage === 'done' ? (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                      Invited!
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={invState.stage === 'loading'}
                                      onClick={() => executeInviteConnectStudent(invKey, st)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold disabled:opacity-50 cursor-pointer"
                                    >
                                      {invState.stage === 'loading' ? (
                                        <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                      ) : (
                                        <Send className="w-2.5 h-2.5" />
                                      )}
                                      Invite
                                    </button>
                                  )}
                                  <a
                                    href={st.profileUrl || '/connect'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700"
                                    title="Open in EduNexa Connect"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F172A]" />
                <span>Thinking...</span>
              </div>
            )}

            {/* Paywall Card on 429 */}
            {limitReached && (
              <div className="rounded-2xl bg-[#0F172A] text-white p-4 space-y-3 border border-[#F5B700]/40">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[#F5B700]" />
                  <h4 className="text-xs font-bold">Upgrade to EduNexa AI Pro</h4>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  You&apos;ve used all {usage.limit} daily AI messages for today. Upgrade to EduNexa AI Pro for higher daily limits and priority automation.
                </p>
                <a
                  href={upgradeWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 rounded-xl bg-[#F5B700] hover:bg-amber-400 text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Upgrade via WhatsApp
                </a>
              </div>
            )}
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="shrink-0 p-2.5 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              disabled={sending || limitReached}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                limitReached
                  ? 'Daily AI limit reached'
                  : 'Ask anything (English, Tamil, Tanglish)...'
              }
              className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F172A] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || limitReached || !input.trim()}
              className="p-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white disabled:opacity-45 cursor-pointer shrink-0"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5 text-[#F5B700]" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
