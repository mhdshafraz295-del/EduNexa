import React from 'react';
import { Home, Search, MessageSquare, CalendarCheck, User } from 'lucide-react';

const NAV_TABS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck },
  { id: 'profile', label: 'Profile', icon: User },
];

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
                className={`inline-flex items-center justify-center px-3.5 py-1 rounded-full transition-colors ${
                  isActive
                    ? 'bg-slate-100 text-[#0F172A]'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <Icon className={`w-[19px] h-[19px] ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
              </span>
              <span
                className={`text-[11px] leading-none transition-colors ${
                  isActive ? 'font-bold text-[#0F172A]' : 'font-medium text-[#64748B]'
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
