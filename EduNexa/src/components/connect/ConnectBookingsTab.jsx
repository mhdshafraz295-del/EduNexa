import React, { useState } from 'react';
import { getInitials } from './connectConstants';
import { CalendarCheck, MapPin, Clock } from 'lucide-react';

const TABS = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

export default function ConnectBookingsTab({
  bookings,
  onContactTeacher,
  onUpdateBookingStatus,
  onGoToSearch,
}) {
  const [statusTab, setStatusTab] = useState('upcoming');

  const filtered = bookings.filter((b) => b.status === statusTab);

  return (
    <div className="space-y-4">
      {/* Clean Underline Tabs */}
      <div className="flex items-center border-b border-slate-200">
        {TABS.map((t) => {
          const active = statusTab === t.id;
          const count = bookings.filter((b) => b.status === t.id).length;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusTab(t.id)}
              className={`flex-1 pb-2.5 text-xs font-semibold border-b-2 transition-colors ${
                active
                  ? 'border-[#0F172A] text-[#0F172A]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {t.label} {count > 0 ? `(${count})` : ''}
            </button>
          );
        })}
      </div>

      {/* Booking Cards or Clean Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
          <div className="w-11 h-11 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#0F172A]">
              {statusTab === 'upcoming'
                ? 'No bookings yet'
                : statusTab === 'completed'
                ? 'No completed bookings'
                : 'No cancelled bookings'}
            </p>
            <p className="text-xs text-[#64748B] max-w-xs mx-auto">
              {statusTab === 'upcoming'
                ? 'Book a session with a teacher from Search to see it here.'
                : 'Your session history will appear here.'}
            </p>
          </div>
          {statusTab === 'upcoming' && (
            <button
              type="button"
              onClick={onGoToSearch}
              className="inline-flex items-center px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
            >
              Browse Teachers
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {b.teacherAvatarUrl ? (
                    <img
                      src={b.teacherAvatarUrl}
                      alt={b.teacherName}
                      className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                      {getInitials(b.teacherName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0F172A] truncate">{b.teacherName}</h3>
                    <p className="text-xs text-[#64748B] truncate">{b.subject}</p>
                  </div>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[#0F172A] shrink-0">
                  {b.status}
                </span>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-[#64748B] pt-2 border-t border-slate-100">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {b.dateTimeLabel}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {b.mode} • {b.district}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onContactTeacher?.(b.teacherId)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                >
                  Contact
                </button>
                {b.status === 'upcoming' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onUpdateBookingStatus?.(b.id, 'completed')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      Mark Done
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateBookingStatus?.(b.id, 'cancelled')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
                    >
                      Cancel
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
