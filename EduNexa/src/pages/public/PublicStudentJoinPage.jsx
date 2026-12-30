import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { apiRequest, resolveMediaUrl } from '../../services/api';
import { resolveInstituteLogoUrl } from '../../components/common/InstituteBrandingHeader';
import {
  GraduationCap,
  CheckCircle2,
  AlertTriangle,
  Eye,
  EyeOff,
  Phone,
  Mail,
  MapPin,
  School,
  Lock,
  User,
  Hash,
  ArrowRight,
  Clock,
  Upload,
  FileText,
  X,
} from 'lucide-react';

export default function PublicStudentJoinPage() {
  const { token } = useParams();
  const [linkData, setLinkData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [form, setForm] = useState({
    studentId: '',
    fullName: '',
    email: '',
    password: '',
    phone: '',
    parentPhone: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedInfo, setSubmittedInfo] = useState(null);

  useEffect(() => {
    return () => {
      if (receiptPreviewUrl) URL.revokeObjectURL(receiptPreviewUrl);
    };
  }, [receiptPreviewUrl]);

  const handleReceiptChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setSubmitError('Payment receipt file must be 5 MB or smaller.');
      e.target.value = '';
      return;
    }
    setSubmitError('');
    if (receiptPreviewUrl) URL.revokeObjectURL(receiptPreviewUrl);
    setReceiptFile(file);
    if (file.type.startsWith('image/')) {
      setReceiptPreviewUrl(URL.createObjectURL(file));
    } else {
      setReceiptPreviewUrl(null);
    }
  };

  const handleRemoveReceipt = () => {
    if (receiptPreviewUrl) URL.revokeObjectURL(receiptPreviewUrl);
    setReceiptFile(null);
    setReceiptPreviewUrl(null);
  };

  useEffect(() => {
    const fetchLink = async () => {
      try {
        setLoading(true);
        setLoadError('');
        const res = await apiRequest(`/public/join/${encodeURIComponent(token || '')}`);
        if (res.success && res.data) {
          setLinkData(res.data);
        } else {
          setLoadError(res.message || 'This registration link is invalid or expired.');
        }
      } catch (err) {
        setLoadError(err.message || 'This registration link is invalid or no longer active.');
      } finally {
        setLoading(false);
      }
    };
    if (token) fetchLink();
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (!form.studentId.trim()) {
      setSubmitError('Please enter your existing Student ID.');
      return;
    }
    if (!form.fullName.trim()) {
      setSubmitError('Please enter your full name.');
      return;
    }
    if (!form.email.trim()) {
      setSubmitError('Please enter a valid email address.');
      return;
    }
    if (form.password.length < 6) {
      setSubmitError('Password must be at least 6 characters long.');
      return;
    }

    try {
      setSubmitting(true);
      const fd = new FormData();
      fd.append('studentId', form.studentId.trim());
      fd.append('fullName', form.fullName.trim());
      fd.append('email', form.email.trim().toLowerCase());
      fd.append('password', form.password);
      if (form.phone.trim()) fd.append('phone', form.phone.trim());
      if (form.parentPhone.trim()) fd.append('parentPhone', form.parentPhone.trim());
      if (receiptFile) fd.append('receipt', receiptFile);

      const res = await apiRequest(`/public/join/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: fd,
      });

      if (res.success) {
        setSubmittedInfo(res.data || {
          studentId: form.studentId.trim(),
          fullName: form.fullName.trim(),
          instituteName: linkData?.institute?.name || 'Institute',
        });
      }
    } catch (err) {
      setSubmitError(err.message || 'Failed to submit registration. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-500">Loading Institute Registration Portal...</p>
        </div>
      </div>
    );
  }

  if (loadError || !linkData) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Registration Link Unavailable</h1>
            <p className="text-sm text-slate-600 mt-1">{loadError}</p>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
          >
            <span>Go to Login</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#FFD978]" />
          </Link>
        </div>
      </div>
    );
  }

  const inst = linkData.institute || {};
  const rawLogo = resolveInstituteLogoUrl(inst.logo, inst.updatedAt, inst.id);
  const logoUrl = rawLogo ? resolveMediaUrl(rawLogo) : null;

  if (submittedInfo) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 text-center space-y-5 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
              <Clock className="w-3 h-3" /> Pending Admin Approval
            </span>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Registration Submitted!
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your registration for <strong>{inst.name}</strong> has been received and is waiting for Admin approval.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-left space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Student ID</span>
              <span className="font-mono font-bold text-slate-900">{submittedInfo.studentId}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Full Name</span>
              <span className="font-semibold text-slate-900">{submittedInfo.fullName}</span>
            </div>
            {linkData.class && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Class / Batch</span>
                <span className="font-semibold text-slate-900">
                  {linkData.class.name}
                  {linkData.class.section ? ` (${linkData.class.section})` : ''}
                </span>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-500">
            Once your institute administrator approves your account, you can sign in using your email and password.
          </p>

          <Link
            to="/login"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all active:scale-[0.98]"
          >
            <span>Go to Student Login</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#FFD978]" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F4] py-6 sm:py-10 px-4 flex flex-col items-center justify-center overflow-x-hidden">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Branded Institute Header */}
        <div className="px-6 py-5 bg-slate-900 text-white space-y-3">
          <div className="flex items-center gap-3.5">
            {logoUrl ? (
              <div className="w-12 h-12 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                <img src={logoUrl} alt={inst.name} className="w-full h-full object-contain" />
              </div>
            ) : (
              <div className="w-12 h-12 rounded-xl bg-[#FFD978] text-slate-900 flex items-center justify-center font-bold shrink-0">
                <GraduationCap className="w-6 h-6" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FFD978]">
                Official Student Registration
              </p>
              <h1 className="text-lg font-bold text-white leading-tight truncate">{inst.name}</h1>
              <p className="text-xs text-slate-300 truncate mt-0.5">{linkData.title}</p>
            </div>
          </div>

          {(inst.phone || inst.email || inst.address) && (
            <div className="pt-2.5 border-t border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
              {inst.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-[#FFD978]" /> {inst.phone}
                </span>
              )}
              {inst.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3 h-3 text-[#FFD978]" /> {inst.email}
                </span>
              )}
              {inst.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#FFD978]" /> {inst.address}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {linkData.class && (
            <div className="p-3 rounded-lg bg-amber-50/80 border border-amber-200 flex items-center gap-2.5 text-xs">
              <School className="w-4 h-4 text-amber-700 shrink-0" />
              <div>
                <span className="text-amber-800 font-medium">Assigned Class / Batch: </span>
                <strong className="text-slate-900">
                  {linkData.class.name}
                  {linkData.class.section ? ` (${linkData.class.section})` : ''}
                </strong>
              </div>
            </div>
          )}

          {submitError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Existing Student ID *
              </label>
              <div className="relative">
                <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  placeholder="e.g. STU-2026-045"
                  value={form.studentId}
                  onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                  className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name *
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Amina Rahman"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Address (Used for Login) *
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                placeholder="student@example.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Choose Password (Min 6 characters) *
            </label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="Create a secure password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full pl-8 pr-10 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Student Phone
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  placeholder="+94 77 123 4567"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Parent / Guardian Phone
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  placeholder="+94 77 987 6543"
                  value={form.parentPhone}
                  onChange={(e) => setForm({ ...form, parentPhone: e.target.value })}
                  className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Optional Payment Receipt / Bank Slip Upload */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Payment Receipt / Bank Slip (Optional — JPG, PNG, WebP, or PDF, max 5MB)
            </label>
            {!receiptFile ? (
              <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-slate-500 bg-slate-50 cursor-pointer transition-colors text-center">
                <Upload className="w-5 h-5 text-slate-500 mb-1" />
                <span className="text-xs font-semibold text-slate-700">
                  Tap to upload payment slip image or PDF
                </span>
                <span className="text-[10px] text-slate-400 mt-0.5">
                  Max 5 MB • Auto-deleted after 48 hours
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleReceiptChange}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-800 truncate">
                      {receiptFile.name}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      ({(receiptFile.size / 1024).toFixed(0)} KB)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveReceipt}
                    className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-white shrink-0"
                    title="Remove file"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {receiptPreviewUrl && (
                  <img
                    src={receiptPreviewUrl}
                    alt="Receipt Preview"
                    className="max-h-36 mx-auto rounded-lg border border-slate-200 object-contain bg-white"
                  />
                )}
              </div>
            )}
            <p className="text-[11px] text-slate-500 flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400 shrink-0" />
              <span>Receipts are stored temporarily for admin verification and auto-deleted after 48 hours.</span>
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {submitting ? (
              <span>Submitting Registration...</span>
            ) : (
              <>
                <span>Submit Registration for Approval</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#FFD978]" />
              </>
            )}
          </button>

          <p className="text-center text-[11px] text-slate-500 pt-1">
            Already registered and approved?{' '}
            <Link to="/login" className="font-semibold text-slate-900 hover:underline">
              Sign in here
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
