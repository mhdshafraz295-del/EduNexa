import React from 'react';
import { Home, Search, MessageSquare, CalendarCheck, User } from 'lucide-react';

const NAV_TABS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck },
  { id: 'profile', label: 'Profile', icon: User },
];

/**
 * Fixed 5-tab pill bottom navigation for EduNexa Connect (/connect).
 * Instant state switching with zero full-page reloads.
 */
export default function ConnectBottomNav({ activeTab, onChangeTab }) {
  return (
    <nav
      aria-label="EduNexa Connect navigation"
      className="sticky bottom-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-5 gap-1">
        {NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab?.(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex flex-col items-center justify-center gap-1 py-1 rounded-xl focus:outline-none transition-colors"
            >
              <span
                className={`inline-flex items-center justify-center px-3.5 py-1 rounded-full transition-all duration-150 ${
                  isActive
                    ? 'bg-[#5B21B6]/12 text-[#5B21B6]'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <Icon className={`w-[19px] h-[19px] ${isActive ? 'stroke-[2.3]' : 'stroke-[1.9]'}`} />
              </span>
              <span
                className={`text-[11px] leading-none transition-colors ${
                  isActive ? 'font-extrabold text-[#0F172A]' : 'font-semibold text-[#64748B]'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
