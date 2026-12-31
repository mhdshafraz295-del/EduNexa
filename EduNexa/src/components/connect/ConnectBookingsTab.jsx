import React, { useState, useRef } from 'react';
import { getInitials } from './connectConstants';
import {
  CalendarCheck,
  MapPin,
  Clock,
  FileCheck2,
  X,
  ImagePlus,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Lock,
} from 'lucide-react';

const TABS = [
  { id: 'ACTIVE', label: 'Active' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

const ACTIVE_STATUSES = ['SAVED', 'PENDING_APPROVAL', 'APPROVED', 'UPCOMING', 'REJECTED'];

function compressReceiptFile(file, maxDim = 1000, quality = 0.8) {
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

function getStatusBadge(status) {
  switch (status) {
    case 'SAVED':
      return {
        label: 'SAVED',
        cls: 'bg-[#F8FAFC] border-slate-200 text-[#0F172A]',
      };
    case 'PENDING_APPROVAL':
      return {
        label: 'PENDING APPROVAL',
        cls: 'bg-[#F5B700]/20 border-[#F5B700]/40 text-[#0F172A]',
      };
    case 'APPROVED':
      return {
        label: 'APPROVED',
        cls: 'bg-emerald-50 border-emerald-200 text-emerald-700',
      };
    case 'REJECTED':
      return {
        label: 'REJECTED',
        cls: 'bg-red-50 border-red-200 text-red-700',
      };
    default:
      return {
        label: status || 'UPCOMING',
        cls: 'bg-[#F8FAFC] border-slate-200 text-[#0F172A]',
      };
  }
}

export default function ConnectBookingsTab({
  currentUser,
  bookings,
  loading,
  onContactUser,
  onUploadReceipt,
  onApproveBooking,
  onRejectBooking,
  onUpdateBookingStatus,
  onOpenAuth,
  onGoToSearch,
}) {
  const receiptInputRef = useRef(null);
  const [statusTab, setStatusTab] = useState('ACTIVE');
  const [previewSlipUrl, setPreviewSlipUrl] = useState('');

  // Inline receipt upload state for a SAVED/REJECTED booking
  const [uploadingBookingId, setUploadingBookingId] = useState(null);
  const [draftSlipUrl, setDraftSlipUrl] = useState('');
  const [submittingReceipt, setSubmittingReceipt] = useState(false);
  const [recentUploadBannerId, setRecentUploadBannerId] = useState(null);

  // Teacher reject note state
  const [rejectingBookingId, setRejectingBookingId] = useState(null);
  const [rejectNote, setRejectNote] = useState('');
  const [actionBusyId, setActionBusyId] = useState(null);

  if (!currentUser) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-3">
        <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
          <CalendarCheck className="w-4 h-4" />
        </div>
        <p className="text-sm font-bold text-[#0F172A]">Sign in to manage bookings</p>
        <p className="text-xs text-[#64748B] max-w-xs mx-auto">
          Save teachers, upload payment receipts, and unlock class links once approved.
        </p>
        <button
          type="button"
          onClick={() => onOpenAuth?.('login')}
          className="px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
        >
          Sign In
        </button>
      </div>
    );
  }

  const matchesTab = (b, tabId) => {
    if (tabId === 'ACTIVE') return ACTIVE_STATUSES.includes(b.status);
    return b.status === tabId;
  };

  const filtered = bookings.filter((b) => matchesTab(b, statusTab));

  const handleSelectReceiptFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressed = await compressReceiptFile(file, 1000, 0.8);
      setDraftSlipUrl(compressed);
    } catch {
      // ignore invalid file
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitReceipt = async (bookingId) => {
    if (!draftSlipUrl || submittingReceipt) return;
    try {
      setSubmittingReceipt(true);
      const ok = await onUploadReceipt?.(bookingId, draftSlipUrl);
      if (ok) {
        setUploadingBookingId(null);
        setDraftSlipUrl('');
        setRecentUploadBannerId(bookingId);
      }
    } finally {
      setSubmittingReceipt(false);
    }
  };

  const handleApprove = async (bookingId) => {
    try {
      setActionBusyId(bookingId);
      await onApproveBooking?.(bookingId);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleReject = async (bookingId) => {
    try {
      setActionBusyId(bookingId);
      await onRejectBooking?.(bookingId, rejectNote.trim());
      setRejectingBookingId(null);
      setRejectNote('');
    } finally {
      setActionBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center border-b border-slate-200">
        {TABS.map((t) => {
          const active = statusTab === t.id;
          const count = bookings.filter((b) => matchesTab(b, t.id)).length;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusTab(t.id)}
              className={`flex-1 pb-2.5 text-xs font-semibold border-b-2 transition-colors ${
                active
                  ? 'border-[#0F172A] text-[#0F172A]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {t.label} {count > 0 ? `(${count})` : ''}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-10 flex justify-center">
          <div className="w-6 h-6 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2.5">
          <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <CalendarCheck className="w-4 h-4" />
          </div>
          <p className="text-sm font-bold text-[#0F172A]">
            {statusTab === 'ACTIVE'
              ? 'No bookings yet'
              : statusTab === 'COMPLETED'
              ? 'No completed bookings'
              : 'No cancelled bookings'}
          </p>
          <p className="text-xs text-[#64748B] max-w-xs mx-auto">
            {statusTab === 'ACTIVE'
              ? 'Save or book a session with an approved teacher from Search to see it here.'
              : 'Your session history will appear here.'}
          </p>
          {statusTab === 'ACTIVE' && (
            <button
              type="button"
              onClick={onGoToSearch}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
            >
              Browse Teachers
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((b) => {
            const isStudentView = b.studentId === currentUser.id;
            const isTeacherView = b.teacherId === currentUser.id;
            const counterpart = isStudentView ? b.teacher : b.student;
            const badge = getStatusBadge(b.status);
            const isUploadOpen = uploadingBookingId === b.id;
            const isRejectOpen = rejectingBookingId === b.id;
            const isBusy = actionBusyId === b.id;
            const dateStr = b.scheduledAt
              ? new Date(b.scheduledAt).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'TBD';

            return (
              <div key={b.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                {/* Counterpart Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {counterpart?.avatarUrl ? (
                      <img
                        src={counterpart.avatarUrl}
                        alt={counterpart.name}
                        loading="lazy"
                        decoding="async"
                        className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                        {getInitials(counterpart?.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#0F172A] truncate">
                        {counterpart?.name || 'User'}
                      </h3>
                      <p className="text-xs text-[#64748B] truncate">{b.subject}</p>
                    </div>
                  </div>
                </div>

                {/* Status, Mode & Slip Pills */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[#0F172A]">
                    {b.mode === 'ONLINE' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    )}
                    {b.mode}
                  </span>
                  {b.slipUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewSlipUrl(b.slipUrl)}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100/70 transition-colors"
                    >
                      <FileCheck2 className="w-3 h-3" />
                      View Receipt
                    </button>
                  )}
                </div>

                {/* Student Receipt Upload Success Banner */}
                {recentUploadBannerId === b.id && b.status === 'PENDING_APPROVAL' && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Receipt uploaded successfully! Waiting for teacher approval.</span>
                  </div>
                )}

                {/* Pending Approval Notice (Student) */}
                {isStudentView && b.status === 'PENDING_APPROVAL' && recentUploadBannerId !== b.id && (
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-3 py-2 flex items-center gap-2 text-[11px] text-[#64748B]">
                    <Lock className="w-3.5 h-3.5 shrink-0 text-[#0F172A]" />
                    <span>Waiting for teacher approval. Class invite links will unlock once approved.</span>
                  </div>
                )}

                {/* Rejection Reason (Student) */}
                {b.status === 'REJECTED' && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 space-y-0.5">
                    <p className="font-bold">Payment receipt was rejected</p>
                    {b.approvalNote && <p className="text-[11px]">{b.approvalNote}</p>}
                  </div>
                )}

                {/* Unlocked Invite Links (Student View — ONLY on APPROVED / COMPLETED) */}
                {isStudentView && (b.status === 'APPROVED' || b.status === 'COMPLETED') && (
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Booking Approved — Class Access Unlocked</span>
                    </div>
                    {(b.teacher?.whatsappGroupUrl || b.teacher?.studentAppUrl) ? (
                      <div className="flex flex-col gap-1.5">
                        {b.teacher?.whatsappGroupUrl && (
                          <a
                            href={b.teacher.whatsappGroupUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Join WhatsApp Group</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {b.teacher?.studentAppUrl && (
                          <a
                            href={b.teacher.studentAppUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-2 px-3 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <span>Open EduNexa Student App</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-emerald-800">
                        Your teacher hasn&apos;t added group links yet. Tap <strong>Chat</strong> below to connect directly.
                      </p>
                    )}
                  </div>
                )}

                {/* Inline Receipt Upload Drawer (Student — SAVED / REJECTED / UPCOMING) */}
                {isStudentView && isUploadOpen && (
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[#0F172A]">Upload Payment Receipt</p>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadingBookingId(null);
                          setDraftSlipUrl('');
                        }}
                        className="p-1 rounded text-[#64748B] hover:text-[#0F172A]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => receiptInputRef.current?.click()}
                      className="w-full rounded-xl border border-dashed border-slate-300 bg-white hover:bg-slate-50 p-3 flex flex-col items-center justify-center gap-1 transition-colors"
                    >
                      {draftSlipUrl ? (
                        <img
                          src={draftSlipUrl}
                          alt="Receipt Preview"
                          className="w-full max-h-36 object-contain rounded-lg border border-slate-200"
                        />
                      ) : (
                        <>
                          <ImagePlus className="w-4 h-4 text-[#64748B]" />
                          <span className="text-xs font-semibold text-[#0F172A]">
                            Tap to select bank transfer slip
                          </span>
                          <span className="text-[10px] text-[#64748B]">JPG or PNG image</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!draftSlipUrl || submittingReceipt}
                      onClick={() => handleSubmitReceipt(b.id)}
                      className="w-full py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40"
                    >
                      {submittingReceipt ? 'Uploading Receipt...' : 'Submit Receipt for Approval'}
                    </button>
                  </div>
                )}

                {/* Teacher Reject Note Box */}
                {isTeacherView && isRejectOpen && (
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3 space-y-2">
                    <input
                      type="text"
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      placeholder="Optional reason (e.g. Receipt unclear, please re-upload)"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingBookingId(null);
                          setRejectNote('');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#64748B]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReject(b.id)}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        {isBusy ? 'Rejecting...' : 'Confirm Reject'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Date & District Row */}
                <div className="flex items-center gap-3 text-[11px] text-[#64748B] pt-2 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {dateStr}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {counterpart?.district || 'Sri Lanka'}
                  </span>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-2 flex-wrap pt-1">
                  {counterpart && (
                    <button
                      type="button"
                      onClick={() => onContactUser?.(counterpart)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      Chat
                    </button>
                  )}

                  {/* Student Actions */}
                  {isStudentView && b.status === 'SAVED' && !isUploadOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadingBookingId(b.id);
                        setDraftSlipUrl('');
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold"
                    >
                      Book Now
                    </button>
                  )}

                  {isStudentView && b.status === 'REJECTED' && !isUploadOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        setUploadingBookingId(b.id);
                        setDraftSlipUrl('');
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold"
                    >
                      Re-upload Receipt
                    </button>
                  )}

                  {/* Teacher Approval Actions on PENDING_APPROVAL */}
                  {isTeacherView && b.status === 'PENDING_APPROVAL' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleApprove(b.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{isBusy ? 'Approving...' : 'Approve & Release Links'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectingBookingId(b.id);
                          setRejectNote('');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                      >
                        Reject
                      </button>
                    </>
                  )}

                  {/* Mark Done / Cancel for active bookings */}
                  {(b.status === 'APPROVED' || b.status === 'UPCOMING') && (
                    <button
                      type="button"
                      onClick={() => onUpdateBookingStatus?.(b.id, 'COMPLETED')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      Mark Done
                    </button>
                  )}

                  {ACTIVE_STATUSES.includes(b.status) && b.status !== 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() => onUpdateBookingStatus?.(b.id, 'CANCELLED')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Hidden Receipt File Input */}
      <input
        ref={receiptInputRef}
        type="file"
        accept="image/*"
        onChange={handleSelectReceiptFile}
        className="hidden"
      />

      {/* Payment Slip Preview Lightbox */}
      {previewSlipUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setPreviewSlipUrl('')}
        >
          <button
            type="button"
            onClick={() => setPreviewSlipUrl('')}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Close slip preview"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewSlipUrl}
            alt="Uploaded Payment Slip"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[84vh] rounded-2xl object-contain border border-white/15 bg-white"
          />
        </div>
      )}
    </div>
  );
}
