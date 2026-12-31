import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getInitials } from './connectConstants';
import { connectRequest } from './connectApi';
import { ArrowLeft, Send, Users, CornerUpLeft, X, Clock } from 'lucide-react';

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const SWIPE_MAX = 64;
const SWIPE_THRESHOLD = 48;

const CircleMessageRow = React.memo(function CircleMessageRow({
  msg,
  isMe,
  currentUser,
  isHighlighted,
  onReply,
  onJumpToMessage,
  onOpenTeacherProfile,
}) {
  const [dragX, setDragX] = useState(0);
  const touchStartRef = useRef({ x: 0, y: 0, active: false, lockedAxis: null });

  const isApprovedTeacher =
    msg.sender?.role === 'TEACHER' &&
    msg.sender?.teacherApprovalStatus === 'APPROVED';

  const handleTouchStart = (e) => {
    const t = e.touches?.[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY, active: true, lockedAxis: null };
  };

  const handleTouchMove = (e) => {
    const st = touchStartRef.current;
    if (!st.active) return;
    const t = e.touches?.[0];
    if (!t) return;
    const dx = t.clientX - st.x;
    const dy = t.clientY - st.y;

    if (!st.lockedAxis) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        st.lockedAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      } else {
        return;
      }
    }
    if (st.lockedAxis !== 'x') return;

    if (dx > 0) {
      const clamped = Math.min(SWIPE_MAX, dx * 0.85);
      setDragX(clamped);
    } else {
      setDragX(0);
    }
  };

  const handleTouchEnd = () => {
    const st = touchStartRef.current;
    if (!st.active) return;
    st.active = false;
    if (dragX >= SWIPE_THRESHOLD) {
      onReply?.(msg);
    }
    setDragX(0);
  };

  const senderAvatar = isMe ? currentUser?.avatarUrl : msg.sender?.avatarUrl;
  const senderName = isMe ? currentUser?.name : msg.sender?.name || 'Member';

  const renderAvatar = () => {
    const clickableTeacher = !isMe && isApprovedTeacher && msg.sender?.id;
    const inner = senderAvatar ? (
      <img
        src={senderAvatar}
        alt={senderName}
        className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
      />
    ) : (
      <div
        className={`w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-[10px] font-bold shrink-0 ${
          isMe ? 'bg-[#0F172A] text-white' : 'bg-slate-200 text-[#0F172A]'
        }`}
      >
        {getInitials(senderName)}
      </div>
    );

    if (clickableTeacher) {
      return (
        <button
          type="button"
          onClick={() => onOpenTeacherProfile?.(msg.sender)}
          className="shrink-0 rounded-full focus:outline-none hover:opacity-85 transition-opacity"
          aria-label={`View ${senderName}'s profile`}
        >
          {inner}
        </button>
      );
    }
    return inner;
  };

  return (
    <div
      id={`circle-msg-${msg.id}`}
      className={`relative group rounded-2xl transition-colors duration-300 ${
        isHighlighted ? 'bg-[#F5B700]/15' : ''
      }`}
    >
      {/* Revealed Swipe Reply Icon */}
      <div
        className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 flex items-center justify-center transition-opacity"
        style={{
          opacity: Math.min(1, dragX / SWIPE_THRESHOLD),
          transform: `translateY(-50%) scale(${0.75 + Math.min(0.25, (dragX / SWIPE_THRESHOLD) * 0.25)})`,
        }}
      >
        <div className="w-7 h-7 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-[#0F172A]">
          <CornerUpLeft className="w-3.5 h-3.5" />
        </div>
      </div>

      {/* Swipeable Row */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={{
          transform: dragX > 0 ? `translateX(${dragX}px)` : 'translateX(0px)',
          transition: dragX === 0 ? 'transform 160ms ease-out' : 'none',
        }}
        className={`will-change-transform flex items-end gap-2 ${
          isMe ? 'justify-end' : 'justify-start'
        }`}
      >
        {/* Other User DP (Left) */}
        {!isMe && renderAvatar()}

        {/* Desktop Reply Action (Left of own bubble) */}
        {isMe && !msg.isPending && (
          <button
            type="button"
            onClick={() => onReply?.(msg)}
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-full text-[#64748B] hover:text-[#0F172A] hover:bg-slate-200/70 transition-opacity shrink-0"
            aria-label="Reply to message"
            title="Reply"
          >
            <CornerUpLeft className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Message Bubble */}
        <div
          className={`max-w-[74%] rounded-2xl px-3 py-2 text-xs leading-relaxed border ${
            isMe
              ? 'bg-[#0F172A] text-white border-[#0F172A] rounded-br-md'
              : 'bg-slate-100 text-[#0F172A] border-slate-200 rounded-bl-md'
          } ${msg.isPending ? 'opacity-80' : ''}`}
        >
          {/* Sender Header (Others) */}
          {!isMe && (
            <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
              <span className="text-[10px] font-bold text-[#0F172A]">{senderName}</span>
              {isApprovedTeacher && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-white border border-slate-200 text-[9px] font-bold uppercase text-[#0F172A]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
                  Teacher
                </span>
              )}
            </div>
          )}

          {/* Quoted Reply Box */}
          {msg.replyTo && (
            <button
              type="button"
              onClick={() => onJumpToMessage?.(msg.replyTo.id)}
              className={`w-full text-left mb-1.5 px-2 py-1 rounded-lg border-l-2 transition-opacity hover:opacity-90 ${
                isMe
                  ? 'bg-white/10 border-[#F5B700] text-slate-200'
                  : 'bg-white/90 border-[#0F172A] text-[#64748B]'
              }`}
            >
              <p
                className={`text-[10px] font-bold truncate ${
                  isMe ? 'text-[#F5B700]' : 'text-[#0F172A]'
                }`}
              >
                {msg.replyTo.sender?.name || 'Member'}
              </p>
              <p className="text-[11px] truncate">{msg.replyTo.body}</p>
            </button>
          )}

          <p className="whitespace-pre-wrap break-words">{msg.body}</p>

          <div
            className={`mt-1 flex items-center justify-end gap-1 text-[9px] ${
              isMe ? 'text-slate-300' : 'text-[#64748B]'
            }`}
          >
            {msg.isPending && <Clock className="w-2.5 h-2.5" />}
            <span>{formatTime(msg.createdAt)}</span>
          </div>
        </div>

        {/* Desktop Reply Action (Right of other bubble) */}
        {!isMe && !msg.isPending && (
          <button
            type="button"
            onClick={() => onReply?.(msg)}
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-full text-[#64748B] hover:text-[#0F172A] hover:bg-slate-200/70 transition-opacity shrink-0"
            aria-label="Reply to message"
            title="Reply"
          >
            <CornerUpLeft className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Own User DP (Right) */}
        {isMe && renderAvatar()}
      </div>
    </div>
  );
});

export default function ConnectCircleChatModal({
  circle,
  currentUser,
  onClose,
  onOpenTeacherProfile,
  showToast,
}) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [highlightedId, setHighlightedId] = useState(null);

  const endRef = useRef(null);
  const inputRef = useRef(null);
  const prevCountRef = useRef(0);

  const fetchMessages = useCallback(
    async (silent = false) => {
      if (!circle?.id) return;
      if (silent && typeof document !== 'undefined' && document.hidden) return;
      try {
        if (!silent) setLoading(true);
        const res = await connectRequest(`/circles/${circle.id}/messages`);
        if (res.success) {
          const serverMsgs = res.data || [];
          setMessages((prev) => {
            const pending = prev.filter((m) => m.isPending);
            return pending.length > 0 ? [...serverMsgs, ...pending] : serverMsgs;
          });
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
    const handleVisibility = () => {
      if (!document.hidden) fetchMessages(true);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [circle?.id, fetchMessages]);

  useEffect(() => {
    if (messages.length > prevCountRef.current) {
      endRef.current?.scrollIntoView({ behavior: prevCountRef.current === 0 ? 'auto' : 'smooth' });
    }
    prevCountRef.current = messages.length;
  }, [messages.length]);

  const handleStartReply = useCallback((msg) => {
    setReplyingTo(msg);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
  }, []);

  const handleJumpToMessage = useCallback((targetId) => {
    if (!targetId) return;
    const el = document.getElementById(`circle-msg-${targetId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedId(targetId);
      setTimeout(() => {
        setHighlightedId((curr) => (curr === targetId ? null : curr));
      }, 1400);
    }
  }, []);

  if (!circle) return null;

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;

    const replyTarget = replyingTo;
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg = {
      id: tempId,
      circleId: circle.id,
      senderId: currentUser?.id,
      body: text,
      replyToId: replyTarget?.id || null,
      replyTo: replyTarget
        ? {
            id: replyTarget.id,
            body: replyTarget.body,
            sender: {
              id: replyTarget.sender?.id,
              name: replyTarget.sender?.name || 'Member',
            },
          }
        : null,
      createdAt: new Date().toISOString(),
      isPending: true,
      sender: {
        id: currentUser?.id,
        name: currentUser?.name || 'You',
        avatarUrl: currentUser?.avatarUrl || '',
        role: currentUser?.role,
        teacherApprovalStatus: currentUser?.status,
      },
    };

    // Optimistic append + instant clear
    setMessages((prev) => [...prev, optimisticMsg]);
    setDraft('');
    setReplyingTo(null);

    try {
      const res = await connectRequest(`/circles/${circle.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          body: text,
          replyToId: replyTarget?.id && !String(replyTarget.id).startsWith('temp-')
            ? replyTarget.id
            : null,
        }),
      });
      if (res.success && res.data) {
        setMessages((prev) => prev.map((m) => (m.id === tempId ? res.data : m)));
      } else {
        throw new Error('Failed to send message');
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(text);
      if (replyTarget) setReplyingTo(replyTarget);
      showToast?.(err.message || 'Failed to send message', 'error');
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
            messages.map((msg) => (
              <CircleMessageRow
                key={msg.id}
                msg={msg}
                isMe={Boolean(currentUser && msg.senderId === currentUser.id)}
                currentUser={currentUser}
                isHighlighted={highlightedId === msg.id}
                onReply={handleStartReply}
                onJumpToMessage={handleJumpToMessage}
                onOpenTeacherProfile={onOpenTeacherProfile}
              />
            ))
          )}
          <div ref={endRef} />
        </div>

        {/* Reply Quote Preview Bar */}
        {replyingTo && (
          <div className="shrink-0 px-3 py-2 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0 border-l-2 border-[#0F172A] pl-2.5">
              <p className="text-[10px] font-bold text-[#0F172A] truncate">
                Replying to {replyingTo.sender?.name || 'Member'}
              </p>
              <p className="text-[11px] text-[#64748B] truncate">{replyingTo.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-200/60 shrink-0"
              aria-label="Cancel reply"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Pinned Bottom Composer */}
        <form
          onSubmit={handleSend}
          className="shrink-0 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message circle..."
            className="flex-1 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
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
