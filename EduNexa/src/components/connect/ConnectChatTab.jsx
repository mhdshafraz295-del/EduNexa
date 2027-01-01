import React, { useState, useRef, useEffect } from 'react';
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
  MessageSquare,
  Clock,
  ImagePlus,
  Link2,
  X,
  ImageOff,
} from 'lucide-react';

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ConnectChatTab({
  currentUser,
  threads,
  loadingThreads,
  activePeer,
  messages,
  loadingMessages,
  onSelectPeer,
  onClosePeer,
  onSendMessage,
  onOpenTeacherProfile,
  onOpenAuth,
  onGoToSearch,
}) {
  const [draft, setDraft] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [lightboxSrc, setLightboxSrc] = useState('');
  const [sending, setSending] = useState(false);
  const [threadAiState, setThreadAiState] = useState(null);
  const [togglingAi, setTogglingAi] = useState(false);
  const endRef = useRef(null);
  const imageInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    if (currentUser?.role === 'TEACHER' && activePeer?.role === 'STUDENT' && activePeer?.id) {
      connectRequest(`/messages/${activePeer.id}`)
        .then((res) => {
          if (active && res?.success && res.data?.threadState) {
            setThreadAiState(res.data.threadState);
          }
        })
        .catch(() => {});
    } else {
      setThreadAiState(null);
    }
    return () => {
      active = false;
    };
  }, [currentUser?.role, activePeer?.id, activePeer?.role]);

  const handleToggleTakeOver = async () => {
    if (!activePeer?.id || togglingAi) return;
    setTogglingAi(true);
    try {
      const nextPaused = !threadAiState?.aiPaused;
      const res = await connectRequest(`/messages/${activePeer.id}/ai-state`, {
        method: 'PUT',
        body: JSON.stringify({ aiPaused: nextPaused }),
      });
      if (res?.success && res.data) {
        setThreadAiState(res.data);
      }
    } catch {
      // non-blocking
    } finally {
      setTogglingAi(false);
    }
  };

  const lastMessageId = messages.length > 0 ? messages[messages.length - 1]?.id : null;

  useEffect(() => {
    if (activePeer) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activePeer?.id, messages.length, lastMessageId]);

  if (!currentUser) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-3">
        <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
          <MessageSquare className="w-4 h-4" />
        </div>
        <p className="text-sm font-bold text-[#0F172A]">Sign in to view messages</p>
        <p className="text-xs text-[#64748B] max-w-xs mx-auto">
          Chat directly with approved teachers across Sri Lanka.
        </p>
        <button
          type="button"
          onClick={() => onOpenAuth?.('login')}
          className="px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSelectImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressed = await compressChatImage(file, 900, 0.72);
      setImageUrl(compressed);
    } catch {
      // ignore invalid image
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    const cleanLink = linkUrl.trim() || extractFirstUrl(text);
    if ((!text && !imageUrl && !cleanLink) || !activePeer || sending) return;
    if (linkUrl.trim() && !classifyLink(linkUrl)) return;

    const payload = { body: text, linkUrl: cleanLink || '', imageUrl: imageUrl || '' };
    setDraft('');
    setImageUrl('');
    setLinkUrl('');
    setShowLinkInput(false);
    try {
      setSending(true);
      await onSendMessage?.(activePeer.id, payload);
    } catch {
      setDraft(text);
      if (payload.imageUrl) setImageUrl(payload.imageUrl);
      if (payload.linkUrl) setLinkUrl(payload.linkUrl);
    } finally {
      setSending(false);
    }
  };

  const isPeerOnline = (peer) =>
    peer?.role === 'TEACHER' &&
    (Boolean(peer?.isOnline) || String(peer?.availabilityStatus || '').toLowerCase() === 'available');

  if (activePeer) {
    const peerOnline = isPeerOnline(activePeer);
    return (
      <div className="flex flex-col h-full w-full bg-white overflow-hidden">
        <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-200 flex items-center gap-2.5 bg-white">
          <button
            type="button"
            onClick={onClosePeer}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
            aria-label="Back to threads"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (activePeer.role === 'TEACHER') {
                onOpenTeacherProfile?.(activePeer);
              }
            }}
            className={`flex items-center gap-2.5 min-w-0 text-left ${
              activePeer.role === 'TEACHER' ? 'hover:opacity-85 transition-opacity cursor-pointer' : 'cursor-default'
            }`}
          >
            <div className="relative shrink-0">
              {activePeer.avatarUrl ? (
                <img
                  src={activePeer.avatarUrl}
                  alt={activePeer.name}
                  loading="lazy"
                  decoding="async"
                  className="w-9 h-9 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold">
                  {getInitials(activePeer.name)}
                </div>
              )}
              {peerOnline && (
                <span
                  className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                  title="Online"
                />
              )}
            </div>
            <div className="min-w-0">
              <h3
                className={`text-xs font-bold text-[#0F172A] truncate ${
                  activePeer.role === 'TEACHER' ? 'hover:underline' : ''
                }`}
              >
                {activePeer.name}
              </h3>
              <p className="text-[11px] text-[#64748B] truncate flex items-center gap-1">
                {peerOnline && (
                  <span className="text-emerald-600 font-semibold">Online •</span>
                )}
                <span className="truncate">
                  {activePeer.subjects || activePeer.role} • {activePeer.district}
                </span>
              </p>
            </div>
          </button>

          {currentUser?.role === 'TEACHER' && activePeer?.role === 'STUDENT' && threadAiState?.aiAutoReplyEnabled && (
            <div className="ml-auto flex items-center gap-1.5 shrink-0">
              {threadAiState.needsAdminReply && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold whitespace-nowrap">
                  Needs Admin Reply
                </span>
              )}
              <button
                type="button"
                disabled={togglingAi}
                onClick={handleToggleTakeOver}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                  threadAiState.aiPaused
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-[#0F172A] text-white border-[#0F172A] hover:bg-slate-800'
                }`}
              >
                {threadAiState.aiPaused ? 'Resume AI' : 'Take Over'}
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-2.5 bg-[#F8FAFC]">
          {loadingMessages ? (
            <div className="py-8 flex justify-center">
              <div className="w-5 h-5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : messages.length === 0 ? (
            <p className="text-center text-xs text-[#64748B] py-10">
              Send a message to {activePeer.name} to start the conversation.
            </p>
          ) : (
            messages.map((msg) => {
              const isMe = msg.senderId === currentUser.id;
              const isPeerTeacher = activePeer?.role === 'TEACHER';

              const peerAvatar = activePeer?.avatarUrl ? (
                <img
                  src={activePeer.avatarUrl}
                  alt={activePeer.name}
                  loading="lazy"
                  decoding="async"
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-slate-200 border border-slate-200 text-[#0F172A] flex items-center justify-center text-[10px] font-bold shrink-0">
                  {getInitials(activePeer?.name)}
                </div>
              );

              const myAvatar = currentUser?.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  loading="lazy"
                  decoding="async"
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#0F172A] border border-slate-200 text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                  {getInitials(currentUser?.name)}
                </div>
              );

              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  {!isMe &&
                    (isPeerTeacher ? (
                      <button
                        type="button"
                        onClick={() => onOpenTeacherProfile?.(activePeer)}
                        className="shrink-0 rounded-full hover:opacity-85 transition-opacity"
                        aria-label={`View ${activePeer.name}'s profile`}
                      >
                        {peerAvatar}
                      </button>
                    ) : (
                      peerAvatar
                    ))}

                  <div
                    className={`max-w-[76%] rounded-2xl px-3 py-2 text-xs leading-relaxed border ${
                      isMe
                        ? 'bg-[#0F172A] text-white border-[#0F172A] rounded-br-md'
                        : 'bg-white text-[#0F172A] border-slate-200 rounded-bl-md'
                    } ${msg.isPending ? 'opacity-80' : ''}`}
                  >
                    {/* 7-Day Auto-Expiring Image */}
                    {msg.imageUrl ? (
                      <div className="mb-1.5 space-y-1">
                        <button
                          type="button"
                          onClick={() => setLightboxSrc(msg.imageUrl)}
                          className="block w-full focus:outline-none"
                        >
                          <img
                            src={msg.imageUrl}
                            alt="Chat attachment"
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
                            : 'bg-[#F8FAFC] border-slate-200 text-[#64748B]'
                        }`}
                      >
                        <ImageOff className="w-3 h-3" />
                        <span>Image expired (7d)</span>
                      </div>
                    ) : null}

                    {msg.body && <p className="whitespace-pre-wrap break-words">{msg.body}</p>}

                    {/* Monochrome Link Preview */}
                    {(msg.linkUrl || extractFirstUrl(msg.body)) && (
                      <ConnectLinkPreviewCard
                        rawUrl={msg.linkUrl || extractFirstUrl(msg.body)}
                        dark={isMe}
                      />
                    )}

                    <div
                      className={`mt-1 flex items-center justify-end gap-1 text-[9px] ${
                        isMe ? 'text-slate-300' : 'text-[#64748B]'
                      }`}
                    >
                      {msg.isPending && <Clock className="w-2.5 h-2.5" />}
                      <span>{formatTime(msg.createdAt)}</span>
                    </div>
                  </div>

                  {isMe && myAvatar}
                </div>
              );
            })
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

        <form onSubmit={handleSubmit} className="shrink-0 px-3 py-2.5 border-t border-slate-200 bg-white flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className={`p-2 rounded-xl border transition-colors ${
              imageUrl
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-[#F8FAFC] text-[#64748B] border-slate-200 hover:text-[#0F172A]'
            }`}
            aria-label="Attach image (expires in 7 days)"
            title="Attach image (7-day expiry)"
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
            className={`p-2 rounded-xl border transition-colors ${
              showLinkInput || linkUrl
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-[#F8FAFC] text-[#64748B] border-slate-200 hover:text-[#0F172A]'
            }`}
            aria-label="Attach link"
            title="Attach link"
          >
            <Link2 className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
          <button
            type="submit"
            disabled={(!draft.trim() && !imageUrl && !linkUrl.trim()) || sending}
            className="p-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white disabled:opacity-40"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        {/* Image Lightbox */}
        {lightboxSrc && (
          <div
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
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

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Messages</h2>
        <span className="text-[11px] font-medium text-[#64748B]">{threads.length}</span>
      </div>

      {loadingThreads ? (
        <div className="py-10 flex justify-center">
          <div className="w-6 h-6 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : threads.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2.5">
          <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <MessageSquare className="w-4 h-4" />
          </div>
          <p className="text-sm font-bold text-[#0F172A]">No messages yet</p>
          <p className="text-xs text-[#64748B] max-w-xs mx-auto">
            Message an approved teacher from Search to start chatting.
          </p>
          <button
            type="button"
            onClick={onGoToSearch}
            className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
          >
            Go to Search
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-200 overflow-hidden">
          {threads.map(({ peer, lastMessage, unreadCount = 0 }) => {
            const hasUnread = unreadCount > 0;
            return (
              <button
                key={peer.id}
                type="button"
                onClick={() => onSelectPeer?.(peer)}
                className={`w-full text-left px-4 py-3.5 hover:bg-slate-50 transition-colors flex items-center gap-3 ${
                  hasUnread ? 'bg-[#F8FAFC]' : 'bg-white'
                }`}
              >
                <div className="relative shrink-0">
                  {peer.avatarUrl ? (
                    <img
                      src={peer.avatarUrl}
                      alt={peer.name}
                      loading="lazy"
                      decoding="async"
                      className="w-10 h-10 rounded-full object-cover border border-slate-200"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold">
                      {getInitials(peer.name)}
                    </div>
                  )}
                  {isPeerOnline(peer) && (
                    <span
                      className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                      title="Online"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm truncate text-[#0F172A] ${
                        hasUnread ? 'font-extrabold' : 'font-bold'
                      }`}
                    >
                      {peer.name}
                    </span>
                    <span
                      className={`text-[10px] shrink-0 ${
                        hasUnread ? 'text-emerald-600 font-semibold' : 'text-[#64748B]'
                      }`}
                    >
                      {formatTime(lastMessage?.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p
                      className={`text-xs truncate ${
                        hasUnread ? 'text-[#0F172A] font-semibold' : 'text-[#64748B]'
                      }`}
                    >
                      {lastMessage
                        ? `${lastMessage.senderId === currentUser.id ? 'You: ' : ''}${lastMessage.body}`
                        : peer.subjects || peer.role}
                    </p>
                    {hasUnread && (
                      <span className="bg-emerald-500 text-white text-[11px] font-bold rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center shrink-0 leading-none">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
