import React, { useState } from 'react';
import { getInitials } from './connectConstants';
import {
  ArrowLeft,
  Share2,
  MapPin,
  Globe,
  GraduationCap,
  BookOpen,
  Calendar,
  Monitor,
  Building,
  MessageSquare,
  CheckCircle2,
  Star,
  X,
} from 'lucide-react';

const AVAILABILITY_META = {
  available: {
    label: 'Available for new students',
    detail: 'Accepting 15-minute free demo requests and new batch enrollments.',
  },
  teaching: {
    label: 'Currently teaching',
    detail: 'Limited slots available — send a message or booking request to confirm timing.',
  },
  away: {
    label: 'Temporarily away',
    detail: 'Replies may take longer than usual.',
  },
};

export default function ConnectTeacherProfileModal({
  teacher,
  loading,
  currentUser,
  onClose,
  onToggleFollow,
  onMessageTeacher,
  onBookTeacher,
  showToast,
}) {
  const [activeTab, setActiveTab] = useState('about'); // 'about' | 'reviews' | 'schedule'
  const [lightboxSrc, setLightboxSrc] = useState('');

  if (!teacher) return null;

  const isOwnProfile = currentUser?.id === teacher.id;
  const subjectsList = (teacher.subjects || '')
    .split(/[,/&]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const availabilityInfo =
    AVAILABILITY_META[teacher.availabilityStatus] || AVAILABILITY_META.available;

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/connect?district=${encodeURIComponent(
      teacher.district || ''
    )}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${teacher.name} — EduNexa Connect`,
          text: `${teacher.name} (${teacher.subjects || 'Teacher'} • ${teacher.district}) on EduNexa Connect`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard?.writeText(shareUrl);
      showToast?.('Profile link copied');
    } catch {
      showToast?.('Profile link copied');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex justify-center">
      <div className="w-full md:max-w-md h-[100dvh] bg-[#F8FAFC] flex flex-col overflow-hidden md:border-x md:border-slate-200">
        {/* Monochrome Hero Header */}
        <div className="shrink-0 bg-[#0F172A] text-white px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4 space-y-4">
          {/* Top Action Row */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="p-2 -ml-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShare}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-white transition-colors"
                aria-label="Share profile"
              >
                <Share2 className="w-4 h-4" />
              </button>

              {!isOwnProfile && (
                <button
                  type="button"
                  onClick={() => onToggleFollow?.(teacher.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    teacher.isFollowing
                      ? 'bg-white text-[#0F172A] border-white'
                      : 'bg-white/10 text-white border-white/25 hover:bg-white/20'
                  }`}
                >
                  {teacher.isFollowing ? 'Following' : '+ Follow'}
                </button>
              )}
            </div>
          </div>

          {/* Identity Block */}
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => teacher.avatarUrl && setLightboxSrc(teacher.avatarUrl)}
              className="shrink-0 focus:outline-none"
              aria-label="View teacher photo"
            >
              {teacher.avatarUrl ? (
                <img
                  src={teacher.avatarUrl}
                  alt={teacher.name}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-white/20"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-white/10 border-2 border-white/20 text-white flex items-center justify-center text-lg font-bold">
                  {getInitials(teacher.name)}
                </div>
              )}
            </button>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-base font-bold text-white truncate">{teacher.name}</h2>
                <span
                  className="w-2 h-2 rounded-full bg-[#F5B700] shrink-0"
                  title="Verified Teacher"
                />
                {teacher.isFeaturedActive && (
                  <span className="px-2 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10px] font-semibold text-white">
                    Featured
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 truncate">
                {teacher.qualification || teacher.subjects || 'Verified Teacher'}
              </p>
              <p className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 shrink-0" />
                <span>
                  {teacher.district || 'Sri Lanka'} • {teacher.medium || 'English'} Medium
                </span>
              </p>
            </div>
          </div>

          {/* 3-Column Translucent Stats Strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-white/10 py-2 px-2 text-center">
              <p className="text-sm font-bold text-white">{teacher.followersCount ?? 0}</p>
              <p className="text-[10px] text-slate-300">Followers</p>
            </div>
            <div className="rounded-xl bg-white/10 py-2 px-2 text-center">
              <p className="text-sm font-bold text-white">{teacher.postsCount ?? 0}</p>
              <p className="text-[10px] text-slate-300">Posts</p>
            </div>
            <div className="rounded-xl bg-white/10 py-2 px-2 text-center">
              <p className="text-sm font-bold text-white">{teacher.bookingsCount ?? 0}</p>
              <p className="text-[10px] text-slate-300">Bookings</p>
            </div>
          </div>
        </div>

        {/* 3 Underline Tabs */}
        <div className="shrink-0 bg-white border-b border-slate-200 grid grid-cols-3">
          {[
            { id: 'about', label: 'About' },
            { id: 'reviews', label: 'Reviews' },
            { id: 'schedule', label: 'Schedule' },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-3 text-xs font-semibold border-b-2 transition-colors ${
                  active
                    ? 'border-[#0F172A] text-[#0F172A]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3">
          {loading && (
            <div className="flex items-center justify-center py-2">
              <div className="w-4 h-4 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {activeTab === 'about' && (
            <>
              {/* Verified Badges */}
              <div className="flex flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#0F172A]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0F172A]" />
                  Verified Teacher
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#0F172A]">
                  <Globe className="w-3.5 h-3.5 text-[#64748B]" />
                  {teacher.medium || 'English'} Medium
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#0F172A]">
                  <MapPin className="w-3.5 h-3.5 text-[#64748B]" />
                  {teacher.district || 'Sri Lanka'}
                </span>
              </div>

              {/* About Me */}
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  About Me
                </h3>
                <p className="text-xs text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                  {teacher.bio || 'No bio added yet.'}
                </p>
              </div>

              {/* Education & Qualifications */}
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
                <div className="flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-[#64748B]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Education &amp; Qualifications
                  </h3>
                </div>
                <p className="text-xs font-semibold text-[#0F172A]">
                  {teacher.qualification || 'Qualification not specified yet.'}
                </p>
              </div>

              {/* Subjects Taught */}
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[#64748B]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Subjects Taught
                  </h3>
                </div>
                {subjectsList.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {subjectsList.map((subj) => (
                      <span
                        key={subj}
                        className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-[#0F172A]"
                      >
                        {subj}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">Subjects not listed yet.</p>
                )}
              </div>

              {/* Class Poster */}
              {teacher.posterUrl && (
                <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Class Poster
                  </h3>
                  <button
                    type="button"
                    onClick={() => setLightboxSrc(teacher.posterUrl)}
                    className="block w-full focus:outline-none"
                  >
                    <img
                      src={teacher.posterUrl}
                      alt={`${teacher.name} class poster`}
                      className="w-full max-h-64 object-contain rounded-xl border border-slate-200 bg-[#F8FAFC]"
                    />
                  </button>
                </div>
              )}
            </>
          )}

          {activeTab === 'reviews' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2">
              <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
                <Star className="w-4 h-4" />
              </div>
              <p className="text-sm font-bold text-[#0F172A]">No reviews yet</p>
              <p className="text-xs text-[#64748B] max-w-xs mx-auto leading-relaxed">
                Verified student reviews will appear here after completed sessions with {teacher.name}.
              </p>
            </div>
          )}

          {activeTab === 'schedule' && (
            <div className="space-y-3">
              {/* Availability Card */}
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#F5B700]" />
                  <h3 className="text-xs font-bold text-[#0F172A]">{availabilityInfo.label}</h3>
                </div>
                <p className="text-xs text-[#64748B] leading-relaxed">{availabilityInfo.detail}</p>
              </div>

              {/* Class Modes */}
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#64748B]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Class Modes
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div
                    className={`rounded-xl border p-3 space-y-1 ${
                      teacher.isOnline
                        ? 'bg-[#F8FAFC] border-slate-300'
                        : 'bg-white border-slate-200 opacity-50'
                    }`}
                  >
                    <Monitor className="w-4 h-4 text-[#0F172A]" />
                    <p className="text-xs font-bold text-[#0F172A]">Online Classes</p>
                    <p className="text-[11px] text-[#64748B]">
                      {teacher.isOnline ? 'Available' : 'Not offered'}
                    </p>
                  </div>

                  <div
                    className={`rounded-xl border p-3 space-y-1 ${
                      teacher.isPhysical
                        ? 'bg-[#F8FAFC] border-slate-300'
                        : 'bg-white border-slate-200 opacity-50'
                    }`}
                  >
                    <Building className="w-4 h-4 text-[#0F172A]" />
                    <p className="text-xs font-bold text-[#0F172A]">Physical Classes</p>
                    <p className="text-[11px] text-[#64748B]">
                      {teacher.isPhysical ? teacher.district || 'Available' : 'Not offered'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Free Demo Note */}
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1">
                <p className="text-xs font-bold text-[#0F172A]">15-Minute Free Demo Session</p>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Tap <strong className="text-[#0F172A]">Book Session</strong> below or message{' '}
                  {teacher.name} directly to agree on a convenient day and time slot.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
              Hourly Fee
            </p>
            <p className="text-sm font-bold text-[#0F172A] truncate">
              {teacher.hourlyRate
                ? `LKR ${Number(teacher.hourlyRate).toLocaleString()}`
                : 'Contact for fee'}
            </p>
          </div>

          {!isOwnProfile && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onMessageTeacher?.(teacher);
                }}
                className="p-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] transition-colors"
                aria-label={`Message ${teacher.name}`}
              >
                <MessageSquare className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onBookTeacher?.(teacher);
                }}
                className="px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
              >
                Book Session
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full-Screen Image Lightbox (DP or Class Poster) */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxSrc('')}
        >
          <button
            type="button"
            onClick={() => setLightboxSrc('')}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Close image"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxSrc}
            alt={teacher.name}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[84vh] rounded-2xl object-contain border border-white/15"
          />
        </div>
      )}
    </div>
  );
}
