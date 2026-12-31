import React from 'react';
import { getInitials } from './connectConstants';
import { Search, UserPlus, ArrowRight, MapPin, Users } from 'lucide-react';

export default function ConnectHomeTab({
  teachers,
  onGoToSearch,
  onGoToCreateTeacher,
  onMessageTeacher,
  onBookTeacher,
}) {
  return (
    <div className="space-y-5">
      {/* Clean Top Search Bar (tap jumps to Search) */}
      <button
        type="button"
        onClick={onGoToSearch}
        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-left text-xs font-medium text-[#64748B] hover:border-slate-300 transition-colors"
      >
        <Search className="w-4 h-4 text-[#64748B] shrink-0" />
        <span>Search teachers by subject or district...</span>
      </button>

      {/* Two Clean Monochrome Role / Action Cards */}
      <div className="grid grid-cols-1 gap-2.5">
        <button
          type="button"
          onClick={onGoToSearch}
          className="w-full text-left rounded-2xl bg-white border border-slate-200 hover:border-slate-300 p-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
              For Students &amp; Parents
            </span>
            <h2 className="text-sm font-bold text-[#0F172A]">Find a Teacher</h2>
            <p className="text-xs text-[#64748B]">
              Filter by district, subject, and medium to connect directly.
            </p>
          </div>
          <div className="w-9 h-9 rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center shrink-0 text-[#0F172A]">
            <ArrowRight className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={onGoToCreateTeacher}
          className="w-full text-left rounded-2xl bg-white border border-slate-200 hover:border-slate-300 p-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0F172A]" />
              For Educators
            </span>
            <h2 className="text-sm font-bold text-[#0F172A]">Are you a Teacher?</h2>
            <p className="text-xs text-[#64748B]">
              Set up your profile, photo (DP), subjects, district &amp; fees.
            </p>
          </div>
          <div className="w-9 h-9 rounded-full bg-[#0F172A] text-white flex items-center justify-center shrink-0">
            <UserPlus className="w-4 h-4" />
          </div>
        </button>
      </div>

      {/* Recommended Teachers (Real Profiles Only) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Recommended Teachers
          </h3>
          {teachers.length > 0 && (
            <button
              type="button"
              onClick={onGoToSearch}
              className="text-xs font-semibold text-[#0F172A] hover:underline"
            >
              View all
            </button>
          )}
        </div>

        {teachers.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-3">
            <div className="w-11 h-11 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
              <Users className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#0F172A]">No teachers listed yet</p>
              <p className="text-xs text-[#64748B] max-w-xs mx-auto">
                Be the first to create a teacher profile so students across Sri Lanka can find and
                message you directly.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToCreateTeacher}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Teacher Profile</span>
            </button>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-200 overflow-hidden">
            {teachers.slice(0, 5).map((t) => (
              <div key={t.id} className="p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {t.avatarUrl ? (
                    <img
                      src={t.avatarUrl}
                      alt={t.name}
                      className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                      {getInitials(t.name)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-[#0F172A] truncate">{t.name}</h4>
                    <p className="text-xs text-[#64748B] truncate">
                      {t.subjects || 'General'} • {t.medium}
                    </p>
                    <p className="text-[11px] text-[#64748B] inline-flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>{t.district}</span>
                      {t.hourlyFee ? <span>• LKR {Number(t.hourlyFee).toLocaleString()}/hr</span> : null}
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
    </div>
  );
}
