import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { getInitials } from './connectConstants';
import { connectRequest } from './connectApi';
import {
  classifyLink,
  extractFirstUrl,
  compressChatImage,
  formatExpiryRemaining,
  ConnectLinkPreviewCard,
} from './connectMediaHelpers';
import {
  ArrowLeft,
  Send,
  Users,
  CornerUpLeft,
  X,
  Clock,
  ImagePlus,
  Link2,
  BarChart2,
  ImageOff,
  Plus,
  Check,
} from 'lucide-react';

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
  onOpenLightbox,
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
      setDragX(Math.min(SWIPE_MAX, dx * 0.85));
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
  const previewLink = msg.linkUrl || extractFirstUrl(msg.body);

  const renderAvatar = () => {
    const clickableTeacher = !isMe && isApprovedTeacher && msg.sender?.id;
    const inner = senderAvatar ? (
      <img
        src={senderAvatar}
        alt={senderName}
        loading="lazy"
        decoding="async"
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
        {!isMe && renderAvatar()}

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

        <div
          className={`max-w-[74%] rounded-2xl px-3 py-2 text-xs leading-relaxed border ${
            isMe
              ? 'bg-[#0F172A] text-white border-[#0F172A] rounded-br-md'
              : 'bg-slate-100 text-[#0F172A] border-slate-200 rounded-bl-md'
          } ${msg.isPending ? 'opacity-80' : ''}`}
        >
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
              <p className="text-[11px] truncate">{msg.replyTo.body || 'Attachment'}</p>
            </button>
          )}

          {/* 7-Day Auto-Expiring Image */}
          {msg.imageUrl ? (
            <div className="mb-1.5 space-y-1">
              <button
                type="button"
                onClick={() => onOpenLightbox?.(msg.imageUrl)}
                className="block w-full focus:outline-none"
              >
                <img
                  src={msg.imageUrl}
                  alt="Circle attachment"
                  className="w-full max-h-52 object-cover rounded-xl border border-black/10"
                  loading="lazy"
                  decoding="async"
                />
              </button>
              {formatExpiryRemaining(msg.imageExpiresAt) && (
                <p
                  className={`text-[9px] font-medium ${
                    isMe ? 'text-slate-300' : 'text-[#64748B]'
                  }`}
                >
                  {formatExpiryRemaining(msg.imageExpiresAt)}
                </p>
              )}
            </div>
          ) : msg.imageExpired ? (
            <div
              className={`mb-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-semibold ${
                isMe
                  ? 'bg-white/10 border-white/15 text-slate-300'
                  : 'bg-white border-slate-200 text-[#64748B]'
              }`}
            >
              <ImageOff className="w-3 h-3" />
              <span>Image expired (7d)</span>
            </div>
          ) : null}

          {msg.body && <p className="whitespace-pre-wrap break-words">{msg.body}</p>}

          {previewLink && <ConnectLinkPreviewCard rawUrl={previewLink} dark={isMe} />}

          <div
            className={`mt-1 flex items-center justify-end gap-1 text-[9px] ${
              isMe ? 'text-slate-300' : 'text-[#64748B]'
            }`}
          >
            {msg.isPending && <Clock className="w-2.5 h-2.5" />}
            <span>{formatTime(msg.createdAt)}</span>
          </div>
        </div>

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

        {isMe && renderAvatar()}
      </div>
    </div>
  );
});

