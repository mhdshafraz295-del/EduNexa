import React from 'react';
import {
  Home,
  Search,
  MessageSquare,
  Calendar,
  User,
  BookOpen,
  Download,
  Bell,
  Users,
  MapPin,
  Hash,
} from 'lucide-react';
import { getInitials } from './connectConstants';

const NAV_ITEMS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search Tutors', icon: Search },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'bookings', label: 'Bookings', icon: Calendar },
  { id: 'notes', label: 'Notes Vault', icon: BookOpen, isAction: true },
  { id: 'profile', label: 'Profile', icon: User },
];

export function ConnectDesktopLeftSidebar({
  activeTab,
  onChangeTab,
  onOpenNotesVault,
  chatUnreadCount = 0,
  currentUser,
  unreadNotifCount = 0,
  onToggleNotifs,
  onOpenAuth,
  showInstall,
  onInstall,
}) {
  return (
    <aside className="hidden lg:flex lg:flex-col sticky top-0 h-[100dvh] py-4 pr-2 justify-between select-none">
      <div className="space-y-5">
        {/* Brand Identity */}
        <div className="flex items-center gap-2.5 px-2.5">
          <img
            src="/icons/connect-icon-192.png"
            alt="EduNexa Connect"
            className="w-9 h-9 rounded-xl border border-slate-200 shrink-0"
          />
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-extrabold tracking-tight text-[#0F172A] truncate">
                EduNexa Connect
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700] shrink-0" />
            </div>
            <p className="text-[10px] font-medium text-[#64748B] truncate">
              Teachers &amp; Students • Sri Lanka
            </p>
          </div>
        </div>

        {/* Vertical Navigation */}
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = !item.isAction && activeTab === item.id;
            const showUnread = item.id === 'chat' && chatUnreadCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'notes') {
                    onOpenNotesVault?.();
                  } else {
                    onChangeTab(item.id);
                  }
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0F172A] text-white font-bold shadow-xs'
                    : 'text-slate-700 font-semibold hover:bg-white hover:text-[#0F172A]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#F5B700]' : 'text-slate-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {showUnread && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                    {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Controls: Install, Notifications, Account */}
      <div className="space-y-2 pt-3 border-t border-slate-200/80">
        {showInstall && (
          <button
            type="button"
            onClick={onInstall}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Install Connect App</span>
          </button>
        )}

        {currentUser ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onToggleNotifs}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-semibold transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Bell className="w-3.5 h-3.5 text-slate-600" />
                <span>Notifications</span>
              </span>
              {unreadNotifCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#F5B700] text-[#0F172A] text-[10px] font-extrabold">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('profile')}
              className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 transition-colors text-left cursor-pointer"
            >
              {currentUser.avatarUrl ? (
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.name}
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#0F172A] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  {getInitials(currentUser.name)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#0F172A] truncate">{currentUser.name}</p>
                <p className="text-[10px] text-[#64748B] truncate">
                  {currentUser.role === 'TEACHER' ? 'Teacher' : 'Student'}
                  {currentUser.district ? ` • ${currentUser.district}` : ''}
                </p>
              </div>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Sign In / Join Connect
          </button>
        )}
      </div>
    </aside>
  );
}

export function ConnectDesktopRightSidebar({
  circles = [],
  loadingCircles = false,
  posts = [],
  teachers = [],
  onToggleJoinCircle,
  onOpenCircleChat,
  onSelectSubject,
  onSelectDistrict,
}) {
  const safeCircles = Array.isArray(circles) ? circles : [];
  const safePosts = Array.isArray(posts) ? posts : [];
  const safeTeachers = Array.isArray(teachers) ? teachers : [];

  // Derive real active subjects from loaded posts & circles (zero fake data)
  const activeSubjects = React.useMemo(() => {
    const map = new Map();
    for (const p of safePosts) {
      const tag = String(p?.subjectTag || '').replace(/^#+/, '').trim();
      if (tag) map.set(tag, (map.get(tag) || 0) + 1);
    }
    for (const c of safeCircles) {
      const tag = String(c?.subject || '').replace(/^#+/, '').trim();
      if (tag && !map.has(tag)) map.set(tag, 1);
    }
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name]) => name);
  }, [safePosts, safeCircles]);

  // Derive real active districts from loaded teachers & circles (zero fake data)
  const activeDistricts = React.useMemo(() => {
    const set = new Set();
    for (const t of safeTeachers) {
      if (t?.district) set.add(t.district);
    }
    for (const c of safeCircles) {
      if (c?.district) set.add(c.district);
    }
    return [...set].slice(0, 8);
  }, [safeTeachers, safeCircles]);

  return (
    <aside className="hidden lg:flex lg:flex-col sticky top-0 h-[100dvh] py-4 pl-2 overflow-y-auto no-scrollbar space-y-4">
      {/* Join Study Circles */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#F5B700]" />
            <span>Join Study Circles</span>
          </h3>
          {safeCircles.length > 0 && (
            <span className="text-[10px] font-bold text-[#64748B]">{safeCircles.length}</span>
          )}
        </div>

        {loadingCircles && safeCircles.length === 0 ? (
          <div className="space-y-2.5">
            {[1, 2].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : safeCircles.length === 0 ? (
          <p className="text-xs text-[#64748B] leading-relaxed">
            No study circles created yet. Approved teachers can launch one from the Home feed.
          </p>
        ) : (
          <div className="space-y-2.5">
            {safeCircles.slice(0, 6).map((circle) => (
              <div
                key={circle.id}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 space-y-2"
              >
                <div className="flex items-start gap-2.5">
                  {circle.creator?.avatarUrl ? (
                    <img
                      src={circle.creator.avatarUrl}
                      alt={circle.name}
                      className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-[#0F172A] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {getInitials(circle.name)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#0F172A] line-clamp-1">{circle.name}</p>
                    <p className="text-[10px] text-[#64748B] truncate">
                      {circle.district || 'Island-wide'}
                      {circle.creator?.name ? ` • ${circle.creator.name}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[10px] font-semibold text-[#64748B]">
                    {circle.membersCount ?? 0} {(circle.membersCount ?? 0) === 1 ? 'member' : 'members'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {circle.joined && (
                      <button
                        type="button"
                        onClick={() => onOpenCircleChat?.(circle)}
                        className="px-2.5 py-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-[10px] font-bold transition-colors cursor-pointer"
                      >
                        Open Chat
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleJoinCircle?.(circle.id)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                        circle.joined
                          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          : 'bg-[#0F172A] border-[#0F172A] text-white hover:bg-slate-800'
                      }`}
                    >
                      {circle.joined ? 'Joined' : 'Join'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Real Active Subjects Highlight */}
      {activeSubjects.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] flex items-center gap-1.5">
            <Hash className="w-3.5 h-3.5 text-[#F5B700]" />
            <span>Active Subjects</span>
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {activeSubjects.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => onSelectSubject?.(sub)}
                className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] hover:bg-[#0F172A] hover:text-white border border-slate-200 text-[11px] font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                #{sub}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Real Active Districts Highlight */}
      {activeDistricts.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#F5B700]" />
            <span>Active Districts</span>
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {activeDistricts.map((dist) => (
              <button
                key={dist}
                type="button"
                onClick={() => onSelectDistrict?.(dist)}
                className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] hover:bg-[#0F172A] hover:text-white border border-slate-200 text-[11px] font-semibold text-slate-700 transition-colors cursor-pointer"
              >
                {dist}
              </button>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
