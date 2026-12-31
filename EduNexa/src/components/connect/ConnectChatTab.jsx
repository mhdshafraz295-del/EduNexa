import React, { useState, useRef, useEffect } from 'react';
import { getInitials } from './connectConstants';
import { ArrowLeft, Send, MessageSquare } from 'lucide-react';

export default function ConnectChatTab({
  teachers,
  chatThreads,
  activeChatTeacherId,
  onSelectThread,
  onCloseThread,
  onSendMessage,
  onGoToSearch,
}) {
  const [draft, setDraft] = useState('');
  const endRef = useRef(null);

  const activeThread = activeChatTeacherId
    ? chatThreads.find((th) => th.teacherId === activeChatTeacherId) || null
    : null;
  const activeTeacher = activeChatTeacherId
    ? teachers.find((t) => t.id === activeChatTeacherId) || null
    : null;

  useEffect(() => {
    if (activeChatTeacherId) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeChatTeacherId, activeThread?.messages?.length]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activeChatTeacherId) return;
    onSendMessage?.(activeChatTeacherId, text);
    setDraft('');
  };

  if (activeChatTeacherId && activeTeacher) {
    const messages = activeThread?.messages || [];
    return (
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col min-h-[440px] max-h-[calc(100vh-12rem)]">
        <div className="px-3.5 py-3 border-b border-slate-200 flex items-center gap-2.5 bg-white">
          <button
            type="button"
            onClick={onCloseThread}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 transition-colors"
            aria-label="Back to messages"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          {activeTeacher.avatarUrl ? (
            <img
              src={activeTeacher.avatarUrl}
              alt={activeTeacher.name}
              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
              {getInitials(activeTeacher.name)}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-[#0F172A] truncate">{activeTeacher.name}</h3>
            <p className="text-[11px] text-[#64748B] truncate">
              {activeTeacher.subjects || 'Teacher'} • {activeTeacher.district}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#F8FAFC]">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-[#64748B] py-10">
              Send a message to {activeTeacher.name} to discuss schedules or classes.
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
                        : 'bg-white text-[#0F172A] border-slate-200 rounded-bl-md'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <p className={`text-[9px] mt-1 text-right ${isMe ? 'text-slate-300' : 'text-[#64748B]'}`}>
                      {msg.time}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={handleSubmit} className="p-2.5 border-t border-slate-200 bg-white flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="p-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white disabled:opacity-40 transition-colors"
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
        <span className="text-[11px] font-medium text-[#64748B]">{chatThreads.length}</span>
      </div>

      {chatThreads.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
          <div className="w-11 h-11 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#0F172A]">No messages yet</p>
            <p className="text-xs text-[#64748B] max-w-xs mx-auto">
              Message a teacher from Search to start chatting.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToSearch}
            className="inline-flex items-center px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
          >
            Go to Search
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-200 overflow-hidden">
          {chatThreads.map((th) => {
            const teacher = teachers.find((t) => t.id === th.teacherId);
            if (!teacher) return null;
            const lastMsg = th.messages[th.messages.length - 1];
            return (
              <button
                key={th.teacherId}
                type="button"
                onClick={() => onSelectThread?.(th.teacherId)}
                className="w-full text-left px-4 py-3.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
              >
                {teacher.avatarUrl ? (
                  <img
                    src={teacher.avatarUrl}
                    alt={teacher.name}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                    {getInitials(teacher.name)}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0F172A] truncate">{teacher.name}</span>
                    <span className="text-[10px] text-[#64748B] shrink-0">{lastMsg?.time || ''}</span>
                  </div>
                  <p className="text-xs text-[#64748B] truncate mt-0.5">
                    {lastMsg ? `${lastMsg.from === 'me' ? 'You: ' : ''}${lastMsg.text}` : teacher.subjects}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
