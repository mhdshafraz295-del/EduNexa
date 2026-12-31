import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getInitials } from './connectConstants';
import { connectRequest } from './connectApi';
import { ArrowLeft, Send, Users } from 'lucide-react';

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ConnectCircleChatModal({
  circle,
  currentUser,
  onClose,
  showToast,
}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  const fetchMessages = useCallback(
    async (silent = false) => {
      if (!circle?.id) return;
      try {
        if (!silent) setLoading(true);
        const res = await connectRequest(`/circles/${circle.id}/messages`);
        if (res.success) {
          setMessages(res.data || []);
        }
      } catch (err) {
        if (!silent) {
          showToast?.(err.message || 'Could not load circle messages', 'error');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [circle?.id, showToast]
  );

  useEffect(() => {
    if (!circle?.id) return;
    fetchMessages(false);
    const interval = setInterval(() => fetchMessages(true), 4000);
    return () => clearInterval(interval);
  }, [circle?.id, fetchMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!circle) return null;

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    try {
      setSending(true);
      const res = await connectRequest(`/circles/${circle.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: text }),
      });
      if (res.success && res.data) {
        setMessages((prev) => [...prev, res.data]);
        setDraft('');
      }
    } catch (err) {
      showToast?.(err.message || 'Failed to send message', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex justify-center">
      <div className="w-full md:max-w-md h-[100dvh] bg-white md:border-x md:border-slate-200 flex flex-col overflow-hidden">
        {/* Pinned Header */}
        <div className="shrink-0 px-3.5 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 -ml-1 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-xs font-bold text-[#0F172A] truncate">{circle.name}</h3>
                <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#0F172A] shrink-0">
                  #{circle.subject}
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] inline-flex items-center gap-1 mt-0.5">
                <Users className="w-3 h-3" />
                <span>
                  {circle.membersCount || 1} member{circle.membersCount === 1 ? '' : 's'} • {circle.district}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Messages Area */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-2.5 bg-[#F8FAFC]">
          {loading ? (
            <div className="py-10 flex justify-center">
              <div className="w-5 h-5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : messages.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <p className="text-xs font-bold text-[#0F172A]">Welcome to {circle.name}</p>
              <p className="text-[11px] text-[#64748B] max-w-xs mx-auto">
                No messages yet. Say hello or share a study question with the circle.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = currentUser && msg.senderId === currentUser.id;
              const isApprovedTeacher =
                msg.sender?.role === 'TEACHER' &&
                msg.sender?.teacherApprovalStatus === 'APPROVED';

              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  {!isMe && (
                    msg.sender?.avatarUrl ? (
                      <img
                        src={msg.sender.avatarUrl}
                        alt={msg.sender.name}
                        className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-white border border-slate-200 text-[#0F172A] flex items-center justify-center text-[10px] font-bold shrink-0">
                        {getInitials(msg.sender?.name)}
                      </div>
                    )
                  )}

                  <div
                    className={`max-w-[78%] rounded-2xl px-3 py-2 text-xs leading-relaxed border ${
                      isMe
                        ? 'bg-[#0F172A] text-white border-[#0F172A] rounded-br-md'
                        : 'bg-slate-100 text-[#0F172A] border-slate-200 rounded-bl-md'
                    }`}
                  >
                    {!isMe && (
                      <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                        <span className="text-[10px] font-bold text-[#0F172A]">
                          {msg.sender?.name || 'Member'}
                        </span>
                        {isApprovedTeacher && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-white border border-slate-200 text-[9px] font-bold uppercase text-[#0F172A]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
                            Teacher
                          </span>
                        )}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                    <p
                      className={`text-[9px] mt-1 text-right ${
                        isMe ? 'text-slate-300' : 'text-[#64748B]'
                      }`}
                    >
                      {formatTime(msg.createdAt)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Pinned Bottom Composer */}
        <form
          onSubmit={handleSend}
          className="shrink-0 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message circle..."
            className="flex-1 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            className="p-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white disabled:opacity-40 transition-colors"
            aria-label="Send circle message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
