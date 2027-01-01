import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Send,
  Users,
  MessageSquare,
  FileText,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Trash2,
  Plus,
  History,
  Phone,
  CalendarOff,
  Receipt,
  UserPlus,
  Smartphone,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

const MESSAGE_PRESETS = [
  {
    id: 'no-class',
    label: 'No Class Today',
    body: 'Hi, there is no class today. We will inform you about the next class soon.',
  },
  {
    id: 'fee-reminder',
    label: 'Fee Reminder',
    body: 'Hi, friendly reminder that your monthly class fee is due. Please settle it soon. Thank you!',
  },
  {
    id: 'class-update',
    label: 'Class Update / Link',
    body: "Hi, please check your EduNexa portal for today's class link and updates.",
  },
  {
    id: 'custom',
    label: 'Custom Message',
    body: '',
  },
];

function extractSmsBodyPreview(rawMessage) {
  let txt = String(rawMessage || '').trim();
  if (!txt) return '—';
  // Strip leading GSM-7 header (`INSTITUTE NAME\n---\n`)
  txt = txt.replace(/^[^\n]+\n---\n/, '');
  // Strip legacy bracket header (`[INSTITUTE NAME]\n`)
  txt = txt.replace(/^\[[^\]]+\]\n/, '');
  // Strip trailing footer (`\n\nSent by ...`)
  txt = txt.replace(/\n\nSent by [^\n]+$/i, '');
  return txt.trim() || String(rawMessage || '').trim();
}

const VARIABLE_CHIPS = [
  { token: '{name}', label: 'Student Name' },
  { token: '{course}', label: 'Course' },
  { token: '{date}', label: 'Date' },
  { token: '{nextDate}', label: 'Next Date' },
  { token: '{fee}', label: 'Due Fee' },
  { token: '{link}', label: 'Portal Link' },
  { token: '{email}', label: 'Email' },
  { token: '{password}', label: 'Password' },
];

const AUDIENCE_OPTIONS = [
  { value: 'ALL_ACTIVE', label: 'All Active Students', hint: 'Every active student' },
  { value: 'NEW_STUDENTS', label: 'New Students', hint: 'Not welcomed yet' },
  { value: 'UNPAID_FEES', label: 'Unpaid Fees', hint: 'Students with balance' },
  { value: 'BATCH', label: 'Specific Class', hint: 'Pick one batch' },
  { value: 'COURSE', label: 'Specific Subject', hint: 'Pick one subject' },
  { value: 'MANUAL', label: 'Manual Numbers', hint: 'Paste phone list' },
];

// Detect non-ASCII / Unicode (Tamil, Sinhala, Emoji) which switches SMS to 70 chars/credit
function isUnicodeSms(text) {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 127) return true;
  }
  return false;
}

function calcSmsMetrics(formattedText) {
  const text = String(formattedText || '');
  const len = text.length;
  const unicode = isUnicodeSms(text);
  const singleLimit = unicode ? 70 : 160;
  const multiLimit = unicode ? 67 : 153;
  const segments = len === 0 ? 0 : len <= singleLimit ? 1 : Math.ceil(len / multiLimit);
  return { len, unicode, singleLimit, segments };
}

function normalizeSriLankaPhoneClient(raw) {
  if (!raw) return '';
  const digits = String(raw).replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('94') && digits.length === 11 && digits[2] === '7') return digits;
  if (digits.startsWith('0094') && digits.length === 13 && digits[4] === '7') return digits.slice(2);
  if (digits.startsWith('07') && digits.length === 10) return `94${digits.slice(1)}`;
  if (digits.startsWith('7') && digits.length === 9) return `94${digits}`;
  return '';
}

function parseManualPhoneList(rawText) {
  const chunks = String(rawText || '').split(/[\n\r,;\t]+/);
  const tokens = [];
  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    // If whole chunk is one formatted number like "+94 77 123 4567" or "(077) 123-4567", keep it together
    if (normalizeSriLankaPhoneClient(trimmed)) {
      tokens.push(trimmed);
    } else {
      for (const sub of trimmed.split(/\s+/)) {
        if (sub.trim()) tokens.push(sub.trim());
      }
    }
  }

  const seen = new Set();
  const validNumbers = [];
  let duplicateCount = 0;
  let invalidCount = 0;

  for (const token of tokens) {
    const normalized = normalizeSriLankaPhoneClient(token);
    if (!normalized) {
      invalidCount += 1;
    } else if (seen.has(normalized)) {
      duplicateCount += 1;
    } else {
      seen.add(normalized);
      validNumbers.push(normalized);
    }
  }

  return { validNumbers, duplicateCount, invalidCount };
}

