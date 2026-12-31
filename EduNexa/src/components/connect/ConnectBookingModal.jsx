import React, { useState, useRef } from 'react';
import { getInitials } from './connectConstants';
import { X, ImagePlus, CheckCircle2, Calendar } from 'lucide-react';

function compressSlipImage(file, maxDim = 1000, quality = 0.8) {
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
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const DAY_INDEX = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

function getDefaultDateTimeLocal(initialSlot) {
  const pad = (n) => String(n).padStart(2, '0');
  const d = new Date();

  if (initialSlot?.specificDate && /^\d{4}-\d{2}-\d{2}$/.test(initialSlot.specificDate)) {
    const [hh, mm] = String(initialSlot.startTime || '16:00').split(':');
    const hour = pad(parseInt(hh, 10) || 16);
    const min = pad(parseInt(mm, 10) || 0);
    return `${initialSlot.specificDate}T${hour}:${min}`;
  }

  if (initialSlot?.dayOfWeek && DAY_INDEX[initialSlot.dayOfWeek] !== undefined) {
    const targetDay = DAY_INDEX[initialSlot.dayOfWeek];
    let diff = (targetDay - d.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    d.setDate(d.getDate() + diff);
    const [hh, mm] = String(initialSlot.startTime || '16:00').split(':');
    const hour = parseInt(hh, 10);
    const min = parseInt(mm, 10);
    d.setHours(isNaN(hour) ? 16 : hour, isNaN(min) ? 0 : min, 0, 0);
  } else {
    d.setDate(d.getDate() + 1);
    d.setMinutes(0, 0, 0);
  }

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function ConnectBookingModal({
  teacher,
  initialSlot = null,
  onClose,
  onConfirmBooking,
}) {
  const slipInputRef = useRef(null);
  const [subject, setSubject] = useState(
    initialSlot?.subject || teacher?.subjects || 'General Session'
  );
  const [mode, setMode] = useState(
    initialSlot?.mode || (teacher?.isOnline === false ? 'PHYSICAL' : 'ONLINE')
  );
  const [scheduledAt, setScheduledAt] = useState(() => getDefaultDateTimeLocal(initialSlot));
  const [slipUrl, setSlipUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!teacher) return null;

  const handleSelectSlip = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      setError('');
      const compressed = await compressSlipImage(file, 1000, 0.8);
      setSlipUrl(compressed);
    } catch (err) {
      setError(err.message || 'Could not process slip image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e, saveOnly = false) => {
    if (e?.preventDefault) e.preventDefault();
    if (submitting) return;
    try {
      setSubmitting(true);
      setError('');
      const ok = await onConfirmBooking?.({
        teacherId: teacher.id,
        subject: subject.trim() || teacher.subjects || 'General Session',
        mode,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
        slipUrl: saveOnly ? null : slipUrl || null,
        saveOnly,
      });
      if (ok) {
        setSuccessMsg(
          saveOnly
            ? 'Added to Bookings! Upload your receipt anytime to book.'
            : slipUrl
            ? 'Receipt uploaded successfully! Waiting for teacher approval.'
            : 'Booking request sent!'
        );
        setTimeout(() => {
          onClose?.();
        }, 900);
      }
    } catch (err) {
      setError(err.message || 'Could not submit booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xl max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0F172A]" />
            <h3 className="text-sm font-bold text-[#0F172A]">Book Session</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
            aria-label="Close booking modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {/* Teacher Summary */}
          <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-slate-200">
            {teacher.avatarUrl ? (
              <img
                src={teacher.avatarUrl}
                alt={teacher.name}
                className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-white border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                {getInitials(teacher.name)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[#0F172A] truncate">{teacher.name}</p>
              <p className="text-[11px] text-[#64748B] truncate">
                {teacher.district || 'Sri Lanka'}
                {teacher.hourlyRate
                  ? ` • LKR ${Number(teacher.hourlyRate).toLocaleString()}/hr`
                  : ''}
              </p>
            </div>
          </div>

          {initialSlot && (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-3 py-2 text-[11px] font-semibold text-[#0F172A]">
              Selected slot: {initialSlot.subject ? `${initialSlot.subject} • ` : ''}
              {initialSlot.specificDate || initialSlot.dayOfWeek} • {initialSlot.startTime}–{initialSlot.endTime} ({initialSlot.mode})
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#0F172A]">Subject / Topic</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. A/L Combined Maths"
              className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#0F172A]">Class Mode</label>
              <div className="grid grid-cols-2 gap-1.5">
                {['ONLINE', 'PHYSICAL'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`py-2 rounded-xl text-[11px] font-semibold border transition-colors ${
                      mode === m
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-[#F8FAFC] text-[#64748B] border-slate-200'
                    }`}
                  >
                    {m === 'ONLINE' ? 'Online' : 'Physical'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#0F172A]">Preferred Time</label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-[11px] font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
              />
            </div>
          </div>

          {/* Optional Bank Transfer Slip Upload */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-[#0F172A]">
                Bank Transfer Slip <span className="font-normal text-[#64748B]">(Optional)</span>
              </label>
              {slipUrl && (
                <button
                  type="button"
                  onClick={() => setSlipUrl('')}
                  className="text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A]"
                >
                  Remove
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => slipInputRef.current?.click()}
              className="w-full rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] hover:bg-slate-100/70 p-3 flex flex-col items-center justify-center gap-1 transition-colors"
            >
              {slipUrl ? (
                <img
                  src={slipUrl}
                  alt="Bank Transfer Slip Preview"
                  className="w-full max-h-36 object-contain rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <>
                  <ImagePlus className="w-4 h-4 text-[#64748B]" />
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Attach Payment Slip (for paid classes)
                  </span>
                  <span className="text-[10px] text-[#64748B]">
                    Skip this for a 15-min free demo session
                  </span>
                </>
              )}
            </button>
            <input
              ref={slipInputRef}
              type="file"
              accept="image/*"
              onChange={handleSelectSlip}
              className="hidden"
            />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting || Boolean(successMsg)}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50 transition-colors"
            >
              {submitting
                ? 'Submitting...'
                : slipUrl
                ? 'Confirm Booking & Upload Slip'
                : 'Confirm Booking Request'}
            </button>

            <button
              type="button"
              disabled={submitting || Boolean(successMsg)}
              onClick={() => handleSubmit(null, true)}
              className="w-full py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-semibold disabled:opacity-50 transition-colors"
            >
              Add to Bookings (Save for Later)
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
