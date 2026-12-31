import React, { useState } from 'react';
import {
  CONNECT_TUTORS,
  CONNECT_URGENT_BATCHES,
  PAST_BOOKINGS_MOCK,
} from './connectMockData';
import { CalendarCheck, MapPin, Clock, X, CheckCircle2, Sparkles } from 'lucide-react';

export default function ConnectBookingsTab({
  bookedDemos,
  onToggleBookDemo,
  reservedSeats,
  onToggleReserveSeat,
  onGoToSearch,
  onGoToHome,
}) {
  const [segment, setSegment] = useState('demos'); // 'demos' | 'seats' | 'past'

  const demoTutors = bookedDemos
    .map((id) => CONNECT_TUTORS.find((t) => t.id === id))
    .filter(Boolean);

  const seatBatches = reservedSeats
    .map((id) => CONNECT_URGENT_BATCHES.find((b) => b.id === id))
    .filter(Boolean);

  return (
    <div className="space-y-4">
      {/* Segmented Pill Filter */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/70">
        {[
          { id: 'demos', label: `Demos (${demoTutors.length})` },
          { id: 'seats', label: `Seats (${seatBatches.length})` },
          { id: 'past', label: `Past (${PAST_BOOKINGS_MOCK.length})` },
        ].map((item) => {
          const active = segment === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSegment(item.id)}
              className={`py-2 px-2 rounded-lg text-[11px] font-extrabold transition-colors ${
                active
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* 1. Upcoming Demos */}
      {segment === 'demos' && (
        <div className="space-y-3">
          {demoTutors.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2">
              <CalendarCheck className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-sm font-extrabold text-slate-800">No upcoming demos yet</p>
              <p className="text-xs text-slate-500">
                Book a 15-minute free demo with any verified tutor from the Search tab.
              </p>
              <button
                type="button"
                onClick={onGoToSearch}
                className="mt-2 inline-flex items-center px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-bold"
              >
                Find Verified Tutors
              </button>
            </div>
          ) : (
            demoTutors.map((tutor) => (
              <div
                key={tutor.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold mb-1">
                      <Sparkles className="w-2.5 h-2.5" />
                      15-Min Free Demo Confirmed
                    </span>
                    <h3 className="text-sm font-black text-slate-900">{tutor.subject}</h3>
                    <p className="text-xs font-semibold text-slate-600 mt-0.5">
                      {tutor.name} • {tutor.medium} Medium
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleBookDemo?.(tutor.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-bold shrink-0"
                  >
                    <X className="w-3 h-3" />
                    Cancel
                  </button>
                </div>

                <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500 pt-2 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#D99B00]" />
                    {tutor.district}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#5B21B6]" />
                    Tomorrow • 7:00 PM
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 2. Reserved Seats */}
      {segment === 'seats' && (
        <div className="space-y-3">
          {seatBatches.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2">
              <CalendarCheck className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-sm font-extrabold text-slate-800">No reserved batch seats</p>
              <p className="text-xs text-slate-500">
                Reserve urgent open seats from the Home feed with 1 tap.
              </p>
              <button
                type="button"
                onClick={onGoToHome}
                className="mt-2 inline-flex items-center px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-bold"
              >
                View Open Seats
              </button>
            </div>
          ) : (
            seatBatches.map((batch) => (
              <div
                key={batch.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5B700]/20 text-[#7A5900] border border-[#F5B700]/40 text-[10px] font-extrabold mb-1">
                      Seat Reserved
                    </span>
                    <h3 className="text-sm font-black text-slate-900">{batch.title}</h3>
                    <p className="text-xs font-semibold text-slate-600 mt-0.5">
                      {batch.tutorName} • {batch.fee}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleReserveSeat?.(batch.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-bold shrink-0"
                  >
                    <X className="w-3 h-3" />
                    Unreserve
                  </button>
                </div>

                <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500 pt-2 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#D99B00]" />
                    {batch.district} ({batch.medium})
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#5B21B6]" />
                    {batch.time}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 3. Past */}
      {segment === 'past' && (
        <div className="space-y-3">
          {PAST_BOOKINGS_MOCK.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {item.dateLabel}
                </span>
                <span className="text-[10px] font-bold text-slate-400">
                  {item.district} • {item.medium}
                </span>
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">{item.title}</h3>
              <p className="text-xs text-slate-500">{item.tutorName}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
