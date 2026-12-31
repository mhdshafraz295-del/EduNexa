import React, { useState, useMemo } from 'react';
import { CONNECT_DISTRICTS, CONNECT_MEDIUMS, getInitials } from './connectConstants';
import { Search, MapPin, X, UserPlus } from 'lucide-react';

export default function ConnectSearchTab({
  teachers,
  selectedDistrict,
  onChangeDistrict,
  onMessageTeacher,
  onBookTeacher,
  onGoToCreateTeacher,
}) {
  const [query, setQuery] = useState('');
  const [medium, setMedium] = useState('All');

  const filteredTeachers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return teachers.filter((t) => {
      if (selectedDistrict && String(t.district || '').toLowerCase() !== selectedDistrict.toLowerCase()) {
        return false;
      }
      if (medium !== 'All' && t.medium !== medium) {
        return false;
      }
      if (q) {
        return (
          String(t.name || '').toLowerCase().includes(q) ||
          String(t.subjects || '').toLowerCase().includes(q) ||
          String(t.district || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [teachers, query, selectedDistrict, medium]);

  return (
    <div className="space-y-4">
      {/* Minimal Search + District & Medium Filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by teacher name or subject..."
            className="w-full pl-10 pr-8 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#0F172A]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A]"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <MapPin className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedDistrict}
              onChange={(e) => onChangeDistrict?.(e.target.value)}
              aria-label="Filter by district"
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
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
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {CONNECT_MEDIUMS.map((m) => {
            const active = medium === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setMedium(m)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-[#64748B] border-slate-200 hover:border-slate-300 hover:text-[#0F172A]'
                }`}
              >
                {m}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between px-0.5 text-[11px] font-semibold text-[#64748B]">
        <span>
          {filteredTeachers.length} {filteredTeachers.length === 1 ? 'teacher' : 'teachers'}
          {selectedDistrict ? ` in ${selectedDistrict}` : ''}
        </span>
      </div>

      {/* Clean List-Style Directory Rows or Minimal Empty State */}
      {filteredTeachers.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-3">
          <div className="w-11 h-11 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <Search className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#0F172A]">
              {selectedDistrict
                ? `No tutors registered in ${selectedDistrict} yet`
                : 'No tutors match your search yet'}
            </p>
            <p className="text-xs text-[#64748B] max-w-xs mx-auto">
              Real teacher profiles will appear here once teachers publish their profiles.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            {(selectedDistrict || query || medium !== 'All') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setMedium('All');
                  onChangeDistrict?.('');
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={onGoToCreateTeacher}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Teacher Profile</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-200 overflow-hidden">
          {filteredTeachers.map((t) => (
            <div key={t.id} className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {t.avatarUrl ? (
                  <img
                    src={t.avatarUrl}
                    alt={t.name}
                    className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                    {getInitials(t.name)}
                  </div>
                )}

                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#0F172A] truncate">{t.name}</h3>
                  <p className="text-xs text-[#64748B] truncate">
                    {t.subjects || 'General'} • {t.district}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5 truncate">
                    {t.medium} • {t.mode || 'Online & Physical'}
                    {t.hourlyFee ? ` • LKR ${Number(t.hourlyFee).toLocaleString()}/hr` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onMessageTeacher?.(t.id)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 transition-colors"
                >
                  Message
                </button>
                <button
                  type="button"
                  onClick={() => onBookTeacher?.(t)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
                >
                  Book
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
