import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { API_BASE, apiRequest, fetchProtectedAssetBlobUrl, revokeProtectedAssetBlobUrl } from '../../services/api';
import InstituteBrandingHeader from '../../components/common/InstituteBrandingHeader';
import { escapeHtml, resolveInstituteLogoDataUrl } from '../../utils/pdfBranding';
import {
  AnalyticsCard,
  ResponsiveBarChart,
  ResponsiveAreaChart,
  ResponsiveDonutChart,
  ChartSkeleton,
} from '../../components/charts';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from 'recharts';
import {
  Receipt,
  Plus,
  Search,
  Printer,
  Check,
  AlertCircle,
  X,
  FileText,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Calendar,
  CreditCard,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Download,
  Filter,
  RefreshCw,
  User,
  GraduationCap,
  Percent,
  Layers,
  ChevronDown,
  Eye,
  XCircle,
  FileSpreadsheet,
  Phone,
  Upload,
} from 'lucide-react';

const PERIOD_OPTIONS = [
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'last_3_months', label: 'Last 3 Months' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
  { value: 'all_time', label: 'All Time' },
];

const STATUS_FILTERS = [
  { id: 'ALL', label: 'All Invoices' },
  { id: 'PENDING_APPROVAL', label: 'Pending Approvals', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  { id: 'NOT_UPLOADED_UNPAID', label: 'Not Uploaded / Unpaid', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  { id: 'PAID', label: 'Paid', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { id: 'PARTIALLY_PAID', label: 'Partially Paid', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  { id: 'OVERDUE', label: 'Overdue', color: 'bg-rose-50 text-rose-700 border-rose-200' },
];

export default function InvoicesPage() {
  const { institute } = useAuth();

  // Primary State
  const [invoices, setInvoices] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]);

  // Filters & Period State
  const [period, setPeriod] = useState('this_month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('ALL');
  const [selectedClassFilter, setSelectedClassFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Loading & Error States
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [error, setError] = useState('');

  // Modals State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState(null);
  const [paymentModalInvoice, setPaymentModalInvoice] = useState(null);

  // Form States
  const [createForm, setCreateForm] = useState({
    studentId: '',
    title: '',
    totalAmount: '',
    dueDate: '',
    description: 'Term Academic & Tuition Fee',
  });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState('');

  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentMethodId: '',
    paymentMethodName: 'Cash',
    paymentDate: new Date().toISOString().split('T')[0],
    remarks: '',
  });
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  // Pending Approvals Queue & Unpaid Students Report State
  const [pendingSlips, setPendingSlips] = useState([]);
  const [pendingSlipsLoading, setPendingSlipsLoading] = useState(false);
  const [reviewSlip, setReviewSlip] = useState(null);
  const [reviewSlipBlobUrl, setReviewSlipBlobUrl] = useState(null);
  const [reviewSlipLoading, setReviewSlipLoading] = useState(false);
  const [reviewSlipExpired, setReviewSlipExpired] = useState(false);
  const [verifiedAmountInput, setVerifiedAmountInput] = useState('');
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [reviewActionLoading, setReviewActionLoading] = useState(false);
  const [actionToast, setActionToast] = useState('');

  const [unpaidReport, setUnpaidReport] = useState(null);
  const [unpaidLoading, setUnpaidLoading] = useState(false);
  const [unpaidMonth, setUnpaidMonth] = useState('');
  const [exportingUnpaidPdf, setExportingUnpaidPdf] = useState(false);
  const [unpaidPdfFilter, setUnpaidPdfFilter] = useState('all_unpaid');
  const [unpaidDefaultFee, setUnpaidDefaultFee] = useState('');
  const [downloadingUnpaidPdf, setDownloadingUnpaidPdf] = useState(false);
  const [unpaidPdfNotice, setUnpaidPdfNotice] = useState(null); // { type: 'error' | 'info' | 'success', message: string }

  // Pre-fill default monthly fee when a class with a configured fee is selected
  useEffect(() => {
    if (!selectedClassFilter) return;
    const matchedClass = classes.find((c) => String(c.id) === String(selectedClassFilter));
    const classFee = matchedClass?.monthlyFee ?? matchedClass?.defaultFee ?? matchedClass?.feeAmount;
    if (classFee && Number(classFee) > 0) {
      setUnpaidDefaultFee(String(classFee));
    }
  }, [selectedClassFilter, classes]);

  // 1-Click Backend Streaming Unpaid & Missing Slip PDF Export (1,000+ rows safe)
  const handleDownloadUnpaidPdf = async () => {
    try {
      setDownloadingUnpaidPdf(true);
      setUnpaidPdfNotice(null);
      const effectivePeriod = unpaidMonth || period || 'this_month';
      const params = new URLSearchParams();
      params.set('period', effectivePeriod);
      params.set('filter', unpaidPdfFilter);
      if (effectivePeriod === 'custom') {
        if (customStartDate) params.set('startDate', customStartDate);
        if (customEndDate) params.set('endDate', customEndDate);
      }
      if (selectedClassFilter) {
        params.set('classId', selectedClassFilter);
      }
      const trimmedFee = String(unpaidDefaultFee || '').trim();
      if (trimmedFee && Number(trimmedFee) > 0) {
        params.set('defaultFee', trimmedFee);
      }

      const token = localStorage.getItem('edunexa_token');
      const response = await fetch(`${API_BASE}/invoices/export-unpaid-pdf?${params.toString()}`, {
        method: 'GET',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || contentType.includes('application/json')) {
        let message = 'Failed to generate Unpaid Students PDF.';
        try {
          const errJson = await response.json();
          if (errJson?.message) message = errJson.message;
        } catch {
          // ignore
        }
        // Keep PDF export notices separate from dashboard analytics errors
        setUnpaidPdfNotice({
          type: response.status === 404 ? 'info' : 'error',
          message,
        });
        return;
      }

      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', `Unpaid_Students_${effectivePeriod}.pdf`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

      setActionToast(`Downloaded Unpaid_Students_${effectivePeriod}.pdf`);
      setTimeout(() => setActionToast(''), 4000);
    } catch (err) {
      setUnpaidPdfNotice({
        type: 'error',
        message: err?.message || 'Failed to download Unpaid Students PDF.',
      });
    } finally {
      setDownloadingUnpaidPdf(false);
    }
  };

  // Fetch Analytics
  const fetchAnalytics = async () => {
    try {
      setAnalyticsLoading(true);
      setError('');
      let queryUrl = `/fees/analytics?period=${period}`;
      if (period === 'custom') {
        if (customStartDate) queryUrl += `&startDate=${customStartDate}`;
        if (customEndDate) queryUrl += `&endDate=${customEndDate}`;
      }
      if (selectedClassFilter) {
        queryUrl += `&classId=${selectedClassFilter}`;
      }

      const res = await apiRequest(queryUrl);
      if (res.success) {
        setAnalytics(res.data);
      }
    } catch (err) {
      console.error(err);
      setError(err.message || 'Unable to load invoice analytics.');
    } finally {
      setAnalyticsLoading(false);
    }
  };

  // Fetch Invoices & Base Metadata
  const fetchInvoicesAndMetadata = async () => {
    try {
      setLoading(true);
      let invUrl = `/fees/invoices?period=${period}`;
      if (period === 'custom') {
        if (customStartDate) invUrl += `&startDate=${customStartDate}`;
        if (customEndDate) invUrl += `&endDate=${customEndDate}`;
      }
      if (selectedClassFilter) invUrl += `&classId=${selectedClassFilter}`;
      if (searchQuery) invUrl += `&search=${encodeURIComponent(searchQuery)}`;
      if (selectedStatusFilter !== 'ALL') invUrl += `&status=${selectedStatusFilter}`;

      const [invRes, stuRes, clsRes, pmRes] = await Promise.all([
        apiRequest(invUrl),
        apiRequest('/students'),
        apiRequest('/academic/classes').catch(() => ({ success: false, data: [] })),
        apiRequest('/fees/payment-methods').catch(() => ({ success: false, data: [] })),
      ]);

      if (invRes.success) setInvoices(invRes.data);
      if (stuRes.success) setStudents(stuRes.data);
      if (clsRes.success) setClasses(clsRes.data || []);
      if (pmRes.success) setPaymentMethods(pmRes.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch Pending Payment Slips Queue
  const fetchPendingSlips = useCallback(async () => {
    try {
      setPendingSlipsLoading(true);
      let url = '/fees/transactions/pending';
      if (selectedClassFilter) url += `?classId=${selectedClassFilter}`;
      const res = await apiRequest(url);
      if (res.success) setPendingSlips(res.data || []);
    } catch (err) {
      console.error('Failed to load pending slips:', err);
    } finally {
      setPendingSlipsLoading(false);
    }
  }, [selectedClassFilter]);

  // Fetch Not Uploaded / Unpaid Students Report
  const fetchUnpaidStudents = useCallback(async () => {
    try {
      setUnpaidLoading(true);
      let url = `/fees/unpaid-students?period=${period}`;
      if (unpaidMonth) url += `&month=${unpaidMonth}`;
      if (period === 'custom') {
        if (customStartDate) url += `&startDate=${customStartDate}`;
        if (customEndDate) url += `&endDate=${customEndDate}`;
      }
      if (selectedClassFilter) url += `&classId=${selectedClassFilter}`;
      if (searchQuery) url += `&search=${encodeURIComponent(searchQuery)}`;
      const res = await apiRequest(url);
      if (res.success) setUnpaidReport(res.data);
    } catch (err) {
      console.error('Failed to load unpaid students report:', err);
    } finally {
      setUnpaidLoading(false);
    }
  }, [period, unpaidMonth, customStartDate, customEndDate, selectedClassFilter, searchQuery]);

  // Initial Load and on Period/Filter change
  useEffect(() => {
    fetchAnalytics();
    fetchInvoicesAndMetadata();
    fetchPendingSlips();
  }, [period, customStartDate, customEndDate, selectedClassFilter, selectedStatusFilter, fetchPendingSlips]);

  useEffect(() => {
    if (selectedStatusFilter === 'NOT_UPLOADED_UNPAID') {
      fetchUnpaidStudents();
    }
  }, [selectedStatusFilter, fetchUnpaidStudents]);

  // Debounced search trigger for invoices list
  useEffect(() => {
    const handler = setTimeout(() => {
      fetchInvoicesAndMetadata();
      if (selectedStatusFilter === 'NOT_UPLOADED_UNPAID') {
        fetchUnpaidStudents();
      }
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Cleanup slip preview blob URL on unmount/change
  useEffect(() => {
    return () => {
      if (reviewSlipBlobUrl) revokeProtectedAssetBlobUrl(reviewSlipBlobUrl);
    };
  }, [reviewSlipBlobUrl]);

  // Refresh All Data
  const handleRefresh = () => {
    fetchAnalytics();
    fetchInvoicesAndMetadata();
    fetchPendingSlips();
    if (selectedStatusFilter === 'NOT_UPLOADED_UNPAID') {
      fetchUnpaidStudents();
    }
  };

  // Open Slip Review Modal & fetch protected slip image/PDF
  const openSlipReview = async (tx, startReject = false) => {
    if (reviewSlipBlobUrl) {
      revokeProtectedAssetBlobUrl(reviewSlipBlobUrl);
      setReviewSlipBlobUrl(null);
    }
    setReviewSlip(tx);
    setVerifiedAmountInput(String(tx.amount ?? ''));
    setRejectReasonInput('');
    setShowRejectBox(startReject);
    setReviewSlipExpired(Boolean(tx.isReceiptExpired || tx.receiptFile === '__EXPIRED__'));

    if (tx.receiptFile && !tx.isReceiptExpired && tx.receiptFile !== '__EXPIRED__') {
      try {
        setReviewSlipLoading(true);
        const blobUrl = await fetchProtectedAssetBlobUrl(`/fees/transactions/${tx.id}/receipt`);
        setReviewSlipBlobUrl(blobUrl);
      } catch (err) {
        console.error('Failed to preview slip:', err);
        setReviewSlipExpired(true);
      } finally {
        setReviewSlipLoading(false);
      }
    }
  };

  // Approve Pending Payment Slip (1-click or with adjusted amount)
  const handleApproveSlip = async (tx, customAmount = null) => {
    const amtToVerify = customAmount !== null ? parseFloat(customAmount) : parseFloat(tx.amount);
    if (isNaN(amtToVerify) || amtToVerify <= 0) {
      alert('Please enter a valid verified amount greater than 0.');
      return;
    }
    try {
      setReviewActionLoading(true);
      const res = await apiRequest(`/fees/transactions/${tx.id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verifiedAmount: amtToVerify }),
      });
      if (res.success) {
        setReviewSlip(null);
        setActionToast(`Approved slip for ${tx.student?.name || 'student'} (${formatMoney(amtToVerify)}). Invoice & KPIs updated.`);
        setTimeout(() => setActionToast(''), 5000);
        if (res.data?.invoice) {
          setPreviewInvoice(res.data.invoice);
        }
        handleRefresh();
      }
    } catch (err) {
      alert(err.message || 'Failed to approve payment slip.');
    } finally {
      setReviewActionLoading(false);
    }
  };

  // Reject Pending Payment Slip with Reason
  const handleRejectSlip = async (tx, reason) => {
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      alert('Please enter a short rejection reason (e.g. Blurry slip) so the student can re-upload.');
      return;
    }
    try {
      setReviewActionLoading(true);
      const res = await apiRequest(`/fees/transactions/${tx.id}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ remarks: cleanReason }),
      });
      if (res.success) {
        setReviewSlip(null);
        setShowRejectBox(false);
        setActionToast(`Rejected slip for ${tx.student?.name || 'student'}. Reason sent to student.`);
        setTimeout(() => setActionToast(''), 5000);
        handleRefresh();
      }
    } catch (err) {
      alert(err.message || 'Failed to reject payment slip.');
    } finally {
      setReviewActionLoading(false);
    }
  };

  // Export Unpaid / Not Uploaded Students CSV
  const handleExportUnpaidCsv = () => {
    const rows = unpaidReport?.rows || [];
    if (rows.length === 0) return;
    const headers = [
      'Student Name',
      'Roll / Admission No',
      'Class / Batch',
      'Phone',
      'Parent Phone',
      'Invoice',
      'Amount Due',
      'Due Date',
      'Status',
    ];
    const esc = (v) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.studentName,
          r.rollNo,
          r.className,
          r.phone || '—',
          r.parentPhone || '—',
          r.invoiceNumber !== '—' ? `${r.invoiceTitle} (${r.invoiceNumber})` : r.invoiceTitle,
          r.amountDue || 0,
          r.dueDate ? new Date(r.dueDate).toLocaleDateString() : '—',
          r.statusLabel,
        ]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unpaid_not_uploaded_students_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Export Unpaid / Not Uploaded Students Branded PDF
  const handleExportUnpaidPdf = async () => {
    const rows = unpaidReport?.rows || [];
    const printWin = window.open('', '_blank', 'width=980,height=760');
    if (!printWin) {
      alert('Please allow pop-ups to export/print the PDF report.');
      return;
    }
    printWin.document.write(
      '<!doctype html><html><body style="font-family:system-ui,sans-serif;padding:32px;color:#475569;">Preparing Pending Fee / Slip Not Uploaded Report...</body></html>'
    );
    setExportingUnpaidPdf(true);
    try {
      const effectiveInst = unpaidReport?.institute || institute || {};
      const instituteName = effectiveInst?.name?.trim() || 'Institute';
      const logoDataUrl = await resolveInstituteLogoDataUrl(effectiveInst);
      const curr = unpaidReport?.currencySymbol || currency || 'LKR';

      const logoMarkup = logoDataUrl
        ? `<div class="header-logo-wrap"><img src="${logoDataUrl}" alt="${escapeHtml(instituteName)} Logo" class="header-logo" /></div>`
        : '';

      const tableRowsHtml = rows
        .map(
          (r, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><strong>${escapeHtml(r.studentName)}</strong></td>
            <td style="font-family:monospace;">${escapeHtml(r.rollNo)}</td>
            <td>${escapeHtml(r.className)}</td>
            <td>${escapeHtml(r.phone || r.parentPhone || '—')}${
            r.phone && r.parentPhone ? `<br/><span style="color:#64748b;font-size:10px;">Parent: ${escapeHtml(r.parentPhone)}</span>` : ''
          }</td>
            <td style="text-align:right;font-weight:700;">${escapeHtml(curr)} ${(parseFloat(r.amountDue) || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
            <td>${r.dueDate ? escapeHtml(new Date(r.dueDate).toLocaleDateString()) : '—'}</td>
            <td style="text-align:center;">
              <span style="padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;${
                r.statusLabel === 'Overdue'
                  ? 'background:#fee2e2;color:#b91c1c;'
                  : r.statusLabel === 'Partial'
                  ? 'background:#dbeafe;color:#1d4ed8;'
                  : 'background:#fef3c7;color:#92400e;'
              }">${escapeHtml(r.statusLabel)}</span>
            </td>
          </tr>`
        )
        .join('');

      printWin.document.open();
      printWin.document.write(`
        <!doctype html>
        <html>
          <head>
            <title>Pending Fee / Slip Not Uploaded Report - ${escapeHtml(instituteName)}</title>
            <style>
              * { box-sizing: border-box; }
              body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 28px; margin: 0; }
              .report-header { display: flex; align-items: center; gap: 16px; padding-bottom: 16px; margin-bottom: 18px; border-bottom: 2px solid #0f172a; }
              .header-logo-wrap { flex-shrink: 0; width: 64px; height: 64px; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; display: flex; align-items: center; justify-content: center; padding: 4px; overflow: hidden; }
              .header-logo { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
              .header-info { flex: 1; min-width: 0; }
              .institute-name { font-size: 21px; font-weight: 800; color: #0f172a; margin: 0 0 2px; }
              .report-title { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #b91c1c; margin: 0 0 8px; }
              .meta-grid { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 12px; color: #475569; }
              .meta-item strong { color: #0f172a; }
              .kpi-row { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 18px; }
              .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; background: #f8fafc; }
              .kpi span { display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; }
              .kpi strong { display: block; font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px; }
              table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
              th, td { border: 1px solid #e2e8f0; padding: 7px 9px; text-align: left; }
              th { background: #f8fafc; font-weight: 700; text-transform: uppercase; font-size: 10px; color: #475569; }
              @media print { body { padding: 12px; } }
            </style>
          </head>
          <body>
            <div class="report-header">
              ${logoMarkup}
              <div class="header-info">
                <h1 class="institute-name">${escapeHtml(instituteName)}</h1>
                <div class="report-title">Pending Fee / Slip Not Uploaded Report</div>
                <div class="meta-grid">
                  <span class="meta-item">Class / Batch: <strong>${escapeHtml(unpaidReport?.className || 'All Classes')}</strong></span>
                  <span class="meta-item">Billing Period: <strong>${escapeHtml(unpaidReport?.periodLabel || period)}</strong></span>
                  <span class="meta-item">Generated: <strong>${escapeHtml(new Date().toLocaleString())}</strong></span>
                </div>
              </div>
            </div>
            <div class="kpi-row">
              <div class="kpi"><span>Total Pending Students</span><strong>${unpaidReport?.totalPendingStudents ?? rows.length}</strong></div>
              <div class="kpi"><span>Total Outstanding Amount</span><strong>${escapeHtml(curr)} ${(parseFloat(unpaidReport?.totalOutstandingAmount) || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></div>
            </div>
            <table>
              <thead>
                <tr>
                  <th style="text-align:center;">#</th>
                  <th>Student Name</th>
                  <th>Roll / Adm No</th>
                  <th>Class / Batch</th>
                  <th>Phone / Parent Phone</th>
                  <th style="text-align:right;">Amount Due</th>
                  <th>Due Date</th>
                  <th style="text-align:center;">Status</th>
                </tr>
              </thead>
              <tbody>${tableRowsHtml}</tbody>
            </table>
            <script>window.onload = function() { setTimeout(function() { window.print(); }, 150); };</script>
          </body>
        </html>
      `);
      printWin.document.close();
    } catch (err) {
      if (!printWin.closed) printWin.close();
      alert(err.message || 'Failed to generate Unpaid List PDF.');
    } finally {
      setExportingUnpaidPdf(false);
    }
  };

  // Handle Create Fee Invoice
  const handleCreate = async (e) => {
    e.preventDefault();
    if (!createForm.studentId || !createForm.title || !createForm.totalAmount) {
      setCreateError('Please fill all required fields.');
      return;
    }

    try {
      setCreateLoading(true);
      setCreateError('');
      const res = await apiRequest('/fees/invoices', {
        method: 'POST',
        body: JSON.stringify({
          studentId: createForm.studentId,
          title: createForm.title,
          totalAmount: createForm.totalAmount,
          dueDate: createForm.dueDate,
          items: [
            { description: createForm.description || 'Academic Fee', amount: createForm.totalAmount },
          ],
        }),
      });

      if (res.success) {
        setIsCreateModalOpen(false);
        setCreateForm({
          studentId: '',
          title: '',
          totalAmount: '',
          dueDate: '',
          description: 'Term Academic & Tuition Fee',
        });
        handleRefresh();
      }
    } catch (err) {
      setCreateError(err.message || 'Failed to create invoice.');
    } finally {
      setCreateLoading(false);
    }
  };

  // Handle Record Payment on Invoice
  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!paymentModalInvoice) return;
    const amountNum = parseFloat(paymentForm.amount);
    if (!amountNum || amountNum <= 0) {
      setPaymentError('Please enter a valid payment amount.');
      return;
    }

    try {
      setPaymentLoading(true);
      setPaymentError('');
      const res = await apiRequest(`/fees/invoices/${paymentModalInvoice.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amountNum,
          paymentMethodId: paymentForm.paymentMethodId || undefined,
          paymentMethodName: paymentForm.paymentMethodName || 'Cash',
          paymentDate: paymentForm.paymentDate,
          remarks: paymentForm.remarks,
        }),
      });

      if (res.success) {
        setPaymentModalInvoice(null);
        setPaymentForm({
          amount: '',
          paymentMethodId: '',
          paymentMethodName: 'Cash',
          paymentDate: new Date().toISOString().split('T')[0],
          remarks: '',
        });
        handleRefresh();
      }
    } catch (err) {
      setPaymentError(err.message || 'Failed to record payment.');
    } finally {
      setPaymentLoading(false);
    }
  };

  // Export Financial Summary to CSV
  const handleExportCSV = () => {
    if (!analytics || !invoices) return;
    const summary = analytics.summary || {};
    const rawCurrency = summary.currencySymbol;
    const currency = !rawCurrency || rawCurrency === '$' ? 'LKR' : rawCurrency;

    let csvContent = 'data:text/csv;charset=utf-8,';
    csvContent += 'EDUNEXA FINANCIAL INVOICE & COLLECTION SUMMARY REPORT\r\n';
    csvContent += `Institute,${institute?.name || 'My Institute'}\r\n`;
    csvContent += `Period,${period.toUpperCase()}\r\n`;
    csvContent += `Generated At,${new Date().toLocaleString()}\r\n\r\n`;

    csvContent += 'KEY PERFORMANCE INDICATORS\r\n';
    csvContent += `Total Invoiced,${currency} ${summary.totalInvoiced || 0}\r\n`;
    csvContent += `Total Collected,${currency} ${summary.totalCollected || 0}\r\n`;
    csvContent += `Outstanding Amount,${currency} ${summary.outstanding || 0}\r\n`;
    csvContent += `Overdue Amount,${currency} ${summary.overdue || 0}\r\n`;
    csvContent += `Collection Rate,${summary.collectionRate || 0}%\r\n`;
    csvContent += `Total Invoices Count,${summary.totalInvoices || 0}\r\n`;
    csvContent += `Paid Invoices Count,${summary.paidCount || 0}\r\n`;
    csvContent += `Partially Paid Count,${summary.partialCount || 0}\r\n`;
    csvContent += `Unpaid Count,${summary.unpaidCount || 0}\r\n`;
    csvContent += `Overdue Count,${summary.overdueCount || 0}\r\n\r\n`;

    csvContent += 'INVOICES LIST\r\n';
    csvContent += 'Invoice Number,Title,Student Name,Admission No,Class,Total Amount,Paid Amount,Balance,Due Date,Status\r\n';

    invoices.forEach((inv) => {
      const invNum = `"${inv.invoiceNumber || ''}"`;
      const title = `"${inv.title || ''}"`;
      const sName = `"${inv.student?.name || ''}"`;
      const adm = `"${inv.student?.admissionNumber || inv.student?.rollNo || ''}"`;
      const cls = `"${inv.class?.name || ''}"`;
      const total = inv.totalAmount || 0;
      const paid = inv.paidAmount || 0;
      const bal = inv.balance || 0;
      const due = inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : '';
      const st = `"${inv.computedStatus || inv.status}"`;

      csvContent += `${invNum},${title},${sName},${adm},${cls},${total},${paid},${bal},${due},${st}\r\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Invoice_Financial_Report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const summary = analytics?.summary || {};
  const comparison = analytics?.comparison || {};
  const rawCurrency = summary.currencySymbol;
  const currency = !rawCurrency || rawCurrency === '$' ? 'LKR' : rawCurrency;

  // Format currency value helper
  const formatMoney = (val) => {
    const num = parseFloat(val) || 0;
    return `${currency} ${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Prepare dual-series monthly trend data for recharts
  const trendChartData = useMemo(() => {
    if (!analytics?.monthlyTrend) return [];
    return analytics.monthlyTrend.map((m) => ({
      name: m.month,
      Invoiced: m.invoiced,
      Collected: m.collected,
      Outstanding: m.outstanding,
    }));
  }, [analytics]);

  // Donut chart status breakdown data
  const donutChartData = useMemo(() => {
    if (!analytics?.statusBreakdown) return [];
    return analytics.statusBreakdown
      .filter((s) => s.count > 0 || s.amount > 0)
      .map((s) => ({
        name: s.label,
        value: s.amount,
        count: s.count,
        fill: s.color,
        unit: currency,
      }));
  }, [analytics, currency]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Main Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider bg-[#FFD978]/30 text-slate-900 border border-[#FFD978]/60 rounded-full">
              Real-Time MySQL Finance
            </span>
            <span className="text-xs text-slate-400 font-mono">Tenant Scoped</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Invoices & Collections Dashboard
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Monitor institutional fee collections, paid vs outstanding balances, and debtor analytics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* 1-Click Unpaid & Missing Slip PDF Export with Filter + Optional Monthly Fee Fallback */}
          <div className="inline-flex items-center rounded-2xl bg-white border border-rose-200 shadow-xs overflow-hidden max-w-full">
            <select
              value={unpaidPdfFilter}
              onChange={(e) => setUnpaidPdfFilter(e.target.value)}
              aria-label="Unpaid PDF filter"
              className="pl-3 pr-2 py-2.5 text-xs font-semibold text-slate-700 bg-rose-50/60 border-r border-rose-200 focus:outline-none cursor-pointer whitespace-nowrap"
            >
              <option value="all_unpaid">All Unpaid</option>
              <option value="missing_slip">Slip Missing Only</option>
              <option value="overdue">Overdue Only</option>
              <option value="pending_approval">Pending Approval</option>
            </select>
            <div className="flex items-center bg-white border-r border-rose-200 px-2.5 py-1.5 whitespace-nowrap">
              <span className="text-[10px] font-bold text-slate-400 mr-1.5 uppercase">Fee (LKR)</span>
              <input
                type="number"
                min="0"
                step="50"
                value={unpaidDefaultFee}
                onChange={(e) => setUnpaidDefaultFee(e.target.value)}
                placeholder="e.g. 2500"
                aria-label="Default monthly fee in LKR"
                className="w-20 text-xs font-semibold text-slate-900 placeholder:text-slate-300 focus:outline-none bg-transparent"
              />
            </div>
            <button
              type="button"
              onClick={handleDownloadUnpaidPdf}
              disabled={downloadingUnpaidPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-xs transition-all active:scale-95 cursor-pointer whitespace-nowrap"
              title="Download Auto-Paginated Unpaid & Missing Slip Students PDF"
            >
              {downloadingUnpaidPdf ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating PDF...</span>
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  <span>Export Unpaid PDF</span>
                </>
              )}
            </button>
          </div>

          <button
            onClick={handleExportCSV}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs border border-slate-200 shadow-xs transition-all active:scale-95"
            title="Download CSV Summary"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export Summary</span>
          </button>

          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-md transition-all active:scale-95"
          >
            <Plus className="w-4 h-4 text-[#FFD978]" />
            <span>Create Fee Invoice</span>
          </button>
        </div>
      </div>

      {/* Period Filter & Comparison Toolbar */}
      <div className="glass-card p-4 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-100/80 px-3 py-1.5 rounded-2xl border border-slate-200/60">
            <Calendar className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-bold text-slate-600">Period:</span>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="bg-transparent text-xs font-black text-slate-900 focus:outline-none cursor-pointer"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {period === 'custom' && (
            <div className="flex items-center gap-2 animate-in fade-in duration-200">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#FFD978]"
              />
              <span className="text-xs text-slate-400 font-bold">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#FFD978]"
              />
            </div>
          )}

          {classes.length > 0 && (
            <div className="flex items-center gap-2 bg-slate-100/80 px-3 py-1.5 rounded-2xl border border-slate-200/60">
              <Layers className="w-4 h-4 text-slate-500" />
              <span className="text-xs font-bold text-slate-600">Class:</span>
              <select
                value={selectedClassFilter}
                onChange={(e) => setSelectedClassFilter(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer max-w-[140px]"
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={handleRefresh}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            title="Refresh Analytics"
          >
            <RefreshCw className={`w-4 h-4 ${analyticsLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Month-over-Month Comparison Badges */}
        {comparison && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-400 font-medium">Invoiced vs Last Month:</span>
              <span className={`font-black flex items-center gap-0.5 ${
                comparison.invoicedChange >= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}>
                {comparison.invoicedChange >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5 inline" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5 inline" />
                )}
                {comparison.invoicedChange > 0 ? `+${comparison.invoicedChange}%` : `${comparison.invoicedChange}%`}
              </span>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-slate-400 font-medium">Collected vs Last Month:</span>
              <span className={`font-black flex items-center gap-0.5 ${
                comparison.collectedChange >= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}>
                {comparison.collectedChange >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5 inline" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5 inline" />
                )}
                {comparison.collectedChange > 0 ? `+${comparison.collectedChange}%` : `${comparison.collectedChange}%`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Inline PDF Export Notice (kept strictly separate from Dashboard Analytics errors) */}
      {unpaidPdfNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            unpaidPdfNotice.type === 'info'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">{unpaidPdfNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setUnpaidPdfNotice(null)}
            className="p-1 rounded-lg hover:bg-black/5 shrink-0 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Error state if analytics failed */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Unable to load invoice analytics: {error}</span>
          </div>
          <button
            onClick={fetchAnalytics}
            className="px-3 py-1 bg-rose-100 hover:bg-rose-200 text-rose-900 rounded-lg text-xs font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {/* 10 AUTHORITATIVE KPI CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
        {/* 1. Total Invoiced */}
        <div className="rounded-xl border border-indigo-200/90 hover:border-indigo-300 hover:shadow-md transition-all bg-gradient-to-br from-indigo-100/80 via-indigo-50/60 to-white p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Total Invoiced</p>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                {analyticsLoading ? '...' : formatMoney(summary.totalInvoiced)}
              </h3>
            </div>
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 ring-1 ring-indigo-200/70 flex items-center justify-center font-bold">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <p className="text-[11px] text-slate-600 mt-2 font-medium">Billed in selected period</p>
        </div>

        {/* 2. Total Collected */}
        <div className="rounded-xl border border-emerald-200/90 hover:border-emerald-300 hover:shadow-md transition-all bg-gradient-to-br from-emerald-100/80 via-emerald-50/60 to-white p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Total Collected</p>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                {analyticsLoading ? '...' : formatMoney(summary.totalCollected)}
              </h3>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200/70 flex items-center justify-center font-bold">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-[11px] text-slate-600 mt-2 font-medium">Verified payments in period</p>
        </div>

        {/* 3. Outstanding / Unpaid */}
        <div className="rounded-xl border border-amber-200/90 hover:border-amber-300 hover:shadow-md transition-all bg-gradient-to-br from-amber-100/80 via-amber-50/60 to-white p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Outstanding</p>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                {analyticsLoading ? '...' : formatMoney(summary.outstanding)}
              </h3>
            </div>
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 ring-1 ring-amber-200/70 flex items-center justify-center font-bold">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-[11px] text-slate-600 mt-2 font-medium">Remaining period balance</p>
        </div>

        {/* 4. Overdue Amount */}
        <div className="rounded-xl border border-rose-200/90 hover:border-rose-300 hover:shadow-md transition-all bg-gradient-to-br from-rose-100/80 via-rose-50/60 to-white p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Overdue Amount</p>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                {analyticsLoading ? '...' : formatMoney(summary.overdue)}
              </h3>
            </div>
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 ring-1 ring-rose-200/70 flex items-center justify-center font-bold">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-[11px] text-slate-600 mt-2 font-medium">Past invoice due date</p>
        </div>

        {/* 5. Collection Rate */}
        <div className="glass-card p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden bg-slate-900 text-white col-span-2 sm:col-span-2 lg:col-span-1">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Collection Rate</p>
              <h3 className="text-2xl sm:text-3xl font-black text-[#FFD978] mt-1">
                {analyticsLoading ? '...' : `${summary.collectionRate || 0}%`}
              </h3>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#FFD978]/20 text-[#FFD978] flex items-center justify-center font-bold">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-1.5 mt-3 overflow-hidden">
            <div
              className="bg-[#FFD978] h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(summary.collectionRate || 0, 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Invoice Counts Secondary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        <div className="glass-card p-3.5 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400">Total Invoices</span>
            <p className="text-lg font-black text-slate-900">{summary.totalInvoices || 0}</p>
          </div>
          <span className="text-xs font-bold text-slate-500 font-mono">100%</span>
        </div>

        <div className="glass-card p-3.5 rounded-2xl flex items-center justify-between border-emerald-100">
          <div>
            <span className="text-[10px] font-bold uppercase text-emerald-700">Paid Invoices</span>
            <p className="text-lg font-black text-emerald-900">{summary.paidCount || 0}</p>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
            {summary.totalInvoices > 0 ? Math.round((summary.paidCount / summary.totalInvoices) * 100) : 0}%
          </span>
        </div>

        <div className="glass-card p-3.5 rounded-2xl flex items-center justify-between border-blue-100">
          <div>
            <span className="text-[10px] font-bold uppercase text-blue-700">Partially Paid</span>
            <p className="text-lg font-black text-blue-900">{summary.partialCount || 0}</p>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
            {summary.totalInvoices > 0 ? Math.round((summary.partialCount / summary.totalInvoices) * 100) : 0}%
          </span>
        </div>

        <div className="glass-card p-3.5 rounded-2xl flex items-center justify-between border-amber-100">
          <div>
            <span className="text-[10px] font-bold uppercase text-amber-700">Unpaid / Pending</span>
            <p className="text-lg font-black text-amber-900">{summary.unpaidCount || 0}</p>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
            {summary.totalInvoices > 0 ? Math.round((summary.unpaidCount / summary.totalInvoices) * 100) : 0}%
          </span>
        </div>

        <div className="glass-card p-3.5 rounded-2xl flex items-center justify-between border-rose-100 col-span-2 sm:col-span-1">
          <div>
            <span className="text-[10px] font-bold uppercase text-rose-700">Overdue Invoices</span>
            <p className="text-lg font-black text-rose-900">{summary.overdueCount || 0}</p>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
            {summary.totalInvoices > 0 ? Math.round((summary.overdueCount / summary.totalInvoices) * 100) : 0}%
          </span>
        </div>
      </div>

      {/* Visual Charts & Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Dual Series Chart: Invoiced vs Collected */}
        <div className="lg:col-span-2 glass-card p-5 sm:p-6 rounded-xl flex flex-col justify-between">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Monthly Invoiced vs Collected</h3>
              <p className="text-xs text-slate-400 mt-0.5">Authoritative 6-month historical billing & collection trend</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-bold">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-slate-900 inline-block" />
                <span className="text-slate-600">Invoiced</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-[#FFD978] inline-block" />
                <span className="text-slate-600">Collected</span>
              </div>
            </div>
          </div>

          <div className="pt-4 h-[280px]">
            {analyticsLoading ? (
              <ChartSkeleton height={260} />
            ) : trendChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                No monthly billing records available.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11, fontWeight: 500 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val) => [`${currency} ${Number(val).toLocaleString()}`, '']}
                    contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', color: '#fff', border: 'none', fontSize: '12px' }}
                  />
                  <Bar dataKey="Invoiced" fill="#0f172a" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="Collected" fill="#FFD978" radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Invoice Status Distribution Donut & Details */}
        <div className="glass-card p-5 sm:p-6 rounded-xl flex flex-col justify-between">
          <div className="pb-3 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">Invoice Status Breakdown</h3>
            <p className="text-xs text-slate-400 mt-0.5">Distribution of current invoice amounts</p>
          </div>

          <div className="py-2 h-[200px]">
            {analyticsLoading ? (
              <ChartSkeleton height={190} />
            ) : donutChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                No active invoice records.
              </div>
            ) : (
              <ResponsiveDonutChart data={donutChartData} height={190} innerRadius={45} outerRadius={70} showLegend={false} />
            )}
          </div>

          {/* Status Breakdown Mini Rows */}
          <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
            {analytics?.statusBreakdown?.map((item) => (
              <div key={item.status} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="font-semibold text-slate-700">{item.label}</span>
                  <span className="text-[10px] font-mono text-slate-400">({item.count})</span>
                </div>
                <span className="font-black text-slate-900">{formatMoney(item.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Monthly Collection Summary Table */}
      <div className="glass-card rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Monthly Collection Overview</h3>
            <p className="text-xs text-slate-400 mt-0.5">Authoritative chronological breakdown of invoicing and collection performance</p>
          </div>
          <span className="text-xs font-mono font-bold text-slate-400">6-Month Window</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 px-6">Month</th>
                <th className="py-3.5 px-6 text-right">Invoiced</th>
                <th className="py-3.5 px-6 text-right">Collected</th>
                <th className="py-3.5 px-6 text-right">Outstanding</th>
                <th className="py-3.5 px-6 text-right">Collection Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics?.monthlyTrend?.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3.5 px-6 font-bold text-slate-900">{row.month}</td>
                  <td className="py-3.5 px-6 text-right font-medium text-slate-700">{formatMoney(row.invoiced)}</td>
                  <td className="py-3.5 px-6 text-right font-bold text-emerald-700">{formatMoney(row.collected)}</td>
                  <td className="py-3.5 px-6 text-right font-medium text-amber-700">{formatMoney(row.outstanding)}</td>
                  <td className="py-3.5 px-6 text-right">
                    <span className={`inline-flex items-center font-bold px-2.5 py-0.5 rounded-full text-xs ${
                      row.collectionRate >= 80
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : row.collectionRate >= 50
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}>
                      {row.collectionRate}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Two-Column Layout: Recent Collections & Top Outstanding Students */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Collections Table */}
        <div className="glass-card rounded-xl overflow-hidden flex flex-col justify-between">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Recent Collections</h3>
              <p className="text-xs text-slate-400 mt-0.5">Real verified transaction records</p>
            </div>
            <CreditCard className="w-4 h-4 text-slate-400" />
          </div>

          <div className="overflow-x-auto flex-1">
            {!analytics?.recentPayments || analytics.recentPayments.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No recent payment transactions recorded.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4">Receipt / Date</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.recentPayments.slice(0, 7).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-slate-900">{p.transactionNumber}</span>
                        <p className="text-[10px] text-slate-400">{new Date(p.paymentDate).toLocaleDateString()}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-800">{p.studentName}</span>
                        <p className="text-[10px] text-slate-400">Ref: {p.invoiceNumber}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md font-medium text-[10px]">
                          {p.paymentMethod}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-black text-emerald-700">
                        {formatMoney(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Top Outstanding Students / Debtors */}
        <div className="glass-card rounded-xl overflow-hidden flex flex-col justify-between">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Highest Outstanding Balances</h3>
              <p className="text-xs text-slate-400 mt-0.5">Students with highest pending fee balances</p>
            </div>
            <User className="w-4 h-4 text-slate-400" />
          </div>

          <div className="overflow-x-auto flex-1">
            {!analytics?.topOutstandingStudents || analytics.topOutstandingStudents.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No students with outstanding balances.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Class</th>
                    <th className="py-3 px-4">Invoices</th>
                    <th className="py-3 px-4 text-right">Total Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.topOutstandingStudents.slice(0, 7).map((s) => (
                    <tr key={s.studentId} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{s.studentName}</p>
                        <p className="text-[10px] font-mono text-slate-400">{s.admissionNumber}</p>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-600">
                        {s.className}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 bg-amber-50 text-amber-800 rounded-md font-bold text-[10px]">
                          {s.invoiceCount} unpaid
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-black text-rose-700">
                        {formatMoney(s.totalOutstanding)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* FILTER & SEARCH TOOLBAR FOR INVOICES LIST */}
      <div className="space-y-4 pt-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-black text-slate-900 tracking-tight">Institutional Invoices</h3>
            <p className="text-xs text-slate-500">Filter, search, record payments, and print official invoice documents</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search student, adm no, invoice..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-2xl text-xs focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 w-64 shadow-xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Action Toast */}
        {actionToast && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{actionToast}</span>
            </div>
            <button onClick={() => setActionToast('')} className="text-emerald-700 hover:text-emerald-900">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Status Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {STATUS_FILTERS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 ${
                selectedStatusFilter === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {tab.id === 'PENDING_APPROVAL' && pendingSlips.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-none">
                  {pendingSlips.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* VIEW A: PENDING BANK SLIP APPROVALS QUEUE */}
        {selectedStatusFilter === 'PENDING_APPROVAL' ? (
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            {pendingSlipsLoading ? (
              <div className="py-16 flex justify-center">
                <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
              </div>
            ) : pendingSlips.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-sm px-4">
                <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-300 mb-3" />
                <p className="font-bold text-slate-700">All caught up! No pending bank slips awaiting approval.</p>
                <p className="text-xs text-slate-400 mt-1">
                  When students or parents upload payment slips, they will appear here for 1-click verification.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Student &amp; Class</th>
                        <th className="py-3 px-4">Invoice</th>
                        <th className="py-3 px-4">Claimed Amount</th>
                        <th className="py-3 px-4">Method &amp; Ref</th>
                        <th className="py-3 px-4">Slip</th>
                        <th className="py-3 px-4 text-right">1-Click Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingSlips.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-900">{tx.student?.name || 'Student'}</p>
                            <p className="text-[11px] text-slate-500">
                              {tx.invoice?.className} •{' '}
                              <span className="font-mono">{tx.student?.rollNo || tx.student?.admissionNumber || '—'}</span>
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-800">{tx.invoice?.title}</p>
                            <p className="text-[11px] font-mono text-slate-400">#{tx.invoice?.invoiceNumber}</p>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-black text-slate-900">{formatMoney(tx.amount)}</p>
                            <p className="text-[10px] text-slate-400">
                              Bal: {formatMoney(tx.invoice?.remainingBalance)}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                              {tx.paymentMethod}
                            </span>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {tx.referenceNo ? `Ref: ${tx.referenceNo}` : new Date(tx.paymentDate).toLocaleDateString()}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => openSlipReview(tx, false)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              disabled={reviewActionLoading}
                              onClick={() => handleApproveSlip(tx)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={reviewActionLoading}
                              onClick={() => openSlipReview(tx, true)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="md:hidden p-3 space-y-2.5">
                  {pendingSlips.map((tx) => (
                    <div
                      key={tx.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {tx.student?.name || 'Student'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {tx.invoice?.className} • {tx.invoice?.title}
                          </p>
                        </div>
                        <span className="shrink-0 font-black text-xs text-slate-900">
                          {formatMoney(tx.amount)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>{tx.paymentMethod}{tx.referenceNo ? ` • Ref: ${tx.referenceNo}` : ''}</span>
                        <span>{new Date(tx.paymentDate).toLocaleDateString()}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => openSlipReview(tx, false)}
                          className="py-1.5 rounded-lg bg-slate-100 text-slate-800 text-[11px] font-bold flex items-center justify-center gap-1"
                        >
                          <Eye className="w-3 h-3" /> Slip
                        </button>
                        <button
                          type="button"
                          disabled={reviewActionLoading}
                          onClick={() => handleApproveSlip(tx)}
                          className="py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center gap-1"
                        >
                          <Check className="w-3 h-3" /> Approve
                        </button>
                        <button
                          type="button"
                          disabled={reviewActionLoading}
                          onClick={() => openSlipReview(tx, true)}
                          className="py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold flex items-center justify-center gap-1"
                        >
                          <XCircle className="w-3 h-3" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : selectedStatusFilter === 'NOT_UPLOADED_UNPAID' ? (
          /* VIEW B: NOT UPLOADED / UNPAID STUDENTS FILTER & BRANDED PDF EXPORT */
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-0">
            {/* Unpaid Filter & Export Bar */}
            <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={selectedClassFilter}
                  onChange={(e) => setSelectedClassFilter(e.target.value)}
                  className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-slate-900"
                >
                  <option value="">All Classes / Batches</option>
                  {classes.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} {c.section ? `(${c.section})` : ''}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1.5">
                  <input
                    type="month"
                    value={unpaidMonth}
                    onChange={(e) => setUnpaidMonth(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-slate-900"
                    title="Filter by Billing Month"
                  />
                  {unpaidMonth && (
                    <button
                      type="button"
                      onClick={() => setUnpaidMonth('')}
                      className="text-xs text-slate-500 hover:text-slate-900 px-1.5"
                      title="Clear month filter"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!unpaidReport?.rows?.length}
                  onClick={handleExportUnpaidCsv}
                  className="px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  disabled={exportingUnpaidPdf || !unpaidReport?.rows?.length}
                  onClick={handleExportUnpaidPdf}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Printer className="w-3.5 h-3.5 text-[#FFD978]" />
                  <span>{exportingUnpaidPdf ? 'Generating...' : 'Export Unpaid List (PDF)'}</span>
                </button>
              </div>
            </div>

            {/* Summary Strip */}
            {unpaidReport && (
              <div className="px-4 sm:px-5 py-3 bg-rose-50/60 border-b border-rose-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-rose-900">
                  Pending Students: <strong>{unpaidReport.totalPendingStudents}</strong> ({unpaidReport.className} • {unpaidReport.periodLabel})
                </span>
                <span className="font-black text-rose-800">
                  Total Outstanding: {formatMoney(unpaidReport.totalOutstandingAmount)}
                </span>
              </div>
            )}

            {unpaidLoading ? (
              <div className="py-16 flex justify-center">
                <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
              </div>
            ) : !unpaidReport?.rows || unpaidReport.rows.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-sm px-4">
                <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-300 mb-3" />
                <p className="font-bold text-slate-700">No unpaid or un-uploaded students found for this selection.</p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Student Name</th>
                        <th className="py-3 px-4">Roll / Adm No</th>
                        <th className="py-3 px-4">Class / Batch</th>
                        <th className="py-3 px-4">Phone / Parent Phone</th>
                        <th className="py-3 px-4 text-right">Amount Due</th>
                        <th className="py-3 px-4">Due Date</th>
                        <th className="py-3 px-4 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {unpaidReport.rows.map((row) => (
                        <tr key={row.rowKey} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{row.studentName}</p>
                            <p className="text-[10px] text-slate-400">{row.invoiceTitle}</p>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600">{row.rollNo}</td>
                          <td className="py-3 px-4 font-medium text-slate-700">{row.className}</td>
                          <td className="py-3 px-4 text-slate-600">
                            <p>{row.phone || '—'}</p>
                            {row.parentPhone && (
                              <p className="text-[10px] text-slate-400">Parent: {row.parentPhone}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-black text-rose-700">
                            {formatMoney(row.amountDue)}
                          </td>
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                            {row.dueDate ? new Date(row.dueDate).toLocaleDateString() : '—'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                row.statusLabel === 'Overdue'
                                  ? 'bg-rose-100 text-rose-700'
                                  : row.statusLabel === 'Partial'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {row.statusLabel}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="md:hidden p-3 space-y-2.5">
                  {unpaidReport.rows.map((row) => (
                    <div
                      key={row.rowKey}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{row.studentName}</p>
                          <p className="text-[11px] text-slate-500">
                            <span className="font-mono">{row.rollNo}</span> • {row.className}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            row.statusLabel === 'Overdue'
                              ? 'bg-rose-100 text-rose-700'
                              : row.statusLabel === 'Partial'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {row.statusLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                        <span className="font-black text-rose-700">Due: {formatMoney(row.amountDue)}</span>
                        <span className="text-[11px] text-slate-500">
                          {row.dueDate ? `Due ${new Date(row.dueDate).toLocaleDateString()}` : 'No due date'}
                        </span>
                      </div>
                      {(row.phone || row.parentPhone) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                          {row.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" /> {row.phone}
                            </span>
                          )}
                          {row.parentPhone && (
                            <span className="text-slate-500">Parent: {row.parentPhone}</span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
        /* VIEW C: STANDARD INVOICES LIST TABLE + MOBILE STACKED CARDS */
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-16 flex justify-center">
              <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
            </div>
          ) : invoices.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              <Receipt className="w-12 h-12 mx-auto text-slate-300 mb-3" />
              <p className="font-bold text-slate-700">No invoice records are available for this period.</p>
              <p className="text-xs text-slate-400 mt-1">Adjust your filters or issue a new fee invoice.</p>
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/75 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-3 px-6">Invoice No &amp; Title</th>
                      <th className="py-3 px-6">Student</th>
                      <th className="py-3 px-6">Total Amount</th>
                      <th className="py-3 px-6">Paid / Balance</th>
                      <th className="py-3 px-6">Due Date</th>
                      <th className="py-3 px-6">Status</th>
                      <th className="py-3 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-4 px-6">
                          <p className="font-bold text-slate-900">{inv.title}</p>
                          <span className="font-mono text-xs text-slate-400">{inv.invoiceNumber}</span>
                        </td>

                        <td className="py-4 px-6">
                          <p className="font-semibold text-slate-800">{inv.student?.name || 'Student'}</p>
                          <p className="text-xs text-slate-400 font-mono">{inv.student?.admissionNumber || inv.student?.rollNo || '-'}</p>
                        </td>

                        <td className="py-4 px-6 font-bold text-slate-900">
                          {formatMoney(inv.totalAmount)}
                        </td>

                        <td className="py-4 px-6">
                          <p className="text-xs font-bold text-emerald-700">Paid: {formatMoney(inv.paidAmount || 0)}</p>
                          <p className="text-xs font-semibold text-slate-500">Bal: {formatMoney(inv.balance || 0)}</p>
                        </td>

                        <td className="py-4 px-6 text-xs text-slate-500">
                          {new Date(inv.dueDate).toLocaleDateString()}
                        </td>

                        <td className="py-4 px-6">
                          <div className="flex flex-col items-start gap-1">
                            <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                              (inv.computedStatus || inv.status) === 'PAID'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : (inv.computedStatus || inv.status) === 'PARTIALLY_PAID'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : (inv.computedStatus || inv.status) === 'OVERDUE'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}>
                              {inv.computedStatus || inv.status}
                            </span>
                            {inv.hasPendingSlip && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                                Slip Pending
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-4 px-6 text-right space-x-2 whitespace-nowrap">
                          {(inv.balance > 0 || (inv.computedStatus || inv.status) !== 'PAID') && (
                            <button
                              onClick={() => {
                                setPaymentModalInvoice(inv);
                                setPaymentForm({
                                  amount: inv.balance ? inv.balance.toString() : '',
                                  paymentMethodId: paymentMethods[0]?.id || '',
                                  paymentMethodName: paymentMethods[0]?.name || 'Cash',
                                  paymentDate: new Date().toISOString().split('T')[0],
                                  remarks: '',
                                });
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              <span>Record Payment</span>
                            </button>
                          )}

                          <button
                            onClick={() => setPreviewInvoice(inv)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>View / Print</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden p-3 space-y-2.5">
                {invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{inv.student?.name || 'Student'}</p>
                        <p className="text-[11px] text-slate-500 truncate">{inv.title} • #{inv.invoiceNumber}</p>
                      </div>
                      <span className={`shrink-0 whitespace-nowrap text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                        (inv.computedStatus || inv.status) === 'PAID'
                          ? 'bg-emerald-100 text-emerald-700'
                          : (inv.computedStatus || inv.status) === 'OVERDUE'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {inv.computedStatus || inv.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-100">
                      <span className="font-bold text-slate-900">{formatMoney(inv.totalAmount)}</span>
                      <span className="text-[11px] text-slate-500">Bal: {formatMoney(inv.balance || 0)}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                      {(inv.balance > 0 || (inv.computedStatus || inv.status) !== 'PAID') && (
                        <button
                          onClick={() => {
                            setPaymentModalInvoice(inv);
                            setPaymentForm({
                              amount: inv.balance ? inv.balance.toString() : '',
                              paymentMethodId: paymentMethods[0]?.id || '',
                              paymentMethodName: paymentMethods[0]?.name || 'Cash',
                              paymentDate: new Date().toISOString().split('T')[0],
                              remarks: '',
                            });
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold"
                        >
                          Record Payment
                        </button>
                      )}
                      <button
                        onClick={() => setPreviewInvoice(inv)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold"
                      >
                        View / Print
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        )}

        {/* SLIP PREVIEW & VERIFY / REJECT MODAL */}
        {reviewSlip && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
            <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
              <div className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    Review Payment Slip — {reviewSlip.student?.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {reviewSlip.invoice?.title} (#{reviewSlip.invoice?.invoiceNumber}) • {reviewSlip.paymentMethod}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewSlip(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
                {/* Slip Image / PDF Preview */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 min-h-[200px] flex items-center justify-center">
                  {reviewSlipLoading ? (
                    <div className="w-7 h-7 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
                  ) : reviewSlipBlobUrl ? (
                    reviewSlip.receiptFile?.toLowerCase().endsWith('.pdf') ? (
                      <div className="w-full space-y-2">
                        <iframe
                          src={reviewSlipBlobUrl}
                          title="Bank Slip PDF"
                          className="w-full h-72 rounded-lg border border-slate-200 bg-white"
                        />
                        <a
                          href={reviewSlipBlobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 hover:underline"
                        >
                          Open PDF in New Tab
                        </a>
                      </div>
                    ) : (
                      <img
                        src={reviewSlipBlobUrl}
                        alt="Uploaded Bank Slip"
                        className="max-h-80 w-auto object-contain rounded-lg"
                      />
                    )
                  ) : reviewSlipExpired ? (
                    <div className="text-center py-6 px-4 space-y-1">
                      <Clock className="w-7 h-7 text-amber-500 mx-auto" />
                      <p className="text-xs font-bold text-slate-700">Slip expired &amp; auto-deleted after 48h</p>
                      <p className="text-[11px] text-slate-500">
                        You can still verify by bank statement or ask the student to re-upload.
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">Slip preview unavailable.</p>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Payment slips are stored temporarily and automatically deleted after 2 days.</span>
                </p>

                {/* Details & Verified Amount Confirmation */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Claimed Amount</span>
                    <span className="font-black text-slate-900">{formatMoney(reviewSlip.amount)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Invoice Remaining Balance</span>
                    <span className="font-bold text-slate-800">{formatMoney(reviewSlip.invoice?.remainingBalance)}</span>
                  </div>
                  {reviewSlip.remarks && (
                    <div className="sm:col-span-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">Reference / Student Note</span>
                      <span className="text-slate-700">{reviewSlip.remarks}</span>
                    </div>
                  )}
                </div>

                {!showRejectBox ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Confirm / Adjust Verified Amount *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      value={verifiedAmountInput}
                      onChange={(e) => setVerifiedAmountInput(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-rose-700 mb-1">
                      Rejection Reason (shown to student) *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Blurry bank slip, amount does not match, please re-upload"
                      value={rejectReasonInput}
                      onChange={(e) => setRejectReasonInput(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-rose-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-rose-600 focus:ring-1 focus:ring-rose-600"
                    />
                  </div>
                )}
              </div>

              <div className="shrink-0 px-5 py-3.5 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewSlip(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
                >
                  Cancel
                </button>
                {!showRejectBox ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowRejectBox(true)}
                      className="px-4 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold"
                    >
                      Reject Slip
                    </button>
                    <button
                      type="button"
                      disabled={reviewActionLoading}
                      onClick={() => handleApproveSlip(reviewSlip, verifiedAmountInput)}
                      className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{reviewActionLoading ? 'Approving...' : 'Approve & Mark Paid'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowRejectBox(false)}
                      className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold"
                    >
                      Back to Approve
                    </button>
                    <button
                      type="button"
                      disabled={reviewActionLoading}
                      onClick={() => handleRejectSlip(reviewSlip, rejectReasonInput)}
                      className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                    >
                      {reviewActionLoading ? 'Rejecting...' : 'Confirm Rejection'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* CREATE INVOICE MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl shadow-lg border border-slate-200 flex flex-col">
            <div className="px-6 py-5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FFD978] text-slate-900 flex items-center justify-center font-bold">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold">Issue Fee Invoice</h3>
                  <p className="text-xs text-slate-400">Generate a billing invoice for student</p>
                </div>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {createError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Student *</label>
                <select
                  required
                  value={createForm.studentId}
                  onChange={(e) => setCreateForm({ ...createForm, studentId: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                >
                  <option value="">Choose Student...</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.admissionNumber || s.rollNo || `ID #${s.id}`})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Term 1 Tuition & Lab Fee"
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount ({currency}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="250.00"
                    value={createForm.totalAmount}
                    onChange={(e) => setCreateForm({ ...createForm, totalAmount: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={createForm.dueDate}
                    onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Item Description</label>
                <input
                  type="text"
                  placeholder="e.g. Term Academic & Tuition Fee"
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLoading}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs"
                >
                  {createLoading ? 'Generating...' : 'Generate Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RECORD PAYMENT MODAL */}
      {paymentModalInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl shadow-lg border border-slate-200 flex flex-col">
            <div className="px-6 py-5 bg-emerald-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-400 text-slate-900 flex items-center justify-center font-bold">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold">Record Invoice Payment</h3>
                  <p className="text-xs text-emerald-200">Invoice: {paymentModalInvoice.invoiceNumber}</p>
                </div>
              </div>
              <button onClick={() => setPaymentModalInvoice(null)} className="text-emerald-200 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="p-6 space-y-4">
              {paymentError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{paymentError}</span>
                </div>
              )}

              {/* Invoice Summary Box */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Student:</span>
                  <span className="font-bold text-slate-900">{paymentModalInvoice.student?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Invoice Amount:</span>
                  <span className="font-bold text-slate-900">{formatMoney(paymentModalInvoice.totalAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Currently Paid:</span>
                  <span className="font-bold text-emerald-700">{formatMoney(paymentModalInvoice.paidAmount || 0)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 font-bold">
                  <span className="text-slate-700">Remaining Balance:</span>
                  <span className="text-amber-800">{formatMoney(paymentModalInvoice.balance || 0)}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Amount ({currency}) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="e.g. 5000.00"
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                  {paymentMethods.length > 0 ? (
                    <select
                      value={paymentForm.paymentMethodId}
                      onChange={(e) => {
                        const mId = e.target.value;
                        const mObj = paymentMethods.find((p) => p.id.toString() === mId);
                        setPaymentForm({
                          ...paymentForm,
                          paymentMethodId: mId,
                          paymentMethodName: mObj ? mObj.name : 'Cash',
                        });
                      }}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                    >
                      {paymentMethods.map((pm) => (
                        <option key={pm.id} value={pm.id}>
                          {pm.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="e.g. Cash, Bank Deposit, Card"
                      value={paymentForm.paymentMethodName}
                      onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethodName: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date</label>
                <input
                  type="date"
                  value={paymentForm.paymentDate}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks / Note</label>
                <input
                  type="text"
                  placeholder="Optional receipt notes or bank ref"
                  value={paymentForm.remarks}
                  onChange={(e) => setPaymentForm({ ...paymentForm, remarks: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPaymentModalInvoice(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paymentLoading}
                  className="px-5 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs"
                >
                  {paymentLoading ? 'Recording...' : 'Record Payment & Issue Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE INVOICE / OFFICIAL REPORT MODAL */}
      {previewInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="bg-white w-full max-w-2xl rounded-xl shadow-md border border-slate-100 overflow-hidden max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
            {/* Dynamic Institute Branding Header */}
            <div className="p-5 sm:p-8 border-b border-slate-100 shrink-0">
              <div className="flex items-center justify-between pb-3">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-400">
                  Official Institutional Billing Document
                </span>
                <button
                  onClick={() => setPreviewInvoice(null)}
                  className="p-2 text-slate-400 hover:text-slate-900 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <InstituteBrandingHeader
                institute={previewInvoice.institute || institute}
                variant="document"
                showPlatformBadge={true}
                showSignatures={true}
              />

              <div className="mt-4 flex flex-col sm:flex-row justify-between items-start gap-2">
                <div>
                  <h3 className="text-xl font-black text-slate-900">OFFICIAL FEE INVOICE</h3>
                  <p className="text-xs font-mono text-slate-500 mt-0.5">Ref: {previewInvoice.invoiceNumber}</p>
                </div>
                <div>
                  <span className={`text-xs font-bold uppercase px-3 py-1 rounded-full ${
                    (previewInvoice.computedStatus || previewInvoice.status) === 'PAID'
                      ? 'bg-emerald-100 text-emerald-800'
                      : (previewInvoice.computedStatus || previewInvoice.status) === 'PARTIALLY_PAID'
                      ? 'bg-blue-100 text-blue-800'
                      : (previewInvoice.computedStatus || previewInvoice.status) === 'OVERDUE'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}>
                    {previewInvoice.computedStatus || previewInvoice.status}
                  </span>
                </div>
              </div>
            </div>

            {/* Bill Details */}
            <div className="p-5 sm:p-8 space-y-6 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                <div>
                  <span className="font-bold text-slate-400 uppercase tracking-wider text-[10px]">Billed Student</span>
                  <p className="font-bold text-slate-900 text-sm mt-0.5">{previewInvoice.student?.name}</p>
                  <p className="text-slate-500 font-mono">Adm: {previewInvoice.student?.admissionNumber || previewInvoice.student?.rollNo || '-'}</p>
                </div>
                <div className="sm:text-right">
                  <span className="font-bold text-slate-400 uppercase tracking-wider text-[10px]">Issue / Due Date</span>
                  <p className="font-bold text-slate-900 text-sm mt-0.5">Due: {new Date(previewInvoice.dueDate).toLocaleDateString()}</p>
                  <p className="text-slate-500">Issued: {new Date(previewInvoice.createdAt).toLocaleDateString()}</p>
                </div>
              </div>

              {/* Items Breakdown Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase text-slate-400">
                    <tr>
                      <th className="py-2.5 px-4">Description</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewInvoice.items && previewInvoice.items.length > 0 ? (
                      previewInvoice.items.map((item, idx) => (
                        <tr key={idx} className="border-b border-slate-100 last:border-0">
                          <td className="py-3 px-4 font-medium text-slate-800">{item.description}</td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900">{formatMoney(item.amount)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td className="py-3 px-4 font-medium text-slate-800">{previewInvoice.title}</td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900">{formatMoney(previewInvoice.totalAmount)}</td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot className="bg-slate-50/80 border-t border-slate-200 font-bold">
                    <tr>
                      <td className="py-2.5 px-4 text-slate-700">Total Invoiced Amount</td>
                      <td className="py-2.5 px-4 text-right text-base font-black text-slate-900">{formatMoney(previewInvoice.totalAmount)}</td>
                    </tr>
                    <tr>
                      <td className="py-2 px-4 text-emerald-700">Paid to Date</td>
                      <td className="py-2 px-4 text-right font-bold text-emerald-700">{formatMoney(previewInvoice.paidAmount || 0)}</td>
                    </tr>
                    <tr className="border-t border-slate-200">
                      <td className="py-2.5 px-4 text-slate-900">Remaining Balance Due</td>
                      <td className="py-2.5 px-4 text-right text-lg font-black text-slate-900">{formatMoney(previewInvoice.balance || 0)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Transactions History on Invoice */}
              {previewInvoice.transactions && previewInvoice.transactions.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Payment Transactions</h4>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] text-slate-400 font-bold uppercase">
                        <tr>
                          <th className="p-2.5">Receipt No</th>
                          <th className="p-2.5">Date</th>
                          <th className="p-2.5">Method</th>
                          <th className="p-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewInvoice.transactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="p-2.5 font-mono font-bold text-slate-800">{tx.transactionNumber}</td>
                            <td className="p-2.5 text-slate-500">{new Date(tx.paymentDate).toLocaleDateString()}</td>
                            <td className="p-2.5 text-slate-600">{tx.paymentMethod?.name || 'Direct'}</td>
                            <td className="p-2.5 text-right font-black text-emerald-700">{formatMoney(tx.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/60 text-xs text-amber-900 flex items-center justify-between">
                <span>Verified by EduNexa Multi-Institute SaaS Gateway</span>
                <span className="font-mono text-[10px]">AUTH-VERIFIED</span>
              </div>
            </div>

            <div className="px-8 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs shadow-xs"
              >
                <Printer className="w-4 h-4 text-[#FFD978]" />
                <span>Print Document</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
