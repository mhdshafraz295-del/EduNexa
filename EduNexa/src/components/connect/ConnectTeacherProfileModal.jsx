import React, { useState, useEffect } from 'react';
import { getInitials } from './connectConstants';
import { connectRequest } from './connectApi';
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
  Clock,
  BookmarkPlus,
} from 'lucide-react';

const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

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
  onSaveBooking,
  showToast,
}) {
  const [activeTab, setActiveTab] = useState('about'); // 'about' | 'reviews' | 'schedule'
  const [lightboxSrc, setLightboxSrc] = useState('');

  // Dynamic reviews state
  const [reviews, setReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [avgRating, setAvgRating] = useState(teacher?.avgRating ?? null);
  const [reviewsCount, setReviewsCount] = useState(teacher?.reviewsCount ?? 0);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setAvgRating(teacher?.avgRating ?? null);
    setReviewsCount(teacher?.reviewsCount ?? 0);
  }, [teacher?.id, teacher?.avgRating, teacher?.reviewsCount]);

  useEffect(() => {
    if (!teacher?.id) return;
    let cancelled = false;
    setLoadingReviews(true);
    connectRequest(`/teachers/${teacher.id}/reviews`)
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setReviews(res.data.reviews || []);
          setAvgRating(res.data.avgRating ?? null);
          setReviewsCount(res.data.reviewsCount ?? 0);
        }
      })
      .catch(() => {
        if (!cancelled) setReviews([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingReviews(false);
      });
    return () => {
      cancelled = true;
    };
  }, [teacher?.id]);

  if (!teacher) return null;

  const isOwnProfile = currentUser?.id === teacher.id;
  const subjectsList = (teacher.subjects || '')
    .split(/[,/&]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const availabilityInfo =
    AVAILABILITY_META[teacher.availabilityStatus] || AVAILABILITY_META.available;

  const schedules = Array.isArray(teacher.schedules) ? teacher.schedules : [];
  const groupedSchedules = DAY_ORDER.map((day) => ({
    day,
    slots: schedules.filter((s) => s.dayOfWeek === day),
  })).filter((g) => g.slots.length > 0);

  const canWriteReview =
    Boolean(teacher.eligibleBookingId) &&
    !reviewSubmitted &&
    currentUser?.role === 'STUDENT' &&
    !isOwnProfile;

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/connect?teacher=${teacher.id}`;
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
      showToast?.('Profile link copied!');
    } catch {
      showToast?.('Profile link copied!');
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!commentInput.trim() || submittingReview) return;
    try {
      setSubmittingReview(true);
      const res = await connectRequest(`/teachers/${teacher.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({
          rating: ratingInput,
          comment: commentInput.trim(),
        }),
      });
      if (res.success && res.data) {
        setReviews((prev) => [res.data.review, ...prev]);
        setAvgRating(res.data.avgRating);
        setReviewsCount(res.data.reviewsCount);
        setCommentInput('');
        setReviewSubmitted(true);
        showToast?.('Review submitted');
      }
    } catch (err) {
      showToast?.(err.message || 'Could not submit review', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center md:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-[100dvh] md:h-auto md:max-h-[88vh] md:max-w-2xl md:rounded-2xl md:shadow-2xl md:border md:border-slate-200 bg-[#F8FAFC] flex flex-col overflow-hidden"
      >
        {/* Monochrome Hero Header (Optional Cover Banner + Dark Opacity Gradient Overlay) */}
        <div className="shrink-0 relative overflow-hidden bg-[#0F172A] text-white px-4 md:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-5 pb-4">
          {teacher.coverBannerUrl && (
            <>
              <img
                src={teacher.coverBannerUrl}
                alt={`${teacher.name} cover banner`}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-b from-[#0B1221]/60 via-[#0B1221]/75 to-[#0B1221]/95"
              />
            </>
          )}
          <div className="relative z-10 space-y-4">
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
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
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
                {teacher.experience ? ` • ${teacher.experience}` : ''}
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
            <div className="rounded-xl bg-white/10 backdrop-blur-xs py-2 px-2 text-center">
              <p className="text-sm font-bold text-white">{teacher.bookingsCount ?? 0}</p>
              <p className="text-[10px] text-slate-300">Bookings</p>
            </div>
          </div>
          </div>
        </div>

        {/* 3 Underline Tabs */}
        <div className="shrink-0 bg-white border-b border-slate-200 md:px-6 grid grid-cols-3">
          {[
            { id: 'about', label: 'About' },
            { id: 'reviews', label: reviewsCount > 0 ? `Reviews (${reviewsCount})` : 'Reviews' },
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
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 md:p-6 space-y-3">
          {loading && (
            <div className="flex items-center justify-center py-2">
              <div className="w-4 h-4 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {/* ABOUT TAB */}
          {activeTab === 'about' && (
            <>
              <div className="flex flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#0F172A]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0F172A]" />
                  Verified Teacher
                </span>
                {teacher.experience && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#0F172A]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
                    {teacher.experience}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#0F172A]">
                  <Globe className="w-3.5 h-3.5 text-[#64748B]" />
                  {teacher.medium || 'English'} Medium
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#0F172A]">
                  <MapPin className="w-3.5 h-3.5 text-[#64748B]" />
                  {teacher.district || 'Sri Lanka'}
                </span>
                {teacher.isOnline && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#0F172A]">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Online
                  </span>
                )}
                {teacher.isPhysical && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-[#0F172A]">
                    Physical
                  </span>
                )}
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  About Me
                </h3>
                <p className="text-xs text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                  {teacher.bio || 'No bio added yet.'}
                </p>
              </div>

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

              {(() => {
                const activePosters =
                  Array.isArray(teacher.posters) && teacher.posters.length > 0
                    ? teacher.posters
                    : teacher.posterUrl
                    ? [{ id: 'legacy', imageUrl: teacher.posterUrl }]
                    : [];
                if (activePosters.length === 0) return null;
                return (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between px-0.5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                        Class Posters
                      </h3>
                      <span className="text-[10px] font-medium text-[#64748B]">
                        {activePosters.length > 1 ? 'Swipe to view • Tap to zoom' : 'Tap to zoom'}
                      </span>
                    </div>
                    <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 no-scrollbar">
                      {activePosters.map((poster, idx) => (
                        <button
                          key={poster.id || idx}
                          type="button"
                          onClick={() => setLightboxSrc(poster.imageUrl)}
                          className="rounded-xl overflow-hidden shrink-0 w-[82%] sm:w-[260px] snap-center focus:outline-none cursor-pointer"
                        >
                          <img
                            src={poster.imageUrl}
                            alt={`${teacher.name} class poster ${idx + 1}`}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-64 object-cover block"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </>
          )}

          {/* REVIEWS TAB */}
          {activeTab === 'reviews' && (
            <div className="space-y-3">
              {/* Rating Summary */}
              {reviewsCount > 0 && (
                <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                      Student Rating
                    </p>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-2xl font-bold text-[#0F172A]">{avgRating ?? '—'}</span>
                      <span className="text-xs text-[#64748B]">/ 5.0</span>
                    </div>
                  </div>
                  <div className="text-right space-y-1">
                    <div className="flex items-center justify-end gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            n <= Math.round(avgRating || 0)
                              ? 'fill-[#F5B700] text-[#F5B700]'
                              : 'text-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] font-semibold text-[#64748B]">
                      {reviewsCount} verified review{reviewsCount === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
              )}

              {/* Inline Review Form (Eligible Students with Completed Booking Only) */}
              {canWriteReview && (
                <form
                  onSubmit={handleSubmitReview}
                  className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                      Write a Review
                    </h3>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRatingInput(n)}
                          className="p-0.5"
                          aria-label={`Rate ${n} stars`}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              n <= ratingInput
                                ? 'fill-[#F5B700] text-[#F5B700]'
                                : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    required
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder={`Share your experience learning with ${teacher.name}...`}
                    className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A] resize-none"
                  />

                  <button
                    type="submit"
                    disabled={!commentInput.trim() || submittingReview}
                    className="w-full py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40"
                  >
                    {submittingReview ? 'Submitting...' : 'Submit Review'}
                  </button>
                </form>
              )}

              {/* Reviews List or Empty State */}
              {loadingReviews ? (
                <div className="py-8 flex justify-center">
                  <div className="w-5 h-5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
                </div>
              ) : reviews.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2">
                  <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
                    <Star className="w-4 h-4" />
                  </div>
                  <p className="text-sm font-bold text-[#0F172A]">No reviews yet</p>
                  <p className="text-xs text-[#64748B] max-w-xs mx-auto leading-relaxed">
                    Verified student reviews will appear here after completed sessions with {teacher.name}.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {reviews.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {r.student?.avatarUrl ? (
                            <img
                              src={r.student.avatarUrl}
                              alt={r.student.name}
                              className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-[10px] font-bold shrink-0">
                              {getInitials(r.student?.name)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#0F172A] truncate">
                              {r.student?.name || 'Student'}
                            </p>
                            <p className="text-[10px] text-[#64748B]">
                              {new Date(r.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-3 h-3 ${
                                n <= r.rating
                                  ? 'fill-[#F5B700] text-[#F5B700]'
                                  : 'text-slate-300'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="text-xs text-[#0F172A] leading-relaxed">{r.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SCHEDULE TAB */}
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
              <div className="grid grid-cols-2 gap-2">
                <div
                  className={`rounded-2xl border p-3.5 space-y-1 bg-white ${
                    teacher.isOnline ? 'border-slate-300' : 'border-slate-200 opacity-50'
                  }`}
                >
                  <Monitor className="w-4 h-4 text-[#0F172A]" />
                  <p className="text-xs font-bold text-[#0F172A]">Online Classes</p>
                  <p className="text-[11px] text-[#64748B]">
                    {teacher.isOnline ? 'Available' : 'Not offered'}
                  </p>
                </div>

                <div
                  className={`rounded-2xl border p-3.5 space-y-1 bg-white ${
                    teacher.isPhysical ? 'border-slate-300' : 'border-slate-200 opacity-50'
                  }`}
                >
                  <Building className="w-4 h-4 text-[#0F172A]" />
                  <p className="text-xs font-bold text-[#0F172A]">Physical Classes</p>
                  <p className="text-[11px] text-[#64748B]">
                    {teacher.isPhysical ? teacher.district || 'Available' : 'Not offered'}
                  </p>
                </div>
              </div>

              {/* Real Weekly Time Slots */}
              <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#64748B]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                      Weekly Slots
                    </h3>
                  </div>
                  {groupedSchedules.length > 0 && !isOwnProfile && (
                    <span className="text-[10px] font-medium text-[#64748B]">Tap a slot to book</span>
                  )}
                </div>

                {groupedSchedules.length === 0 ? (
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    No fixed weekly slots published yet. Tap <strong className="text-[#0F172A]">Book Session</strong> below or message {teacher.name} to arrange a time.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {groupedSchedules.map(({ day, slots }) => (
                      <div key={day} className="space-y-1.5">
                        <p className="text-[11px] font-bold text-[#0F172A]">{day}</p>
                        <div className="grid grid-cols-1 gap-1.5">
                          {slots.map((slot) => (
                            <button
                              key={slot.id}
                              type="button"
                              disabled={isOwnProfile}
                              onClick={() => {
                                if (isOwnProfile) return;
                                onClose?.();
                                onBookTeacher?.(teacher, slot);
                              }}
                              className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 flex items-center justify-between gap-2 text-left transition-colors disabled:opacity-60"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {slot.subject && (
                                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-[#0F172A]">
                                      {slot.subject}
                                    </span>
                                  )}
                                  {slot.specificDate && (
                                    <span className="text-[10px] font-semibold text-[#64748B]">
                                      {new Date(`${slot.specificDate}T00:00:00`).toLocaleDateString([], {
                                        month: 'short',
                                        day: 'numeric',
                                        year: 'numeric',
                                      })}
                                    </span>
                                  )}
                                </div>
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                                  <Clock className="w-3.5 h-3.5 text-[#64748B]" />
                                  {slot.startTime} – {slot.endTime}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-semibold uppercase text-[#0F172A] shrink-0">
                                {slot.mode === 'ONLINE' && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                )}
                                {slot.mode}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="shrink-0 bg-white border-t border-slate-200 px-4 md:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-3.5 flex items-center justify-between gap-3">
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
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onMessageTeacher?.(teacher);
                }}
                className="p-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] transition-colors"
                aria-label={`Message ${teacher.name}`}
                title="Message teacher"
              >
                <MessageSquare className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onSaveBooking?.(teacher);
                }}
                className="p-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] transition-colors"
                aria-label="Add to Bookings"
                title="Add to Bookings"
              >
                <BookmarkPlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onBookTeacher?.(teacher);
                }}
                className="px-3.5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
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
