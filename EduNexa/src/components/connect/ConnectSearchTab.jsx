import React, { useState, useEffect } from 'react';
import { CONNECT_DISTRICTS, CONNECT_MEDIUMS, getInitials } from './connectConstants';
import { Search, MapPin, X, Users, Star, Bookmark } from 'lucide-react';

export default function ConnectSearchTab({
  teachers,
  loading,
  selectedDistrict,
  onChangeDistrict,
  searchQuery,
  onChangeSearchQuery,
  selectedMedium,
  onChangeMedium,
  onToggleFollow,
  onToggleBookmark,
  onMessageTeacher,
  onBookTeacher,
  onOpenTeacherProfile,
}) {
  const [localInput, setLocalInput] = useState(searchQuery || '');

  useEffect(() => {
    const timer = setTimeout(() => {
      onChangeSearchQuery?.(localInput);
    }, 220);
    return () => clearTimeout(timer);
  }, [localInput]);

  return (
    <div className="space-y-4">
      {/* Minimal Search + District & Medium Filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={localInput}
            onChange={(e) => setLocalInput(e.target.value)}
            placeholder="Search approved teachers by name or subject..."
            className="w-full pl-10 pr-8 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#0F172A]"
          />
          {localInput && (
            <button
              type="button"
              onClick={() => setLocalInput('')}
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
            const active = selectedMedium === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => onChangeMedium?.(m)}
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

      {/* Results Count */}
      <div className="px-0.5 text-[11px] font-semibold text-[#64748B]">
        {loading
          ? 'Loading teachers...'
          : `${teachers.length} approved ${teachers.length === 1 ? 'teacher' : 'teachers'}${
              selectedDistrict ? ` in ${selectedDistrict}` : ''
            }`}
      </div>

      {/* Approved Teachers Directory */}
      {loading ? (
        <div className="py-10 flex justify-center">
          <div className="w-6 h-6 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : teachers.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2.5">
          <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <Users className="w-4 h-4" />
          </div>
          <p className="text-sm font-bold text-[#0F172A]">
            {selectedDistrict
              ? `No tutors registered in ${selectedDistrict} yet`
              : 'No approved tutors found'}
          </p>
          <p className="text-xs text-[#64748B] max-w-xs mx-auto">
            Approved teacher profiles will appear here automatically.
          </p>
          {(selectedDistrict || localInput || selectedMedium !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setLocalInput('');
                onChangeSearchQuery?.('');
                onChangeMedium?.('All');
                onChangeDistrict?.('');
              }}
              className="mt-1 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-200 overflow-hidden">
          {teachers.map((t) => {
            const isOnlineAvailable =
              Boolean(t.isOnline) || String(t.availabilityStatus || '').toLowerCase() === 'available';
            return (
              <div key={t.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenTeacherProfile?.(t)}
                    className="flex items-center gap-3 min-w-0 text-left hover:opacity-85 transition-opacity"
                  >
                    <div className="relative shrink-0">
                      {t.avatarUrl ? (
                        <img
                          src={t.avatarUrl}
                          alt={t.name}
                          loading="lazy"
                          decoding="async"
                          className="w-11 h-11 rounded-full object-cover border border-slate-200"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold">
                          {getInitials(t.name)}
                        </div>
                      )}
                      {isOnlineAvailable && (
                        <span
                          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                          title="Online"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-bold text-[#0F172A] truncate hover:underline">{t.name}</h3>
                        {t.isFeaturedActive && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#0F172A] shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
                            Featured
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#64748B] truncate">
                        {t.subjects || 'Teacher'} • {t.district}
                        {t.isOnline && (
                          <span className="ml-1.5 text-emerald-600 font-semibold">• Online</span>
                        )}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFollow?.(t.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors shrink-0 ${
                      t.isFollowing
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70'
                        : 'bg-[#0F172A] text-white border-[#0F172A] hover:bg-slate-800'
                    }`}
                  >
                    {t.isFollowing ? 'Following' : '+ Follow'}
                  </button>
                </div>

                {/* Compact Metadata Chips */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {t.reviewsCount > 0 && t.avgRating ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#0F172A]">
                      <Star className="w-2.5 h-2.5 fill-[#F5B700] text-[#F5B700]" />
                      <span>{Number(t.avgRating).toFixed(1)}</span>
                      <span className="text-[#64748B]">({t.reviewsCount})</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#64748B]">
                      New
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#0F172A]">
                    {t.medium} Medium
                  </span>
                  {t.hourlyRate && (
                    <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#0F172A]">
                      LKR {Number(t.hourlyRate).toLocaleString()}/hr
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#64748B]">
                    {t.followersCount || 0} follower{t.followersCount === 1 ? '' : 's'}
                  </span>
                </div>

                {t.bio && (
                  <p className="text-xs text-[#64748B] leading-relaxed line-clamp-2">{t.bio}</p>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onToggleBookmark?.({ teacherId: t.id })}
                    className={`p-1.5 rounded-lg border transition-colors ${
                      t.isBookmarked
                        ? 'bg-slate-100 border-slate-300 text-[#0F172A]'
                        : 'bg-white border-slate-200 text-[#64748B] hover:text-[#0F172A]'
                    }`}
                    aria-label={t.isBookmarked ? 'Remove saved teacher' : 'Save teacher'}
                    title={t.isBookmarked ? 'Saved' : 'Save teacher'}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${t.isBookmarked ? 'fill-[#0F172A]' : ''}`} />
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onMessageTeacher?.(t)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 transition-colors"
                    >
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() => onBookTeacher?.(t)}
                      className="px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                    >
                      Book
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
