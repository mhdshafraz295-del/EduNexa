import React, { useState, useRef } from 'react';
import { CONNECT_DISTRICTS, getInitials } from './connectConstants';
import { connectRequest, setConnectToken } from './connectApi';
import ConnectSubjectPicker from './ConnectSubjectPicker';
import {
  X,
  Camera,
  ImagePlus,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  User,
  Eye,
  EyeOff,
} from 'lucide-react';

const MEDIUM_OPTIONS = ['Tamil', 'Sinhala', 'English'];

export default function ConnectAuthView({
  initialMode = 'login', // 'login' | 'register-student' | 'apply-teacher'
  onClose,
  onAuthSuccess,
}) {
  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [teacherSubmitted, setTeacherSubmitted] = useState(false);

  // Login state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);

  // Student register state (fast 5 fields)
  const [stuName, setStuName] = useState('');
  const [stuEmailOrPhone, setStuEmailOrPhone] = useState('');
  const [stuPassword, setStuPassword] = useState('');
  const [showStuPwd, setShowStuPwd] = useState(false);
  const [stuDistrict, setStuDistrict] = useState('Colombo');
  const [stuMedium, setStuMedium] = useState('English');
  const [stuSubjects, setStuSubjects] = useState([]);
  const [stuSubjectError, setStuSubjectError] = useState('');

  // Teacher application state
  const dpInputRef = useRef(null);
  const posterInputRef = useRef(null);
  const [tAvatarUrl, setTAvatarUrl] = useState('');
  const [tPosterUrl, setTPosterUrl] = useState('');
  const [tName, setTName] = useState('');
  const [tEmailOrPhone, setTEmailOrPhone] = useState('');
  const [tPassword, setTPassword] = useState('');
  const [showTeacherPwd, setShowTeacherPwd] = useState(false);
  const [tDistrict, setTDistrict] = useState('Colombo');
  const [tMedium, setTMedium] = useState('English');
  const [tSubjects, setTSubjects] = useState('');
  const [tQualification, setTQualification] = useState('');
  const [tHourlyRate, setTHourlyRate] = useState('');
  const [tBio, setTBio] = useState('');
  const [tIsOnline, setTIsOnline] = useState(true);
  const [tIsPhysical, setTIsPhysical] = useState(true);

  const readFileAsDataUrl = (file, setter, maxDim = 900) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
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
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        setter(canvas.toDataURL('image/jpeg', 0.8));
        setError('');
      };
      img.onerror = () => setError('Invalid image file.');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    try {
      setLoading(true);
      const res = await connectRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        }),
      });
      if (res.success && res.token) {
        setConnectToken(res.token);
        onAuthSuccess?.(res.user);
      }
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterStudent = async (e) => {
    e.preventDefault();
    setError('');
    setStuSubjectError('');
    if (!Array.isArray(stuSubjects) || stuSubjects.length === 0) {
      setStuSubjectError('Please select at least one subject to continue');
      return;
    }
    try {
      setLoading(true);
      const res = await connectRequest('/auth/register-student', {
        method: 'POST',
        body: JSON.stringify({
          name: stuName.trim(),
          email: stuEmailOrPhone.trim(),
          password: stuPassword,
          district: stuDistrict,
          medium: stuMedium,
          subjects: stuSubjects,
        }),
      });
      if (res.success && res.token) {
        setConnectToken(res.token);
        onAuthSuccess?.(res.user);
      }
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyTeacher = async (e) => {
    e.preventDefault();
    setError('');
    if (!tPosterUrl) {
      setError('Please upload a Class Poster / Flyer image for verification.');
      return;
    }
    try {
      setLoading(true);
      const res = await connectRequest('/auth/apply-teacher', {
        method: 'POST',
        body: JSON.stringify({
          name: tName.trim(),
          email: tEmailOrPhone.trim(),
          password: tPassword,
          district: tDistrict,
          medium: tMedium,
          subjects: tSubjects.trim(),
          qualification: tQualification.trim(),
          hourlyRate: tHourlyRate ? parseInt(tHourlyRate, 10) : null,
          bio: tBio.trim(),
          isOnline: tIsOnline,
          isPhysical: tIsPhysical,
          avatarUrl: tAvatarUrl || null,
          posterUrl: tPosterUrl,
        }),
      });
      if (res.success && res.token) {
        setConnectToken(res.token);
        setTeacherSubmitted(true);
        onAuthSuccess?.(res.user, { keepModalOpen: true });
      }
    } catch (err) {
      setError(err.message || 'Application submission failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            {mode === 'apply-teacher' && !teacherSubmitted && (
              <button
                type="button"
                onClick={() => {
                  setMode('register-student');
                  setError('');
                }}
                className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <img
              src="/icons/connect-icon-192.png"
              alt="EduNexa Connect"
              className="w-7 h-7 rounded-lg border border-slate-200"
            />
            <h2 className="text-sm font-bold text-[#0F172A]">
              {teacherSubmitted
                ? 'Application Submitted'
                : mode === 'login'
                ? 'Sign in to Connect'
                : mode === 'apply-teacher'
                ? 'Teacher Application'
                : 'Join as a Student'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {teacherSubmitted ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#0F172A]">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Application submitted — pending review
                </h3>
                <p className="text-xs text-[#64748B] max-w-xs mx-auto leading-relaxed">
                  Our team will verify your teacher profile and class poster shortly. Once approved,
                  you will appear in Search and unlock posting on Home.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold"
              >
                Continue to Connect
              </button>
            </div>
          ) : (
            <>
              {/* Top Login / Register Switcher (hidden during Teacher Application) */}
              {mode !== 'apply-teacher' && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F8FAFC] border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                      mode === 'login' ? 'bg-[#0F172A] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register-student');
                      setError('');
                    }}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                      mode === 'register-student'
                        ? 'bg-[#0F172A] text-white'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-semibold text-[#0F172A]">
                  {error}
                </div>
              )}

              {/* 1. LOGIN FORM */}
              {mode === 'login' && (
                <form onSubmit={handleLogin} className="space-y-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#0F172A]">Email or Phone</label>
                    <input
                      type="text"
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="you@example.com or 07X XXX XXXX"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#0F172A]">Password</label>
                    <div className="relative">
                      <input
                        type={showLoginPwd ? 'text' : 'password'}
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full px-3 pr-10 py-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPwd((v) => !v)}
                        aria-label={showLoginPwd ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0F172A] transition-colors"
                      >
                        {showLoginPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {loading ? 'Signing in...' : 'Sign In'}
                  </button>
                </form>
              )}

              {/* 2. STUDENT REGISTER FORM (Fast 5 fields — role locked to STUDENT) */}
              {mode === 'register-student' && (
                <div className="space-y-4">
                  <form onSubmit={handleRegisterStudent} className="space-y-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#0F172A]">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={stuName}
                        onChange={(e) => setStuName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#0F172A]">Email or Phone *</label>
                      <input
                        type="text"
                        required
                        value={stuEmailOrPhone}
                        onChange={(e) => setStuEmailOrPhone(e.target.value)}
                        placeholder="you@example.com or 07X XXX XXXX"
                        className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#0F172A]">Password *</label>
                      <div className="relative">
                        <input
                          type={showStuPwd ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={stuPassword}
                          onChange={(e) => setStuPassword(e.target.value)}
                          placeholder="Min 6 characters"
                          className="w-full px-3 pr-10 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowStuPwd((v) => !v)}
                          aria-label={showStuPwd ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0F172A] transition-colors"
                        >
                          {showStuPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[#0F172A]">District</label>
                        <select
                          value={stuDistrict}
                          onChange={(e) => setStuDistrict(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                        >
                          {CONNECT_DISTRICTS.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[#0F172A]">Medium</label>
                        <select
                          value={stuMedium}
                          onChange={(e) => setStuMedium(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                        >
                          {MEDIUM_OPTIONS.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <ConnectSubjectPicker
                      selected={stuSubjects}
                      onChange={(next) => {
                        setStuSubjects(next);
                        if (next.length > 0 && stuSubjectError) setStuSubjectError('');
                      }}
                      label="Subjects you are looking for *"
                      helperText="Select at least 1 subject so institutes & AI can match you with the right classes"
                      error={stuSubjectError}
                    />
                    <button
                      type="submit"
                      disabled={loading || stuSubjects.length === 0}
                      className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {loading ? 'Creating account...' : 'Join as a Student'}
                    </button>
                  </form>

                  {/* Secondary Teacher Application Link */}
                  <div className="pt-3 border-t border-slate-200 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('apply-teacher');
                        setError('');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] hover:underline"
                    >
                      <span>Are you a Teacher? Apply here</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* 3. DEDICATED TEACHER APPLICATION FORM */}
              {mode === 'apply-teacher' && (
                <form onSubmit={handleApplyTeacher} className="space-y-3">
                  {/* Circular DP Upload */}
                  <div className="flex flex-col items-center py-1">
                    <div className="relative">
                      {tAvatarUrl ? (
                        <img
                          src={tAvatarUrl}
                          alt="Teacher DP"
                          className="w-16 h-16 rounded-full object-cover border border-slate-200"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-sm font-bold text-[#0F172A]">
                          {tName ? getInitials(tName) : <User className="w-6 h-6 text-[#64748B]" />}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => dpInputRef.current?.click()}
                        className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-[#0F172A] text-white border-2 border-white flex items-center justify-center"
                        aria-label="Upload teacher photo"
                      >
                        <Camera className="w-3 h-3" />
                      </button>
                      <input
                        ref={dpInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => readFileAsDataUrl(e.target.files?.[0], setTAvatarUrl)}
                        className="hidden"
                      />
                    </div>
                    <span className="text-[11px] text-[#64748B] mt-1">Profile Photo (DP)</span>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#0F172A]">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={tName}
                      onChange={(e) => setTName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#0F172A]">Email or Phone *</label>
                      <input
                        type="text"
                        required
                        value={tEmailOrPhone}
                        onChange={(e) => setTEmailOrPhone(e.target.value)}
                        placeholder="Email or 07X..."
                        className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#0F172A]">Password *</label>
                      <div className="relative">
                        <input
                          type={showTeacherPwd ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={tPassword}
                          onChange={(e) => setTPassword(e.target.value)}
                          placeholder="Min 6 chars"
                          className="w-full px-3 pr-10 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowTeacherPwd((v) => !v)}
                          aria-label={showTeacherPwd ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0F172A] transition-colors"
                        >
                          {showTeacherPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#0F172A]">District</label>
                      <select
                        value={tDistrict}
                        onChange={(e) => setTDistrict(e.target.value)}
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
                        value={tMedium}
                        onChange={(e) => setTMedium(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                      >
                        {MEDIUM_OPTIONS.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#0F172A]">Subject(s) *</label>
                    <input
                      type="text"
                      required
                      value={tSubjects}
                      onChange={(e) => setTSubjects(e.target.value)}
                      placeholder="e.g. A/L Combined Maths, O/L Science"
                      className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#0F172A]">Qualification</label>
                      <input
                        type="text"
                        value={tQualification}
                        onChange={(e) => setTQualification(e.target.value)}
                        placeholder="e.g. B.Sc. (Hons)"
                        className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#0F172A]">Hourly Fee (LKR)</label>
                      <input
                        type="number"
                        min="0"
                        value={tHourlyRate}
                        onChange={(e) => setTHourlyRate(e.target.value)}
                        placeholder="e.g. 2000"
                        className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-4 pt-0.5 text-xs font-semibold text-[#0F172A]">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tIsOnline}
                        onChange={(e) => setTIsOnline(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Online Classes</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tIsPhysical}
                        onChange={(e) => setTIsPhysical(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Physical Classes</span>
                    </label>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#0F172A]">Short Bio</label>
                    <textarea
                      rows={2}
                      value={tBio}
                      onChange={(e) => setTBio(e.target.value)}
                      placeholder="Teaching experience, exam results, class style..."
                      className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] resize-none"
                    />
                  </div>

                  {/* Required Class Poster / Flyer Upload */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      Class Poster / Flyer * <span className="font-normal text-[#64748B]">(Required for verification)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => posterInputRef.current?.click()}
                      className="w-full rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] hover:bg-slate-100/70 p-3 flex flex-col items-center justify-center gap-1.5 transition-colors"
                    >
                      {tPosterUrl ? (
                        <img
                          src={tPosterUrl}
                          alt="Class Poster Preview"
                          className="w-full max-h-40 object-contain rounded-lg border border-slate-200 bg-white"
                        />
                      ) : (
                        <>
                          <ImagePlus className="w-5 h-5 text-[#64748B]" />
                          <span className="text-xs font-semibold text-[#0F172A]">Upload Class Poster / Flyer</span>
                          <span className="text-[10px] text-[#64748B]">JPG or PNG (max 2.5 MB)</span>
                        </>
                      )}
                    </button>
                    <input
                      ref={posterInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => readFileAsDataUrl(e.target.files?.[0], setTPosterUrl)}
                      className="hidden"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {loading ? 'Submitting application...' : 'Submit Teacher Application'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
