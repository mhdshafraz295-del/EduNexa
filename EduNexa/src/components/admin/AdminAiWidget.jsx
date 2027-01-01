import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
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
  MessageCircle,
} from 'lucide-react';

const QUICK_PROMPTS = [
  "Today's classes",
  'Pending fees summary',
  'Draft no-class SMS',
  'Morning briefing & promo post',
];

export default function AdminAiWidget() {
  const { user, institute } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [usage, setUsage] = useState({ used: 0, limit: 20, remaining: 20 });
  const [limitReached, setLimitReached] = useState(false);
  const [confirmSmsIdx, setConfirmSmsIdx] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: "Hi! I'm your EduNexa Admin Operations Agent. Ask me about today's classes, pending fees, attendance, draft a GSM-7 SMS, or find students in EduNexa Connect (English, Tamil, or Tanglish).",
    },
  ]);

  const scrollRef = useRef(null);

  // Strictly Admin / Super Admin only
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
  }, [messages, sending, open]);

  if (!isAdmin) return null;

  const sendMessage = async (promptText) => {
    const text = String(promptText ?? input).trim();
    if (!text || sending) return;

    setInput('');
    setConfirmSmsIdx(null);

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

  const handleOpenSmsBroadcast = (smsDraft) => {
    try {
      sessionStorage.setItem('edunexa_sms_prefill', smsDraft.rawBody || smsDraft.smsText || '');
    } catch {
      // ignore storage errors
    }
    setConfirmSmsIdx(null);
    setOpen(false);
    navigate('/admin/sms');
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
        <div className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:right-5 sm:bottom-5 z-50 sm:w-[400px] max-h-[84dvh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]">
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
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} space-y-2`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#0F172A] text-white rounded-br-sm'
                      : msg.isError
                      ? 'bg-rose-50 text-rose-700 border border-rose-200 rounded-bl-sm'
                      : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm shadow-2xs'
                  }`}
                >
                  {msg.text}
                </div>

                {/* SMS Draft Card */}
                {msg.smsDraft && (
                  <div className="w-full max-w-[94%] rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2.5">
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

                    {confirmSmsIdx === idx ? (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] font-semibold text-slate-600">
                          Open in SMS Broadcast?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmSmsIdx(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenSmsBroadcast(msg.smsDraft)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Confirm
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmSmsIdx(idx)}
                        className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Send SMS
                      </button>
                    )}
                  </div>
                )}

                {/* Connect Student Results Card */}
                {msg.connectStudents && Array.isArray(msg.connectStudents.students) && (
                  <div className="w-full max-w-[94%] rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2">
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
                        {msg.connectStudents.students.map((st) => (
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
                            <a
                              href={st.profileUrl || '/connect'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-[#0F172A] hover:text-white text-[10px] font-bold text-slate-800 shrink-0 transition-colors"
                            >
                              View
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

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
