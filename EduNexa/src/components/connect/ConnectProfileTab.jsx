import React, { useState, useRef, useEffect } from 'react';
import { CONNECT_DISTRICTS, getInitials } from './connectConstants';
import {
  Camera,
  Check,
  ChevronRight,
  RotateCcw,
  RefreshCw,
  User,
  Clock,
} from 'lucide-react';

const MEDIUM_OPTIONS = ['Tamil', 'Sinhala', 'English'];
const MODE_OPTIONS = ['Online & Physical', 'Online Only', 'Physical Only'];

export default function ConnectProfileTab({
  profile,
  onSaveProfile,
  initialRoleRequest,
  onReplayOnboarding,
  onReplaySplash,
}) {
  const fileInputRef = useRef(null);
  const [role, setRole] = useState(initialRoleRequest || profile?.role || 'student');
  const [name, setName] = useState(profile?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl || '');
  const [district, setDistrict] = useState(profile?.district || 'Colombo');
  const [medium, setMedium] = useState(profile?.medium || 'English');
  const [phone, setPhone] = useState(profile?.phone || '');
  // Teacher-specific fields
  const [subjects, setSubjects] = useState(profile?.subjects || '');
  const [hourlyFee, setHourlyFee] = useState(profile?.hourlyFee || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [mode, setMode] = useState(profile?.mode || 'Online & Physical');
  const [isAvailable, setIsAvailable] = useState(profile?.isAvailable !== false);

  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (initialRoleRequest) {
      setRole(initialRoleRequest);
    }
  }, [initialRoleRequest]);

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSaveProfile?.({
      id: profile?.id || `local-${Date.now()}`,
      role,
      name: name.trim(),
      avatarUrl,
      district,
      medium,
      phone: phone.trim(),
      subjects: subjects.trim(),
      hourlyFee: hourlyFee ? String(hourlyFee).trim() : '',
      bio: bio.trim(),
      mode,
      isAvailable,
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  return (
    <div className="space-y-4">
      {/* Profile Photo (DP) & Role Switcher Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col items-center text-center">
          <div className="relative">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={name || 'Profile DP'}
                className="w-20 h-20 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-lg font-bold">
                {name ? getInitials(name) : <User className="w-7 h-7 text-[#64748B]" />}
              </div>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-[#0F172A] text-white border-2 border-white flex items-center justify-center hover:bg-slate-800 transition-colors"
              title="Upload or change profile photo (DP)"
              aria-label="Upload profile photo"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />
          </div>

          <h2 className="mt-3 text-base font-bold text-[#0F172A]">
            {name.trim() || (role === 'teacher' ? 'Teacher Profile' : 'Student Profile')}
          </h2>
          <p className="text-xs text-[#64748B]">
            {district} • {medium} Medium
          </p>
        </div>

        {/* Clean Monochrome Student / Teacher Role Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F8FAFC] border border-slate-200">
          <button
            type="button"
            onClick={() => setRole('student')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              role === 'student'
                ? 'bg-[#0F172A] text-white'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Student
          </button>
          <button
            type="button"
            onClick={() => setRole('teacher')}
            className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
              role === 'teacher'
                ? 'bg-[#0F172A] text-white'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Teacher
          </button>
        </div>
      </div>

      {/* Personal Information Form */}
      <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3.5">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Personal Information
          </h3>
          {savedToast && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F172A]">
              <Check className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[#0F172A]">Full Name *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={role === 'teacher' ? 'Your full name' : 'Your full name'}
            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#0F172A]">District</label>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
            >
              {CONNECT_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#0F172A]">Medium</label>
            <select
              value={medium}
              onChange={(e) => setMedium(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
            >
              {MEDIUM_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {role === 'student' ? (
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#0F172A]">Contact Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="07X XXX XXXX"
              className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
            />
          </div>
        ) : (
          <>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#0F172A]">Subject(s) *</label>
              <input
                type="text"
                required
                value={subjects}
                onChange={(e) => setSubjects(e.target.value)}
                placeholder="e.g. A/L Combined Maths, O/L Science"
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Hourly Fee (LKR)</label>
                <input
                  type="number"
                  min="0"
                  value={hourlyFee}
                  onChange={(e) => setHourlyFee(e.target.value)}
                  placeholder="e.g. 2000"
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Class Mode</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                >
                  {MODE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#0F172A]">Short Bio</label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share your qualifications and teaching experience..."
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A] resize-none"
              />
            </div>
          </>
        )}

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
        >
          {role === 'teacher' ? 'Save & Publish Teacher Profile' : 'Save Profile'}
        </button>
      </form>

      {/* Clean Settings List */}
      <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-200 overflow-hidden">
        {role === 'teacher' && (
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#64748B]" />
              <div>
                <p className="text-xs font-semibold text-[#0F172A]">Availability</p>
                <p className="text-[11px] text-[#64748B]">
                  {isAvailable ? 'Accepting new student inquiries' : 'Paused for new students'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsAvailable((v) => !v)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                isAvailable
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-[#64748B] border-slate-300'
              }`}
            >
              {isAvailable ? 'Active' : 'Paused'}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onReplayOnboarding}
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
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
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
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
