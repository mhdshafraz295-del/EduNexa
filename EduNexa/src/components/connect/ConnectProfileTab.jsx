import React, { useState, useRef, useEffect } from 'react';
import { CONNECT_DISTRICTS, getInitials } from './connectConstants';
import {
  Camera,
  Check,
  ChevronRight,
  RotateCcw,
  RefreshCw,
  LogOut,
  Trash2,
  User,
} from 'lucide-react';

const MEDIUM_OPTIONS = ['Tamil', 'Sinhala', 'English'];

export default function ConnectProfileTab({
  currentUser,
  ownPosts,
  onSaveProfile,
  onDeletePost,
  onLogout,
  onOpenAuth,
  onReplayOnboarding,
  onReplaySplash,
}) {
  const fileInputRef = useRef(null);
  const [name, setName] = useState(currentUser?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(currentUser?.avatarUrl || '');
  const [district, setDistrict] = useState(currentUser?.district || 'Colombo');
  const [medium, setMedium] = useState(currentUser?.medium || 'English');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [subjects, setSubjects] = useState(currentUser?.subjects || '');
  const [qualification, setQualification] = useState(currentUser?.qualification || '');
  const [hourlyRate, setHourlyRate] = useState(currentUser?.hourlyRate ?? '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name || '');
      setAvatarUrl(currentUser.avatarUrl || '');
      setDistrict(currentUser.district || 'Colombo');
      setMedium(currentUser.medium || 'English');
      setPhone(currentUser.phone || '');
      setSubjects(currentUser.subjects || '');
      setQualification(currentUser.qualification || '');
      setHourlyRate(currentUser.hourlyRate ?? '');
      setBio(currentUser.bio || '');
    }
  }, [currentUser]);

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

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatarUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    try {
      setSaving(true);
      await onSaveProfile?.({
        name: name.trim(),
        avatarUrl,
        district,
        medium,
        phone: phone.trim(),
        ...(isTeacher
          ? {
              subjects: subjects.trim(),
              qualification: qualification.trim(),
              hourlyRate: hourlyRate === '' ? '' : Number(hourlyRate),
              bio: bio.trim(),
            }
          : {}),
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Profile Header + Locked Role Badge + Real Stats */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4">
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={currentUser.name}
                className="w-16 h-16 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-base font-bold">
                {getInitials(currentUser.name)}
              </div>
            )}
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
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-sm font-bold text-[#0F172A] truncate">{currentUser.name}</h2>
              <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-bold uppercase tracking-wider text-[#0F172A]">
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
          </div>
        </div>

        {/* Followers / Posts / Bookings Stats */}
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center">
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
        </div>
      </div>

      {/* Uploaded Class Poster Preview (Teachers) */}
      {isTeacher && currentUser.posterUrl && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Class Poster</p>
          <img
            src={currentUser.posterUrl}
            alt="Teacher Class Poster"
            className="w-full max-h-56 object-contain rounded-xl border border-slate-200 bg-[#F8FAFC]"
          />
        </div>
      )}

      {/* Editable Profile Form */}
      <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Edit Profile</h3>
          {savedToast && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F172A]">
              <Check className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#0F172A]">Full Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#0F172A]">District</label>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
            >
              {CONNECT_DISTRICTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#0F172A]">Medium</label>
            <select
              value={medium}
              onChange={(e) => setMedium(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
            >
              {MEDIUM_OPTIONS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#0F172A]">Phone</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="07X XXX XXXX"
            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
          />
        </div>

        {isTeacher && (
          <>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#0F172A]">Subject(s)</label>
              <input
                type="text"
                value={subjects}
                onChange={(e) => setSubjects(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Qualification</label>
                <input
                  type="text"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Hourly Fee (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#0F172A]">Bio</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] resize-none"
              />
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>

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

      {/* Settings & Logout */}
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
    </div>
  );
}
