import React, { useState, useRef, useEffect } from 'react';
import { CONNECT_TUTORS } from './connectMockData';
import { ArrowLeft, Send, BadgeCheck, MessageSquare } from 'lucide-react';

const STATUS_DOT = {
  available: 'bg-emerald-500',
  teaching: 'bg-amber-400',
  away: 'bg-slate-300',
};

const STATUS_TEXT = {
  available: 'Available Now',
  teaching: 'Currently Teaching',
  away: 'Away',
};

export default function ConnectChatTab({
  chatThreads,
  activeChatTutorId,
  onSelectThread,
  onCloseThread,
  onSendMessage,
}) {
  const [draft, setDraft] = useState('');
  const endRef = useRef(null);

  const activeThread = activeChatTutorId
    ? chatThreads.find((th) => th.tutorId === activeChatTutorId) || null
    : null;
  const activeTutor = activeChatTutorId
    ? CONNECT_TUTORS.find((t) => t.id === activeChatTutorId) || null
    : null;

  useEffect(() => {
    if (activeChatTutorId) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeChatTutorId, activeThread?.messages?.length]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activeChatTutorId) return;
    onSendMessage?.(activeChatTutorId, text);
    setDraft('');
  };

  // Single-thread interactive chat view
  if (activeChatTutorId && activeTutor) {
    const messages = activeThread?.messages || [];
    return (
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col min-h-[440px] max-h-[calc(100vh-12rem)]">
        {/* Thread Header */}
        <div className="px-3.5 py-3 border-b border-slate-100 flex items-center gap-2.5 bg-slate-50/70">
          <button
            type="button"
            onClick={onCloseThread}
            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200/70 transition-colors"
            aria-label="Back to chat list"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="relative shrink-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-[#F5B700] flex items-center justify-center font-black text-xs">
              {activeTutor.initials}
            </div>
            <span
              className={`w-2.5 h-2.5 rounded-full border-2 border-white absolute -bottom-0.5 -right-0.5 ${
                STATUS_DOT[activeTutor.availabilityStatus] || STATUS_DOT.away
              }`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <h3 className="text-xs font-black text-slate-900 truncate">{activeTutor.name}</h3>
              {activeTutor.verified && <BadgeCheck className="w-3.5 h-3.5 text-[#5B21B6] shrink-0" />}
            </div>
            <p className="text-[10px] font-semibold text-slate-500 truncate">
              {activeTutor.subject} • {STATUS_TEXT[activeTutor.availabilityStatus] || 'Away'}
            </p>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#F8FAFC]">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">
              Start a conversation with {activeTutor.name} to ask about classes or free demo slots.
            </p>
          ) : (
            messages.map((msg) => {
              const isMe = msg.from === 'me';
              return (
                <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-relaxed border ${
                      isMe
                        ? 'bg-[#0F172A] text-white border-[#0F172A] rounded-br-md'
                        : 'bg-white text-slate-800 border-slate-200 rounded-bl-md'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <p
                      className={`text-[9px] mt-1 text-right ${
                        isMe ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {msg.time}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form onSubmit={handleSubmit} className="p-2.5 border-t border-slate-100 bg-white flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${activeTutor.name.split(' ')[0]}...`}
            className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="p-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-[#F5B700] disabled:opacity-40 transition-colors"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    );
  }

  // Thread list view
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Direct Tutor Chats
        </h2>
        <span className="text-[11px] font-bold text-slate-400">{chatThreads.length} threads</span>
      </div>

      {chatThreads.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2">
          <MessageSquare className="w-8 h-8 mx-auto text-slate-300" />
          <p className="text-sm font-extrabold text-slate-800">No messages yet</p>
          <p className="text-xs text-slate-500">
            Tap “Message” on any verified tutor in Search to start chatting.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
          {chatThreads.map((th) => {
            const tutor = CONNECT_TUTORS.find((t) => t.id === th.tutorId);
            if (!tutor) return null;
            const lastMsg = th.messages[th.messages.length - 1];
            return (
              <button
                key={th.tutorId}
                type="button"
                onClick={() => onSelectThread?.(th.tutorId)}
                className="w-full text-left px-4 py-3.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
              >
                <div className="relative shrink-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 text-[#F5B700] flex items-center justify-center font-black text-xs">
                    {tutor.initials}
                  </div>
                  <span
                    className={`w-2.5 h-2.5 rounded-full border-2 border-white absolute -bottom-0.5 -right-0.5 ${
                      STATUS_DOT[tutor.availabilityStatus] || STATUS_DOT.away
                    }`}
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 truncate">{tutor.name}</span>
                    <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                      {lastMsg?.time || ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs text-slate-500 truncate">
                      {lastMsg ? `${lastMsg.from === 'me' ? 'You: ' : ''}${lastMsg.text}` : tutor.subject}
                    </p>
                    {th.unread > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#5B21B6] text-white text-[10px] font-extrabold inline-flex items-center justify-center shrink-0">
                        {th.unread}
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
