import React, { useState, useMemo } from 'react';
import {
  CONNECT_DISTRICTS,
  CONNECT_MEDIUMS,
  CONNECT_TUTORS,
} from './connectMockData';
import {
  Search,
  MapPin,
  Star,
  BadgeCheck,
  MessageSquare,
  CalendarCheck,
  Check,
  X,
  Clock,
} from 'lucide-react';

const STATUS_META = {
  available: { dot: 'bg-emerald-500', label: 'Available Now', text: 'text-emerald-700' },
  teaching: { dot: 'bg-amber-400', label: 'Teaching', text: 'text-amber-700' },
  away: { dot: 'bg-slate-300', label: 'Away', text: 'text-slate-500' },
};

export default function ConnectSearchTab({
  selectedDistrict,
  onChangeDistrict,
  bookedDemos,
  onToggleBookDemo,
  onOpenChatWithTutor,
}) {
  const [query, setQuery] = useState('');
  const [medium, setMedium] = useState('All');

  const filteredTutors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CONNECT_TUTORS.filter((t) => {
      if (selectedDistrict && t.district.toLowerCase() !== selectedDistrict.toLowerCase()) {
        return false;
      }
      if (medium !== 'All' && t.medium !== medium) {
        return false;
      }
      if (q) {
        return (
          t.name.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.district.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [query, selectedDistrict, medium]);

  return (
    <div className="space-y-3.5">
      {/* Search + 25-District Filter */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tutor name or subject (e.g. Maths, ICT)..."
            className="w-full pl-10 pr-8 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <MapPin className="w-3.5 h-3.5 text-[#D99B00] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedDistrict}
              onChange={(e) => onChangeDistrict?.(e.target.value)}
              aria-label="Filter by district"
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#0F172A]"
            >
              <option value="">All 25 Districts</option>
              {CONNECT_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          {selectedDistrict && (
            <button
              type="button"
              onClick={() => onChangeDistrict?.('')}
              className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 hover:text-slate-900"
            >
              Reset
            </button>
          )}
        </div>

        {/* Medium Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {CONNECT_MEDIUMS.map((m) => {
            const active = medium === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setMedium(m)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {m}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between px-0.5 text-[11px] font-bold text-slate-500">
        <span>
          {filteredTutors.length} Verified Tutor{filteredTutors.length === 1 ? '' : 's'}
          {selectedDistrict ? ` in ${selectedDistrict}` : ''}
        </span>
        {selectedDistrict && filteredTutors.length === 0 && (
          <button
            type="button"
            onClick={() => onChangeDistrict?.('')}
            className="text-[#5B21B6] hover:underline"
          >
            Show All Districts
          </button>
        )}
      </div>

      {/* Clean X-Style Tutor Cards */}
      {filteredTutors.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2">
          <p className="text-sm font-extrabold text-slate-800">
            No tutors matched in {selectedDistrict || 'this filter'} yet
          </p>
          <p className="text-xs text-slate-500">
            Try switching to “All 25 Districts” or another medium — many tutors also teach Online
            islandwide.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setMedium('All');
              onChangeDistrict?.('');
            }}
            className="mt-2 inline-flex items-center px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-bold"
          >
            View All Verified Tutors
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTutors.map((tutor) => {
            const status = STATUS_META[tutor.availabilityStatus] || STATUS_META.away;
            const isDemoBooked = bookedDemos.includes(tutor.id);

            return (
              <div
                key={tutor.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-2xl bg-slate-900 text-[#F5B700] flex items-center justify-center font-black text-sm">
                      {tutor.initials}
                    </div>
                    <span
                      title={status.label}
                      className={`w-3 h-3 rounded-full border-2 border-white absolute -bottom-0.5 -right-0.5 ${status.dot}`}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-sm font-black text-slate-900 truncate">{tutor.name}</h3>
                      {tutor.verified && (
                        <BadgeCheck className="w-4 h-4 text-[#5B21B6] shrink-0" title="Verified Tutor" />
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-700 mt-0.5">
                      {tutor.subject} • <span className="text-slate-500 font-semibold">{tutor.medium}</span>
                    </p>
                    <div className="flex items-center gap-2 flex-wrap mt-1 text-[11px]">
                      <span className={`inline-flex items-center gap-1 font-bold ${status.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                        {status.label}
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="inline-flex items-center gap-0.5 font-semibold text-slate-500">
                        <MapPin className="w-3 h-3" />
                        {tutor.district}
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="inline-flex items-center gap-0.5 font-extrabold text-slate-800">
                        <Star className="w-3 h-3 fill-[#F5B700] text-[#F5B700]" />
                        {tutor.rating}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{tutor.bio}</p>

                <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-900">
                      LKR {tutor.hourlyRate.toLocaleString()}/hr
                    </span>
                    {tutor.hasFreeDemo && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5B700]/15 border border-[#F5B700]/40 text-[#7A5900] text-[10px] font-extrabold">
                        <Clock className="w-2.5 h-2.5" />
                        15-Min Free Demo
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenChatWithTutor?.(tutor.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Message</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleBookDemo?.(tutor.id)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold text-xs transition-all active:scale-95 ${
                        isDemoBooked
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-[#0F172A] hover:bg-slate-800 text-white'
                      }`}
                    >
                      {isDemoBooked ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Demo Booked</span>
                        </>
                      ) : (
                        <>
                          <CalendarCheck className="w-3.5 h-3.5 text-[#F5B700]" />
                          <span>Book Demo</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