const CirclePollCard = React.memo(function CirclePollCard({ poll, onVote }) {
  const totalVotes = poll.totalVotes || 0;
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
          <BarChart2 className="w-3 h-3 text-[#0F172A]" />
          <span>Poll • {poll.creator?.name || 'Member'}</span>
        </div>
        <span className="text-[10px] text-[#64748B]">{formatTime(poll.createdAt)}</span>
      </div>

      <p className="text-xs font-bold text-[#0F172A] leading-snug">{poll.question}</p>

      <div className="space-y-1.5">
        {(poll.options || []).map((optText, idx) => {
          const count = poll.voteCounts?.[idx] || 0;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const isSelected = poll.myVoteIndex === idx;

          return (
            <button
              key={idx}
              type="button"
              onClick={() => onVote?.(poll.id, idx)}
              className={`w-full text-left rounded-xl border p-2 transition-colors relative overflow-hidden ${
                isSelected
                  ? 'border-[#0F172A] bg-[#F8FAFC]'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2 relative z-10">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] min-w-0">
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-[#0F172A] border-[#0F172A] text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {isSelected && <Check className="w-2.5 h-2.5" />}
                  </span>
                  <span className="truncate">{optText}</span>
                </span>
                <span className="text-[11px] font-bold text-[#0F172A] tabular-nums shrink-0">
                  {pct}%
                </span>
              </div>

              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isSelected ? 'bg-[#0F172A]' : 'bg-slate-300'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-[10px] font-medium text-[#64748B]">
        {totalVotes} vote{totalVotes === 1 ? '' : 's'} • Tap an option to vote
      </p>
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
  const [polls, setPolls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [highlightedId, setHighlightedId] = useState(null);
  const [lightboxSrc, setLightboxSrc] = useState('');

  // Create Poll modal state
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [creatingPoll, setCreatingPoll] = useState(false);

  const endRef = useRef(null);
  const inputRef = useRef(null);
  const imageInputRef = useRef(null);
  const prevStreamLenRef = useRef(0);
  const inFlightRef = useRef(false);

  const fetchCircleStream = useCallback(
    async (silent = false) => {
      if (!circle?.id) return;
      if (silent && typeof document !== 'undefined' && document.hidden) return;
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        if (!silent) setLoading(true);
        const [msgRes, pollRes] = await Promise.all([
          connectRequest(`/circles/${circle.id}/messages`),
          connectRequest(`/circles/${circle.id}/polls`).catch(() => ({ success: false })),
        ]);
        if (msgRes.success) {
          const serverMsgs = msgRes.data || [];
          setMessages((prev) => {
            const pending = prev.filter((m) => m.isPending);
            return pending.length > 0 ? [...serverMsgs, ...pending] : serverMsgs;
          });
          try {
            localStorage.setItem(`connect_circle_seen_${circle.id}`, new Date().toISOString());
          } catch {}
        }
        if (pollRes?.success) {
          setPolls(pollRes.data || []);
        }
      } catch (err) {
        if (!silent) {
          showToast?.(err.message || 'Could not load circle chat', 'error');
        }
      } finally {
        inFlightRef.current = false;
        if (!silent) setLoading(false);
      }
    },
    [circle?.id, showToast]
  );

  useEffect(() => {
    if (!circle?.id) return;
    fetchCircleStream(false);
    const interval = setInterval(() => fetchCircleStream(true), 4000);
    const handleVisibility = () => {
      if (!document.hidden) fetchCircleStream(true);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [circle?.id, fetchCircleStream]);

  // Merge messages and polls chronologically
  const streamItems = useMemo(() => {
    const items = [
      ...messages.map((m) => ({ kind: 'message', key: `m-${m.id}`, createdAt: m.createdAt, data: m })),
      ...polls.map((p) => ({ kind: 'poll', key: `p-${p.id}`, createdAt: p.createdAt, data: p })),
    ];
    items.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    return items;
  }, [messages, polls]);

  useEffect(() => {
    if (streamItems.length > prevStreamLenRef.current) {
      endRef.current?.scrollIntoView({ behavior: prevStreamLenRef.current === 0 ? 'auto' : 'smooth' });
    }
    prevStreamLenRef.current = streamItems.length;
  }, [streamItems.length]);

  const handleStartReply = useCallback((msg) => {
    setReplyingTo(msg);
    requestAnimationFrame(() => inputRef.current?.focus());
    setTimeout(() => inputRef.current?.focus(), 40);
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

  const handleSelectImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressed = await compressChatImage(file, 900, 0.72);
      setImageUrl(compressed);
    } catch {
      showToast?.('Could not process image', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleVotePoll = useCallback(
    async (pollId, optionIndex) => {
      if (!circle?.id) return;
      // Optimistic vote update
      setPolls((prev) =>
        prev.map((p) => {
          if (p.id !== pollId) return p;
          const nextCounts = [...(p.voteCounts || [])];
          let nextTotal = p.totalVotes || 0;
          if (p.myVoteIndex !== null && p.myVoteIndex !== undefined) {
            if (p.myVoteIndex === optionIndex) return p;
            if (nextCounts[p.myVoteIndex] > 0) nextCounts[p.myVoteIndex] -= 1;
          } else {
            nextTotal += 1;
          }
          nextCounts[optionIndex] = (nextCounts[optionIndex] || 0) + 1;
          return { ...p, voteCounts: nextCounts, totalVotes: nextTotal, myVoteIndex: optionIndex };
        })
      );

      try {
        const res = await connectRequest(`/circles/${circle.id}/polls/${pollId}/vote`, {
          method: 'POST',
          body: JSON.stringify({ optionIndex }),
        });
        if (res.success && res.data) {
          setPolls((prev) => prev.map((p) => (p.id === pollId ? res.data : p)));
        }
      } catch (err) {
        fetchCircleStream(true);
        showToast?.(err.message || 'Could not record vote', 'error');
      }
    },
    [circle?.id, fetchCircleStream, showToast]
  );

  const handleCreatePoll = async (e) => {
    e.preventDefault();
    const q = pollQuestion.trim();
    const opts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!q || opts.length < 2 || creatingPoll) return;

    try {
      setCreatingPoll(true);
      const res = await connectRequest(`/circles/${circle.id}/polls`, {
        method: 'POST',
        body: JSON.stringify({ question: q, options: opts }),
      });
      if (res.success && res.data) {
        setPolls((prev) => [...prev, res.data]);
        setPollQuestion('');
        setPollOptions(['', '']);
        setPollModalOpen(false);
        showToast?.('Poll created');
      }
    } catch (err) {
      showToast?.(err.message || 'Could not create poll', 'error');
    } finally {
      setCreatingPoll(false);
    }
  };

  if (!circle) return null;

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    const cleanLink = linkUrl.trim() || extractFirstUrl(text);
    if (!text && !imageUrl && !cleanLink) return;
    if (linkUrl.trim() && !classifyLink(linkUrl)) {
      showToast?.('Please enter a valid http:// or https:// link', 'error');
      return;
    }

    const replyTarget = replyingTo;
    const attachedImg = imageUrl;
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg = {
      id: tempId,
      circleId: circle.id,
      senderId: currentUser?.id,
      body: text,
      linkUrl: cleanLink || '',
      imageUrl: attachedImg || '',
      imageExpiresAt: attachedImg
        ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
        : null,
      imageExpired: false,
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

    setMessages((prev) => [...prev, optimisticMsg]);
    setDraft('');
    setImageUrl('');
    setLinkUrl('');
    setShowLinkInput(false);
    setReplyingTo(null);

    try {
      const res = await connectRequest(`/circles/${circle.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          body: text,
          linkUrl: cleanLink || null,
          imageUrl: attachedImg || null,
          replyToId:
            replyTarget?.id && !String(replyTarget.id).startsWith('temp-')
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
      if (attachedImg) setImageUrl(attachedImg);
      if (cleanLink) setLinkUrl(cleanLink);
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

        {/* Scrollable Messages & Polls Stream */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-2.5 bg-[#F8FAFC]">
          {loading ? (
            <div className="py-10 flex justify-center">
              <div className="w-5 h-5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : streamItems.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <p className="text-xs font-bold text-[#0F172A]">Welcome to {circle.name}</p>
              <p className="text-[11px] text-[#64748B] max-w-xs mx-auto">
                Share notes, links, 7-day images, or create a quick poll for the circle.
              </p>
            </div>
          ) : (
            streamItems.map((item) =>
              item.kind === 'poll' ? (
                <CirclePollCard key={item.key} poll={item.data} onVote={handleVotePoll} />
              ) : (
                <CircleMessageRow
                  key={item.key}
                  msg={item.data}
                  isMe={Boolean(currentUser && item.data.senderId === currentUser.id)}
                  currentUser={currentUser}
                  isHighlighted={highlightedId === item.data.id}
                  onReply={handleStartReply}
                  onJumpToMessage={handleJumpToMessage}
                  onOpenTeacherProfile={onOpenTeacherProfile}
                  onOpenLightbox={setLightboxSrc}
                />
              )
            )
          )}
          <div ref={endRef} />
        </div>

        {/* Pre-Send Image Preview */}
        {imageUrl && (
          <div className="shrink-0 px-3 py-2 border-t border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={imageUrl}
                alt="Preview"
                className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#0F172A]">Image attached</p>
                <p className="text-[10px] text-[#64748B]">Auto-expires after 7 days</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setImageUrl('')}
              className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A]"
              aria-label="Remove image"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Optional Link Input Bar */}
        {showLinkInput && (
          <div className="shrink-0 px-3 py-2 border-t border-slate-200 bg-[#F8FAFC] flex items-center gap-1.5">
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="Paste YouTube, Drive, Zoom, or website link..."
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
            />
            <button
              type="button"
              onClick={() => {
                setLinkUrl('');
                setShowLinkInput(false);
              }}
              className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A]"
              aria-label="Close link input"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Reply Quote Preview Bar */}
        {replyingTo && (
          <div className="shrink-0 px-3 py-2 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0 border-l-2 border-[#0F172A] pl-2.5">
              <p className="text-[10px] font-bold text-[#0F172A] truncate">
                Replying to {replyingTo.sender?.name || 'Member'}
              </p>
              <p className="text-[11px] text-[#64748B] truncate">{replyingTo.body || 'Attachment'}</p>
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
          className="shrink-0 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-white flex items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className={`p-2 rounded-xl border transition-colors shrink-0 ${
              imageUrl
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-[#F8FAFC] text-[#64748B] border-slate-200 hover:text-[#0F172A]'
            }`}
            aria-label="Attach image (7-day expiry)"
            title="Attach image (expires in 7 days)"
          >
            <ImagePlus className="w-4 h-4" />
          </button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={handleSelectImage}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setShowLinkInput((v) => !v)}
            className={`p-2 rounded-xl border transition-colors shrink-0 ${
              showLinkInput || linkUrl
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-[#F8FAFC] text-[#64748B] border-slate-200 hover:text-[#0F172A]'
            }`}
            aria-label="Attach link"
            title="Attach link"
          >
            <Link2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setPollModalOpen(true)}
            className="p-2 rounded-xl border bg-[#F8FAFC] text-[#64748B] border-slate-200 hover:text-[#0F172A] transition-colors shrink-0"
            aria-label="Create poll"
            title="Create poll"
          >
            <BarChart2 className="w-4 h-4" />
          </button>

          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message circle..."
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
          <button
            type="submit"
            disabled={!draft.trim() && !imageUrl && !linkUrl.trim()}
            className="p-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white disabled:opacity-40 transition-colors shrink-0"
            aria-label="Send circle message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Create Poll Modal */}
      {pollModalOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setPollModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5">
                <BarChart2 className="w-4 h-4 text-[#0F172A]" />
                <h3 className="text-sm font-bold text-[#0F172A]">Create Poll</h3>
              </div>
              <button
                type="button"
                onClick={() => setPollModalOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePoll} className="space-y-2.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Question</label>
                <input
                  type="text"
                  required
                  maxLength={280}
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="e.g. Which past paper should we discuss tonight?"
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]">
                  Options (2–4)
                </label>
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      required={idx < 2}
                      maxLength={120}
                      value={opt}
                      onChange={(e) => {
                        const next = [...pollOptions];
                        next[idx] = e.target.value;
                        setPollOptions(next);
                      }}
                      placeholder={`Option ${idx + 1}`}
                      className="flex-1 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A]"
                        aria-label="Remove option"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                {pollOptions.length < 4 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F172A] hover:underline pt-0.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Option</span>
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  !pollQuestion.trim() ||
                  pollOptions.filter((o) => o.trim()).length < 2 ||
                  creatingPoll
                }
                className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40"
              >
                {creatingPoll ? 'Publishing...' : 'Publish Poll'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxSrc('')}
        >
          <button
            type="button"
            onClick={() => setLightboxSrc('')}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Close image"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxSrc}
            alt="Full preview"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[84vh] rounded-2xl object-contain border border-white/15"
          />
        </div>
      )}
    </div>
  );
}
