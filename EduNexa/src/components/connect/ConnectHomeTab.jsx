import React, { useState } from 'react';
import { getInitials } from './connectConstants';
import { Heart, Trash2, Clock, FileText } from 'lucide-react';

function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.floor(diffHr / 24)}d`;
}

export default function ConnectHomeTab({
  currentUser,
  feedFilter,
  onChangeFeedFilter,
  posts,
  loading,
  onCreatePost,
  onDeletePost,
  onToggleLike,
  onToggleFollow,
  onOpenAuth,
}) {
  const [content, setContent] = useState('');
  const [subjectTag, setSubjectTag] = useState('');
  const [posting, setPosting] = useState(false);

  const isApprovedTeacher = currentUser?.role === 'TEACHER' && currentUser?.status === 'APPROVED';
  const isPendingTeacher = currentUser?.role === 'TEACHER' && currentUser?.status === 'PENDING';

  const handleSubmitPost = async (e) => {
    e.preventDefault();
    if (!content.trim() || posting) return;
    try {
      setPosting(true);
      await onCreatePost?.(content.trim(), subjectTag.trim());
      setContent('');
      setSubjectTag('');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Clean All Posts | Following Underline Tabs */}
      <div className="flex items-center border-b border-slate-200">
        {[
          { id: 'all', label: 'All Posts' },
          { id: 'following', label: 'Following' },
        ].map((tab) => {
          const active = feedFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeFeedFilter?.(tab.id)}
              className={`flex-1 pb-2.5 text-xs font-semibold border-b-2 transition-colors ${
                active
                  ? 'border-[#0F172A] text-[#0F172A]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Pending Teacher Review Banner */}
      {isPendingTeacher && (
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-[#64748B] shrink-0" />
          <p className="text-xs font-medium text-[#0F172A]">
            Your teacher application is under review. You can publish posts once approved.
          </p>
        </div>
      )}

      {/* Approved Teacher Compact Create Post Composer */}
      {isApprovedTeacher && (
        <form onSubmit={handleSubmitPost} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
          <textarea
            rows={2}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Share a class update or note..."
            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0F172A] resize-none"
          />
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={subjectTag}
              onChange={(e) => setSubjectTag(e.target.value)}
              placeholder="Subject tag (optional)"
              className="flex-1 px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-[11px] font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
            />
            <button
              type="submit"
              disabled={!content.trim() || posting}
              className="px-4 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
            >
              {posting ? 'Posting...' : 'Post'}
            </button>
          </div>
        </form>
      )}

      {/* Posts Feed */}
      {loading ? (
        <div className="py-10 flex justify-center">
          <div className="w-6 h-6 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2.5">
          <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <FileText className="w-4 h-4" />
          </div>
          <p className="text-sm font-bold text-[#0F172A]">
            {feedFilter === 'following' ? 'No posts from followed teachers yet' : 'No posts yet'}
          </p>
          <p className="text-xs text-[#64748B] max-w-xs mx-auto">
            {feedFilter === 'following'
              ? 'Follow approved teachers from Search to see their class updates here.'
              : 'Updates and notes from approved teachers will appear here.'}
          </p>
          {!currentUser && (
            <button
              type="button"
              onClick={() => onOpenAuth?.('register-student')}
              className="mt-1 inline-flex items-center px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
            >
              Sign In / Create Account
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <article key={post.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {post.author?.avatarUrl ? (
                    <img
                      src={post.author.avatarUrl}
                      alt={post.author.name}
                      className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                      {getInitials(post.author?.name)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs font-bold text-[#0F172A] truncate">
                        {post.author?.name}
                      </h3>
                      <span className="text-[10px] text-[#64748B]">• {formatRelativeTime(post.createdAt)}</span>
                    </div>
                    <p className="text-[11px] text-[#64748B] truncate">
                      {post.subjectTag || post.author?.subjects || 'Teacher'} • {post.author?.district}
                    </p>
                  </div>
                </div>

                {post.isOwnPost ? (
                  <button
                    type="button"
                    onClick={() => onDeletePost?.(post.id)}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
                    aria-label="Delete post"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleFollow?.(post.author?.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors shrink-0 ${
                      post.isFollowingAuthor
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-white text-[#0F172A] border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {post.isFollowingAuthor ? 'Following' : '+ Follow'}
                  </button>
                )}
              </div>

              <p className="text-xs text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                {post.content}
              </p>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onToggleLike?.(post.id)}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                    post.isLiked ? 'text-[#0F172A]' : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${post.isLiked ? 'fill-[#0F172A]' : ''}`} />
                  <span>{post.likesCount || 0}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
