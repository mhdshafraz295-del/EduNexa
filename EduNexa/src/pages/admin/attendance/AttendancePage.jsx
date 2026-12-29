import React, { useState, useEffect } from 'react';
import { apiRequest, resolveMediaUrl } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import { resolveInstituteLogoUrl } from '../../../components/common/InstituteBrandingHeader';
import {
  UserCheck,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  HelpCircle,
  Search,
  Filter,
  Save,
  Trash2,
  Edit,
  Eye,
  BarChart3,
  TrendingUp,
  Users,
  GraduationCap,
  BookOpen,
  Sparkles,
  RefreshCw,
  FileSpreadsheet,
  Printer,
  ChevronRight,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function loadImageAsDataUrl(url, timeoutMs = 5000) {
  if (!url || typeof url !== 'string') return null;
  if (url.startsWith('data:')) return url;

  // Attempt 1: fetch -> Blob -> FileReader (cleanest for CORS-enabled R2/API URLs)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(url, { mode: 'cors', signal: controller.signal });
    clearTimeout(timer);
    if (response.ok) {
      const blob = await response.blob();
      if (blob && blob.type.startsWith('image/')) {
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
        if (dataUrl) return dataUrl;
      }
    }
  } catch {
    // Fall through to canvas fallback
  }

  // Attempt 2: HTMLImageElement with crossOrigin = "anonymous" -> canvas.toDataURL
  return new Promise((resolve) => {
    let settled = false;
    const done = (result) => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width || 128;
          canvas.height = img.naturalHeight || img.height || 128;
          const ctx = canvas.getContext('2d');
          if (!ctx) return done(null);
          ctx.drawImage(img, 0, 0);
          done(canvas.toDataURL('image/png'));
        } catch {
          done(null);
        }
      };
      img.onerror = () => {
        clearTimeout(timer);
        done(null);
      };
      img.src = url;
    } catch {
      clearTimeout(timer);
      done(null);
    }
  });
}