// 100% pure GSM-7 ASCII formatting (safe on Dialog, Mobitel, Hutch, Airtel)
function formatGsmPreview(instituteName, body) {
  const cleanName = String(instituteName || 'EduNexa').trim() || 'EduNexa';
  const cleanBody = String(body || '').trim();
  return `${cleanName.toUpperCase()}\n---\n${cleanBody || 'Type your message in Step 2...'}\n\nSent by ${cleanName}`;
}

export default function SmsBroadcastPage() {
  const { institute } = useAuth();

  // Meta & saved templates
  const [meta, setMeta] = useState({
    instituteName: institute?.name || 'EduNexa',
    notifyConfigured: true,
    classes: [],
    courses: [],
    counts: { activeStudents: 0, unwelcomedStudents: 0, unpaidStudents: 0 },
  });
  const [templates, setTemplates] = useState([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  // Step 1: Audience
  const [audienceType, setAudienceType] = useState('ALL_ACTIVE');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [manualPhones, setManualPhones] = useState('');
  const [audienceCount, setAudienceCount] = useState(0);
  const [countingAudience, setCountingAudience] = useState(false);

  // Step 2: Message & Templates
  const [messageBody, setMessageBody] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [showAdvancedVars, setShowAdvancedVars] = useState(false);
  const [activePresetId, setActivePresetId] = useState('');
  const [newTemplateTitle, setNewTemplateTitle] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Optional variable inputs (shown only if used in message)
  const [varDate, setVarDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [varNextDate, setVarNextDate] = useState('');
  const [varLink, setVarLink] = useState('https://edunexa.lk/login');
  const [varCourse, setVarCourse] = useState('');
  const [varPassword, setVarPassword] = useState('Student123!');

  // Sending & feedback
  const [sendingBulk, setSendingBulk] = useState(false);
  const [confirmModal, setConfirmModal] = useState(false);
  const [sendResult, setSendResult] = useState(null);
  const [toast, setToast] = useState({ msg: '', type: 'success' });

  // Inline Quick Actions state
  const [quickLoading, setQuickLoading] = useState(''); // welcome | fees | cancelled
  const [openQuickPanel, setOpenQuickPanel] = useState(''); // '' | 'cancel' | 'single'
  const [cancelClassId, setCancelClassId] = useState('');
  const [cancelDate, setCancelDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cancelNextDate, setCancelNextDate] = useState('');

  // Quick Single SMS state
  const [singlePhone, setSinglePhone] = useState('');
  const [singleName, setSingleName] = useState('');
  const [singleBody, setSingleBody] = useState('');
  const [sendingSingle, setSendingSingle] = useState(false);

  // Recent Delivery Logs
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsStatus, setLogsStatus] = useState('ALL');
  const [logsPage, setLogsPage] = useState(1);
  const [logsPagination, setLogsPagination] = useState({ total: 0, totalPages: 1 });
  const [retryingFailed, setRetryingFailed] = useState(false);

  const textareaRef = useRef(null);

  const showToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: 'success' }), 4000);
  }, []);

  const loadMetaAndTemplates = useCallback(async () => {
    setLoadingMeta(true);
    try {
      const [metaRes, tplRes] = await Promise.all([
        apiRequest('/sms/meta'),
        apiRequest('/sms/templates'),
      ]);
      if (metaRes?.success && metaRes.data) {
        setMeta((prev) => ({
          ...prev,
          ...metaRes.data,
          classes: Array.isArray(metaRes.data.classes) ? metaRes.data.classes : [],
          courses: Array.isArray(metaRes.data.courses) ? metaRes.data.courses : [],
          counts: metaRes.data.counts || prev.counts,
        }));
      }
      if (tplRes?.success) {
        setTemplates(Array.isArray(tplRes.data) ? tplRes.data : []);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load SMS settings', 'error');
    } finally {
      setLoadingMeta(false);
    }
  }, [showToast]);

  const loadLogs = useCallback(
    async (page = 1, status = logsStatus) => {
      setLogsLoading(true);
      try {
        const params = new URLSearchParams({ page: String(page), limit: '15' });
        if (status && status !== 'ALL') params.set('status', status);
        const res = await apiRequest(`/sms/logs?${params.toString()}`);
        if (res?.success) {
          const rows = Array.isArray(res.data)
            ? res.data
            : Array.isArray(res.data?.logs)
            ? res.data.logs
            : [];
          const total = typeof res.data?.total === 'number' ? res.data.total : rows.length;
          const limit = typeof res.data?.limit === 'number' && res.data.limit > 0 ? res.data.limit : 15;
          setLogs(rows);
          setLogsPagination({
            total,
            totalPages: Math.max(1, Math.ceil(total / limit)),
          });
        }
      } catch {
        // non-blocking
      } finally {
        setLogsLoading(false);
      }
    },
    [logsStatus]
  );

  useEffect(() => {
    loadMetaAndTemplates();
    try {
      const prefill = sessionStorage.getItem('edunexa_sms_prefill');
      if (prefill && prefill.trim()) {
        setMessageBody(prefill.trim());
        sessionStorage.removeItem('edunexa_sms_prefill');
      }
    } catch {
      // ignore storage errors
    }
  }, [loadMetaAndTemplates]);

  useEffect(() => {
    loadLogs(logsPage, logsStatus);
  }, [logsPage, logsStatus, loadLogs]);

  const manualParsed = useMemo(() => parseManualPhoneList(manualPhones), [manualPhones]);

  // Live recipient count
  useEffect(() => {
    if (audienceType === 'MANUAL') {
      setAudienceCount(manualParsed.validNumbers.length);
      return;
    }

    let cancelled = false;
    const fetchCount = async () => {
      setCountingAudience(true);
      try {
        const params = new URLSearchParams({ audience: audienceType });
        if (audienceType === 'BATCH' && selectedClassId) params.set('batchId', selectedClassId);
        if (audienceType === 'COURSE' && selectedSubjectId) params.set('courseId', selectedSubjectId);
        const res = await apiRequest(`/sms/audience-count?${params.toString()}`);
        if (!cancelled && res?.success) setAudienceCount(res.data?.count ?? 0);
      } catch {
        if (!cancelled) setAudienceCount(0);
      } finally {
        if (!cancelled) setCountingAudience(false);
      }
    };
    fetchCount();
    return () => {
      cancelled = true;
    };
  }, [audienceType, selectedClassId, selectedSubjectId, manualParsed.validNumbers.length]);

  const instituteName = meta.instituteName || institute?.name || 'EduNexa';

  const sampleRenderedBody = useMemo(() => {
    let txt = messageBody || '';
    const sampleMap = {
      '{name}': 'Amina Perera',
      '{email}': 'amina@student.lk',
      '{password}': varPassword || 'Student123!',
      '{course}': varCourse || 'A/L Physics',
      '{link}': varLink || 'https://edunexa.lk/login',
      '{date}': varDate || '2026-05-01',
      '{nextDate}': varNextDate || 'Monday 10 AM',
      '{fee}': 'LKR 3,500',
    };
    for (const [k, v] of Object.entries(sampleMap)) {
      txt = txt.split(k).join(v);
    }
    return txt;
  }, [messageBody, varPassword, varCourse, varLink, varDate, varNextDate]);

  const formattedPreview = useMemo(
    () => formatGsmPreview(instituteName, sampleRenderedBody),
    [instituteName, sampleRenderedBody]
  );

  const metrics = useMemo(() => calcSmsMetrics(formattedPreview), [formattedPreview]);
  const estimatedCredits = metrics.segments * (audienceCount || 0);

  const insertVariable = (token) => {
    const el = textareaRef.current;
    if (!el) {
      setMessageBody((prev) => {
        const needsLead = prev.length > 0 && !/\s$/.test(prev);
        return `${prev}${needsLead ? ' ' : ''}${token} `;
      });
      return;
    }
    const start = el.selectionStart ?? messageBody.length;
    const end = el.selectionEnd ?? messageBody.length;
    const before = messageBody.slice(0, start);
    const after = messageBody.slice(end);
    const needsLead = before.length > 0 && !/\s$/.test(before);
    const needsTrail = after.length === 0 || !/^\s/.test(after);
    const inserted = `${needsLead ? ' ' : ''}${token}${needsTrail ? ' ' : ''}`;
    const next = before + inserted + after;
    setMessageBody(next);
    setActivePresetId('');
    setTimeout(() => {
      el.focus();
      const cursor = before.length + inserted.length;
      el.setSelectionRange(cursor, cursor);
    }, 0);
  };

  const handleApplyPreset = (preset) => {
    setActivePresetId(preset.id);
    setSelectedTemplateId('');
    setMessageBody(preset.body);
    if (preset.id === 'custom') {
      setTimeout(() => textareaRef.current?.focus(), 0);
    }
  };

  const handleSelectTemplate = (tplId) => {
    setSelectedTemplateId(tplId);
    const found = templates.find((t) => String(t.id) === String(tplId));
    if (found) setMessageBody(found.body);
  };

  const handleSaveTemplate = async () => {
    if (!newTemplateTitle.trim() || !messageBody.trim()) {
      showToast('Enter a template name and message first.', 'error');
      return;
    }
    setSavingTemplate(true);
    try {
      const res = await apiRequest('/sms/templates', {
        method: 'POST',
        body: JSON.stringify({ title: newTemplateTitle.trim(), body: messageBody.trim() }),
      });
      if (res?.success) {
        setTemplates((prev) => [res.data, ...prev]);
        setSelectedTemplateId(String(res.data.id));
        setNewTemplateTitle('');
        setShowSaveTemplate(false);
        showToast('Template saved');
      }
    } catch (err) {
      showToast(err.message || 'Failed to save template', 'error');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (id) => {
    try {
      const res = await apiRequest(`/sms/templates/${id}`, { method: 'DELETE' });
      if (res?.success) {
        setTemplates((prev) => prev.filter((t) => t.id !== id));
        if (String(selectedTemplateId) === String(id)) setSelectedTemplateId('');
        showToast('Template deleted');
      }
    } catch (err) {
      showToast(err.message || 'Failed to delete template', 'error');
    }
  };

  const executeBulkSend = async () => {
    setConfirmModal(false);
    setSendingBulk(true);
    setSendResult(null);
    try {
      const manualList = audienceType === 'MANUAL' ? manualParsed.validNumbers : undefined;

      const res = await apiRequest('/sms/bulk', {
        method: 'POST',
        body: JSON.stringify({
          audience: audienceType,
          batchId: audienceType === 'BATCH' ? selectedClassId : undefined,
          courseId: audienceType === 'COURSE' ? selectedSubjectId : undefined,
          manualNumbers: manualList,
          message: messageBody.trim(),
          date: varDate,
          nextDate: varNextDate,
          link: varLink,
          variables: {
            date: varDate,
            nextDate: varNextDate,
            link: varLink,
            course: varCourse,
            password: varPassword,
          },
        }),
      });
      if (res?.success) {
        setSendResult(res.data);
        showToast(res.message || 'SMS broadcast sent');
        loadMetaAndTemplates();
        loadLogs(1, logsStatus);
      }
    } catch (err) {
      showToast(err.message || 'Failed to send SMS broadcast', 'error');
    } finally {
      setSendingBulk(false);
    }
  };

  const handleBulkSubmit = (e) => {
    e.preventDefault();
    if (!messageBody.trim()) {
      showToast('Please write a message in Step 2.', 'error');
      return;
    }
    if (audienceCount <= 0) {
      showToast('No recipients found for this audience.', 'error');
      return;
    }
    if (audienceCount >= 100) {
      setConfirmModal(true);
    } else {
      executeBulkSend();
    }
  };

  const handleQuickWelcome = async () => {
    setQuickLoading('welcome');
    setSendResult(null);
    try {
      const res = await apiRequest('/sms/welcome-students', {
        method: 'POST',
        body: JSON.stringify({ defaultPassword: varPassword, link: varLink }),
      });
      if (res?.success) {
        setSendResult(res.data);
        showToast(res.message || 'Welcome SMS sent');
        loadMetaAndTemplates();
        loadLogs(1, logsStatus);
      }
    } catch (err) {
      showToast(err.message || 'Failed to send welcome SMS', 'error');
    } finally {
      setQuickLoading('');
    }
  };

  const handleQuickFeeReminders = async () => {
    setQuickLoading('fees');
    setSendResult(null);
    try {
      const res = await apiRequest('/sms/fee-reminders', {
        method: 'POST',
        body: JSON.stringify({ paymentLink: varLink }),
      });
      if (res?.success) {
        setSendResult(res.data);
        showToast(res.message || 'Unpaid fee reminders sent');
        loadMetaAndTemplates();
        loadLogs(1, logsStatus);
      }
    } catch (err) {
      showToast(err.message || 'Failed to send fee reminders', 'error');
    } finally {
      setQuickLoading('');
    }
  };

  const handleQuickClassCancelled = async (e) => {
    e.preventDefault();
    setQuickLoading('cancelled');
    setSendResult(null);
    try {
      const res = await apiRequest('/sms/class-cancelled', {
        method: 'POST',
        body: JSON.stringify({
          batchId: cancelClassId || undefined,
          date: cancelDate,
          nextDate: cancelNextDate || 'next scheduled session',
        }),
      });
      if (res?.success) {
        setSendResult(res.data);
        setOpenQuickPanel('');
        showToast(res.message || 'Class cancelled alert sent');
        loadLogs(1, logsStatus);
      }
    } catch (err) {
      showToast(err.message || 'Failed to send class cancelled SMS', 'error');
    } finally {
      setQuickLoading('');
    }
  };

  const handleSingleSend = async (e) => {
    e.preventDefault();
    if (!singlePhone.trim() || !singleBody.trim()) {
      showToast('Enter a phone number and message.', 'error');
      return;
    }
    setSendingSingle(true);
    try {
      const res = await apiRequest('/sms/send', {
        method: 'POST',
        body: JSON.stringify({
          phone: singlePhone.trim(),
          recipientName: singleName.trim() || undefined,
          message: singleBody.trim(),
        }),
      });
      if (res?.success) {
        showToast(`SMS ${res.data?.status || 'SENT'}`);
        setSinglePhone('');
        setSingleName('');
        setSingleBody('');
        setOpenQuickPanel('');
        loadLogs(1, logsStatus);
      }
    } catch (err) {
      showToast(err.message || 'Failed to send SMS', 'error');
    } finally {
      setSendingSingle(false);
    }
  };

  const handleRetryFailed = async () => {
    setRetryingFailed(true);
    try {
      const res = await apiRequest('/sms/retry', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (res?.success) {
        showToast(res.message || 'Retry finished');
        loadLogs(1, logsStatus);
      }
    } catch (err) {
      showToast(err.message || 'Failed to retry SMS', 'error');
    } finally {
      setRetryingFailed(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Toast */}
      {toast.msg && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-2 ${
            toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-slate-900 text-white'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-[#F5B700]" />
          {toast.msg}
        </div>
      )}

      {/* Header + Connection Pill */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Send SMS</h1>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                meta.notifyConfigured
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  meta.notifyConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {meta.notifyConfigured ? 'SMS Ready' : 'Notify.lk Not Configured'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Standard GSM-7 SMS formatted cleanly for Dialog, Mobitel, Hutch & Airtel as{' '}
            <span className="font-mono font-semibold text-slate-800">{instituteName.toUpperCase()}</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOpenQuickPanel((p) => (p === 'single' ? '' : 'single'))}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer shrink-0"
        >
          <Phone className="w-3.5 h-3.5" />
          Quick Single SMS
        </button>
      </div>

      {/* Inline 1-Click Quick Actions Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <button
          type="button"
          disabled={quickLoading === 'welcome' || (meta.counts?.unwelcomedStudents ?? 0) === 0}
          onClick={handleQuickWelcome}
          className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-200 hover:border-slate-900 transition-colors text-left disabled:opacity-55 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4 text-[#F5B700]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">Welcome New Students</div>
              <div className="text-[11px] text-slate-500 truncate">
                {quickLoading === 'welcome'
                  ? 'Sending logins...'
                  : `${meta.counts?.unwelcomedStudents ?? 0} students waiting`}
              </div>
            </div>
          </div>
          <span className="text-[11px] font-bold text-slate-900 px-2.5 py-1 rounded-lg bg-slate-100 shrink-0">
            1-Click
          </span>
        </button>

        <button
          type="button"
          disabled={quickLoading === 'fees' || (meta.counts?.unpaidStudents ?? 0) === 0}
          onClick={handleQuickFeeReminders}
          className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-200 hover:border-slate-900 transition-colors text-left disabled:opacity-55 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4 text-[#F5B700]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">Unpaid Fee Reminders</div>
              <div className="text-[11px] text-slate-500 truncate">
                {quickLoading === 'fees'
                  ? 'Sending reminders...'
                  : `${meta.counts?.unpaidStudents ?? 0} students with balance`}
              </div>
            </div>
          </div>
          <span className="text-[11px] font-bold text-slate-900 px-2.5 py-1 rounded-lg bg-slate-100 shrink-0">
            1-Click
          </span>
        </button>

        <button
          type="button"
          onClick={() => setOpenQuickPanel((p) => (p === 'cancel' ? '' : 'cancel'))}
          className={`flex items-center justify-between gap-3 p-4 rounded-2xl bg-white border transition-colors text-left cursor-pointer ${
            openQuickPanel === 'cancel' ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200 hover:border-slate-900'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <CalendarOff className="w-4 h-4 text-[#F5B700]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">No Class Today Alert</div>
              <div className="text-[11px] text-slate-500 truncate">Notify a class or all students</div>
            </div>
          </div>
          <span className="text-[11px] font-bold text-slate-900 px-2.5 py-1 rounded-lg bg-slate-100 shrink-0">
            {openQuickPanel === 'cancel' ? 'Close' : 'Open'}
          </span>
        </button>
      </div>

      {/* Inline Expandable Drawer: No Class Today */}
      {openQuickPanel === 'cancel' && (
        <form
          onSubmit={handleQuickClassCancelled}
          className="bg-white border border-slate-300 rounded-2xl p-4 flex flex-wrap items-end gap-3 shadow-sm"
        >
          <div className="flex-1 min-w-[160px]">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Which Class?</label>
            <select
              value={cancelClassId}
              onChange={(e) => setCancelClassId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            >
              <option value="">All Active Students</option>
              {(meta.classes || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.section ? ` - ${c.section}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="w-40">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cancelled Date</label>
            <input
              type="date"
              value={cancelDate}
              onChange={(e) => setCancelDate(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
          </div>
          <div className="flex-1 min-w-[150px]">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Next Class Date</label>
            <input
              type="text"
              value={cancelNextDate}
              onChange={(e) => setCancelNextDate(e.target.value)}
              placeholder="e.g. Next Monday 10 AM"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={quickLoading === 'cancelled'}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {quickLoading === 'cancelled' ? 'Sending...' : 'Send Alert'}
          </button>
        </form>
      )}

      {/* Inline Expandable Drawer: Quick Single SMS */}
      {openQuickPanel === 'single' && (
        <form
          onSubmit={handleSingleSend}
          className="bg-white border border-slate-300 rounded-2xl p-5 space-y-3 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Phone className="w-4 h-4" />
              Send Quick Single SMS
            </h3>
            <button
              type="button"
              onClick={() => setOpenQuickPanel('')}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={singlePhone}
              onChange={(e) => setSinglePhone(e.target.value)}
              placeholder="Phone number (e.g. 0771234567)"
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-slate-900"
            />
            <input
              type="text"
              value={singleName}
              onChange={(e) => setSingleName(e.target.value)}
              placeholder="Recipient name (optional)"
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-slate-900"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              value={singleBody}
              onChange={(e) => setSingleBody(e.target.value)}
              placeholder="Write your short SMS message..."
              className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-slate-900"
            />
            <button
              type="submit"
              disabled={sendingSingle}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#F5B700]" />
              {sendingSingle ? 'Sending...' : 'Send Now'}
            </button>
          </div>
        </form>
      )}

      {/* Broadcast Summary Banner */}
      {sendResult && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-slate-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              <strong>Done:</strong>{' '}
              <span className="text-emerald-700 font-bold">{sendResult.sent ?? 0} Sent</span> ·{' '}
              <span className="text-red-600 font-bold">{sendResult.failed ?? 0} Failed</span> ·{' '}
              <span className="text-slate-500 font-semibold">{sendResult.skipped ?? 0} Skipped</span>{' '}
              ({sendResult.total ?? 0} total)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSendResult(null)}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 3-STEP EFFORTLESS SMS SENDER */}
      <form onSubmit={handleBulkSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Step 1 & Step 2 */}
        <div className="lg:col-span-7 space-y-5">
          {/* STEP 1 */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                  1
                </span>
                <h2 className="text-sm font-bold text-slate-900">Who should receive this SMS?</h2>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 text-white text-[11px] font-semibold">
                <Users className="w-3 h-3 text-[#F5B700]" />
                {countingAudience ? '...' : `${audienceCount} Students`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AUDIENCE_OPTIONS.map((opt) => {
                const selected = audienceType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAudienceType(opt.value)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className={`text-[10px] mt-0.5 ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>

            {audienceType === 'BATCH' && (
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900"
              >
                <option value="">-- Select Class / Batch --</option>
                {(meta.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.section ? ` - ${c.section}` : ''}
                  </option>
                ))}
              </select>
            )}

            {audienceType === 'COURSE' && (
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900"
              >
                <option value="">-- Select Course --</option>
                {(Array.isArray(meta.courses) ? meta.courses : []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title || c.name}
                  </option>
                ))}
              </select>
            )}

            {audienceType === 'MANUAL' && (
              <div className="space-y-2">
                <textarea
                  rows={4}
                  value={manualPhones}
                  onChange={(e) => setManualPhones(e.target.value)}
                  placeholder="0771234567, 0712345678 or one per line"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:border-slate-900 focus:bg-white"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                        manualParsed.validNumbers.length > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-50 text-slate-500 border-slate-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          manualParsed.validNumbers.length > 0 ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      {manualParsed.validNumbers.length} valid unique{' '}
                      {manualParsed.validNumbers.length === 1 ? 'number' : 'numbers'} ready
                    </span>
                    {manualParsed.duplicateCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                        {manualParsed.duplicateCount} duplicate{manualParsed.duplicateCount === 1 ? '' : 's'} removed
                      </span>
                    )}
                    {manualParsed.invalidCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold">
                        {manualParsed.invalidCount} invalid skipped
                      </span>
                    )}
                  </div>
                  {manualPhones.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setManualPhones('')}
                      className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 px-2 py-0.5 rounded-md hover:bg-rose-50 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* STEP 2 */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                  2
                </span>
                <h2 className="text-sm font-bold text-slate-900">Write or pick a message</h2>
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={selectedTemplateId}
                  onChange={(e) => handleSelectTemplate(e.target.value)}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700"
                >
                  <option value="">Saved Templates...</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
                {selectedTemplateId && (
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(Number(selectedTemplateId))}
                    title="Delete template"
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowSaveTemplate((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save
                </button>
              </div>
            </div>

            {showSaveTemplate && (
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="text"
                  value={newTemplateTitle}
                  onChange={(e) => setNewTemplateTitle(e.target.value)}
                  placeholder="Template name (e.g. Holiday Notice)"
                  className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                />
                <button
                  type="button"
                  disabled={savingTemplate}
                  onClick={handleSaveTemplate}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingTemplate ? 'Saving...' : 'Save'}
                </button>
              </div>
            )}

            {/* 4 One-Click Plain Text Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              {MESSAGE_PRESETS.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <textarea
              ref={textareaRef}
              rows={5}
              value={messageBody}
              onChange={(e) => {
                setMessageBody(e.target.value);
                if (activePresetId) setActivePresetId('');
              }}
              placeholder="Type your SMS normally like a WhatsApp message..."
              className="w-full px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white"
            />

            {/* Collapsible Advanced Personalization Toggle */}
            <div className="border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowAdvancedVars((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {showAdvancedVars ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                Customize with student details (Advanced)
              </button>

              {showAdvancedVars && (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-500 mr-1">Tap to personalize:</span>
                    {VARIABLE_CHIPS.map((chip) => (
                      <button
                        key={chip.token}
                        type="button"
                        onClick={() => insertVariable(chip.token)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-900 hover:text-white text-[11px] font-semibold text-slate-700 transition-colors cursor-pointer"
                      >
                        + {chip.label}
                      </button>
                    ))}
                  </div>

                  {(messageBody.includes('{date}') ||
                    messageBody.includes('{nextDate}') ||
                    messageBody.includes('{link}') ||
                    messageBody.includes('{course}') ||
                    messageBody.includes('{password}')) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                      {messageBody.includes('{date}') && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date</label>
                          <input
                            type="date"
                            value={varDate}
                            onChange={(e) => setVarDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                      )}
                      {messageBody.includes('{nextDate}') && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Next Date</label>
                          <input
                            type="text"
                            value={varNextDate}
                            onChange={(e) => setVarNextDate(e.target.value)}
                            placeholder="e.g. Monday 10 AM"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                      )}
                      {messageBody.includes('{course}') && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Course Name</label>
                          <input
                            type="text"
                            value={varCourse}
                            onChange={(e) => setVarCourse(e.target.value)}
                            placeholder="e.g. A/L Physics"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                      )}
                      {messageBody.includes('{link}') && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Portal Link</label>
                          <input
                            type="text"
                            value={varLink}
                            onChange={(e) => setVarLink(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                      )}
                      {messageBody.includes('{password}') && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Default Password</label>
                          <input
                            type="text"
                            value={varPassword}
                            onChange={(e) => setVarPassword(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Step 3 (Review & Send) */}
        <div className="lg:col-span-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 sticky top-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                  3
                </span>
                <h2 className="text-sm font-bold text-slate-900">Review & Send</h2>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <Smartphone className="w-3.5 h-3.5" />
                Phone Preview
              </span>
            </div>

            {/* Clean Phone SMS Bubble Preview */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
              <div className="inline-block max-w-full rounded-2xl rounded-tl-sm bg-white border border-slate-200 px-3.5 py-3 text-xs text-slate-900 leading-relaxed whitespace-pre-wrap shadow-xs">
                {formattedPreview}
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  {metrics.unicode ? 'Unicode (70 chars/SMS)' : 'Standard GSM-7 (160 chars/SMS)'}
                </span>
                <span className="font-mono font-semibold text-slate-700">
                  {metrics.len} chars · {metrics.segments} SMS
                </span>
              </div>
            </div>

            {/* Clear Cost Summary */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">People</div>
                <div className="text-base font-bold text-slate-900">{audienceCount}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Per Person</div>
                <div className="text-base font-bold text-slate-900">{metrics.segments} SMS</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-semibold text-slate-500 uppercase">Total Credits</div>
                <div className="text-base font-bold text-slate-900">{estimatedCredits}</div>
              </div>
            </div>

            {metrics.unicode && (
              <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Tamil/Sinhala/Emoji uses 70 chars per SMS credit. Plain English uses 160 chars.</span>
              </div>
            )}

            <button
              type="submit"
              disabled={sendingBulk || loadingMeta || audienceCount === 0 || !messageBody.trim()}
              className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4 text-[#F5B700]" />
              {sendingBulk
                ? 'Sending SMS...'
                : `Send SMS to ${audienceCount} ${audienceCount === 1 ? 'Student' : 'Students'}`}
            </button>
          </div>
        </div>
      </form>

      {/* RECENT DELIVERY LOGS */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-700" />
            <h2 className="text-sm font-bold text-slate-900">Recent SMS History</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              {['ALL', 'SENT', 'FAILED', 'SKIPPED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setLogsStatus(st);
                    setLogsPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    logsStatus === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => loadLogs(logsPage, logsStatus)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${logsLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={retryingFailed}
              onClick={handleRetryFailed}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 text-[#F5B700] ${retryingFailed ? 'animate-spin' : ''}`} />
              {retryingFailed ? 'Retrying...' : 'Retry Failed'}
            </button>
          </div>
        </div>

        <div className="max-h-[420px] overflow-y-auto overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50">
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <th className="py-2.5 px-4">Recipient</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Message</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {logsLoading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Loading history...
                  </td>
                </tr>
              ) : !Array.isArray(logs) || logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No SMS sent yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{log.recipientName || '—'}</div>
                      <div className="font-mono text-[11px] text-slate-500">{log.recipientPhone}</div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-semibold">
                        {log.triggerType}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 max-w-md" title={log.message}>
                      <div className="text-slate-700 line-clamp-2 whitespace-pre-wrap">
                        {extractSmsBodyPreview(log.message)}
                      </div>
                      {log.errorMessage && (
                        <div className="text-[11px] text-red-600 mt-0.5">{log.errorMessage}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          log.status === 'SENT'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : log.status === 'FAILED'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {log.status === 'SENT' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : log.status === 'FAILED' ? (
                          <XCircle className="w-3 h-3" />
                        ) : (
                          <FileText className="w-3 h-3" />
                        )}
                        {log.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-slate-500">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {logsPagination.totalPages > 1 && (
          <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {logsPage} of {logsPagination.totalPages} ({logsPagination.total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={logsPage <= 1}
                onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={logsPage >= logsPagination.totalPages}
                onClick={() => setLogsPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal for 100+ recipients */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Confirm Large SMS Broadcast</h3>
                <p className="text-xs text-slate-500">You are about to message {audienceCount} students.</p>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <div>
                Recipients: <strong className="text-slate-900">{audienceCount}</strong>
              </div>
              <div>
                SMS per student: <strong className="text-slate-900">{metrics.segments}</strong>
              </div>
              <div>
                Estimated Credits: <strong className="text-slate-900">{estimatedCredits}</strong>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeBulkSend}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                Confirm & Send Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
