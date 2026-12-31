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
  Sparkles,
  Trash2,
  Plus,
  History,
  Zap,
  Phone,
  CalendarOff,
  Receipt,
  UserPlus,
} from 'lucide-react';

const VARIABLE_CHIPS = [
  '{name}',
  '{email}',
  '{password}',
  '{course}',
  '{link}',
  '{date}',
  '{nextDate}',
  '{fee}',
];

const AUDIENCE_OPTIONS = [
  { value: 'ALL_ACTIVE', label: 'All Active Students' },
  { value: 'NEW_STUDENTS', label: 'New Students (Unwelcomed)' },
  { value: 'UNPAID_FEES', label: 'Unpaid Fee Students' },
  { value: 'BATCH', label: 'Specific Batch / Class' },
  { value: 'COURSE', label: 'Specific Course / Subject' },
  { value: 'MANUAL', label: 'Manual Phone Numbers' },
];

// GSM-7 basic character set check (Tamil/Sinhala/Emoji triggers UCS-2 70-char encoding)
function isUnicodeSms(text) {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code > 127) return true;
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

function toUnicodeBold(text) {
  return String(text || '')
    .split('')
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d400 + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d41a + (code - 97));
      if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7ce + (code - 48));
      return ch;
    })
    .join('');
}

function formatPreview(instituteName, body) {
  const cleanName = String(instituteName || 'EduNexa').trim() || 'EduNexa';
  const boldName = toUnicodeBold(cleanName);
  const cleanBody = String(body || '').trim();
  return `${boldName}\n${cleanBody || 'Your message will appear here...'}\n\nSent by ${cleanName}`;
}