export default function AttendancePage() {
  const { institute: authInstitute } = useAuth();
  const [activeTab, setActiveTab] = useState('MARK'); // 'MARK' | 'HISTORY' | 'ANALYTICS'

  // Academic dependencies
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  // Mark Attendance Form State
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState('');
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [sessionNotes, setSessionNotes] = useState('');
  const [students, setStudents] = useState([]);
  const [isExistingSession, setIsExistingSession] = useState(false);
  const [existingSessionId, setExistingSessionId] = useState(null);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [searchStudentQuery, setSearchStudentQuery] = useState('');
  const [saveSuccessMessage, setSaveSuccessMessage] = useState('');
  const [saveErrorMessage, setSaveErrorMessage] = useState('');

  // History State
  const [sessions, setSessions] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyClassFilter, setHistoryClassFilter] = useState('');
  const [selectedSessionDetail, setSelectedSessionDetail] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  // Analytics State
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Export Register State
  const [exportScope, setExportScope] = useState('monthly'); // 'daily' | 'monthly'
  const [exportMonth, setExportMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [exportingFormat, setExportingFormat] = useState(null); // 'csv' | 'pdf' | null

  const lowAttendanceCount = students.filter((s) => s.insights?.isLowAttendance).length;

  const handleExportRegister = async (format) => {
    if (!selectedClassId) {
      setSaveErrorMessage('Please select a class before exporting the attendance register.');
      return;
    }
    setExportingFormat(format);
    setSaveErrorMessage('');

    // Open print window synchronously on user click for PDF to avoid popup blockers
    let printWin = null;
    if (format === 'pdf') {
      printWin = window.open('', '_blank', 'width=980,height=740');
      if (!printWin) {
        setExportingFormat(null);
        setSaveErrorMessage('Please allow pop-ups to print/save the PDF report.');
        return;
      }
      printWin.document.write(
        '<!doctype html><html><body style="font-family:system-ui,sans-serif;padding:32px;color:#475569;">Preparing Attendance Register PDF...</body></html>'
      );
    }

    try {
      let url = `/attendance/export-register?classId=${selectedClassId}&scope=${exportScope}`;
      if (exportScope === 'daily') url += `&date=${attendanceDate}`;
      else url += `&month=${exportMonth}`;
      if (selectedSubjectId) url += `&subjectId=${selectedSubjectId}`;
      if (selectedAcademicYearId) url += `&academicYearId=${selectedAcademicYearId}`;

      const res = await apiRequest(url);
      if (!res.success || !res.data) {
        throw new Error(res.message || 'Failed to generate attendance register.');
      }

      const {
        className,
        periodLabel,
        totalClassSessions,
        rows,
        institute: reportInstitute,
        academicYearName,
      } = res.data;

      if (format === 'csv') {
        const headers = [
          'Roll No',
          'Student Name',
          'Present',
          'Absent',
          'Late',
          'Excused',
          'Total Sessions',
          'Attendance %',
          'Alert',
          'Joined Via',
        ];
        const escapeCsv = (val) => {
          const str = String(val ?? '');
          return str.includes(',') || str.includes('"') || str.includes('\n')
            ? `"${str.replace(/"/g, '""')}"`
            : str;
        };
        const csvLines = [
          headers.join(','),
          ...rows.map((r) =>
            [
              r.rollNo,
              r.name,
              r.presentCount,
              r.absentCount,
              r.lateCount,
              r.excusedCount,
              r.totalSessions,
              `${r.attendanceRate}%`,
              r.isLowAttendance ? 'Low Attendance' : 'OK',
              r.joinedVia,
            ]
              .map(escapeCsv)
              .join(',')
          ),
        ];
        const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
          type: 'text/csv;charset=utf-8;',
        });
        const downloadUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = `attendance_${className.replace(/[^a-zA-Z0-9]+/g, '_')}_${periodLabel}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(downloadUrl);
        setSaveSuccessMessage(`CSV attendance register (${periodLabel}) downloaded.`);
      } else {
        const effectiveInstitute = reportInstitute || authInstitute || {};
        const instituteName = effectiveInstitute?.name?.trim() || 'Institute';
        const rawLogoUrl = resolveInstituteLogoUrl(
          effectiveInstitute?.logo,
          effectiveInstitute?.updatedAt,
          effectiveInstitute?.id
        );
        const resolvedLogoUrl = rawLogoUrl ? resolveMediaUrl(rawLogoUrl) : null;
        const logoDataUrl = resolvedLogoUrl ? await loadImageAsDataUrl(resolvedLogoUrl) : null;

        const selectedYearObj = academicYears.find(
          (y) => String(y.id) === String(selectedAcademicYearId)
        );
        const academicYearLabel = academicYearName || selectedYearObj?.name || 'Current Session';
        const scopeDisplay = exportScope === 'daily' ? 'Daily' : 'Monthly';

        const tableRowsHtml = rows
          .map(
            (r) => `
            <tr>
              <td>${escapeHtml(r.rollNo)}</td>
              <td><strong>${escapeHtml(r.name)}</strong>${
              r.isLowAttendance
                ? ' <span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:4px;background:#fee2e2;color:#b91c1c;font-size:10px;font-weight:700;">Low Attendance</span>'
                : ''
            }</td>
              <td style="text-align:center;">${r.presentCount}</td>
              <td style="text-align:center;">${r.absentCount}</td>
              <td style="text-align:center;">${r.lateCount}</td>
              <td style="text-align:center;">${r.excusedCount}</td>
              <td style="text-align:center;"><strong>${r.attendanceRate}%</strong></td>
              <td style="text-align:center;">${escapeHtml(r.joinedVia)}</td>
            </tr>`
          )
          .join('');

        const logoMarkup = logoDataUrl
          ? `<div class="header-logo-wrap"><img src="${logoDataUrl}" alt="${escapeHtml(
              instituteName
            )} Logo" class="header-logo" /></div>`
          : '';

        printWin.document.open();
        printWin.document.write(`
          <!doctype html>
          <html>
            <head>
              <title>Attendance Register - ${escapeHtml(instituteName)} - ${escapeHtml(className)} (${escapeHtml(periodLabel)})</title>
              <style>
                * { box-sizing: border-box; }
                body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 28px; margin: 0; }
                .report-header { display: flex; align-items: center; gap: 16px; padding-bottom: 16px; margin-bottom: 18px; border-bottom: 2px solid #0f172a; }
                .header-logo-wrap { flex-shrink: 0; width: 64px; height: 64px; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff; display: flex; align-items: center; justify-content: center; padding: 4px; overflow: hidden; }
                .header-logo { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
                .header-info { flex: 1; min-width: 0; }
                .institute-name { font-size: 21px; font-weight: 800; color: #0f172a; margin: 0 0 2px; letter-spacing: -0.02em; }
                .report-title { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #b45309; margin: 0 0 8px; }
                .meta-grid { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 12px; color: #475569; }
                .meta-item strong { color: #0f172a; font-weight: 600; }
                table { width: 100%; border-collapse: collapse; font-size: 12px; }
                th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
                th { background: #f8fafc; font-weight: 700; text-transform: uppercase; font-size: 10px; color: #475569; }
                .report-footer { margin-top: 16px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
                @media print { body { padding: 12px; } }
              </style>
            </head>
            <body>
              <div class="report-header">
                ${logoMarkup}
                <div class="header-info">
                  <h1 class="institute-name">${escapeHtml(instituteName)}</h1>
                  <div class="report-title">Attendance Register</div>
                  <div class="meta-grid">
                    <span class="meta-item">Class / Section: <strong>${escapeHtml(className)}</strong></span>
                    <span class="meta-item">Academic Year: <strong>${escapeHtml(academicYearLabel)}</strong></span>
                    <span class="meta-item">Period: <strong>${escapeHtml(scopeDisplay)} (${escapeHtml(periodLabel)})</strong></span>
                    <span class="meta-item">Total Sessions: <strong>${totalClassSessions}</strong></span>
                  </div>
                </div>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Roll No</th>
                    <th>Student Name</th>
                    <th style="text-align:center;">Present</th>
                    <th style="text-align:center;">Absent</th>
                    <th style="text-align:center;">Late</th>
                    <th style="text-align:center;">Excused</th>
                    <th style="text-align:center;">Attendance %</th>
                    <th style="text-align:center;">Joined Via</th>
                  </tr>
                </thead>
                <tbody>${tableRowsHtml}</tbody>
              </table>
              <div class="report-footer">
                <span>Generated on ${escapeHtml(new Date().toLocaleString())}</span>
                <span>Total Students: ${rows.length}</span>
              </div>
              <script>window.onload = function() { setTimeout(function() { window.print(); }, 150); };</script>
            </body>
          </html>
        `);
        printWin.document.close();
      }
    } catch (err) {
      if (printWin && !printWin.closed) {
        printWin.close();
      }
      setSaveErrorMessage(err.message || 'Failed to export attendance register.');
    } finally {
      setExportingFormat(null);
    }
  };

  // 1. Fetch metadata on load
  useEffect(() => {
    fetchAcademicMetadata();
  }, []);

  const fetchAcademicMetadata = async () => {
    setLoadingMeta(true);
    try {
      const [clsData, subData, yrData] = await Promise.all([
        apiRequest('/academic/classes'),
        apiRequest('/academic/subjects'),
        apiRequest('/academic/years'),
      ]);

      if (clsData.success) {
        setClasses(clsData.data || []);
        if (clsData.data?.length > 0) {
          setSelectedClassId(clsData.data[0].id.toString());
        }
      }
      if (subData.success) setSubjects(subData.data || []);
      if (yrData.success) {
        setAcademicYears(yrData.data || []);
        const currentYear = yrData.data?.find((y) => y.isCurrent);
        if (currentYear) setSelectedAcademicYearId(currentYear.id.toString());
      }
    } catch (err) {
      console.error('Failed to load academic metadata:', err);
    } finally {
      setLoadingMeta(false);
    }
  };

  // 2. Fetch Students for Marking when Class/Subject/Date changes
  useEffect(() => {
    if (selectedClassId && attendanceDate) {
      fetchStudentsForMarking();
    }
  }, [selectedClassId, selectedSubjectId, attendanceDate, selectedAcademicYearId]);

  const fetchStudentsForMarking = async () => {
    setLoadingStudents(true);
    setSaveSuccessMessage('');
    setSaveErrorMessage('');
    try {
      let url = `/attendance/students-for-marking?classId=${selectedClassId}&date=${attendanceDate}`;
      if (selectedSubjectId) url += `&subjectId=${selectedSubjectId}`;
      if (selectedAcademicYearId) url += `&academicYearId=${selectedAcademicYearId}`;

      const json = await apiRequest(url);

      if (json.success) {
        setStudents(json.data.students || []);
        setIsExistingSession(json.data.isExistingSession);
        setExistingSessionId(json.data.existingSessionId);
        setSessionNotes(json.data.existingNotes || '');
      } else {
        setStudents([]);
        setSaveErrorMessage(json.message);
      }
    } catch (err) {
      console.error('Error fetching students:', err);
      setStudents([]);
      setSaveErrorMessage(err.message || 'Failed to connect to server.');
    } finally {
      setLoadingStudents(false);
    }
  };

  // 3. Fetch Attendance History
  const fetchAttendanceHistory = async () => {
    setLoadingHistory(true);
    try {
      let url = '/attendance/sessions';
      if (historyClassFilter) url += `?classId=${historyClassFilter}`;

      const json = await apiRequest(url);
      if (json.success) {
        setSessions(json.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch attendance history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'HISTORY') {
      fetchAttendanceHistory();
    } else if (activeTab === 'ANALYTICS') {
      fetchAttendanceAnalytics();
    }
  }, [activeTab, historyClassFilter]);

  // 4. Fetch Real Analytics
  const fetchAttendanceAnalytics = async () => {
    setLoadingAnalytics(true);
    try {
      const json = await apiRequest('/attendance/analytics');
      if (json.success) {
        setAnalyticsData(json.data);
      }
    } catch (err) {
      console.error('Failed to fetch attendance analytics:', err);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  // Bulk status toggles
  const handleBulkStatusChange = (status) => {
    setStudents((prev) => prev.map((s) => ({ ...s, status })));
  };

  const handleStudentStatusChange = (studentId, status) => {
    setStudents((prev) =>
      prev.map((s) => (s.studentId === studentId ? { ...s, status } : s))
    );
  };

  const handleStudentRemarkChange = (studentId, remark) => {
    setStudents((prev) =>
      prev.map((s) => (s.studentId === studentId ? { ...s, remark } : s))
    );
  };

  // Save Attendance Session
  const handleSaveAttendance = async (e) => {
    e.preventDefault();
    if (!selectedClassId || !attendanceDate || students.length === 0) {
      setSaveErrorMessage('Please select a class, date, and ensure students are loaded.');
      return;
    }

    setSavingAttendance(true);
    setSaveSuccessMessage('');
    setSaveErrorMessage('');

    try {
      const payload = {
        classId: parseInt(selectedClassId, 10),
        subjectId: selectedSubjectId ? parseInt(selectedSubjectId, 10) : null,
        academicYearId: selectedAcademicYearId ? parseInt(selectedAcademicYearId, 10) : null,
        date: attendanceDate,
        notes: sessionNotes,
        records: students.map((s) => ({
          studentId: s.studentId,
          status: s.status,
          remark: s.remark,
        })),
      };

      const json = await apiRequest('/attendance/sessions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (json.success) {
        setSaveSuccessMessage(json.message || 'Attendance saved successfully!');
        setIsExistingSession(true);
        setExistingSessionId(json.data?.id || existingSessionId);
      } else {
        setSaveErrorMessage(json.message || 'Failed to save attendance.');
      }
    } catch (err) {
      setSaveErrorMessage(err.message || 'Network error while saving attendance.');
    } finally {
      setSavingAttendance(false);
    }
  };

  // Delete Session
  const handleDeleteSession = async (sessionId) => {
    if (!window.confirm('Are you sure you want to delete this attendance session? This cannot be undone.')) {
      return;
    }

    try {
      const json = await apiRequest(`/attendance/sessions/${sessionId}`, {
        method: 'DELETE',
      });
      if (json.success) {
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        if (selectedSessionDetail?.id === sessionId) {
          setIsDetailModalOpen(false);
        }
      } else {
        alert(json.message || 'Failed to delete session.');
      }
    } catch (err) {
      alert(err.message || 'Network error while deleting session.');
    }
  };

  // Filter students for UI search
  const filteredStudents = students.filter(
    (s) =>
      s.name.toLowerCase().includes(searchStudentQuery.toLowerCase()) ||
      s.rollNo.toLowerCase().includes(searchStudentQuery.toLowerCase())
  );

  // Computed Live Stats for Mark Tab
  const totalCount = students.length;
  const presentCount = students.filter((s) => s.status === 'PRESENT').length;
  const absentCount = students.filter((s) => s.status === 'ABSENT').length;
  const lateCount = students.filter((s) => s.status === 'LATE').length;
  const excusedCount = students.filter((s) => s.status === 'EXCUSED').length;
  const currentAttendanceRate = totalCount > 0
    ? Math.round(((presentCount + lateCount) / totalCount) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <UserCheck className="w-5 h-5" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
              Attendance Module
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Attendance Management System
          </h1>
          <p className="text-sm text-slate-500 font-medium">
            Daily student roster marking, period-wise attendance, historical archives, and real analytics.
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center p-1.5 bg-slate-100/80 rounded-xl border border-slate-200/60 self-start sm:self-auto">
          <button
            onClick={() => setActiveTab('MARK')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'MARK'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-4 h-4 text-emerald-500" />
            Mark Roster
          </button>
          <button
            onClick={() => setActiveTab('HISTORY')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'HISTORY'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-4 h-4 text-blue-500" />
            History & Logs
          </button>
          <button
            onClick={() => setActiveTab('ANALYTICS')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'ANALYTICS'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-4 h-4 text-purple-500" />
            Analytics
          </button>
        </div>
      </div>

      {/* TAB 1: MARK ATTENDANCE */}
      {activeTab === 'MARK' && (
        <div className="space-y-6">
          {/* Controls Bar */}
          <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Filter className="w-4 h-4 text-slate-400" />
                Roster Selection & Export
              </h2>

              {/* Export Attendance Register Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={exportScope}
                  onChange={(e) => setExportScope(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  aria-label="Export Scope"
                >
                  <option value="monthly">Monthly Report</option>
                  <option value="daily">Daily Report</option>
                </select>
                {exportScope === 'monthly' && (
                  <input
                    type="month"
                    value={exportMonth}
                    onChange={(e) => setExportMonth(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                    aria-label="Export Month"
                  />
                )}
                <button
                  type="button"
                  disabled={!selectedClassId || exportingFormat !== null}
                  onClick={() => handleExportRegister('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{exportingFormat === 'csv' ? 'Exporting...' : 'Download CSV'}</span>
                </button>
                <button
                  type="button"
                  disabled={!selectedClassId || exportingFormat !== null}
                  onClick={() => handleExportRegister('pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#FFD978]" />
                  <span>{exportingFormat === 'pdf' ? 'Preparing...' : 'PDF Report'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Date */}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-400 mb-1">
                  Attendance Date *
                </label>
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
                />
              </div>

              {/* Class */}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-400 mb-1">
                  Class / Section *
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
                >
                  <option value="">-- Select Class --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.section ? `(${c.section})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Subject */}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-400 mb-1">
                  Subject (Optional / General)
                </label>
                <select
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
                >
                  <option value="">General Class (Full Day)</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>

              {/* Academic Year */}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-400 mb-1">
                  Academic Year
                </label>
                <select
                  value={selectedAcademicYearId}
                  onChange={(e) => setSelectedAcademicYearId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
                >
                  <option value="">Current Active Year</option>
                  {academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name} {y.isCurrent ? '(Active)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isExistingSession && (
              <div className="mt-4 p-3 bg-blue-50/80 border border-blue-200/80 rounded-xl flex items-center gap-3">
                <Info className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs font-medium text-blue-900">
                  <strong>Notice:</strong> An attendance session already exists for this date and class. Modifying statuses below and clicking Save will update the existing session records.
                </span>
              </div>
            )}
          </div>

          {/* Real-Time Live Stats Bar */}
          {totalCount > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-400 uppercase">Enrolled</span>
                <p className="text-xl font-black text-slate-900 mt-1">{totalCount}</p>
              </div>
              <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200/80 shadow-xs">
                <span className="text-xs font-bold text-emerald-600 uppercase">Present</span>
                <p className="text-xl font-black text-emerald-700 mt-1">{presentCount}</p>
              </div>
              <div className="p-4 bg-rose-50/60 rounded-xl border border-rose-200/80 shadow-xs">
                <span className="text-xs font-bold text-rose-600 uppercase">Absent</span>
                <p className="text-xl font-black text-rose-700 mt-1">{absentCount}</p>
              </div>
              <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200/80 shadow-xs">
                <span className="text-xs font-bold text-amber-600 uppercase">Late</span>
                <p className="text-xl font-black text-amber-700 mt-1">{lateCount}</p>
              </div>
              <div className="p-4 bg-blue-50/60 rounded-xl border border-blue-200/80 shadow-xs">
                <span className="text-xs font-bold text-blue-600 uppercase">Excused</span>
                <p className="text-xl font-black text-blue-700 mt-1">{excusedCount}</p>
              </div>
              <div className="p-4 bg-slate-900 text-white rounded-xl shadow-xs">
                <span className="text-xs font-bold text-slate-300 uppercase">Attendance Rate</span>
                <p className="text-xl font-black text-emerald-400 mt-1">{currentAttendanceRate}%</p>
              </div>
            </div>
          )}

          {/* Student Roster Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {/* Header & Quick Action Buttons */}
            <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search by student name or roll..."
                    value={searchStudentQuery}
                    onChange={(e) => setSearchStudentQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <span className="text-xs font-bold text-slate-400">
                  {filteredStudents.length} Students
                </span>
              </div>

              {/* Quick Bulk Actions */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase text-slate-400 mr-1">Mark All:</span>
                <button
                  type="button"
                  onClick={() => handleBulkStatusChange('PRESENT')}
                  className="px-2.5 py-1 text-xs font-bold bg-emerald-100 text-emerald-700 hover:bg-emerald-200 rounded-lg transition-all"
                >
                  All Present
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkStatusChange('ABSENT')}
                  className="px-2.5 py-1 text-xs font-bold bg-rose-100 text-rose-700 hover:bg-rose-200 rounded-lg transition-all"
                >
                  All Absent
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkStatusChange('LATE')}
                  className="px-2.5 py-1 text-xs font-bold bg-amber-100 text-amber-700 hover:bg-amber-200 rounded-lg transition-all"
                >
                  All Late
                </button>
              </div>
            </div>

            {/* Low Attendance Quick Insight Banner */}
            {lowAttendanceCount > 0 && (
              <div className="mx-4 mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    <strong>Quick Insight:</strong> {lowAttendanceCount}{' '}
                    {lowAttendanceCount === 1 ? 'student has' : 'students have'} Low Attendance (&lt;75% rate or 3+ consecutive absences).
                  </span>
                </div>
              </div>
            )}

            {/* Notification messages */}
            {saveSuccessMessage && (
              <div className="m-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                {saveSuccessMessage}
              </div>
            )}
            {saveErrorMessage && (
              <div className="m-4 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs font-semibold text-rose-800">
                <AlertCircle className="w-4 h-4 text-rose-600" />
                {saveErrorMessage}
              </div>
            )}

            {loadingStudents ? (
              <div className="p-12 text-center text-slate-400 flex flex-col items-center gap-3">
                <RefreshCw className="w-6 h-6 animate-spin text-emerald-500" />
                <span className="text-xs font-bold uppercase tracking-wider">Loading Enrolled Student Roster...</span>
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <Users className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p className="text-sm font-semibold text-slate-600">No enrolled students found for this class.</p>
                <p className="text-xs text-slate-400 mt-1">
                  Ensure active student enrollments exist in the Academics Hub.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100 text-slate-400 text-xs font-bold uppercase tracking-wider">
                      <th className="py-3 px-4"># Roll</th>
                      <th className="py-3 px-4">Student Name</th>
                      <th className="py-3 px-4 text-center">Attendance Status</th>
                      <th className="py-3 px-4">Remark / Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredStudents.map((st) => (
                      <tr key={st.studentId} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-mono text-xs font-bold text-slate-500">
                          {st.rollNo}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs uppercase shrink-0 border border-slate-200">
                              {st.name.slice(0, 2)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-bold text-slate-900 text-xs leading-snug">{st.name}</p>
                                {st.insights?.isLowAttendance && (
                                  <span
                                    title={`Attendance: ${st.insights.attendanceRate ?? 0}% • Consecutive Absences: ${st.insights.consecutiveAbsences || 0}`}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold"
                                  >
                                    <AlertCircle className="w-3 h-3 shrink-0" />
                                    Low Attendance
                                  </span>
                                )}
                                {st.markedVia === 'zoom_link' && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold">
                                    Zoom
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                                {st.admissionNumber && st.admissionNumber !== st.rollNo && (
                                  <span>Adm: {st.admissionNumber}</span>
                                )}
                                {st.insights?.totalSessions > 0 && (
                                  <span>
                                    Rate: <strong className={st.insights.attendanceRate < 75 ? 'text-rose-600' : 'text-slate-600'}>{st.insights.attendanceRate}%</strong>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            {/* PRESENT */}
                            <button
                              type="button"
                              onClick={() => handleStudentStatusChange(st.studentId, 'PRESENT')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                                st.status === 'PRESENT'
                                  ? 'bg-emerald-500 text-white shadow-xs'
                                  : 'bg-slate-100 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700'
                              }`}
                            >
                              Present
                            </button>

                            {/* ABSENT */}
                            <button
                              type="button"
                              onClick={() => handleStudentStatusChange(st.studentId, 'ABSENT')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                                st.status === 'ABSENT'
                                  ? 'bg-rose-500 text-white shadow-xs'
                                  : 'bg-slate-100 text-slate-500 hover:bg-rose-50 hover:text-rose-700'
                              }`}
                            >
                              Absent
                            </button>

                            {/* LATE */}
                            <button
                              type="button"
                              onClick={() => handleStudentStatusChange(st.studentId, 'LATE')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                                st.status === 'LATE'
                                  ? 'bg-amber-500 text-white shadow-xs'
                                  : 'bg-slate-100 text-slate-500 hover:bg-amber-50 hover:text-amber-700'
                              }`}
                            >
                              Late
                            </button>

                            {/* EXCUSED */}
                            <button
                              type="button"
                              onClick={() => handleStudentStatusChange(st.studentId, 'EXCUSED')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                                st.status === 'EXCUSED'
                                  ? 'bg-blue-500 text-white shadow-xs'
                                  : 'bg-slate-100 text-slate-500 hover:bg-blue-50 hover:text-blue-700'
                              }`}
                            >
                              Excused
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            placeholder="Optional remark (e.g. sick leave)"
                            value={st.remark || ''}
                            onChange={(e) => handleStudentRemarkChange(st.studentId, e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:border-emerald-500"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Session Notes & Save Button */}
            {filteredStudents.length > 0 && (
              <div className="p-4 sm:p-6 bg-slate-50/60 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="w-full sm:w-1/2">
                  <label className="block text-xs font-bold uppercase text-slate-400 mb-1">
                    Session Notes / Period Summary (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Completed Chapter 4 review exercises"
                    value={sessionNotes}
                    onChange={(e) => setSessionNotes(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 bg-white"
                  />
                </div>

                <div className="flex items-center gap-3 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={handleSaveAttendance}
                    disabled={savingAttendance}
                    className="flex items-center gap-2 px-6 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow-md transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {savingAttendance ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    {isExistingSession ? 'Update Attendance Session' : 'Save Attendance Session'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ATTENDANCE HISTORY */}
      {activeTab === 'HISTORY' && (
        <div className="space-y-6">
          {/* History Controls Bar */}
          <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold uppercase text-slate-400">Filter by Class:</span>
              <select
                value={historyClassFilter}
                onChange={(e) => setHistoryClassFilter(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white focus:outline-none"
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.section ? `(${c.section})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={fetchAttendanceHistory}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all self-start sm:self-auto"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Logs
            </button>
          </div>

          {/* History List */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {loadingHistory ? (
              <div className="p-12 text-center text-slate-400 flex flex-col items-center gap-3">
                <RefreshCw className="w-6 h-6 animate-spin text-blue-500" />
                <span className="text-xs font-bold uppercase tracking-wider">Loading Attendance Logs...</span>
              </div>
            ) : sessions.length === 0 ? (
              <div className="p-12 text-center text-slate-400">
                <Calendar className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p className="text-sm font-semibold text-slate-600">No attendance sessions recorded yet.</p>
                <p className="text-xs text-slate-400 mt-1">
                  Switch to the 'Mark Roster' tab to record your first session.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100 text-slate-400 text-xs font-bold uppercase tracking-wider">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Class</th>
                      <th className="py-3 px-4">Subject</th>
                      <th className="py-3 px-4">Marked By</th>
                      <th className="py-3 px-4 text-center">Status Breakdown</th>
                      <th className="py-3 px-4 text-center">Rate</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {sessions.map((sess) => (
                      <tr key={sess.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-900 text-xs">
                          {new Date(sess.date).toLocaleDateString('en-US', {
                            weekday: 'short',
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 text-xs">
                            {sess.class?.name} {sess.class?.section ? `(${sess.class.section})` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-600">
                          {sess.subject?.name || <span className="text-slate-400 italic">General Class</span>}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {sess.teacher?.name || sess.createdByUser?.username || 'Admin'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold">
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-md">
                              {sess.stats.presentCount} P
                            </span>
                            <span className="px-2 py-0.5 bg-rose-100 text-rose-700 rounded-md">
                              {sess.stats.absentCount} A
                            </span>
                            {sess.stats.lateCount > 0 && (
                              <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded-md">
                                {sess.stats.lateCount} L
                              </span>
                            )}
                            {sess.stats.excusedCount > 0 && (
                              <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-md">
                                {sess.stats.excusedCount} E
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-black ${
                              sess.stats.attendanceRate >= 80
                                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                                : sess.stats.attendanceRate >= 60
                                ? 'bg-amber-50 text-amber-600 border border-amber-200'
                                : 'bg-rose-50 text-rose-600 border border-rose-200'
                            }`}
                          >
                            {sess.stats.attendanceRate}%
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => {
                                setSelectedSessionDetail(sess);
                                setIsDetailModalOpen(true);
                              }}
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                              title="View Student Roster"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteSession(sess.id)}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                              title="Delete Session"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REAL ANALYTICS & REPORTS */}
      {activeTab === 'ANALYTICS' && (
        <div className="space-y-6">
          {loadingAnalytics ? (
            <div className="p-12 text-center text-slate-400 flex flex-col items-center gap-3">
              <RefreshCw className="w-6 h-6 animate-spin text-purple-500" />
              <span className="text-xs font-bold uppercase tracking-wider">Computing Real Database Analytics...</span>
            </div>
          ) : analyticsData && analyticsData.totalSessions > 0 ? (
            <>
              {/* Stat Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-xl bg-gradient-to-br from-indigo-100/80 via-indigo-50/60 to-white border border-indigo-200/90 hover:border-indigo-300 hover:shadow-md transition-all shadow-xs">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">Total Sessions Conducted</span>
                  <p className="text-3xl font-black text-slate-900 mt-2">{analyticsData.totalSessions}</p>
                  <p className="text-xs text-slate-600 mt-1 font-medium">{analyticsData.totalRecords} total student entries</p>
                </div>

                <div className="p-5 rounded-xl bg-gradient-to-br from-emerald-100/80 via-emerald-50/60 to-white border border-emerald-200/90 hover:border-emerald-300 hover:shadow-md transition-all shadow-xs">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Overall Attendance Rate</span>
                  <p className="text-3xl font-black text-slate-900 mt-2">{analyticsData.overallRate}%</p>
                  <p className="text-xs text-slate-600 mt-1 font-medium">Real-time aggregate</p>
                </div>

                <div className="p-5 rounded-xl bg-gradient-to-br from-amber-100/80 via-amber-50/60 to-white border border-amber-200/90 hover:border-amber-300 hover:shadow-md transition-all shadow-xs">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-700">Present / Late Count</span>
                  <p className="text-3xl font-black text-slate-900 mt-2">
                    {analyticsData.counts.present + analyticsData.counts.late}
                  </p>
                  <p className="text-xs text-slate-600 mt-1 font-medium">
                    {analyticsData.counts.present} on-time, {analyticsData.counts.late} late
                  </p>
                </div>

                <div className="p-5 rounded-xl bg-gradient-to-br from-rose-100/80 via-rose-50/60 to-white border border-rose-200/90 hover:border-rose-300 hover:shadow-md transition-all shadow-xs">
                  <span className="text-xs font-bold uppercase tracking-wider text-rose-700">Unexcused Absences</span>
                  <p className="text-3xl font-black text-slate-900 mt-2">{analyticsData.counts.absent}</p>
                  <p className="text-xs text-slate-600 mt-1 font-medium">{analyticsData.counts.excused} excused leaves</p>
                </div>
              </div>

              {/* Charts Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Status Breakdown Donut */}
                <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs">
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <PieChart className="w-4 h-4 text-emerald-500" />
                    Attendance Status Breakdown
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={analyticsData.statusDistribution}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={4}
                        >
                          {analyticsData.statusDistribution.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.fill} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex items-center justify-center gap-4 mt-2 flex-wrap">
                    {analyticsData.statusDistribution.map((item) => (
                      <div key={item.name} className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.fill }} />
                        {item.name}: {item.value}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Class Rates Bar Chart */}
                <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs">
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-blue-500" />
                    Attendance Rates by Class (%)
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analyticsData.classAttendanceRates}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis dataKey="className" stroke="#64748B" fontSize={11} />
                        <YAxis stroke="#64748B" fontSize={11} domain={[0, 100]} />
                        <Tooltip />
                        <Bar dataKey="rate" fill="#10B981" radius={[6, 6, 0, 0]} name="Attendance Rate %" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="p-12 bg-white rounded-2xl border border-slate-200 text-center text-slate-400">
              <BarChart3 className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              <p className="text-sm font-semibold text-slate-600">No analytics data available yet.</p>
              <p className="text-xs text-slate-400 mt-1">
                Conduct and record attendance sessions to view dynamic charts and summaries.
              </p>
            </div>
          )}
        </div>
      )}

      {/* DETAIL ROSTER MODAL */}
      {isDetailModalOpen && selectedSessionDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-md border border-slate-200 overflow-hidden">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  Attendance Roster Details
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedSessionDetail.class?.name} &bull;{' '}
                  {new Date(selectedSessionDetail.date).toLocaleDateString('en-US', {
                    dateStyle: 'medium',
                  })}
                </p>
              </div>
              <button
                onClick={() => setIsDetailModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                &times;
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-3 bg-emerald-50 rounded-xl text-center">
                  <span className="text-[10px] font-bold uppercase text-emerald-600">Present</span>
                  <p className="text-base font-black text-emerald-700">{selectedSessionDetail.stats.presentCount}</p>
                </div>
                <div className="p-3 bg-rose-50 rounded-xl text-center">
                  <span className="text-[10px] font-bold uppercase text-rose-600">Absent</span>
                  <p className="text-base font-black text-rose-700">{selectedSessionDetail.stats.absentCount}</p>
                </div>
                <div className="p-3 bg-amber-50 rounded-xl text-center">
                  <span className="text-[10px] font-bold uppercase text-amber-600">Late</span>
                  <p className="text-base font-black text-amber-700">{selectedSessionDetail.stats.lateCount}</p>
                </div>
                <div className="p-3 bg-blue-50 rounded-xl text-center">
                  <span className="text-[10px] font-bold uppercase text-blue-600">Excused</span>
                  <p className="text-base font-black text-blue-700">{selectedSessionDetail.stats.excusedCount}</p>
                </div>
              </div>

              {selectedSessionDetail.notes && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Notes</span>
                  <p className="text-xs text-slate-700 mt-0.5">{selectedSessionDetail.notes}</p>
                </div>
              )}

              <div className="border border-slate-100 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 text-slate-400 font-bold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Roll</th>
                      <th className="py-2.5 px-3">Student</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedSessionDetail.records?.map((rec) => (
                      <tr key={rec.id}>
                        <td className="py-2 px-3 font-mono font-bold text-slate-500">
                          {rec.student?.rollNo || 'N/A'}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-900">{rec.student?.name}</td>
                        <td className="py-2 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                              rec.status === 'PRESENT'
                                ? 'bg-emerald-100 text-emerald-700'
                                : rec.status === 'ABSENT'
                                ? 'bg-rose-100 text-rose-700'
                                : rec.status === 'LATE'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-500">{rec.remark || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
