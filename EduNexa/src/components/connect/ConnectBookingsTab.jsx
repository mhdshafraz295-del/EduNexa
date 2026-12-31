import React, { useState } from 'react';
import { getInitials } from './connectConstants';
import { CalendarCheck, MapPin, Clock, FileCheck2, X } from 'lucide-react';

const TABS = [
  { id: 'UPCOMING', label: 'Upcoming' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

export default function ConnectBookingsTab({
  currentUser,
  bookings,
  loading,
  onContactUser,
  onUpdateBookingStatus,
  onOpenAuth,
  onGoToSearch,
}) {
  const [statusTab, setStatusTab] = useState('UPCOMING');
  const [previewSlipUrl, setPreviewSlipUrl] = useState('');

  if (!currentUser) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-3">
        <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
          <CalendarCheck className="w-4 h-4" />
        </div>
        <p className="text-sm font-bold text-[#0F172A]">Sign in to manage bookings</p>
        <p className="text-xs text-[#64748B] max-w-xs mx-auto">
          View upcoming sessions and booking history once signed in.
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

  const filtered = bookings.filter((b) => b.status === statusTab);

  return (
    <div className="space-y-4">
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

      {loading ? (
        <div className="py-10 flex justify-center">
          <div className="w-6 h-6 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2.5">
          <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <CalendarCheck className="w-4 h-4" />
          </div>
          <p className="text-sm font-bold text-[#0F172A]">
            {statusTab === 'UPCOMING'
              ? 'No bookings yet'
              : statusTab === 'COMPLETED'
              ? 'No completed bookings'
              : 'No cancelled bookings'}
          </p>
          <p className="text-xs text-[#64748B] max-w-xs mx-auto">
            {statusTab === 'UPCOMING'
              ? 'Book a session with an approved teacher from Search to see it here.'
              : 'Your session history will appear here.'}
          </p>
          {statusTab === 'UPCOMING' && (
            <button
              type="button"
              onClick={onGoToSearch}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
            >
              Browse Teachers
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((b) => {
            const counterpart = b.studentId === currentUser.id ? b.teacher : b.student;
            const dateStr = b.scheduledAt
              ? new Date(b.scheduledAt).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'TBD';

            return (
              <div key={b.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {counterpart?.avatarUrl ? (
                      <img
                        src={counterpart.avatarUrl}
                        alt={counterpart.name}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                        {getInitials(counterpart?.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#0F172A] truncate">
                        {counterpart?.name || 'User'}
                      </h3>
                      <p className="text-xs text-[#64748B] truncate">{b.subject}</p>
                    </div>
                  </div>
                </div>

                {/* Status & Mode Pills */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[#0F172A]">
                    {b.status}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[#0F172A]">
                    {b.mode === 'ONLINE' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    )}
                    {b.mode}
                  </span>
                  {b.slipUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewSlipUrl(b.slipUrl)}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100/70 transition-colors"
                    >
                      <FileCheck2 className="w-3 h-3" />
                      Slip Uploaded
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3 text-[11px] text-[#64748B] pt-2 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {dateStr}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {counterpart?.district || 'Sri Lanka'}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  {counterpart && (
                    <button
                      type="button"
                      onClick={() => onContactUser?.(counterpart)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      Contact
                    </button>
                  )}
                  {b.status === 'UPCOMING' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onUpdateBookingStatus?.(b.id, 'COMPLETED')}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                      >
                        Mark Done
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateBookingStatus?.(b.id, 'CANCELLED')}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Payment Slip Preview Lightbox */}
      {previewSlipUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setPreviewSlipUrl('')}
        >
          <button
            type="button"
            onClick={() => setPreviewSlipUrl('')}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Close slip preview"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewSlipUrl}
            alt="Uploaded Payment Slip"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[84vh] rounded-2xl object-contain border border-white/15 bg-white"
          />
        </div>
      )}
    </div>
  );
}