export default function SmsBroadcastPage() {
  const { institute } = useAuth();
  const [activeTab, setActiveTab] = useState('composer'); // composer | quick | single | logs

  // Meta & templates
  const [meta, setMeta] = useState({
    instituteName: institute?.name || 'EduNexa',
    notifyConfigured: true,
    classes: [],
    subjects: [],
    counts: { activeStudents: 0, unwelcomedStudents: 0, unpaidStudents: 0 },
  });
  const [templates, setTemplates] = useState([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  // Composer state
  const [audienceType, setAudienceType] = useState('ALL_ACTIVE');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [manualPhones, setManualPhones] = useState('');
  const [audienceCount, setAudienceCount] = useState(0);
  const [countingAudience, setCountingAudience] = useState(false);

  const [messageBody, setMessageBody] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Optional custom variable values
  const [varDate, setVarDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [varNextDate, setVarNextDate] = useState('');
  const [varLink, setVarLink] = useState('https://edunexa.lk/login');
  const [varCourse, setVarCourse] = useState('');
  const [varPassword, setVarPassword] = useState('Student123!');

  // Sending state & feedback
  const [sendingBulk, setSendingBulk] = useState(false);
  const [confirmModal, setConfirmModal] = useState(false);
  const [sendResult, setSendResult] = useState(null);
  const [toast, setToast] = useState({ msg: '', type: 'success' });

  // Quick 1-click actions state
  const [quickLoading, setQuickLoading] = useState(''); // welcome | fees | cancelled
  const [cancelClassId, setCancelClassId] = useState('');
  const [cancelDate, setCancelDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cancelNextDate, setCancelNextDate] = useState('');
  const [welcomePassword, setWelcomePassword] = useState('Student123!');
  const [feeLink, setFeeLink] = useState('https://edunexa.lk/login');

  // Single SMS state
  const [singlePhone, setSinglePhone] = useState('');
  const [singleName, setSingleName] = useState('');
  const [singleBody, setSingleBody] = useState('');
  const [sendingSingle, setSendingSingle] = useState(false);

  // Logs state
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
        setMeta(metaRes.data);
      }
      if (tplRes?.success) {
        setTemplates(tplRes.data || []);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load SMS configuration', 'error');
    } finally {
      setLoadingMeta(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadMetaAndTemplates();
  }, [loadMetaAndTemplates]);

  // Update recipient count whenever audience changes
  useEffect(() => {
    if (audienceType === 'MANUAL') {
      const parsed = manualPhones
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      setAudienceCount(parsed.length);
      return;
    }

    let cancelled = false;
    const fetchCount = async () => {
      setCountingAudience(true);
      try {
        const params = new URLSearchParams({ audienceType });
        if (audienceType === 'BATCH' && selectedClassId) params.set('classId', selectedClassId);
        if (audienceType === 'COURSE' && selectedSubjectId) params.set('subjectId', selectedSubjectId);
        const res = await apiRequest(`/sms/audience-count?${params.toString()}`);
        if (!cancelled && res?.success) {
          setAudienceCount(res.data?.count ?? 0);
        }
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
  }, [audienceType, selectedClassId, selectedSubjectId, manualPhones]);

  const loadLogs = useCallback(
    async (page = 1, status = logsStatus) => {
      setLogsLoading(true);
      try {
        const params = new URLSearchParams({ page: String(page), limit: '25' });
        if (status && status !== 'ALL') params.set('status', status);
        const res = await apiRequest(`/sms/logs?${params.toString()}`);
        if (res?.success) {
          setLogs(res.data || []);
          setLogsPagination(res.pagination || { total: 0, totalPages: 1 });
        }
      } catch (err) {
        showToast(err.message || 'Failed to load SMS logs', 'error');
      } finally {
        setLogsLoading(false);
      }
    },
    [logsStatus, showToast]
  );

  useEffect(() => {
    if (activeTab === 'logs') {
      loadLogs(logsPage, logsStatus);
    }
  }, [activeTab, logsPage, logsStatus, loadLogs]);

  // Sample rendered preview
  const sampleRenderedBody = useMemo(() => {
    let txt = messageBody || '';
    const sampleMap = {
      '{name}': 'Amina Perera',
      '{email}': 'amina@student.lk',
      '{password}': varPassword || 'Student123!',
      '{course}': varCourse || 'A/L Physics',
      '{link}': varLink || 'https://edunexa.lk/login',
      '{date}': varDate || '2026-05-01',
      '{nextDate}': varNextDate || '2026-05-04',
      '{fee}': 'LKR 3,500',
    };
    for (const [k, v] of Object.entries(sampleMap)) {
      txt = txt.split(k).join(v);
    }
    return txt;
  }, [messageBody, varPassword, varCourse, varLink, varDate, varNextDate]);

  const formattedPreview = useMemo(
    () => formatPreview(meta.instituteName || institute?.name, sampleRenderedBody),
    [meta.instituteName, institute?.name, sampleRenderedBody]
  );

  const metrics = useMemo(() => calcSmsMetrics(formattedPreview), [formattedPreview]);
  const estimatedCredits = metrics.segments * (audienceCount || 0);

  const insertVariable = (token) => {
    const el = textareaRef.current;
    if (!el) {
      setMessageBody((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`);
      return;
    }
    const start = el.selectionStart ?? messageBody.length;
    const end = el.selectionEnd ?? messageBody.length;
    const next = messageBody.slice(0, start) + token + messageBody.slice(end);
    setMessageBody(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    }, 0);
  };

  const handleSelectTemplate = (tplId) => {
    setSelectedTemplateId(tplId);
    const found = templates.find((t) => String(t.id) === String(tplId));
    if (found) {
      setMessageBody(found.body);
    }
  };

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    if (!newTemplateTitle.trim() || !messageBody.trim()) {
      showToast('Template title and message body are required.', 'error');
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
      const manualList =
        audienceType === 'MANUAL'
          ? manualPhones
              .split(/[\n,;]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined;

      const res = await apiRequest('/sms/bulk', {
        method: 'POST',
        body: JSON.stringify({
          audienceType,
          classId: audienceType === 'BATCH' ? selectedClassId : undefined,
          subjectId: audienceType === 'COURSE' ? selectedSubjectId : undefined,
          manualPhones: manualList,
          message: messageBody.trim(),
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
        showToast(res.message || 'Bulk SMS completed');
        loadMetaAndTemplates();
      }
    } catch (err) {
      showToast(err.message || 'Bulk SMS failed', 'error');
    } finally {
      setSendingBulk(false);
    }
  };

  const handleBulkSubmit = (e) => {
    e.preventDefault();
    if (!messageBody.trim()) {
      showToast('Please enter a message before sending.', 'error');
      return;
    }
    if (audienceCount <= 0) {
      showToast('No recipients found for the selected audience.', 'error');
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
        body: JSON.stringify({ defaultPassword: welcomePassword, link: varLink }),
      });
      if (res?.success) {
        setSendResult(res.data);
        showToast(res.message || 'Welcome SMS sent');
        loadMetaAndTemplates();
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
        body: JSON.stringify({ link: feeLink }),
      });
      if (res?.success) {
        setSendResult(res.data);
        showToast(res.message || 'Fee reminders sent');
        loadMetaAndTemplates();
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
          classId: cancelClassId || undefined,
          date: cancelDate,
          nextDate: cancelNextDate || 'next scheduled session',
        }),
      });
      if (res?.success) {
        setSendResult(res.data);
        showToast(res.message || 'Class cancellation SMS sent');
      }
    } catch (err) {
      showToast(err.message || 'Failed to send class cancellation SMS', 'error');
    } finally {
      setQuickLoading('');
    }
  };

  const handleSingleSend = async (e) => {
    e.preventDefault();
    if (!singlePhone.trim() || !singleBody.trim()) {
      showToast('Phone number and message are required.', 'error');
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
        showToast(res.message || 'Retry complete');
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

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">SMS Broadcast & Alerts</h1>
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
              {meta.notifyConfigured ? 'Notify.lk Connected' : 'Notify.lk Not Configured'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            All outgoing messages are branded automatically with header{' '}
            <span className="font-semibold text-slate-900">
              {toUnicodeBold(meta.instituteName || institute?.name || 'EduNexa')}
            </span>{' '}
            and footer <span className="font-medium text-slate-700">Sent by {meta.instituteName || institute?.name || 'EduNexa'}</span>.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 shrink-0">
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-base font-bold text-slate-900">{meta.counts?.activeStudents ?? 0}</div>
            <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Active</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-base font-bold text-slate-900">{meta.counts?.unwelcomedStudents ?? 0}</div>
            <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">New</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div className="text-base font-bold text-slate-900">{meta.counts?.unpaidStudents ?? 0}</div>
            <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Unpaid</div>
          </div>
        </div>
      </div>

      {/* Send Result Summary Banner */}
      {sendResult && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="text-sm text-slate-800">
              <span className="font-semibold">Broadcast Summary:</span>{' '}
              <span className="text-emerald-700 font-semibold">{sendResult.sent ?? 0} Sent</span> ·{' '}
              <span className="text-red-600 font-semibold">{sendResult.failed ?? 0} Failed</span> ·{' '}
              <span className="text-slate-500 font-semibold">{sendResult.skipped ?? 0} Skipped</span>{' '}
              <span className="text-slate-400">({sendResult.total ?? 0} total)</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSendResult(null)}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'composer', label: 'Bulk Composer', icon: Send },
          { id: 'quick', label: '1-Click Actions', icon: Zap },
          { id: 'single', label: 'Quick Manual SMS', icon: Phone },
          { id: 'logs', label: 'Delivery Logs', icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BULK COMPOSER */}
      {activeTab === 'composer' && (
        <form onSubmit={handleBulkSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Audience + Composer */}
          <div className="lg:col-span-7 space-y-5">
            {/* Audience Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-700" />
                  1. Select Audience
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 text-white text-[11px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
                  {countingAudience ? 'Counting...' : `${audienceCount} Recipients`}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {AUDIENCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAudienceType(opt.value)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold text-left border transition-colors cursor-pointer ${
                      audienceType === opt.value
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {audienceType === 'BATCH' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Choose Batch / Class</label>
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900"
                  >
                    <option value="">-- Select Class --</option>
                    {(meta.classes || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.section ? ` - ${c.section}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {audienceType === 'COURSE' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Choose Course / Subject</label>
                  <select
                    value={selectedSubjectId}
                    onChange={(e) => setSelectedSubjectId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900"
                  >
                    <option value="">-- Select Subject --</option>
                    {(meta.subjects || []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.code ? ` (${s.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {audienceType === 'MANUAL' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Manual Phone Numbers (comma or new line separated)
                  </label>
                  <textarea
                    rows={3}
                    value={manualPhones}
                    onChange={(e) => setManualPhones(e.target.value)}
                    placeholder={'0771234567\n0712345678, +94761234567'}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:border-slate-900"
                  />
                </div>
              )}
            </div>

            {/* Message Composer Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-slate-700" />
                  2. Compose Message
                </h2>

                <div className="flex items-center gap-2">
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => handleSelectTemplate(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-900"
                  >
                    <option value="">Load Saved Template...</option>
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
                      title="Delete selected template"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 cursor-pointer"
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
                <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <input
                    type="text"
                    value={newTemplateTitle}
                    onChange={(e) => setNewTemplateTitle(e.target.value)}
                    placeholder="Template title (e.g. Monthly Fee Reminder)"
                    className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-slate-900"
                  />
                  <button
                    type="button"
                    disabled={savingTemplate}
                    onClick={handleSaveTemplate}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingTemplate ? 'Saving...' : 'Save Template'}
                  </button>
                </div>
              )}

              {/* Clickable Variable Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">Insert variable:</span>
                {VARIABLE_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => insertVariable(chip)}
                    className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-900 hover:text-white text-[11px] font-mono font-semibold text-slate-700 transition-colors cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <textarea
                ref={textareaRef}
                rows={5}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                placeholder="Hi {name}, classes resume on {date}. Check your timetable at {link}"
                className="w-full px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white"
              />

              {/* Dynamic Variable Inputs (shown when token is present in body) */}
              {(messageBody.includes('{date}') ||
                messageBody.includes('{nextDate}') ||
                messageBody.includes('{link}') ||
                messageBody.includes('{course}') ||
                messageBody.includes('{password}')) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  {messageBody.includes('{date}') && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">{'{date}'}</label>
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
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">{'{nextDate}'}</label>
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
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">{'{course}'}</label>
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
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">{'{link}'}</label>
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
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">{'{password}'}</label>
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

              <div className="flex items-center justify-between pt-2">
                <div className="text-xs text-slate-500">
                  Encoding:{' '}
                  <span className="font-semibold text-slate-800">
                    {metrics.unicode ? 'Unicode / Tamil (70 chars/credit)' : 'Standard GSM (160 chars/credit)'}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={sendingBulk || loadingMeta || audienceCount === 0}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[#F5B700]" />
                  {sendingBulk ? 'Sending Broadcast...' : `Send to ${audienceCount} Recipients`}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Live Preview & Credit Counter */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 sticky top-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#F5B700]" />
                  Live SMS Preview
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  {metrics.len} chars · {metrics.segments} seg
                </span>
              </div>

              <div className="rounded-2xl bg-slate-900 text-slate-100 p-4 font-sans text-xs leading-relaxed whitespace-pre-wrap border border-slate-800 shadow-inner min-h-[140px]">
                {formattedPreview}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Recipients</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5">{audienceCount}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">SMS / User</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5">{metrics.segments}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Est. Credits</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5">{estimatedCredits}</div>
                </div>
              </div>

              {metrics.unicode && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Unicode (Tamil/Sinhala/Emoji) detected. SMS segments are counted at 70 chars per credit instead of
                    160.
                  </span>
                </div>
              )}
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: 1-CLICK QUICK ACTIONS */}
      {activeTab === 'quick' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1: Quick Welcome Credentials */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <UserPlus className="w-5 h-5 text-[#F5B700]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Quick Welcome Credentials</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Send login email, password, and portal link to{' '}
                  <strong className="text-slate-800">{meta.counts?.unwelcomedStudents ?? 0}</strong> new students who
                  have not received a welcome SMS yet.
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Default Password Label</label>
                <input
                  type="text"
                  value={welcomePassword}
                  onChange={(e) => setWelcomePassword(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={quickLoading === 'welcome' || (meta.counts?.unwelcomedStudents ?? 0) === 0}
              onClick={handleQuickWelcome}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {quickLoading === 'welcome'
                ? 'Sending...'
                : `Send Welcome SMS (${meta.counts?.unwelcomedStudents ?? 0})`}
            </button>
          </div>

          {/* Card 2: Month-End Unpaid Fee Reminder */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <Receipt className="w-5 h-5 text-[#F5B700]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Month-End Unpaid Reminder</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Automatically send each unpaid student their exact due balance (<code>{'{fee}'}</code>) and portal
                  link. Target: <strong className="text-slate-800">{meta.counts?.unpaidStudents ?? 0}</strong> students.
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Portal / Payment Link</label>
                <input
                  type="text"
                  value={feeLink}
                  onChange={(e) => setFeeLink(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={quickLoading === 'fees' || (meta.counts?.unpaidStudents ?? 0) === 0}
              onClick={handleQuickFeeReminders}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {quickLoading === 'fees'
                ? 'Sending...'
                : `Send Fee Reminders (${meta.counts?.unpaidStudents ?? 0})`}
            </button>
          </div>

          {/* Card 3: No Class Today */}
          <form
            onSubmit={handleQuickClassCancelled}
            className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <CalendarOff className="w-5 h-5 text-[#F5B700]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">No Class Today Alert</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Instantly notify a batch (or all active students) about a cancelled class and the next session date.
                </p>
              </div>
              <div className="space-y-2">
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
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={cancelDate}
                    onChange={(e) => setCancelDate(e.target.value)}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                  <input
                    type="text"
                    value={cancelNextDate}
                    onChange={(e) => setCancelNextDate(e.target.value)}
                    placeholder="Next date"
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={quickLoading === 'cancelled'}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {quickLoading === 'cancelled' ? 'Sending...' : 'Broadcast Class Cancelled'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: QUICK SINGLE MANUAL SMS */}
      {activeTab === 'single' && (
        <form
          onSubmit={handleSingleSend}
          className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl space-y-4"
        >
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Phone className="w-4 h-4 text-slate-700" />
            Send Quick Single SMS
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number *</label>
              <input
                type="text"
                required
                value={singlePhone}
                onChange={(e) => setSinglePhone(e.target.value)}
                placeholder="0771234567"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient Name (optional)</label>
              <input
                type="text"
                value={singleName}
                onChange={(e) => setSingleName(e.target.value)}
                placeholder="e.g. Amina Perera"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Message *</label>
            <textarea
              rows={4}
              required
              value={singleBody}
              onChange={(e) => setSingleBody(e.target.value)}
              placeholder="Write your message..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={sendingSingle}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#F5B700]" />
              {sendingSingle ? 'Sending...' : 'Send SMS Now'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: DELIVERY LOGS */}
      {activeTab === 'logs' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {['ALL', 'SENT', 'FAILED', 'SKIPPED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setLogsStatus(st);
                    setLogsPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    logsStatus === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => loadLogs(logsPage, logsStatus)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                disabled={retryingFailed}
                onClick={handleRetryFailed}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#F5B700] ${retryingFailed ? 'animate-spin' : ''}`} />
                {retryingFailed ? 'Retrying...' : 'Retry Failed'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th className="py-3 px-4">Recipient</th>
                  <th className="py-3 px-4">Trigger</th>
                  <th className="py-3 px-4">Message</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {logsLoading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      Loading SMS logs...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      No SMS delivery logs found.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{log.recipientName || '—'}</div>
                        <div className="font-mono text-[11px] text-slate-500">{log.recipientPhone}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[10px] font-semibold">
                          {log.triggerType}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="text-slate-700 line-clamp-2 whitespace-pre-wrap">{log.message}</div>
                        {log.errorMessage && (
                          <div className="text-[11px] text-red-600 mt-0.5">{log.errorMessage}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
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
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500">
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
                Page {logsPage} of {logsPagination.totalPages} ({logsPagination.total} records)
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
      )}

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
                <p className="text-xs text-slate-500">Please review before sending to 100+ recipients.</p>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <div>
                Recipients: <strong className="text-slate-900">{audienceCount}</strong>
              </div>
              <div>
                Segments per SMS: <strong className="text-slate-900">{metrics.segments}</strong>
              </div>
              <div>
                Estimated Notify.lk Credits: <strong className="text-slate-900">{estimatedCredits}</strong>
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
