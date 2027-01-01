import React, { useState, useRef, useEffect } from 'react';
import { CONNECT_DISTRICTS, getInitials } from './connectConstants';
import { connectRequest } from './connectApi';
import ConnectSubjectPicker from './ConnectSubjectPicker';
import {
  Camera,
  Check,
  ChevronRight,
  RotateCcw,
  RefreshCw,
  LogOut,
  Trash2,
  User,
  ImagePlus,
  Building2,
  Eye,
  X,
  Image as ImageIcon,
  Calendar,
  Clock,
  Plus,
  Bookmark,
  Share2,
  ArrowRight,
  MessageCircle,
  ArrowUp,
  Pencil,
  ExternalLink,
} from 'lucide-react';

const MEDIUM_OPTIONS = ['Tamil', 'Sinhala', 'English'];
const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const AVAILABILITY_OPTIONS = [
  { value: 'available', label: 'Available for new students' },
  { value: 'teaching', label: 'Currently busy / teaching' },
  { value: 'away', label: 'Temporarily away' },
];

function compressImageFile(file, maxDim = 400, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function ConnectProfileTab({
  currentUser,
  ownPosts,
  onSaveProfile,
  onDeletePost,
  onLogout,
  onOpenAuth,
  onReplayOnboarding,
  onReplaySplash,
  onOpenTeacherProfile,
  onToggleBookmark,
  onGoToHome,
  showToast,
}) {
  const fileInputRef = useRef(null);
  const coverBannerInputRef = useRef(null);
  const posterInputRef = useRef(null);
  const slipInputRef = useRef(null);

  const [subTab, setSubTab] = useState('edit'); // 'edit' | 'schedule' | 'saved' | 'poster' | 'boost'
  const [isEditing, setIsEditing] = useState(false);
  const [dpMenuOpen, setDpMenuOpen] = useState(false);
  const [viewingFullDp, setViewingFullDp] = useState(false);

  const [name, setName] = useState(currentUser?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(currentUser?.avatarUrl || '');
  const [coverBannerUrl, setCoverBannerUrl] = useState(currentUser?.coverBannerUrl || '');
  const [coverBannerDirty, setCoverBannerDirty] = useState(false);
  const [district, setDistrict] = useState(currentUser?.district || 'Colombo');
  const [medium, setMedium] = useState(currentUser?.medium || 'English');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [subjects, setSubjects] = useState(currentUser?.subjects || '');
  const [qualification, setQualification] = useState(currentUser?.qualification || '');
  const [experience, setExperience] = useState(currentUser?.experience || '');
  const [hourlyRate, setHourlyRate] = useState(currentUser?.hourlyRate ?? '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [whatsappGroupUrl, setWhatsappGroupUrl] = useState(currentUser?.whatsappGroupUrl || '');
  const [studentAppUrl, setStudentAppUrl] = useState(currentUser?.studentAppUrl || '');
  const [examLabel, setExamLabel] = useState(currentUser?.examLabel || '');
  const [examDate, setExamDate] = useState(currentUser?.examDate || '');
  const [isOnline, setIsOnline] = useState(Boolean(currentUser?.isOnline ?? true));

  // Saved bookmarks state
  const [savedData, setSavedData] = useState({ posts: [], teachers: [] });
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [savedFilter, setSavedFilter] = useState('all'); // 'all' | 'posts' | 'teachers'
  const [isPhysical, setIsPhysical] = useState(Boolean(currentUser?.isPhysical ?? true));
  const [availabilityStatus, setAvailabilityStatus] = useState(
    currentUser?.availabilityStatus || 'available'
  );

  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [dpStatus, setDpStatus] = useState('');
  const [posterUploading, setPosterUploading] = useState(false);
  const [posters, setPosters] = useState(() =>
    Array.isArray(currentUser?.posters) ? currentUser.posters : []
  );
  const [replacingPosterId, setReplacingPosterId] = useState(null);
  const [deletingPosterId, setDeletingPosterId] = useState(null);

  // Featured Boost state (Approved Teachers)
  const [boostInfo, setBoostInfo] = useState(null);
  const [slipUrl, setSlipUrl] = useState('');
  const [boostNote, setBoostNote] = useState('');
  const [boostSubmitting, setBoostSubmitting] = useState(false);
  const [boostFeedback, setBoostFeedback] = useState('');

  // Weekly Schedule state (Approved Teachers)
  const teacherSubjectOptions = (currentUser?.subjects || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const [scheduleSlots, setScheduleSlots] = useState([]);
  const [slotSubject, setSlotSubject] = useState(() => teacherSubjectOptions[0] || '__custom__');
  const [customSlotSubject, setCustomSlotSubject] = useState('');
  const [slotDay, setSlotDay] = useState('Monday');
  const [slotSpecificDate, setSlotSpecificDate] = useState('');
  const [slotStart, setSlotStart] = useState('16:00');
  const [slotEnd, setSlotEnd] = useState('18:00');
  const [slotMode, setSlotMode] = useState('ONLINE');
  const [addingSlot, setAddingSlot] = useState(false);

  useEffect(() => {
    if (currentUser?.role === 'TEACHER' && currentUser?.status === 'APPROVED') {
      connectRequest('/featured-requests/me')
        .then((res) => {
          if (res.success) setBoostInfo(res.data);
        })
        .catch(() => {});
      connectRequest('/my-schedule')
        .then((res) => {
          if (res.success) setScheduleSlots(res.data || []);
        })
        .catch(() => {});
      connectRequest('/my-posters')
        .then((res) => {
          if (res.success && Array.isArray(res.data)) setPosters(res.data);
        })
        .catch(() => {});
    } else {
      setBoostInfo(null);
      setScheduleSlots([]);
      setPosters([]);
      setSubTab('edit');
    }
  }, [currentUser?.id, currentUser?.role, currentUser?.status]);

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name || '');
      setAvatarUrl(currentUser.avatarUrl || '');
      setDistrict(currentUser.district || 'Colombo');
      setMedium(currentUser.medium || 'English');
      setPhone(currentUser.phone || '');
      setSubjects(currentUser.subjects || '');
      setQualification(currentUser.qualification || '');
      setExperience(currentUser.experience || '');
      setHourlyRate(currentUser.hourlyRate ?? '');
      setBio(currentUser.bio || '');
      setWhatsappGroupUrl(currentUser.whatsappGroupUrl || '');
      setStudentAppUrl(currentUser.studentAppUrl || '');
      setExamLabel(currentUser.examLabel || '');
      setExamDate(currentUser.examDate || '');
      setIsOnline(Boolean(currentUser.isOnline ?? true));
      setIsPhysical(Boolean(currentUser.isPhysical ?? true));
      setAvailabilityStatus(currentUser.availabilityStatus || 'available');
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) {
      setSavedData({ posts: [], teachers: [] });
      return;
    }
    if (subTab === 'saved') setLoadingSaved(true);
    connectRequest('/bookmarks')
      .then((res) => {
        if (res.success && res.data) setSavedData(res.data);
      })
      .catch(() => {})
      .finally(() => setLoadingSaved(false));
  }, [subTab, currentUser?.id]);

  const handleShareOwnProfile = async () => {
    if (!currentUser?.id) return;
    const url = `${window.location.origin}/connect?teacher=${currentUser.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${currentUser.name} — EduNexa Connect`,
          text: `View ${currentUser.name}'s verified teacher profile on EduNexa Connect`,
          url,
        });
        return;
      }
      await navigator.clipboard?.writeText(url);
      showToast?.('Profile link copied!');
    } catch {
      showToast?.('Profile link copied!');
    }
  };

  if (!currentUser) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <User className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0F172A]">Your Connect Profile</h2>
            <p className="text-xs text-[#64748B] max-w-xs mx-auto">
              Sign in or create an account to follow teachers, book classes, and send direct messages.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => onOpenAuth?.('login')}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth?.('register-student')}
              className="w-full py-2.5 rounded-xl border border-slate-300 text-[#0F172A] hover:bg-slate-50 text-xs font-semibold"
            >
              Create Account
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-200 overflow-hidden">
          <button
            type="button"
            onClick={onReplayOnboarding}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50"
          >
            <span className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#0F172A]">
              <RefreshCw className="w-4 h-4 text-[#64748B]" />
              Replay Onboarding
            </span>
            <ChevronRight className="w-4 h-4 text-[#64748B]" />
          </button>
          <button
            type="button"
            onClick={onReplaySplash}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50"
          >
            <span className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#0F172A]">
              <RotateCcw className="w-4 h-4 text-[#64748B]" />
              Replay Splash
            </span>
            <ChevronRight className="w-4 h-4 text-[#64748B]" />
          </button>
        </div>
      </div>
    );
  }

  const isTeacher = currentUser.role === 'TEACHER';
  const isApprovedTeacher = isTeacher && currentUser.status === 'APPROVED';

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      setDpMenuOpen(false);
      setDpStatus('Saving...');
      const compressedBase64 = await compressImageFile(file, 400, 0.8);
      setAvatarUrl(compressedBase64);
      await onSaveProfile?.({ avatarUrl: compressedBase64 });
      setDpStatus('DP updated');
      showToast?.('DP updated');
      setTimeout(() => setDpStatus(''), 2200);
    } catch (err) {
      setDpStatus(err.message || 'Failed to save DP.');
      showToast?.(err.message || 'Failed to save DP', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handlePosterChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      setPosterUploading(true);
      const compressed = await compressImageFile(file, 1000, 0.8);
      await onSaveProfile?.({ posterUrl: compressed });
      showToast?.('Class poster updated');
    } catch (err) {
      showToast?.(err.message || 'Failed to update class poster', 'error');
    } finally {
      setPosterUploading(false);
      e.target.value = '';
    }
  };

  const handleSlipChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressed = await compressImageFile(file, 1000, 0.8);
      setSlipUrl(compressed);
      setBoostFeedback('');
    } catch (err) {
      setBoostFeedback(err.message || 'Invalid slip image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitBoost = async (e) => {
    e.preventDefault();
    if (!slipUrl || boostSubmitting) return;
    try {
      setBoostSubmitting(true);
      setBoostFeedback('');
      const planDays = boostInfo?.defaultPlan?.planDays || 30;
      const amountLkr = boostInfo?.defaultPlan?.amountLkr || 1500;
      const res = await connectRequest('/featured-requests', {
        method: 'POST',
        body: JSON.stringify({
          slipUrl,
          planDays,
          amountLkr,
          note: boostNote.trim() || null,
        }),
      });
      if (res.success) {
        setSlipUrl('');
        setBoostNote('');
        setBoostFeedback('Boost request submitted — pending Super Admin review.');
        showToast?.('Boost request submitted');
        const refreshed = await connectRequest('/featured-requests/me');
        if (refreshed.success) setBoostInfo(refreshed.data);
      }
    } catch (err) {
      setBoostFeedback(err.message || 'Could not submit boost request.');
      showToast?.(err.message || 'Could not submit boost request', 'error');
    } finally {
      setBoostSubmitting(false);
    }
  };

  const handleAddScheduleSlot = async (e) => {
    e.preventDefault();
    if (!slotStart || !slotEnd || addingSlot) return;
    const resolvedSubject =
      slotSubject === '__custom__' ? customSlotSubject.trim() : slotSubject.trim();

    try {
      setAddingSlot(true);
      const res = await connectRequest('/my-schedule', {
        method: 'POST',
        body: JSON.stringify({
          subject: resolvedSubject || null,
          specificDate: slotSpecificDate || null,
          dayOfWeek: slotDay,
          startTime: slotStart,
          endTime: slotEnd,
          mode: slotMode,
        }),
      });
      if (res.success && res.data) {
        setScheduleSlots((prev) => [...prev, res.data]);
        setSlotSpecificDate('');
        if (slotSubject === '__custom__') setCustomSlotSubject('');
        showToast?.('Schedule slot added');
      }
    } catch (err) {
      showToast?.(err.message || 'Could not add slot', 'error');
    } finally {
      setAddingSlot(false);
    }
  };

  const handleDeleteScheduleSlot = async (slotId) => {
    try {
      const res = await connectRequest(`/my-schedule/${slotId}`, { method: 'DELETE' });
      if (res.success) {
        setScheduleSlots((prev) => prev.filter((s) => s.id !== slotId));
        showToast?.('Schedule slot removed');
      }
    } catch (err) {
      showToast?.(err.message || 'Could not remove slot', 'error');
    }
  };

  const handleCoverBannerChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressed = await compressImageFile(file, 1400, 0.82);
      setCoverBannerUrl(compressed);
      setCoverBannerDirty(true);
    } catch (err) {
      showToast?.(err?.message || 'Invalid cover banner image', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    if (!isTeacher) {
      const cleanedStudentSubjects = subjects
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (cleanedStudentSubjects.length === 0) {
        showToast?.('Please select or add at least one subject to save your profile', 'error');
        return;
      }
    }
    try {
      setSaving(true);
      await onSaveProfile?.({
        name: name.trim(),
        ...(avatarUrl && !avatarUrl.startsWith('blob:') ? { avatarUrl } : {}),
        district,
        medium,
        phone: phone.trim(),
        examLabel: examLabel.trim(),
        examDate: examDate.trim(),
        subjects: subjects.trim(),
        bio: bio.trim(),
        ...(isTeacher
          ? {
              qualification: qualification.trim(),
              experience: experience.trim().slice(0, 40),
              hourlyRate: hourlyRate === '' ? '' : Number(hourlyRate),
              whatsappGroupUrl: whatsappGroupUrl.trim(),
              studentAppUrl: studentAppUrl.trim(),
              ...(coverBannerDirty
                ? { coverBannerUrl: coverBannerUrl ? coverBannerUrl : null }
                : {}),
              isOnline,
              isPhysical,
              availabilityStatus,
            }
          : {}),
      });
      setSavedToast(true);
      setIsEditing(false);
      showToast?.('Profile saved');
      setTimeout(() => setSavedToast(false), 2000);
    } catch (err) {
      showToast?.(err.message || 'Could not save profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    if (currentUser) {
      setName(currentUser.name || '');
      setAvatarUrl(currentUser.avatarUrl || '');
      setDistrict(currentUser.district || 'Colombo');
      setMedium(currentUser.medium || 'English');
      setPhone(currentUser.phone || '');
      setSubjects(currentUser.subjects || '');
      setQualification(currentUser.qualification || '');
      setExperience(currentUser.experience || '');
      setHourlyRate(currentUser.hourlyRate ?? '');
      setBio(currentUser.bio || '');
      setWhatsappGroupUrl(currentUser.whatsappGroupUrl || '');
      setStudentAppUrl(currentUser.studentAppUrl || '');
      setExamLabel(currentUser.examLabel || '');
      setExamDate(currentUser.examDate || '');
      setIsOnline(Boolean(currentUser.isOnline ?? true));
      setIsPhysical(Boolean(currentUser.isPhysical ?? true));
      setAvailabilityStatus(currentUser.availabilityStatus || 'available');
    }
    setIsEditing(false);
  };

  const parsedSubjects = (currentUser?.subjects || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const availabilityLabel =
    AVAILABILITY_OPTIONS.find((opt) => opt.value === (currentUser?.availabilityStatus || 'available'))
      ?.label || 'Available for new students';

  const classModeText = [
    currentUser?.isOnline ? 'Online' : null,
    currentUser?.isPhysical ? 'Physical' : null,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <div className="space-y-5 pb-12">
      {/* Compact Header Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4">
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                if (avatarUrl) setDpMenuOpen((v) => !v);
                else fileInputRef.current?.click();
              }}
              className="block rounded-full focus:outline-none focus:ring-2 focus:ring-[#0F172A]/20"
              aria-label="Profile photo options"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={currentUser.name}
                  loading="lazy"
                  decoding="async"
                  className="w-16 h-16 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-base font-bold">
                  {getInitials(currentUser.name)}
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-[#0F172A] text-white border-2 border-white flex items-center justify-center"
              aria-label="Change profile photo"
            >
              <Camera className="w-3 h-3" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />

            {/* DP Quick Menu Popover */}
            {dpMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setDpMenuOpen(false)}
                />
                <div className="absolute left-0 top-[4.5rem] z-40 w-40 rounded-xl bg-white border border-slate-200 shadow-lg overflow-hidden divide-y divide-slate-100">
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setDpMenuOpen(false);
                        setViewingFullDp(true);
                      }}
                      className="w-full px-3 py-2.5 text-left text-xs font-semibold text-[#0F172A] hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#64748B]" />
                      View Full DP
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDpMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full px-3 py-2.5 text-left text-xs font-semibold text-[#0F172A] hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#64748B]" />
                    Change DP
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-sm font-bold text-[#0F172A] truncate">{currentUser.name}</h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-bold uppercase tracking-wider text-[#0F172A]">
                {isApprovedTeacher && <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />}
                {isTeacher ? 'Teacher' : 'Student'}
              </span>
              {isTeacher && currentUser.status !== 'APPROVED' && (
                <span className="px-2 py-0.5 rounded-md bg-[#F5B700]/20 border border-[#F5B700]/40 text-[10px] font-bold uppercase text-[#0F172A]">
                  {currentUser.status}
                </span>
              )}
            </div>
            <p className="text-xs text-[#64748B] truncate mt-0.5">
              {currentUser.district} • {currentUser.medium} Medium
            </p>
            {dpStatus && (
              <p className="text-[11px] font-semibold text-[#0F172A] mt-0.5">{dpStatus}</p>
            )}
          </div>

          {isApprovedTeacher && (
            <button
              type="button"
              onClick={handleShareOwnProfile}
              className="p-2 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] shrink-0"
              aria-label="Share profile link"
              title="Share Profile"
            >
              <Share2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Role-Aware 4-Column Stats (with Tappable Saved Stat) */}
        <div className="grid grid-cols-4 gap-1.5 pt-3 border-t border-slate-100 text-center">
          {isTeacher ? (
            <>
              <div className="rounded-xl bg-[#F8FAFC] py-2">
                <p className="text-sm font-bold text-[#0F172A]">{currentUser.followersCount || 0}</p>
                <p className="text-[10px] font-medium text-[#64748B]">Followers</p>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] py-2">
                <p className="text-sm font-bold text-[#0F172A]">{currentUser.postsCount || 0}</p>
                <p className="text-[10px] font-medium text-[#64748B]">Posts</p>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] py-2">
                <p className="text-sm font-bold text-[#0F172A]">{currentUser.bookingsCount || 0}</p>
                <p className="text-[10px] font-medium text-[#64748B]">Bookings</p>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-xl bg-[#F8FAFC] py-2">
                <p className="text-sm font-bold text-[#0F172A]">{currentUser.followingCount || 0}</p>
                <p className="text-[10px] font-medium text-[#64748B]">Following</p>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] py-2">
                <p className="text-sm font-bold text-[#0F172A]">{currentUser.repliesCount || 0}</p>
                <p className="text-[10px] font-medium text-[#64748B]">Replies</p>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] py-2">
                <p className="text-sm font-bold text-[#0F172A]">{currentUser.bookingsCount || 0}</p>
                <p className="text-[10px] font-medium text-[#64748B]">Bookings</p>
              </div>
            </>
          )}
          <button
            type="button"
            onClick={() => setSubTab('saved')}
            className={`rounded-xl py-2 transition-colors ${
              subTab === 'saved'
                ? 'bg-[#0F172A] text-white'
                : 'bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A]'
            }`}
          >
            <p className="text-sm font-bold">
              {(savedData.posts?.length || 0) + (savedData.teachers?.length || 0)}
            </p>
            <p
              className={`text-[10px] font-medium ${
                subTab === 'saved' ? 'text-slate-300' : 'text-[#64748B]'
              }`}
            >
              Saved
            </p>
          </button>
        </div>
      </div>

      {/* Sub-Tabs: Approved Teacher (Profile | Schedule | Saved | Poster | Boost) vs Student (Profile | Saved) */}
      {isApprovedTeacher ? (
        <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-white border border-slate-200">
          {[
            { id: 'edit', label: 'Profile' },
            { id: 'schedule', label: 'Schedule' },
            { id: 'saved', label: 'Saved' },
            { id: 'poster', label: 'Poster' },
            { id: 'boost', label: 'Boost' },
          ].map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSubTab(tab.id);
                  if (tab.id !== 'edit') setIsEditing(false);
                }}
                className={`py-2 px-1 rounded-lg text-[10px] font-semibold transition-colors inline-flex items-center justify-center gap-1 ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#64748B] hover:text-[#0F172A] hover:bg-slate-50'
                }`}
              >
                {tab.id === 'boost' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white border border-slate-200">
          {[
            { id: 'edit', label: 'Profile Details' },
            { id: 'saved', label: 'Saved' },
          ].map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSubTab(tab.id);
                  if (tab.id !== 'edit') setIsEditing(false);
                }}
                className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#64748B] hover:text-[#0F172A] hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* SUB-TAB 1: PROFILE DETAILS (VIEW / EDIT TOGGLE CARD) */}
      {subTab === 'edit' && (
        <>
          {!isEditing ? (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-4">
              {/* Header Row */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                    Profile Details
                  </h3>
                  {savedToast && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <Check className="w-3.5 h-3.5" />
                      Saved
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-[#0F172A] transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
              </div>

              {/* Subjects Pill Badges */}
              {parsedSubjects.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    {isTeacher ? 'Subjects Taught' : 'Subjects'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {parsedSubjects.map((subj) => (
                      <span
                        key={subj}
                        className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-[#0F172A]"
                      >
                        {subj}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Key Info Grid (2 cols with generous gap) */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">District</p>
                  <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">
                    {currentUser.district || 'Not set'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Medium</p>
                  <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">
                    {currentUser.medium ? `${currentUser.medium} Medium` : 'Not set'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">Phone</p>
                  <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">
                    {currentUser.phone || 'Not added'}
                  </p>
                </div>

                {isTeacher ? (
                  <>
                    <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Qualification
                      </p>
                      <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">
                        {currentUser.qualification || 'Not added'}
                      </p>
                    </div>
                    {currentUser.experience && (
                      <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                          Experience
                        </p>
                        <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">
                          {currentUser.experience}
                        </p>
                      </div>
                    )}
                    <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Hourly Fee
                      </p>
                      <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">
                        {currentUser.hourlyRate
                          ? `LKR ${Number(currentUser.hourlyRate).toLocaleString()}`
                          : 'Contact for fee'}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Class Mode
                      </p>
                      <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">
                        {classModeText || 'Not set'}
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Exam Target
                    </p>
                    <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">
                      {currentUser.examLabel || 'Not set'}
                    </p>
                  </div>
                )}

                {(currentUser.examLabel || currentUser.examDate) && (
                  <div className="col-span-2 p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Exam Countdown
                      </p>
                      <p className="text-xs font-bold text-[#0F172A] mt-0.5 truncate">
                        {currentUser.examLabel || 'Upcoming Exam'}
                        {currentUser.examDate ? ` • ${currentUser.examDate}` : ''}
                      </p>
                    </div>
                    <Calendar className="w-4 h-4 text-[#64748B] shrink-0" />
                  </div>
                )}
              </div>

              {/* Teacher Availability Pill */}
              {isTeacher && (
                <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    Availability
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        (currentUser.availabilityStatus || 'available') === 'available'
                          ? 'bg-emerald-500'
                          : (currentUser.availabilityStatus || 'available') === 'teaching'
                          ? 'bg-[#F5B700]'
                          : 'bg-slate-400'
                      }`}
                    />
                    {availabilityLabel}
                  </span>
                </div>
              )}

              {/* About / Bio (Full Readable Text) */}
              <div className="space-y-1.5 pt-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                  {isTeacher ? 'About / Bio' : 'About / Learning Goals'}
                </p>
                {currentUser.bio ? (
                  <p className="text-xs text-[#0F172A] leading-relaxed whitespace-pre-line">
                    {currentUser.bio}
                  </p>
                ) : (
                  <p className="text-xs text-[#64748B] italic">
                    No bio added yet. Tap Edit to add a short introduction.
                  </p>
                )}
              </div>

              {/* Student Access Links Status (Teachers) */}
              {isTeacher && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    Student Access Links
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-100">
                      <span className="text-xs font-semibold text-[#0F172A]">WhatsApp Group Link</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                            currentUser.whatsappGroupUrl
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-[#64748B]'
                          }`}
                        >
                          {currentUser.whatsappGroupUrl ? 'Added' : 'Not added'}
                        </span>
                        {currentUser.whatsappGroupUrl && (
                          <a
                            href={currentUser.whatsappGroupUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-slate-200/60"
                            title="Open WhatsApp link"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-100">
                      <span className="text-xs font-semibold text-[#0F172A]">EduNexa Student App Link</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                            currentUser.studentAppUrl
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-[#64748B]'
                          }`}
                        >
                          {currentUser.studentAppUrl ? 'Added' : 'Not added'}
                        </span>
                        {currentUser.studentAppUrl && (
                          <a
                            href={currentUser.studentAppUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-slate-200/60"
                            title="Open Student App link"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 space-y-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">Edit Profile</h3>
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {/* Teacher Profile Cover Banner Upload & Dark Gradient Live Preview */}
              {isTeacher && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Profile Cover Banner
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => coverBannerInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        {coverBannerUrl ? 'Change Cover' : 'Upload Cover'}
                      </button>
                      {coverBannerUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setCoverBannerUrl('');
                            setCoverBannerDirty(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-semibold cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    ref={coverBannerInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleCoverBannerChange}
                    className="hidden"
                  />
                  <div className="relative h-28 rounded-xl overflow-hidden bg-[#0F172A] border border-slate-200 flex items-end p-3">
                    {coverBannerUrl && (
                      <>
                        <img
                          src={coverBannerUrl}
                          alt="Cover preview"
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-b from-[#0B1221]/60 via-[#0B1221]/75 to-[#0B1221]/95" />
                      </>
                    )}
                    <div className="relative z-10 text-white">
                      <p className="text-xs font-bold leading-tight">
                        {name || currentUser.name}
                      </p>
                      <p className="text-[10px] text-slate-300 mt-0.5">
                        {coverBannerUrl
                          ? 'Live header preview with dark contrast overlay'
                          : 'No cover set — using default dark header'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#0F172A]">District</label>
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  >
                    {CONNECT_DISTRICTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#0F172A]">Medium</label>
                  <select
                    value={medium}
                    onChange={(e) => setMedium(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  >
                    {MEDIUM_OPTIONS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]">Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="07X XXX XXXX"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                />
              </div>

              {/* Optional Target Exam Countdown */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Exam Target <span className="font-normal text-[#64748B]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={examLabel}
                    onChange={(e) => setExamLabel(e.target.value)}
                    placeholder="e.g. 2027 A/L"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#0F172A]">Exam Date</label>
                  <input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  />
                </div>
              </div>

              {isTeacher && (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#0F172A]">Subject(s)</label>
                    <input
                      type="text"
                      value={subjects}
                      onChange={(e) => setSubjects(e.target.value)}
                      placeholder="e.g. Combined Maths, Physics"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#0F172A]">Qualification</label>
                      <input
                        type="text"
                        value={qualification}
                        onChange={(e) => setQualification(e.target.value)}
                        placeholder="e.g. B.Sc. (Hons)"
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#0F172A]">Teaching Experience</label>
                      <input
                        type="text"
                        maxLength={40}
                        value={experience}
                        onChange={(e) => setExperience(e.target.value)}
                        placeholder="e.g. 5+ Years"
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#0F172A]">Hourly Fee (LKR)</label>
                    <input
                      type="number"
                      min="0"
                      value={hourlyRate}
                      onChange={(e) => setHourlyRate(e.target.value)}
                      placeholder="1500"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                    />
                  </div>

                  {/* Class Mode */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#0F172A]">Class Mode</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setIsOnline((v) => !v)}
                        className={`py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                          isOnline
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-[#F8FAFC] text-[#64748B] border-slate-200'
                        }`}
                      >
                        Online
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPhysical((v) => !v)}
                        className={`py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                          isPhysical
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-[#F8FAFC] text-[#64748B] border-slate-200'
                        }`}
                      >
                        Physical
                      </button>
                    </div>
                  </div>

                  {/* Full-width Availability Dropdown */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#0F172A]">Availability</label>
                    <select
                      value={availabilityStatus}
                      onChange={(e) => setAvailabilityStatus(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                    >
                      {AVAILABILITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#0F172A]">About / Bio</label>
                    <textarea
                      rows={4}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Share your teaching approach, experience, and exam focus..."
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] leading-relaxed focus:outline-none focus:bg-white focus:border-[#0F172A]"
                    />
                  </div>

                  {/* Private Invite Links (Unlocked Only After Teacher Approval) */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Student Access Links (Locked Until Approved)
                      </p>
                      <p className="text-[10px] text-[#64748B] mt-0.5">
                        Released automatically to students only after you approve their payment receipt.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#0F172A]">
                        WhatsApp Group Link <span className="font-normal text-[#64748B]">(Optional)</span>
                      </label>
                      <input
                        type="url"
                        value={whatsappGroupUrl}
                        onChange={(e) => setWhatsappGroupUrl(e.target.value)}
                        placeholder="https://chat.whatsapp.com/..."
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#0F172A]">
                        EduNexa Student App Link <span className="font-normal text-[#64748B]">(Optional)</span>
                      </label>
                      <input
                        type="url"
                        value={studentAppUrl}
                        onChange={(e) => setStudentAppUrl(e.target.value)}
                        placeholder="https://edunexa.lk/login"
                        className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                      />
                    </div>
                  </div>
                </>
              )}

              {!isTeacher && (
                <>
                  <ConnectSubjectPicker
                    selected={subjects
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)}
                    onChange={(nextList) => setSubjects(nextList.join(', '))}
                    label="Subjects you are looking for"
                    helperText="Select subjects so institutes & AI can match you with the right classes"
                  />
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      About / Learning Goals <span className="font-normal text-[#64748B]">(Optional)</span>
                    </label>
                    <textarea
                      rows={4}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Share your grade, stream, or learning goals..."
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] leading-relaxed focus:outline-none focus:bg-white focus:border-[#0F172A]"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-[#0F172A] text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {/* Own Posts List (Teachers) */}
          {isTeacher && ownPosts.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Your Posts</p>
              <div className="divide-y divide-slate-100">
                {ownPosts.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-start justify-between gap-2">
                    <p className="text-xs text-[#0F172A] leading-relaxed">{p.content}</p>
                    <button
                      type="button"
                      onClick={() => onDeletePost?.(p.id)}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 shrink-0"
                      aria-label="Delete post"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* SUB-TAB: SAVED BOOKMARKS (All Users) */}
      {subTab === 'saved' && (() => {
        const postsCount = savedData.posts.length;
        const teachersCount = savedData.teachers.length;
        const totalSaved = postsCount + teachersCount;
        const showTeachers = savedFilter === 'all' || savedFilter === 'teachers';
        const showPosts = savedFilter === 'all' || savedFilter === 'posts';
        const visibleEmpty =
          (savedFilter === 'all' && totalSaved === 0) ||
          (savedFilter === 'posts' && postsCount === 0) ||
          (savedFilter === 'teachers' && teachersCount === 0);

        return (
          <div className="space-y-3">
            {/* Sub-Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {[
                { id: 'all', label: `All (${totalSaved})` },
                { id: 'posts', label: `Posts (${postsCount})` },
                { id: 'teachers', label: `Teachers (${teachersCount})` },
              ].map((pill) => {
                const active = savedFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setSavedFilter(pill.id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                      active
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-[#F8FAFC] text-[#64748B] border-slate-200 hover:border-slate-300 hover:text-[#0F172A]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {loadingSaved ? (
              <div className="py-10 flex justify-center">
                <div className="w-5 h-5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
              </div>
            ) : visibleEmpty ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2">
                <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
                  <Bookmark className="w-4 h-4" />
                </div>
                <p className="text-sm font-bold text-[#0F172A]">
                  {savedFilter === 'posts'
                    ? 'No saved posts yet'
                    : savedFilter === 'teachers'
                    ? 'No saved teachers yet'
                    : 'No saved items yet'}
                </p>
                <p className="text-xs text-[#64748B] max-w-xs mx-auto leading-relaxed">
                  Tap the bookmark icon on any Q&amp;A post or teacher card to keep it handy here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Saved Teacher Cards */}
                {showTeachers &&
                  savedData.teachers.map((t) => (
                    <article
                      key={`saved-t-${t.id}`}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenTeacherProfile?.(t)}
                          className="flex items-center gap-3 min-w-0 text-left cursor-pointer hover:opacity-85 transition-opacity"
                        >
                          {t.avatarUrl ? (
                            <img
                              src={t.avatarUrl}
                              alt={t.name}
                              loading="lazy"
                              decoding="async"
                              className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-slate-200 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                              {getInitials(t.name)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h4 className="text-xs font-bold text-[#0F172A] truncate hover:underline">
                                {t.name}
                              </h4>
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-[#F5B700] shrink-0"
                                title="Verified Teacher"
                              />
                            </div>
                            <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                              {t.subjects || 'Teacher'} • {t.district}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            await onToggleBookmark?.({ teacherId: t.id });
                            setSavedData((prev) => ({
                              ...prev,
                              teachers: prev.teachers.filter((x) => x.id !== t.id),
                            }));
                          }}
                          className="p-1.5 rounded-lg text-[#0F172A] hover:bg-slate-100 shrink-0"
                          aria-label="Remove saved teacher"
                          title="Unsave"
                        >
                          <Bookmark className="w-3.5 h-3.5 fill-[#0F172A]" />
                        </button>
                      </div>

                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#64748B]">
                          {t.followersCount || 0} follower{t.followersCount === 1 ? '' : 's'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenTeacherProfile?.(t)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-semibold transition-colors"
                        >
                          <span>View Profile</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </article>
                  ))}

                {/* Saved Q&A Post Cards */}
                {showPosts &&
                  savedData.posts.map((p) => {
                    const isAuthorApprovedTeacher =
                      p.author?.role === 'TEACHER' &&
                      (p.author?.teacherApprovalStatus === 'APPROVED' ||
                        p.author?.status === 'APPROVED');

                    return (
                      <article
                        key={`saved-p-${p.id}`}
                        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (isAuthorApprovedTeacher && p.author?.id) {
                                  onOpenTeacherProfile?.(p.author);
                                }
                              }}
                              className={`flex items-center gap-2.5 min-w-0 text-left ${
                                isAuthorApprovedTeacher
                                  ? 'cursor-pointer hover:opacity-85 transition-opacity'
                                  : 'cursor-default'
                              }`}
                            >
                              {p.author?.avatarUrl ? (
                                <img
                                  src={p.author.avatarUrl}
                                  alt={p.author.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-full bg-slate-200 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                                  {getInitials(p.author?.name)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`text-xs font-bold text-[#0F172A] truncate ${
                                      isAuthorApprovedTeacher ? 'hover:underline' : ''
                                    }`}
                                  >
                                    {p.author?.name || 'User'}
                                  </span>
                                  {isAuthorApprovedTeacher && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700] shrink-0" />
                                  )}
                                  {p.subjectTag && (
                                    <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#0F172A]">
                                      #{p.subjectTag}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-[#64748B] mt-0.5">
                                  {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : ''}
                                </p>
                              </div>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={async () => {
                              await onToggleBookmark?.({ postId: p.id });
                              setSavedData((prev) => ({
                                ...prev,
                                posts: prev.posts.filter((x) => x.id !== p.id),
                              }));
                            }}
                            className="p-1.5 rounded-lg text-[#0F172A] hover:bg-slate-100 shrink-0"
                            aria-label="Remove saved post"
                            title="Unsave"
                          >
                            <Bookmark className="w-3.5 h-3.5 fill-[#0F172A]" />
                          </button>
                        </div>

                        <p className="text-xs text-[#0F172A] leading-relaxed line-clamp-3">
                          {p.content}
                        </p>

                        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 text-[11px] font-medium text-[#64748B]">
                            <span className="inline-flex items-center gap-1">
                              <ArrowUp className="w-3 h-3" />
                              {p.likesCount || 0}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MessageCircle className="w-3 h-3" />
                              {p.commentsCount || 0}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onGoToHome?.()}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F172A] hover:underline"
                          >
                            <span>View Post</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
              </div>
            )}
          </div>
        );
      })()}

      {/* SUB-TAB: WEEKLY SCHEDULE (Approved Teachers) */}
      {isApprovedTeacher && subTab === 'schedule' && (
        <div className="space-y-3">
          <form
            onSubmit={handleAddScheduleSlot}
            className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
          >
            <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
              <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Add Weekly Slot
              </h3>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#0F172A]">Subject</label>
              <select
                value={slotSubject}
                onChange={(e) => setSlotSubject(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
              >
                {teacherSubjectOptions.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
                <option value="__custom__">+ Custom Subject</option>
              </select>
              {slotSubject === '__custom__' && (
                <input
                  type="text"
                  value={customSlotSubject}
                  onChange={(e) => setCustomSlotSubject(e.target.value)}
                  placeholder="e.g. AL Political Science"
                  className="mt-1.5 w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Day</label>
                <select
                  value={slotDay}
                  onChange={(e) => setSlotDay(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                >
                  {DAYS_OF_WEEK.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Mode</label>
                <select
                  value={slotMode}
                  onChange={(e) => setSlotMode(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                >
                  <option value="ONLINE">Online</option>
                  <option value="PHYSICAL">Physical</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#0F172A]">
                Specific Date <span className="font-normal text-[#64748B]">(Optional — leave blank if repeating weekly)</span>
              </label>
              <input
                type="date"
                value={slotSpecificDate}
                onChange={(e) => setSlotSpecificDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Start Time</label>
                <input
                  type="time"
                  required
                  value={slotStart}
                  onChange={(e) => setSlotStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">End Time</label>
                <input
                  type="time"
                  required
                  value={slotEnd}
                  onChange={(e) => setSlotEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={addingSlot}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{addingSlot ? 'Adding...' : 'Add Slot'}</span>
            </button>
          </form>

          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Published Slots ({scheduleSlots.length})
            </h3>
            {scheduleSlots.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No weekly slots added yet. Students can tap published slots on your profile to book directly.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {scheduleSlots.map((slot) => (
                  <div key={slot.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {slot.subject && (
                          <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-bold text-[#0F172A]">
                            {slot.subject}
                          </span>
                        )}
                        <p className="text-xs font-bold text-[#0F172A]">
                          {slot.specificDate
                            ? new Date(`${slot.specificDate}T00:00:00`).toLocaleDateString([], {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                              })
                            : slot.dayOfWeek}
                        </p>
                      </div>
                      <p className="text-[11px] text-[#64748B] inline-flex items-center gap-1.5">
                        <Clock className="w-3 h-3" />
                        <span>{slot.startTime} – {slot.endTime}</span>
                        <span>• {slot.mode}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteScheduleSlot(slot.id)}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
                      aria-label="Remove schedule slot"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CLASS POSTERS (Approved Teachers — Max 3, 7-Day Auto-Expiry) */}
      {isApprovedTeacher && subTab === 'poster' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3.5">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
              Class Posters ({posters.length}/3)
            </h3>
            <span className="text-[10px] font-medium text-[#64748B]">7-day auto-expiry</span>
          </div>

          <p className="text-[11px] text-[#64748B] leading-relaxed">
            Posters stay live for 7 days and auto-remove so your profile stays fresh.
          </p>

          <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 no-scrollbar pb-1">
            {posters.map((poster) => {
              const expiryLabel = (() => {
                if (!poster.expiresAt) return 'Active';
                const ms = new Date(poster.expiresAt).getTime() - Date.now();
                if (ms <= 0) return 'Expiring';
                const hours = Math.ceil(ms / (1000 * 60 * 60));
                if (hours < 24) return `${hours}h left`;
                return `${Math.ceil(hours / 24)}d left`;
              })();
              const isBusy = deletingPosterId === poster.id || (posterUploading && replacingPosterId === poster.id);

              return (
                <div
                  key={poster.id}
                  className="relative rounded-xl overflow-hidden shrink-0 w-[82%] sm:w-[240px] snap-center bg-[#F8FAFC] aspect-[4/5]"
                >
                  <img
                    src={poster.imageUrl}
                    alt="Class poster"
                    className="w-full h-full object-cover"
                  />
                  {/* Remaining time pill */}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#0F172A]/85 text-white text-[10px] font-semibold backdrop-blur-xs">
                    {expiryLabel}
                  </span>
                  {/* Compact Replace & Delete icon buttons */}
                  <div className="absolute top-2 right-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={posterUploading || isBusy}
                      onClick={() => {
                        setReplacingPosterId(poster.id);
                        posterInputRef.current?.click();
                      }}
                      title="Replace poster"
                      className="p-1.5 rounded-lg bg-white/95 text-[#0F172A] hover:bg-white shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={posterUploading || isBusy}
                      onClick={async () => {
                        try {
                          setDeletingPosterId(poster.id);
                          const res = await connectRequest(`/my-posters/${poster.id}`, { method: 'DELETE' });
                          if (res.success) {
                            setPosters(Array.isArray(res.posters) ? res.posters : []);
                            showToast?.('Poster removed');
                          }
                        } catch (err) {
                          showToast?.(err.message || 'Could not remove poster', 'error');
                        } finally {
                          setDeletingPosterId(null);
                        }
                      }}
                      title="Delete poster"
                      className="p-1.5 rounded-lg bg-white/95 text-rose-600 hover:bg-white shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {posters.length < 3 && (
              <button
                type="button"
                disabled={posterUploading}
                onClick={() => {
                  setReplacingPosterId(null);
                  posterInputRef.current?.click();
                }}
                className="rounded-xl border-2 border-dashed border-slate-300 bg-[#F8FAFC] hover:bg-slate-100/80 shrink-0 w-[82%] sm:w-[240px] snap-center aspect-[4/5] flex flex-col items-center justify-center gap-2 p-4 text-center transition-colors disabled:opacity-50 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-[#0F172A] text-white flex items-center justify-center">
                  <Plus className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold text-[#0F172A]">
                  {posterUploading && !replacingPosterId ? 'Uploading...' : '+ Add Poster'}
                </span>
                <span className="text-[10px] text-[#64748B]">
                  Slot {posters.length + 1} of 3
                </span>
              </button>
            )}
          </div>

          <input
            ref={posterInputRef}
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                setPosterUploading(true);
                const compressed = await compressImageFile(file, 900, 0.82);
                const res = replacingPosterId
                  ? await connectRequest(`/my-posters/${replacingPosterId}`, {
                      method: 'PUT',
                      body: JSON.stringify({ imageUrl: compressed }),
                    })
                  : await connectRequest('/my-posters', {
                      method: 'POST',
                      body: JSON.stringify({ imageUrl: compressed }),
                    });
                if (res.success && Array.isArray(res.posters)) {
                  setPosters(res.posters);
                  showToast?.(replacingPosterId ? 'Poster replaced' : 'Poster added');
                }
              } catch (err) {
                showToast?.(err.message || 'Could not upload poster', 'error');
              } finally {
                setPosterUploading(false);
                setReplacingPosterId(null);
                if (e.target) e.target.value = '';
              }
            }}
            className="hidden"
          />
        </div>
      )}

      {/* SUB-TAB 3: BOOST PROFILE (Approved Teachers) */}
      {isApprovedTeacher && subTab === 'boost' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#F5B700]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                Boost Profile (Featured)
              </h3>
            </div>
            {currentUser.isFeaturedActive ? (
              <span className="px-2 py-0.5 rounded-full bg-[#F8FAFC] border border-slate-200 text-[10px] font-bold text-[#0F172A]">
                Featured{currentUser.featuredUntil ? ` until ${new Date(currentUser.featuredUntil).toLocaleDateString()}` : ''}
              </span>
            ) : boostInfo?.latest?.status === 'PENDING' ? (
              <span className="px-2 py-0.5 rounded-full bg-[#F5B700]/20 border border-[#F5B700]/40 text-[10px] font-bold text-[#0F172A]">
                Pending Review
              </span>
            ) : (
              <span className="text-[11px] font-bold text-[#0F172A]">
                LKR {(boostInfo?.defaultPlan?.amountLkr || 1500).toLocaleString()} / 30d
              </span>
            )}
          </div>

          <p className="text-xs text-[#64748B] leading-relaxed">
            Pin your profile to the top of district Search results with a Featured badge for 30 days.
          </p>

          {/* Bank Transfer Details */}
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3 space-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
              <Building2 className="w-3.5 h-3.5 text-[#64748B]" />
              <span>Bank Transfer Details</span>
            </div>
            {boostInfo?.bankAccounts?.length > 0 ? (
              boostInfo.bankAccounts.slice(0, 1).map((b) => (
                <div key={b.id} className="text-[11px] text-[#64748B] space-y-0.5">
                  <p>
                    <strong className="text-[#0F172A]">{b.bankName}</strong>
                    {b.branchName ? ` — ${b.branchName}` : ''}
                  </p>
                  <p>Account Name: <strong className="text-[#0F172A]">{b.accountHolderName}</strong></p>
                  <p>Account No: <strong className="font-mono text-[#0F172A]">{b.accountNumber}</strong></p>
                  <p>Amount: <strong className="text-[#0F172A]">LKR {(boostInfo?.defaultPlan?.amountLkr || 1500).toLocaleString()}</strong> (30 Days)</p>
                </div>
              ))
            ) : (
              <p className="text-[11px] text-[#64748B]">
                Transfer <strong>LKR 1,500</strong> to EduNexa official bank account and upload your transfer slip below.
              </p>
            )}
          </div>

          {boostInfo?.latest?.status === 'PENDING' ? (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3 text-xs text-[#0F172A] font-medium">
              Your transfer slip is under review. Once approved by Super Admin, your profile will be
              Featured for {boostInfo.latest.planDays} days.
            </div>
          ) : (
            <form onSubmit={handleSubmitBoost} className="space-y-2.5">
              <button
                type="button"
                onClick={() => slipInputRef.current?.click()}
                className="w-full rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] hover:bg-slate-100/70 p-3 flex flex-col items-center justify-center gap-1 transition-colors"
              >
                {slipUrl ? (
                  <img
                    src={slipUrl}
                    alt="Payment Slip Preview"
                    className="w-full max-h-36 object-contain rounded-lg border border-slate-200 bg-white"
                  />
                ) : (
                  <>
                    <ImagePlus className="w-4 h-4 text-[#64748B]" />
                    <span className="text-xs font-semibold text-[#0F172A]">Upload Bank Transfer Slip</span>
                    <span className="text-[10px] text-[#64748B]">JPG or PNG (max 2.5 MB)</span>
                  </>
                )}
              </button>
              <input
                ref={slipInputRef}
                type="file"
                accept="image/*"
                onChange={handleSlipChange}
                className="hidden"
              />

              <input
                type="text"
                value={boostNote}
                onChange={(e) => setBoostNote(e.target.value)}
                placeholder="Transfer reference / note (optional)"
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
              />

              {boostFeedback && (
                <p className="text-[11px] font-semibold text-[#0F172A]">{boostFeedback}</p>
              )}

              <button
                type="submit"
                disabled={!slipUrl || boostSubmitting}
                className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
              >
                {boostSubmitting ? 'Submitting...' : 'Submit Boost Request'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Account Actions Card */}
      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={onReplayOnboarding}
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50"
        >
          <span className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#0F172A]">
            <RefreshCw className="w-4 h-4 text-[#64748B]" />
            Replay Onboarding
          </span>
          <ChevronRight className="w-4 h-4 text-[#64748B]" />
        </button>
        <button
          type="button"
          onClick={onReplaySplash}
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50"
        >
          <span className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#0F172A]">
            <RotateCcw className="w-4 h-4 text-[#64748B]" />
            Replay Splash
          </span>
          <ChevronRight className="w-4 h-4 text-[#64748B]" />
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50"
        >
          <span className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#0F172A]">
            <LogOut className="w-4 h-4 text-[#64748B]" />
            Log Out
          </span>
          <ChevronRight className="w-4 h-4 text-[#64748B]" />
        </button>
      </div>

      {/* Full-Screen DP Lightbox */}
      {viewingFullDp && avatarUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setViewingFullDp(false)}
        >
          <button
            type="button"
            onClick={() => setViewingFullDp(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Close full photo"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={avatarUrl}
            alt={currentUser.name}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82vh] rounded-2xl object-contain border border-white/15"
          />
        </div>
      )}
    </div>
  );
}
