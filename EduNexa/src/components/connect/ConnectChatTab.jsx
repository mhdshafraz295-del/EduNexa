import React, { useState, useRef, useEffect } from 'react';
import { getInitials } from './connectConstants';
import { ArrowLeft, Send, MessageSquare, Clock } from 'lucide-react';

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
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    if (activePeer) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activePeer?.id, messages.length]);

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activePeer || sending) return;
    setDraft('');
    try {
      setSending(true);
      await onSendMessage?.(activePeer.id, text);
    } catch {
      setDraft(text);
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

                  {isMe && myAvatar}
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={handleSubmit} className="shrink-0 px-3 py-2.5 border-t border-slate-200 bg-white flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            className="p-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white disabled:opacity-40"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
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
          {threads.map(({ peer, lastMessage }) => (
            <button
              key={peer.id}
              type="button"
              onClick={() => onSelectPeer?.(peer)}
              className="w-full text-left px-4 py-3.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
            >
              <div className="relative shrink-0">
                {peer.avatarUrl ? (
                  <img
                    src={peer.avatarUrl}
                    alt={peer.name}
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
                  <span className="text-sm font-bold text-[#0F172A] truncate">{peer.name}</span>
                  <span className="text-[10px] text-[#64748B] shrink-0">
                    {formatTime(lastMessage?.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] truncate mt-0.5">
                  {lastMessage
                    ? `${lastMessage.senderId === currentUser.id ? 'You: ' : ''}${lastMessage.body}`
                    : peer.subjects || peer.role}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
