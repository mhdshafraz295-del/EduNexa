import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { escapeHtml, resolveInstituteLogoDataUrl } from '../../utils/pdfBranding';
import GlassCard from '../common/GlassCard';
import EmptyState from '../common/EmptyState';
import {
  Receipt,
  Upload,
  Clock,
  CheckCircle2,
  AlertTriangle,
  X,
  FileText,
  Printer,
  RefreshCw,
  CreditCard,
} from 'lucide-react';

export default function PortalFeeSlipsTab({ studentId = null, studentName = '' }) {
  const { institute: authInstitute } = useAuth();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Upload Slip Modal State
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [slipForm, setSlipForm] = useState({
    billingMonth: (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    })(),
    amount: '',
    paymentDate: new Date().toISOString().split('T')[0],
    paymentMethodName: 'Bank Transfer',
    referenceNo: '',
    note: '',
  });
  const [slipFile, setSlipFile] = useState(null);
  const [slipPreviewUrl, setSlipPreviewUrl] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [printingId, setPrintingId] = useState(null);

  const fetchMyInvoices = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const url = studentId ? `/fees/my-invoices?studentId=${studentId}` : '/fees/my-invoices';
      const res = await apiRequest(url);
      if (res.success) {
        setInvoices(res.data || []);
      } else {
        setError(res.message || 'Failed to load fee invoices.');
      }
    } catch (err) {
      setError(err.message || 'Unable to load fee invoices.');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    fetchMyInvoices();
  }, [fetchMyInvoices]);

  useEffect(() => {
    return () => {
      if (slipPreviewUrl) URL.revokeObjectURL(slipPreviewUrl);
    };
  }, [slipPreviewUrl]);

  const payableInvoices = invoices.filter(
    (inv) => (inv.balance || 0) > 0 && (inv.computedStatus || inv.status) !== 'PAID'
  );

  const openUploadModal = (invoice = null) => {
    const d = new Date();
    const defaultMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setSelectedInvoiceId(invoice ? String(invoice.id) : '');
    setSlipForm({
      billingMonth: defaultMonth,
      amount: invoice ? String(invoice.balance ?? invoice.totalAmount ?? '') : '',
      paymentDate: new Date().toISOString().split('T')[0],
      paymentMethodName: 'Bank Transfer',
      referenceNo: '',
      note: '',
    });
    setSlipFile(null);
    if (slipPreviewUrl) {
      URL.revokeObjectURL(slipPreviewUrl);
      setSlipPreviewUrl(null);
    }
    setFormError('');
    setUploadModalOpen(true);
  };

  const handleInvoiceSelectChange = (invId) => {
    setSelectedInvoiceId(invId);
    if (!invId) {
      setSlipForm((prev) => ({ ...prev, amount: '' }));
      return;
    }
    const inv = invoices.find((i) => String(i.id) === String(invId));
    if (inv) {
      setSlipForm((prev) => ({
        ...prev,
        amount: String(inv.balance ?? inv.totalAmount ?? ''),
      }));
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (slipPreviewUrl) URL.revokeObjectURL(slipPreviewUrl);
    setSlipFile(file);
    if (file.type.startsWith('image/')) {
      setSlipPreviewUrl(URL.createObjectURL(file));
    } else {
      setSlipPreviewUrl(null);
    }
  };

  const handleSubmitSlip = async (e) => {
    e.preventDefault();
    if (!slipFile) {
      setFormError('Please attach your bank slip image (JPG/PNG/WebP) or PDF receipt.');
      return;
    }
    const amt = parseFloat(slipForm.amount);
    if (isNaN(amt) || amt <= 0) {
      setFormError('Please enter a valid paid amount.');
      return;
    }

    try {
      setSubmitting(true);
      setFormError('');
      const fd = new FormData();
      fd.append('receipt', slipFile);
      fd.append('amount', String(amt));
      fd.append('paymentDate', slipForm.paymentDate);
      fd.append('paymentMethodName', slipForm.paymentMethodName);
      if (slipForm.billingMonth) fd.append('billingMonth', slipForm.billingMonth);
      if (studentId) fd.append('studentId', String(studentId));
      if (slipForm.referenceNo.trim()) fd.append('referenceNo', slipForm.referenceNo.trim());
      if (slipForm.note.trim()) fd.append('note', slipForm.note.trim());

      const endpoint = selectedInvoiceId
        ? `/fees/invoices/${selectedInvoiceId}/submit-slip`
        : '/fees/submit-slip';

      const res = await apiRequest(endpoint, {
        method: 'POST',
        body: fd,
      });

      if (res.success) {
        setUploadModalOpen(false);
        setSuccessMsg('Payment slip submitted! Your receipt is now Pending Verification by the institute admin.');
        setTimeout(() => setSuccessMsg(''), 6000);
        fetchMyInvoices();
      }
    } catch (err) {
      setFormError(err.message || 'Failed to upload payment slip.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintReceipt = async (inv) => {
    const printWin = window.open('', '_blank', 'width=860,height=720');
    if (!printWin) {
      alert('Please allow pop-ups to download/print your official receipt.');
      return;
    }
    printWin.document.write(
      '<!doctype html><html><body style="font-family:system-ui,sans-serif;padding:32px;color:#475569;">Preparing Official Receipt...</body></html>'
    );
    setPrintingId(inv.id);
    try {
      const effectiveInstitute = inv.institute || authInstitute || {};
      const instituteName = effectiveInstitute?.name?.trim() || 'Institute';
      const logoDataUrl = await resolveInstituteLogoDataUrl(effectiveInstitute);
      const currency = inv.currencySymbol || 'LKR';
      const verifiedTxs = (inv.transactions || []).filter((t) => t.status === 'VERIFIED');

      const logoMarkup = logoDataUrl
        ? `<div class="logo-box"><img src="${logoDataUrl}" alt="${escapeHtml(instituteName)} Logo" /></div>`
        : '';

      const txRows = verifiedTxs
        .map(
          (t) => `
          <tr>
            <td style="font-family:monospace;">${escapeHtml(t.transactionNumber)}</td>
            <td>${new Date(t.paymentDate).toLocaleDateString()}</td>
            <td>${escapeHtml(t.paymentMethod?.name || 'Bank Transfer')}</td>
            <td>${escapeHtml(t.remarks || '—')}</td>
            <td style="text-align:right;font-weight:700;">${escapeHtml(currency)} ${(parseFloat(t.amount) || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
          </tr>`
        )
        .join('');

      printWin.document.open();
      printWin.document.write(`
        <!doctype html>
        <html>
          <head>
            <title>Fee Receipt - ${escapeHtml(inv.invoiceNumber)}</title>
            <style>
              * { box-sizing: border-box; }
              body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 28px; margin: 0; }
              .hdr { display: flex; align-items: center; gap: 16px; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px; }
              .logo-box { width: 60px; height: 60px; border: 1px solid #e2e8f0; border-radius: 10px; display: flex; align-items: center; justify-content: center; padding: 4px; flex-shrink: 0; }
              .logo-box img { max-width: 100%; max-height: 100%; object-fit: contain; }
              .inst-name { font-size: 20px; font-weight: 800; margin: 0 0 2px; }
              .sub { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #047857; }
              .meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; font-size: 12px; margin-bottom: 18px; }
              table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 18px; }
              th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
              th { background: #f8fafc; font-size: 10px; text-transform: uppercase; color: #475569; }
              .totals { display: flex; justify-content: flex-end; gap: 24px; font-size: 13px; padding: 12px 16px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; }
            </style>
          </head>
          <body>
            <div class="hdr">
              ${logoMarkup}
              <div>
                <h1 class="inst-name">${escapeHtml(instituteName)}</h1>
                <div class="sub">Official Fee Payment Receipt</div>
              </div>
            </div>
            <div class="meta">
              <div><strong>Invoice #:</strong> ${escapeHtml(inv.invoiceNumber)}</div>
              <div><strong>Status:</strong> ${escapeHtml(inv.computedStatus || inv.status)}</div>
              <div><strong>Student:</strong> ${escapeHtml(inv.student?.name || studentName || 'Student')}</div>
              <div><strong>Fee Title:</strong> ${escapeHtml(inv.title)}</div>
              <div><strong>Due Date:</strong> ${new Date(inv.dueDate).toLocaleDateString()}</div>
              <div><strong>Generated:</strong> ${escapeHtml(new Date().toLocaleString())}</div>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Receipt No</th>
                  <th>Date</th>
                  <th>Method</th>
                  <th>Reference / Remarks</th>
                  <th style="text-align:right;">Verified Amount</th>
                </tr>
              </thead>
              <tbody>${txRows}</tbody>
            </table>
            <div class="totals">
              <div>Total Fee: <strong>${escapeHtml(currency)} ${(parseFloat(inv.totalAmount) || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></div>
              <div>Total Paid: <strong>${escapeHtml(currency)} ${(parseFloat(inv.paidAmount) || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></div>
              <div>Balance: <strong>${escapeHtml(currency)} ${(parseFloat(inv.balance) || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></div>
            </div>
            <script>window.onload = function() { setTimeout(function() { window.print(); }, 150); };</script>
          </body>
        </html>
      `);
      printWin.document.close();
    } catch {
      if (!printWin.closed) printWin.close();
    } finally {
      setPrintingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <GlassCard padding="p-4 sm:p-6 md:p-8" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900">
              {studentName ? `${studentName}'s Fee Invoices & Slips` : 'My Fee Invoices & Payment Slips'}
            </h3>
            <p className="text-xs text-slate-500">
              View tuition statements, upload bank transfer slips for approval, and print official receipts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchMyInvoices}
              className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
              title="Refresh Invoices"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => openUploadModal(payableInvoices[0] || null)}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 active:scale-[0.98]"
            >
              <Upload className="w-3.5 h-3.5 text-[#FFD978]" />
              <span>Submit Payment Slip</span>
            </button>
          </div>
        </div>

        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-12 text-center text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-slate-600" />
            <p className="text-xs font-semibold">Loading Fee Statements...</p>
          </div>
        ) : invoices.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No Fee Invoices Yet"
            description="No invoices have been pre-created yet, or you can directly upload your monthly bank payment slip below."
            action={
              <button
                type="button"
                onClick={() => openUploadModal(null)}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 active:scale-[0.98]"
              >
                <Upload className="w-3.5 h-3.5 text-[#FFD978]" />
                <span>Submit Monthly Payment Slip</span>
              </button>
            }
          />
        ) : (
          <div className="space-y-3">
            {invoices.map((inv) => {
              const currency = inv.currencySymbol || 'LKR';
              const effStatus = inv.computedStatus || inv.status;
              const isPaid = effStatus === 'PAID' || (inv.balance || 0) <= 0;
              const hasVerified = (inv.transactions || []).some((t) => t.status === 'VERIFIED');

              return (
                <div
                  key={inv.id}
                  className="p-4 rounded-xl border border-slate-200 bg-white space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 text-sm break-words">{inv.title}</p>
                      <p className="text-xs font-mono text-slate-400 mt-0.5">
                        #{inv.invoiceNumber} • Due {new Date(inv.dueDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {inv.hasPendingSlip && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold whitespace-nowrap">
                          <Clock className="w-3 h-3" />
                          Pending Verification
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${
                          effStatus === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : effStatus === 'PARTIALLY_PAID'
                            ? 'bg-blue-100 text-blue-800'
                            : effStatus === 'OVERDUE'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {effStatus.replace('_', ' ')}
                      </span>
                    </div>
                  </div>

                  {/* Financial Breakdown */}
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase block">Total</span>
                      <span className="font-bold text-slate-900">
                        {currency} {(parseFloat(inv.totalAmount) || 0).toLocaleString()}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase block">Paid</span>
                      <span className="font-bold text-emerald-700">
                        {currency} {(parseFloat(inv.paidAmount) || 0).toLocaleString()}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-slate-400 uppercase block">Balance</span>
                      <span className="font-bold text-rose-700">
                        {currency} {(parseFloat(inv.balance) || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Pending Slip Info */}
                  {inv.hasPendingSlip && inv.pendingTransaction && (
                    <div className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Slip submitted for{' '}
                        <strong>
                          {currency} {(parseFloat(inv.pendingTransaction.amount) || 0).toLocaleString()}
                        </strong>{' '}
                        on {new Date(inv.pendingTransaction.paymentDate).toLocaleDateString()} — awaiting admin review.
                      </span>
                    </div>
                  )}

                  {/* Rejected Slip Reason Banner */}
                  {!inv.hasPendingSlip && inv.latestRejectedTransaction && !isPaid && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-0.5">
                      <p className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Previous payment slip was rejected
                      </p>
                      <p className="text-[11px] text-rose-700">
                        Reason: {inv.latestRejectedTransaction.remarks || 'Please upload a clearer bank slip.'}
                      </p>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {hasVerified && (
                      <button
                        type="button"
                        disabled={printingId === inv.id}
                        onClick={() => handlePrintReceipt(inv)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{printingId === inv.id ? 'Preparing...' : 'Download PDF Receipt'}</span>
                      </button>
                    )}
                    {!isPaid && !inv.hasPendingSlip && (
                      <button
                        type="button"
                        onClick={() => openUploadModal(inv)}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 active:scale-[0.98]"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#FFD978]" />
                        <span>
                          {inv.latestRejectedTransaction ? 'Re-upload Bank Slip' : 'Upload Bank Slip'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      {/* Upload Bank Slip Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">Submit Bank Slip / Receipt</h3>
                  <p className="text-[11px] text-slate-500">Upload proof of payment for admin verification</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSlip} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
                {formError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                    {formError}
                  </div>
                )}

                {payableInvoices.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Link to Existing Invoice (Optional)
                    </label>
                    <select
                      value={selectedInvoiceId}
                      onChange={(e) => handleInvoiceSelectChange(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    >
                      <option value="">Direct Monthly Payment (No Pre-Created Invoice)</option>
                      {payableInvoices.map((inv) => (
                        <option key={inv.id} value={String(inv.id)}>
                          {inv.title} (#{inv.invoiceNumber}) — Bal: {inv.currencySymbol || 'LKR'}{' '}
                          {(parseFloat(inv.balance) || 0).toLocaleString()}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {!selectedInvoiceId && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Billing Month *
                    </label>
                    <input
                      type="month"
                      required
                      value={slipForm.billingMonth}
                      onChange={(e) => setSlipForm({ ...slipForm, billingMonth: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Amount Paid (LKR / Rs.) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      placeholder="e.g. 2500"
                      value={slipForm.amount}
                      onChange={(e) => setSlipForm({ ...slipForm, amount: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Payment Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={slipForm.paymentDate}
                      onChange={(e) => setSlipForm({ ...slipForm, paymentDate: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Payment Method *
                    </label>
                    <select
                      value={slipForm.paymentMethodName}
                      onChange={(e) =>
                        setSlipForm({ ...slipForm, paymentMethodName: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Online">Online Transfer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Reference No (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. TXN-884920"
                      value={slipForm.referenceNo}
                      onChange={(e) => setSlipForm({ ...slipForm, referenceNo: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Paid via Commercial Bank mobile app"
                    value={slipForm.note}
                    onChange={(e) => setSlipForm({ ...slipForm, note: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Upload Bank Slip / Receipt (JPG, PNG, or PDF) *
                  </label>
                  <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-slate-500 bg-slate-50 cursor-pointer transition-colors text-center">
                    <Upload className="w-5 h-5 text-slate-500 mb-1" />
                    <span className="text-xs font-semibold text-slate-700">
                      {slipFile ? slipFile.name : 'Tap to choose slip image or PDF'}
                    </span>
                    <span className="text-[10px] text-slate-400 mt-0.5">Max 10 MB • JPG, PNG, WebP, PDF</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                    <span>Payment slips are stored temporarily and automatically deleted after 2 days.</span>
                  </p>

                  {slipPreviewUrl && (
                    <div className="mt-2 rounded-lg border border-slate-200 overflow-hidden bg-slate-50 p-2">
                      <img
                        src={slipPreviewUrl}
                        alt="Slip Preview"
                        className="max-h-40 mx-auto object-contain rounded"
                      />
                    </div>
                  )}
                  {slipFile && !slipPreviewUrl && (
                    <div className="mt-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-2 text-xs text-slate-700">
                      <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                      <span className="truncate font-medium">{slipFile.name}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="shrink-0 px-5 py-3.5 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5 active:scale-[0.98]"
                >
                  <Upload className="w-3.5 h-3.5 text-[#FFD978]" />
                  <span>{submitting ? 'Uploading...' : 'Submit for Approval'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
