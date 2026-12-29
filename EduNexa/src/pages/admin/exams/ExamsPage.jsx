import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { apiRequest, resolveMediaUrl } from '../../../services/api';
import { resolveInstituteLogoUrl } from '../../../components/common/InstituteBrandingHeader';
import PageHeader from '../../../components/common/PageHeader';
import GlassCard from '../../../components/common/GlassCard';
import StatCard from '../../../components/common/StatCard';
import EmptyState from '../../../components/common/EmptyState';
import {
  Award,
  Plus,
  Search,
  Filter,
  Calendar,
  Clock,
  CheckCircle2,
  FileQuestion,
  FileText,
  Users,
  BarChart3,
  Edit2,
  Trash2,
  Eye,
  Send,
  X,
  AlertTriangle,
  Layers,
  ChevronRight,
  TrendingUp,
  RotateCcw,
  Check,
  Percent,
  Radio,
  ArrowUp,
  ArrowDown,
  Copy,
  BookOpen,
  GraduationCap,
  Sparkles,
  HelpCircle,
  Upload,
  Download,
  FileSpreadsheet,
  Printer,
  ShieldAlert,
  Trophy,
} from 'lucide-react';

// =========================================================================
// Shared Helpers: Proctoring Config, Bulk MCQ Parser, Branded PDF Export
// =========================================================================
function parseExamInstructionsAndProctoring(rawInstructions = '') {
  const str = String(rawInstructions || '');
  const match = str.match(/\[TAB_SWITCH_LIMIT:(\d+)\]/);
  const tabSwitchLimit = match ? parseInt(match[1], 10) : 0;
  const cleanInstructions = str.replace(/\s*\[TAB_SWITCH_LIMIT:\d+\]\s*/g, '').trim();
  return { cleanInstructions, tabSwitchLimit };
}

function encodeExamInstructionsWithProctoring(cleanInstructions = '', tabSwitchLimit = 0) {
  const base = String(cleanInstructions || '')
    .replace(/\s*\[TAB_SWITCH_LIMIT:\d+\]\s*/g, '')
    .trim();
  const limit = Math.max(0, parseInt(tabSwitchLimit, 10) || 0);
  if (limit <= 0) return base || null;
  return base ? `${base}\n[TAB_SWITCH_LIMIT:${limit}]` : `[TAB_SWITCH_LIMIT:${limit}]`;
}

function parseCsvRow(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

/**
 * Parses Bulk MCQs from either:
 * 1) CSV / Pipe-delimited rows: Question, Option A, Option B, Option C, Option D, Correct (A-D), Marks, Explanation
 * 2) Numbered / Block text format:
 *    1. Question text?
 *    A) Option 1
 *    B) Option 2
 *    C) Option 3
 *    D) Option 4
 *    Answer: B
 *    Marks: 2
 */
function parseBulkMcqText(rawText = '') {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  const results = [];
  const lines = text.split('\n');

  // Detect block format if lines contain A) / A. option markers
  const hasOptionMarkers = lines.some((l) => /^\s*[A-Da-d][).:]\s+/.test(l));

  if (hasOptionMarkers) {
    let current = null;
    const pushCurrent = () => {
      if (!current) return;
      const validOpts = ['A', 'B', 'C', 'D'].map((id) => ({
        id,
        text: (current.opts[id] || '').trim(),
      }));
      if (current.question.trim() && validOpts.filter((o) => o.text).length >= 2) {
        results.push({
          question: current.question.trim(),
          options: validOpts,
          correctAnswer: ['A', 'B', 'C', 'D'].includes(current.correctAnswer)
            ? current.correctAnswer
            : 'A',
          marks: current.marks > 0 ? current.marks : 1,
          explanation: current.explanation.trim(),
        });
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      const optMatch = line.match(/^([A-Da-d])[).:]\s+(.+)$/);
      if (optMatch && current) {
        current.opts[optMatch[1].toUpperCase()] = optMatch[2].trim();
        continue;
      }

      const ansMatch = line.match(/^(?:Answer|Ans|Correct(?:\s*Answer)?)\s*[:=-]\s*([A-Da-d])/i);
      if (ansMatch && current) {
        current.correctAnswer = ansMatch[1].toUpperCase();
        continue;
      }

      const marksMatch = line.match(/^(?:Marks?|Points?)\s*[:=-]\s*(\d+(?:\.\d+)?)/i);
      if (marksMatch && current) {
        current.marks = parseFloat(marksMatch[1]) || 1;
        continue;
      }

      const expMatch = line.match(/^(?:Explanation|Note)\s*[:=-]\s*(.+)$/i);
      if (expMatch && current) {
        current.explanation = expMatch[1].trim();
        continue;
      }

      // Start of a new question
      pushCurrent();
      current = {
        question: line.replace(/^(?:Q?\d+[).:\s-]+)/i, '').trim(),
        opts: {},
        correctAnswer: 'A',
        marks: 1,
        explanation: '',
      };
    }
    pushCurrent();
    return results;
  }

  // Otherwise parse line-by-line CSV or Pipe-separated format
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cols = line.includes('|')
      ? line.split('|').map((c) => c.trim())
      : parseCsvRow(line);

    // Skip header row
    if (
      i === 0 &&
      cols[0]?.toLowerCase().includes('question') &&
      cols[1]?.toLowerCase().includes('option')
    ) {
      continue;
    }

    if (cols.length < 4) continue;
    const [qText, optA, optB, optC = '', optD = '', rawAns = 'A', rawMarks = '1', explanation = ''] =
      cols;
    if (!qText || !optA || !optB) continue;

    const cleanAns = String(rawAns || 'A').trim().toUpperCase().charAt(0);
    const parsedMarks = parseFloat(rawMarks);

    results.push({
      question: qText,
      options: [
        { id: 'A', text: optA },
        { id: 'B', text: optB },
        { id: 'C', text: optC },
        { id: 'D', text: optD },
      ],
      correctAnswer: ['A', 'B', 'C', 'D'].includes(cleanAns) ? cleanAns : 'A',
      marks: !isNaN(parsedMarks) && parsedMarks > 0 ? parsedMarks : 1,
      explanation: explanation || '',
    });
  }

  return results;
}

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

  return new Promise((resolve) => {
    let settled = false;
    const done = (res) => {
      if (!settled) {
        settled = true;
        resolve(res);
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

function downloadExamResultsCsv({ exam, rows }) {
  const headers = [
    'Rank',
    'Roll No',
    'Student Name',
    'Score',
    'Total Marks',
    'Percentage',
    'Result',
    'Tab Switches',
    'Status',
    'Submitted At',
  ];
  const escapeCsv = (val) => {
    const s = String(val ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const lines = [
    headers.join(','),
    ...rows.map((r, idx) =>
      [
        r.rank ?? idx + 1,
        r.rollNo || 'N/A',
        r.studentName || 'Student',
        r.score !== null && r.score !== undefined ? r.score : '—',
        exam.totalMarks,
        r.percentage !== null && r.percentage !== undefined ? `${r.percentage}%` : '—',
        r.isPassed === true ? 'PASS' : r.isPassed === false ? 'FAIL' : 'PENDING',
        r.tabSwitches ?? 0,
        r.status || '—',
        r.submittedAt ? new Date(r.submittedAt).toLocaleString() : '—',
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `exam_results_${(exam.title || 'exam').replace(/[^a-zA-Z0-9]+/g, '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function exportExamResultsBrandedPdf({ exam, analytics, rows, institute }) {
  const printWin = window.open('', '_blank', 'width=980,height=760');
  if (!printWin) {
    alert('Please allow pop-ups to print/save the PDF report.');
    return;
  }
  printWin.document.write(
    '<!doctype html><html><body style="font-family:system-ui,sans-serif;padding:32px;color:#475569;">Preparing Examination Results PDF...</body></html>'
  );

  try {
    const instituteName = institute?.name?.trim() || 'Institute';
    const rawLogo = resolveInstituteLogoUrl(institute?.logo, institute?.updatedAt, institute?.id);
    const resolvedLogo = rawLogo ? resolveMediaUrl(rawLogo) : null;
    const logoDataUrl = resolvedLogo ? await loadImageAsDataUrl(resolvedLogo) : null;

    const classLabel =
      analytics?.className ||
      (exam.class ? `${exam.class.name}${exam.class.section ? ` (${exam.class.section})` : ''}` : 'N/A');
    const subjectLabel = analytics?.subjectName || exam.subject?.name || 'N/A';

    const logoMarkup = logoDataUrl
      ? `<div class="header-logo-wrap"><img src="${logoDataUrl}" alt="${escapeHtml(instituteName)} Logo" class="header-logo" /></div>`
      : '';

    const summaryMarkup = analytics
      ? `
      <div class="kpi-grid">
        <div class="kpi-card"><span>Total Attempted</span><strong>${analytics.totalAttempted ?? rows.length}</strong></div>
        <div class="kpi-card"><span>Class Average</span><strong>${analytics.averageScore ?? 0} / ${exam.totalMarks}</strong></div>
        <div class="kpi-card"><span>Highest Score</span><strong>${analytics.highestScore ?? 0} / ${exam.totalMarks}</strong></div>
        <div class="kpi-card"><span>Pass Rate</span><strong>${analytics.passRate ?? 0}%</strong></div>
      </div>`
      : '';

    const rowsHtml = rows
      .map(
        (r, idx) => `
      <tr>
        <td style="text-align:center;font-weight:700;">#${r.rank ?? idx + 1}</td>
        <td style="font-family:monospace;">${escapeHtml(r.rollNo || 'N/A')}</td>
        <td><strong>${escapeHtml(r.studentName || 'Student')}</strong></td>
        <td style="text-align:right;font-weight:700;">${
          r.score !== null && r.score !== undefined ? `${r.score} / ${exam.totalMarks}` : '—'
        }</td>
        <td style="text-align:right;">${
          r.percentage !== null && r.percentage !== undefined ? `${r.percentage}%` : '—'
        }</td>
        <td style="text-align:center;">
          ${
            r.isPassed === true
              ? '<span style="padding:2px 8px;border-radius:999px;background:#dcfce7;color:#166534;font-weight:700;font-size:10px;">PASS</span>'
              : r.isPassed === false
              ? '<span style="padding:2px 8px;border-radius:999px;background:#fee2e2;color:#b91c1c;font-weight:700;font-size:10px;">FAIL</span>'
              : '—'
          }
        </td>
        <td style="text-align:center;">${r.tabSwitches ?? 0}</td>
        <td style="text-align:center;">${escapeHtml(r.status || '—')}</td>
      </tr>`
      )
      .join('');

    printWin.document.open();
    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Exam Results - ${escapeHtml(instituteName)} - ${escapeHtml(exam.title)}</title>
          <style>
            * { box-sizing: border-box; }
            body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 28px; margin: 0; }
            .report-header { display: flex; align-items: center; gap: 16px; padding-bottom: 16px; margin-bottom: 18px; border-bottom: 2px solid #0f172a; }
            .header-logo-wrap { flex-shrink: 0; width: 64px; height: 64px; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; display: flex; align-items: center; justify-content: center; padding: 4px; overflow: hidden; }
            .header-logo { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
            .header-info { flex: 1; min-width: 0; }
            .institute-name { font-size: 21px; font-weight: 800; color: #0f172a; margin: 0 0 2px; }
            .report-title { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #b45309; margin: 0 0 8px; }
            .meta-grid { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 12px; color: #475569; }
            .meta-item strong { color: #0f172a; font-weight: 600; }
            .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
            .kpi-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: #f8fafc; }
            .kpi-card span { display: block; font-size: 10px; text-transform: uppercase; font-weight: 700; color: #64748b; }
            .kpi-card strong { display: block; font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 2px; }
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
              <div class="report-title">Examination Results &amp; Leaderboard</div>
              <div class="meta-grid">
                <span class="meta-item">Exam: <strong>${escapeHtml(exam.title)}</strong></span>
                <span class="meta-item">Class: <strong>${escapeHtml(classLabel)}</strong></span>
                <span class="meta-item">Subject: <strong>${escapeHtml(subjectLabel)}</strong></span>
                <span class="meta-item">Total Marks: <strong>${exam.totalMarks}</strong></span>
              </div>
            </div>
          </div>
          ${summaryMarkup}
          <table>
            <thead>
              <tr>
                <th style="text-align:center;">Rank</th>
                <th>Roll No</th>
                <th>Student Name</th>
                <th style="text-align:right;">Score</th>
                <th style="text-align:right;">%</th>
                <th style="text-align:center;">Result</th>
                <th style="text-align:center;">Tab Switches</th>
                <th style="text-align:center;">Status</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div class="report-footer">
            <span>Generated on ${escapeHtml(new Date().toLocaleString())}</span>
            <span>Total Submissions: ${rows.length}</span>
          </div>
          <script>window.onload = function() { setTimeout(function() { window.print(); }, 150); };</script>
        </body>
      </html>
    `);
    printWin.document.close();
  } catch (err) {
    if (!printWin.closed) printWin.close();
    alert(err.message || 'Failed to generate branded PDF report.');
  }
}

function BulkMcqImportPanel({ onImport, importing = false, onClose }) {
  const [pasteText, setPasteText] = useState('');
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef(null);

  const parsedQuestions = useMemo(() => parseBulkMcqText(pasteText), [pasteText]);

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = typeof ev.target?.result === 'string' ? ev.target.result : '';
      setPasteText(content);
    };
    reader.onerror = () => setImportError('Unable to read the selected CSV file.');
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadSample = () => {
    const sample = [
      'Question,Option A,Option B,Option C,Option D,Correct Answer,Marks,Explanation',
      '"What is the value of 12 x 8?",84,96,104,108,B,2,"12 multiplied by 8 equals 96."',
      '"Which planet is known as the Red Planet?",Venus,Jupiter,Mars,Saturn,C,2,"Mars appears red due to iron oxide."',
    ].join('\n');
    const blob = new Blob(['\uFEFF' + sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_mcq_import.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleConfirm = async () => {
    if (parsedQuestions.length === 0) {
      setImportError('No valid MCQs detected. Check the format or upload a CSV file.');
      return;
    }
    setImportError('');
    await onImport(parsedQuestions);
    setPasteText('');
  };

  return (
    <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Upload className="w-4 h-4 text-amber-800 shrink-0" />
          <h4 className="text-xs font-bold text-slate-900">
            Bulk Import MCQs (CSV Upload or Quick Paste)
          </h4>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSample}
            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"
          >
            <Download className="w-3 h-3" /> Sample CSV
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 flex items-center gap-1"
          >
            <FileSpreadsheet className="w-3 h-3 text-[#FFD978]" /> Upload CSV
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            onChange={handleFileUpload}
            className="hidden"
          />
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-600 leading-relaxed">
        Paste 20–50 questions using <strong>CSV / Pipe</strong> (<code>Question | A | B | C | D | Correct | Marks</code>) or{' '}
        <strong>Numbered Blocks</strong> (<code>1. Question</code>, <code>A) ...</code>, <code>Answer: C</code>).
      </p>

      <textarea
        rows={5}
        value={pasteText}
        onChange={(e) => setPasteText(e.target.value)}
        placeholder={`1. What is the capital of Sri Lanka?\nA) Kandy\nB) Sri Jayawardenepura Kotte\nC) Galle\nD) Jaffna\nAnswer: B\nMarks: 2`}
        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
      />

      {importError && (
        <p className="text-xs font-semibold text-rose-600">{importError}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-700">
          Detected valid questions:{' '}
          <strong className={parsedQuestions.length > 0 ? 'text-emerald-700' : 'text-slate-500'}>
            {parsedQuestions.length}
          </strong>
        </span>
        <button
          type="button"
          disabled={importing || parsedQuestions.length === 0}
          onClick={handleConfirm}
          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1.5"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>
            {importing
              ? 'Importing...'
              : `Import ${parsedQuestions.length || ''} Question${parsedQuestions.length === 1 ? '' : 's'}`}
          </span>
        </button>
      </div>
    </div>
  );
}

export default function ExamsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, institute } = useAuth();

  const [exams, setExams] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [academicLevels, setAcademicLevels] = useState([]);
  const [classes, setClasses] = useState([]);
  const [classSubjectsMap, setClassSubjectsMap] = useState({});
  const [allSubjects, setAllSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filter states
  const [statusFilter, setStatusFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [examToEdit, setExamToEdit] = useState(null);
  const [questionBuilderExam, setQuestionBuilderExam] = useState(null);
  const [monitorExam, setMonitorExam] = useState(null);
  const [analyticsExam, setAnalyticsExam] = useState(null);
  const [publishConfirmExam, setPublishConfirmExam] = useState(null);
  const [publishingAction, setPublishingAction] = useState(false);

  // Form data for creating/editing exam
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    instructions: 'Choose the single best option for each question. Answers auto-submit when the timer expires.',
    examType: 'MCQ', // 'MCQ' | 'WRITTEN' | 'MIXED'
    academicYearId: '',
    academicLevelId: '',
    classId: '',
    subjectId: '',
    teacherId: '',
    totalMarks: 100,
    passingMarks: 40,
    passMarkType: 'MARKS', // 'MARKS' | 'PERCENTAGE'
    startDateTime: '',
    endDateTime: '',
    durationMinutes: 60,
    maxAttempts: 1,
    randomizeQuestions: false,
    randomizeOptions: false,
    tabSwitchLimit: 3,
    publishResult: true,
    questions: [],
  });
  const [showInlineBulkImport, setShowInlineBulkImport] = useState(false);

  const [classSubjectsLoading, setClassSubjectsLoading] = useState(false);
  const [savingExam, setSavingExam] = useState(false);
  const [examFormError, setExamFormError] = useState('');

  // 1. Fetch Foundation Data
  const fetchFoundationData = useCallback(async () => {
    try {
      const [ayRes, lvlRes, clsRes, subRes, tchRes] = await Promise.all([
        apiRequest('/academic/years').catch(() => ({ success: false })),
        apiRequest('/academic/levels').catch(() => ({ success: false })),
        apiRequest('/academic/classes').catch(() => ({ success: false })),
        apiRequest('/academic/subjects').catch(() => ({ success: false })),
        apiRequest('/teachers').catch(() => ({ success: false })),
      ]);

      if (ayRes.success) setAcademicYears(ayRes.data || []);
      if (lvlRes.success) setAcademicLevels(lvlRes.data || []);
      if (clsRes.success) setClasses(clsRes.data || []);
      if (subRes.success) setAllSubjects(subRes.data || []);
      if (tchRes.success) setTeachers(tchRes.data || []);
    } catch (err) {
      console.error('Failed to load academic foundation:', err);
    }
  }, []);

  // 2. Fetch Exams List
  const fetchExams = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await apiRequest('/exams');
      if (res.success) {
        setExams(res.data || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load exams.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFoundationData();
    fetchExams();
  }, [fetchFoundationData, fetchExams]);

  // Helper to resolve a class's academic level / grade ID across possible field names
  const getClassLevelId = (cls) =>
    cls?.academicLevelId ?? cls?.levelId ?? cls?.gradeId ?? cls?.academicLevel?.id ?? '';

  // Dynamically load class-specific subjects when classId changes in form
  const loadClassSubjects = useCallback(async (cId) => {
    const key = String(cId || '');
    if (!key) return;
    if (classSubjectsMap[key]) return;
    try {
      setClassSubjectsLoading(true);
      const res = await apiRequest(`/academic/classes/${key}/subjects`);
      if (res.success && Array.isArray(res.data)) {
        const mapped = res.data.map((item) => item.subject || item).filter(Boolean);
        setClassSubjectsMap((prev) => ({ ...prev, [key]: mapped }));
      }
    } catch (err) {
      console.warn('Class subjects load fallback:', err);
    } finally {
      setClassSubjectsLoading(false);
    }
  }, [classSubjectsMap]);

  // Handle Class change in form
  const handleClassChange = (selectedClassId) => {
    const strId = String(selectedClassId || '');
    const targetClass = classes.find((c) => String(c.id) === strId);
    const matchedLevelId = getClassLevelId(targetClass);
    setFormData((prev) => ({
      ...prev,
      classId: strId,
      subjectId: '', // reset subject when class changes
      academicLevelId: matchedLevelId ? String(matchedLevelId) : prev.academicLevelId,
    }));
    if (strId) {
      loadClassSubjects(strId);
    }
  };

  // Open Create Live Exam Modal
  const openCreateModal = () => {
    if (
      classes.length === 0 ||
      academicYears.length === 0 ||
      allSubjects.length === 0 ||
      teachers.length === 0
    ) {
      fetchFoundationData();
    }
    const currentYear = academicYears.find((y) => y.isCurrent) || academicYears[0];
    const yearClasses = currentYear
      ? classes.filter(
          (c) => !c.academicYearId || String(c.academicYearId) === String(currentYear.id)
        )
      : classes;
    const firstClass = yearClasses[0] || classes[0];
    setExamToEdit(null);
    setFormData({
      title: '',
      description: '',
      instructions: 'Choose the single best option for each question. Answers auto-submit when the timer expires.',
      examType: 'MCQ',
      academicYearId: currentYear ? String(currentYear.id) : '',
      academicLevelId: '',
      classId: firstClass ? String(firstClass.id) : '',
      subjectId: '',
      teacherId: '',
      totalMarks: 100,
      passingMarks: 40,
      passMarkType: 'MARKS',
      startDateTime: '',
      endDateTime: '',
      durationMinutes: 60,
      maxAttempts: 1,
      randomizeQuestions: false,
      randomizeOptions: false,
      tabSwitchLimit: 3,
      publishResult: true,
      questions: [
        {
          question: '',
          options: [
            { id: 'A', text: '' },
            { id: 'B', text: '' },
            { id: 'C', text: '' },
            { id: 'D', text: '' },
          ],
          correctAnswer: 'A',
          marks: 10,
          explanation: '',
        },
      ],
    });
    setExamFormError('');
    if (firstClass?.id) {
      loadClassSubjects(firstClass.id);
    }
    setCreateModalOpen(true);
  };

  // Auto-populate default active Academic Year & Class if foundation data arrives after modal opened
  useEffect(() => {
    if (!createModalOpen || examToEdit) return;
    setFormData((prev) => {
      let nextYearId = prev.academicYearId;
      let nextClassId = prev.classId;
      let changed = false;

      if (!nextYearId && academicYears.length > 0) {
        const currentYear = academicYears.find((y) => y.isCurrent) || academicYears[0];
        if (currentYear) {
          nextYearId = String(currentYear.id);
          changed = true;
        }
      }
      if (!nextClassId && classes.length > 0) {
        const pool = nextYearId
          ? classes.filter((c) => !c.academicYearId || String(c.academicYearId) === String(nextYearId))
          : classes;
        const first = pool[0] || classes[0];
        if (first) {
          nextClassId = String(first.id);
          changed = true;
        }
      }
      return changed ? { ...prev, academicYearId: nextYearId, classId: nextClassId } : prev;
    });
  }, [createModalOpen, examToEdit, academicYears, classes]);

  // Auto-open create modal if navigated with ?action=create or location.state.openCreate
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'create' || location.state?.openCreate) {
      openCreateModal();
    }
  }, [location.search, location.state, academicYears, classes]);

  // Open Edit Modal
  const openEditModal = async (exam) => {
    setExamToEdit(exam);
    try {
      const res = await apiRequest(`/exams/${exam.id}`);
      const fullExam = res.success ? res.data : exam;
      const loadedQuestions = (fullExam.questions || []).map((q) => {
        const rawOpts = Array.isArray(q.options) ? q.options : (typeof q.options === 'string' ? JSON.parse(q.options || '[]') : []);
        const formattedOpts = ['A', 'B', 'C', 'D'].map((key, idx) => {
          const matched = rawOpts.find((o) => (o.id || o.key) === key) || rawOpts[idx];
          return {
            id: key,
            text: typeof matched === 'object' ? matched?.text || '' : (matched || ''),
          };
        });
        return {
          id: q.id,
          question: q.question || '',
          options: formattedOpts,
          correctAnswer: q.correctAnswer || 'A',
          marks: q.marks || 1,
          explanation: q.explanation || '',
        };
      });

      const { cleanInstructions, tabSwitchLimit } = parseExamInstructionsAndProctoring(
        fullExam.instructions || ''
      );

      const editLevelId = getClassLevelId(fullExam.class);
      setFormData({
        title: fullExam.title || '',
        description: fullExam.description || '',
        instructions: cleanInstructions,
        examType: fullExam.examType || 'MCQ',
        academicYearId: fullExam.academicYearId ? String(fullExam.academicYearId) : '',
        academicLevelId: editLevelId ? String(editLevelId) : '',
        classId: fullExam.classId ? String(fullExam.classId) : '',
        subjectId: fullExam.subjectId ? String(fullExam.subjectId) : '',
        teacherId: fullExam.teacherId ? String(fullExam.teacherId) : '',
        totalMarks: fullExam.totalMarks || 100,
        passingMarks: fullExam.passingMarks || 40,
        passMarkType: fullExam.passMarkType || 'MARKS',
        startDateTime: fullExam.startDateTime ? fullExam.startDateTime.slice(0, 16) : '',
        endDateTime: fullExam.endDateTime ? fullExam.endDateTime.slice(0, 16) : '',
        durationMinutes: fullExam.durationMinutes || 60,
        maxAttempts: fullExam.maxAttempts || 1,
        randomizeQuestions: fullExam.randomizeQuestions || false,
        randomizeOptions: fullExam.randomizeOptions || false,
        tabSwitchLimit,
        publishResult: fullExam.publishResult ?? true,
        questions: loadedQuestions.length > 0 ? loadedQuestions : (fullExam.examType === 'MCQ' ? [
          {
            question: '',
            options: [
              { id: 'A', text: '' },
              { id: 'B', text: '' },
              { id: 'C', text: '' },
              { id: 'D', text: '' },
            ],
            correctAnswer: 'A',
            marks: 10,
            explanation: '',
          },
        ] : []),
      });

      if (fullExam.classId) {
        loadClassSubjects(fullExam.classId);
      }
    } catch (err) {
      console.error('Failed to load full exam for editing:', err);
    }
    setExamFormError('');
    setCreateModalOpen(true);
  };

  // Save (Create / Update) Exam with target status ('DRAFT' or 'PUBLISHED')
  const handleSaveExam = async (targetStatus = 'DRAFT') => {
    if (!formData.title.trim()) {
      setExamFormError('Please enter an Exam Title.');
      return;
    }
    if (!formData.classId) {
      setExamFormError('Please select a Target Class / Batch.');
      return;
    }
    if (!formData.subjectId) {
      setExamFormError('Please select an Academic Subject.');
      return;
    }

    const total = parseFloat(formData.totalMarks);
    const pass = parseFloat(formData.passingMarks);
    if (isNaN(total) || total <= 0) {
      setExamFormError('Total Marks must be greater than 0.');
      return;
    }
    if (isNaN(pass) || pass < 0) {
      setExamFormError('Pass Marks cannot be negative.');
      return;
    }
    if (formData.passMarkType === 'MARKS' && pass > total) {
      setExamFormError('Pass Marks cannot exceed Total Marks.');
      return;
    }

    // Schedule window checks
    if (formData.startDateTime && formData.endDateTime) {
      const s = new Date(formData.startDateTime);
      const e = new Date(formData.endDateTime);
      if (s >= e) {
        setExamFormError('Schedule End Time must be strictly after Start Time.');
        return;
      }
      const dur = parseInt(formData.durationMinutes) || 60;
      const windowMins = (e.getTime() - s.getTime()) / (1000 * 60);
      if (windowMins < dur) {
        setExamFormError(`Duration (${dur} mins) cannot exceed the scheduled window (${Math.round(windowMins)} mins).`);
        return;
      }
    }

    // MCQ Questions validation if publishing
    if (formData.examType === 'MCQ' && targetStatus === 'PUBLISHED') {
      if (!formData.questions || formData.questions.length === 0) {
        setExamFormError('Cannot publish an MCQ exam without questions. Please add at least one question.');
        return;
      }

      let qSum = 0;
      for (let i = 0; i < formData.questions.length; i++) {
        const q = formData.questions[i];
        if (!q.question || !q.question.trim()) {
          setExamFormError(`Question #${i + 1} is missing question text.`);
          return;
        }
        const validOpts = (q.options || []).filter((o) => o.text && o.text.trim());
        if (validOpts.length < 2) {
          setExamFormError(`Question #${i + 1} must have at least 2 valid options (A & B).`);
          return;
        }
        if (!q.correctAnswer) {
          setExamFormError(`Question #${i + 1} must have a correct answer selected.`);
          return;
        }
        const qm = parseFloat(q.marks);
        if (isNaN(qm) || qm <= 0) {
          setExamFormError(`Question #${i + 1} marks must be greater than 0.`);
          return;
        }
        qSum += qm;
      }

      if (Math.abs(qSum - total) > 0.01) {
        setExamFormError(`The sum of question marks (${qSum}) must equal the configured Total Marks (${total}).`);
        return;
      }
    }

    try {
      setSavingExam(true);
      setExamFormError('');

      const cleanQuestions = (formData.questions || []).map((q, idx) => ({
        question: q.question.trim(),
        options: (q.options || []).filter((o) => o.text && o.text.trim()),
        correctAnswer: q.correctAnswer,
        marks: parseFloat(q.marks) || 1,
        explanation: q.explanation?.trim() || null,
        displayOrder: idx + 1,
      }));

      const payload = {
        title: formData.title.trim(),
        description: formData.description?.trim() || null,
        instructions: encodeExamInstructionsWithProctoring(
          formData.instructions,
          formData.tabSwitchLimit
        ),
        examType: formData.examType,
        academicYearId: formData.academicYearId || null,
        classId: formData.classId,
        subjectId: formData.subjectId,
        teacherId: formData.teacherId || null,
        totalMarks: total,
        passingMarks: pass,
        passMarkType: formData.passMarkType,
        startDateTime: formData.startDateTime ? new Date(formData.startDateTime).toISOString() : null,
        endDateTime: formData.endDateTime ? new Date(formData.endDateTime).toISOString() : null,
        durationMinutes: parseInt(formData.durationMinutes) || 60,
        maxAttempts: parseInt(formData.maxAttempts) || 1,
        randomizeQuestions: formData.randomizeQuestions,
        randomizeOptions: formData.randomizeOptions,
        publishResult: formData.publishResult,
        status: targetStatus,
        questions: formData.examType === 'MCQ' || formData.examType === 'MIXED' ? cleanQuestions : [],
      };

      if (examToEdit) {
        await apiRequest(`/exams/${examToEdit.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/exams', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      setCreateModalOpen(false);
      fetchExams();
    } catch (err) {
      setExamFormError(err.message || 'Failed to save exam.');
    } finally {
      setSavingExam(false);
    }
  };

  // Publish existing draft exam
  const handleDirectPublish = async (examId) => {
    try {
      setPublishingAction(true);
      const res = await apiRequest(`/exams/${examId}/publish`, { method: 'PATCH' });
      if (res.success) {
        setPublishConfirmExam(null);
        fetchExams();
      }
    } catch (err) {
      alert(err.message || 'Failed to publish exam.');
    } finally {
      setPublishingAction(false);
    }
  };

  // Delete / Archive Exam
  const handleDeleteExam = async (examId) => {
    if (!window.confirm('Are you sure you want to delete or archive this exam?')) return;
    try {
      await apiRequest(`/exams/${examId}`, { method: 'DELETE' });
      fetchExams();
    } catch (err) {
      alert(err.message || 'Failed to delete exam.');
    }
  };

  // Available subjects for the currently selected class in form (never hides valid subjects)
  const availableClassSubjects = useMemo(() => {
    const key = String(formData.classId || '');
    if (key && classSubjectsMap[key] && classSubjectsMap[key].length > 0) {
      return classSubjectsMap[key];
    }
    return allSubjects;
  }, [formData.classId, classSubjectsMap, allSubjects]);

  // Filtered classes by Academic Year & optional Academic Level / Grade (with safe fallback)
  const { filteredFormClasses, levelFilterFallback } = useMemo(() => {
    if (!classes || classes.length === 0) {
      return { filteredFormClasses: [], levelFilterFallback: false };
    }

    // 1. Narrow by selected Academic Year (keep classes with no academicYearId assigned)
    let yearPool = classes;
    if (formData.academicYearId) {
      const byYear = classes.filter(
        (c) => !c.academicYearId || String(c.academicYearId) === String(formData.academicYearId)
      );
      if (byYear.length > 0) {
        yearPool = byYear;
      }
    }

    // 2. Narrow by optional Academic Level / Grade filter using safe String ID comparison
    if (!formData.academicLevelId) {
      return { filteredFormClasses: yearPool, levelFilterFallback: false };
    }

    const byLevel = yearPool.filter((c) => {
      const clsLevelId = getClassLevelId(c);
      return clsLevelId !== '' && String(clsLevelId) === String(formData.academicLevelId);
    });

    if (byLevel.length === 0) {
      return { filteredFormClasses: yearPool, levelFilterFallback: true };
    }

    return { filteredFormClasses: byLevel, levelFilterFallback: false };
  }, [classes, formData.academicYearId, formData.academicLevelId]);

  // Filtered Exams List for table / grid
  const filteredExams = useMemo(() => {
    return exams.filter((e) => {
      // Dynamic status filter
      if (statusFilter !== 'all') {
        const dynStatus = e.dynamicStatus || e.status;
        if (statusFilter === 'DRAFT' && e.status !== 'DRAFT') return false;
        if (statusFilter === 'UPCOMING' && dynStatus !== 'UPCOMING') return false;
        if (statusFilter === 'LIVE' && dynStatus !== 'LIVE') return false;
        if (statusFilter === 'COMPLETED' && dynStatus !== 'COMPLETED' && e.status !== 'CLOSED') return false;
        if (statusFilter === 'ARCHIVED' && e.status !== 'ARCHIVED') return false;
      }
      if (classFilter !== 'all' && String(e.classId) !== String(classFilter)) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesTitle = e.title?.toLowerCase().includes(q);
        const matchesClass = e.class?.name?.toLowerCase().includes(q);
        const matchesSub = e.subject?.name?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesClass && !matchesSub) return false;
      }
      return true;
    });
  }, [exams, statusFilter, classFilter, searchTerm]);

  // Counts for filter pills
  const counts = useMemo(() => {
    let draft = 0;
    let upcoming = 0;
    let live = 0;
    let completed = 0;
    let archived = 0;

    for (const e of exams) {
      const ds = e.dynamicStatus || e.status;
      if (e.status === 'DRAFT') draft++;
      else if (e.status === 'ARCHIVED') archived++;
      else if (ds === 'UPCOMING') upcoming++;
      else if (ds === 'LIVE') live++;
      else if (ds === 'COMPLETED' || e.status === 'CLOSED') completed++;
    }

    return {
      all: exams.length,
      draft,
      upcoming,
      live,
      completed,
      archived,
    };
  }, [exams]);

  // Inline Question Builder state helpers
  const handleAddQuestion = () => {
    setFormData((prev) => ({
      ...prev,
      questions: [
        ...(prev.questions || []),
        {
          question: '',
          options: [
            { id: 'A', text: '' },
            { id: 'B', text: '' },
            { id: 'C', text: '' },
            { id: 'D', text: '' },
          ],
          correctAnswer: 'A',
          marks: 10,
          explanation: '',
        },
      ],
    }));
  };

  const handleUpdateQuestion = (index, field, value) => {
    setFormData((prev) => {
      const updated = [...prev.questions];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, questions: updated };
    });
  };

  const handleUpdateOption = (qIndex, optId, text) => {
    setFormData((prev) => {
      const updated = [...prev.questions];
      const opts = [...(updated[qIndex].options || [])];
      const optIdx = opts.findIndex((o) => o.id === optId);
      if (optIdx >= 0) {
        opts[optIdx] = { ...opts[optIdx], text };
      } else {
        opts.push({ id: optId, text });
      }
      updated[qIndex] = { ...updated[qIndex], options: opts };
      return { ...prev, questions: updated };
    });
  };

  const handleDeleteQuestion = (index) => {
    setFormData((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== index),
    }));
  };

  const handleMoveQuestion = (index, direction) => {
    setFormData((prev) => {
      const list = [...prev.questions];
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= list.length) return prev;
      const temp = list[index];
      list[index] = list[targetIndex];
      list[targetIndex] = temp;
      return { ...prev, questions: list };
    });
  };

  const calculatedQuestionTotal = useMemo(() => {
    return (formData.questions || []).reduce((acc, q) => acc + (parseFloat(q.marks) || 0), 0);
  }, [formData.questions]);

  const handleInlineBulkImport = (importedQuestions) => {
    setFormData((prev) => {
      const existing = prev.questions || [];
      const hasOnlySingleBlank =
        existing.length === 1 &&
        !existing[0].question?.trim() &&
        !(existing[0].options || []).some((o) => o.text?.trim());
      const nextQuestions = hasOnlySingleBlank
        ? importedQuestions
        : [...existing, ...importedQuestions];
      return {
        ...prev,
        questions: nextQuestions,
      };
    });
    setShowInlineBulkImport(false);
  };

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      {/* Page Header */}
      <PageHeader
        badge="Online Examinations"
        title="Live Exam & Assessment Hub"
        description="Schedule, configure, and publish timed MCQ, Written, and Mixed examinations across academic batches."
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/admin/exams/term-reports"
              className="px-4 py-2.5 rounded-xl bg-[#FFD978] hover:bg-[#F2CD6D] text-slate-950 font-bold text-xs shadow-xs transition-all flex items-center gap-2 border border-[#E6BC50] whitespace-nowrap"
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span>Term Report Cards</span>
            </Link>
            <button
              onClick={openCreateModal}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-2 whitespace-nowrap active:scale-[0.98]"
            >
              <Plus className="w-4 h-4 text-[#FFD978] shrink-0" />
              <span>Create Live Exam</span>
            </button>
          </div>
        }
      />

      {/* Analytics Highlights */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Examinations"
          value={counts.all}
          icon={Award}
          trend="Real Institute Tenant Data"
          variant="indigo"
        />
        <StatCard
          title="Live & Upcoming"
          value={counts.live + counts.upcoming}
          icon={CheckCircle2}
          trend={`${counts.live} Active • ${counts.upcoming} Scheduled`}
          variant="emerald"
        />
        <StatCard
          title="Draft In Preparation"
          value={counts.draft}
          icon={FileQuestion}
          trend="Unpublished"
          variant="amber"
        />
        <StatCard
          title="Total Submissions"
          value={exams.reduce((acc, curr) => acc + (curr._count?.attempts || 0), 0)}
          icon={Users}
          trend="Student Attempts Logged"
          variant="violet"
        />
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> Status:
          </span>
          {[
            { key: 'all', label: 'All Exams', count: counts.all },
            { key: 'DRAFT', label: 'Draft', count: counts.draft },
            { key: 'UPCOMING', label: 'Upcoming', count: counts.upcoming },
            { key: 'LIVE', label: 'Live Now', count: counts.live },
            { key: 'COMPLETED', label: 'Completed', count: counts.completed },
            { key: 'ARCHIVED', label: 'Archived', count: counts.archived },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                statusFilter === tab.key
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                statusFilter === tab.key ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search & Class Dropdown */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full xl:w-auto xl:flex-1 xl:max-w-lg min-w-0">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search exams, subject, class..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full sm:w-auto sm:min-w-[150px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
          >
            <option value="all">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.section ? `(${c.section})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Exams Grid */}
      {loading ? (
        <div className="py-16 flex justify-center">
          <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
        </div>
      ) : filteredExams.length === 0 ? (
        <EmptyState
          icon={FileQuestion}
          title="No Live Examinations Found"
          description="Create and schedule your first MCQ or Written Live assessment to deliver timed exams to enrolled students."
          action={
            <button
              onClick={openCreateModal}
              className="px-4 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs shadow-xs"
            >
              + Create Live Exam
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredExams.map((exam) => {
            const dynStatus = exam.dynamicStatus || exam.status;
            const isLive = dynStatus === 'LIVE';
            const isUpcoming = dynStatus === 'UPCOMING';
            const isDraft = exam.status === 'DRAFT';
            const isCompleted = dynStatus === 'COMPLETED' || exam.status === 'CLOSED';

            return (
              <div
                key={exam.id}
                className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  {/* Header Badge Row */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-lg tracking-wider flex items-center gap-1.5 ${
                        isLive
                          ? 'bg-emerald-100 text-emerald-800'
                          : isUpcoming
                          ? 'bg-sky-100 text-sky-800'
                          : isDraft
                          ? 'bg-amber-100 text-amber-800'
                          : isCompleted
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-rose-100 text-rose-800'
                      }`}>
                        {isLive && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />}
                        {dynStatus}
                      </span>

                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                        exam.examType === 'WRITTEN'
                          ? 'bg-indigo-50 text-indigo-700 border border-indigo-100'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}>
                        {exam.examType || 'MCQ'}
                      </span>
                    </div>

                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-100 text-slate-600 font-mono">
                      {exam.durationMinutes} Mins
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 mb-1 line-clamp-1">
                    {exam.title}
                  </h3>
                  <p className="text-xs text-slate-500 mb-4 line-clamp-2 font-medium">
                    {exam.description || (exam.examType === 'WRITTEN' ? 'Written paper assessment with answer upload.' : 'Standard timed multiple-choice assessment.')}
                  </p>

                  {/* Meta Details Box */}
                  <div className="bg-slate-50 rounded-2xl p-3.5 space-y-2 text-xs text-slate-600 border border-slate-100 mb-4">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-semibold text-[11px]">Class & Subject</span>
                      <span className="font-bold text-slate-800 truncate max-w-[170px]">
                        {exam.class?.name} • {exam.subject?.name}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-semibold text-[11px]">Marks / Pass Rule</span>
                      <span className="font-bold text-slate-800">
                        {exam.totalMarks} Total / Pass: {exam.passingMarks} ({exam.passMarkType})
                      </span>
                    </div>
                    {exam.startDateTime && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400 font-semibold">Scheduled Window</span>
                        <span className="font-medium text-slate-700 font-mono">
                          {new Date(exam.startDateTime).toLocaleDateString([], { month: 'short', day: 'numeric' })} {new Date(exam.startDateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                      <span className="text-slate-400 font-semibold text-[11px]">
                        {exam.examType === 'WRITTEN' ? 'Submissions' : 'Questions / Attempts'}
                      </span>
                      <span className="font-bold text-slate-800">
                        {exam.examType === 'WRITTEN'
                          ? `${exam._count?.attempts || 0} Papers Uploaded`
                          : `${exam._count?.questions || 0} Qs • ${exam._count?.attempts || 0} Submissions`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Action Buttons */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  {isDraft ? (
                    <button
                      onClick={() => setPublishConfirmExam(exam)}
                      className="flex-1 min-w-[120px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Live</span>
                    </button>
                  ) : isCompleted ? (
                    <button
                      onClick={() => setAnalyticsExam(exam)}
                      className="flex-1 min-w-[120px] py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-[#FFD978]" />
                      <span>Results &amp; Analytics</span>
                    </button>
                  ) : exam.examType === 'WRITTEN' ? (
                    <button
                      onClick={() => navigate(`/admin/exams/${exam.id}/marking`)}
                      className="flex-1 min-w-[120px] py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Marking Hub</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => setQuestionBuilderExam(exam)}
                      className="flex-1 min-w-[120px] py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <FileQuestion className="w-3.5 h-3.5 text-[#FFD978]" />
                      <span>Questions ({exam._count?.questions || 0})</span>
                    </button>
                  )}

                  <button
                    onClick={() => setMonitorExam(exam)}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                    title="View Submissions & Attempts"
                  >
                    <Users className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => setAnalyticsExam(exam)}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                    title="Performance Analytics"
                  >
                    <BarChart3 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => openEditModal(exam)}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                    title="Edit Exam Configuration"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => handleDeleteExam(exam.id)}
                    className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors"
                    title="Delete or Archive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* -------------------------------------------------------------
          Modal: Create / Edit Live Exam
      ------------------------------------------------------------- */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="bg-white w-full max-w-3xl rounded-xl shadow-md border border-slate-100 overflow-hidden max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#FFD978] text-slate-900 flex items-center justify-center font-bold shadow-xs">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold">
                    {examToEdit ? `Configure Live Exam: ${examToEdit.title}` : 'Create New Live Examination'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Real MySQL tenant-scoped academic examination
                  </p>
                </div>
              </div>
              <button
                onClick={() => setCreateModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              {examFormError && (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{examFormError}</span>
                </div>
              )}

              {/* SECTION 1: ACADEMIC CONTEXT */}
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <GraduationCap className="w-4 h-4 text-slate-900" />
                  <span>Section 1 — Academic Context & Batch Routing</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Academic Year *
                    </label>
                    <select
                      required
                      value={String(formData.academicYearId || '')}
                      onChange={(e) => setFormData({ ...formData, academicYearId: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    >
                      <option value="">Select Academic Year</option>
                      {academicYears.map((y) => (
                        <option key={y.id} value={String(y.id)}>
                          {y.name} {y.isCurrent ? '(Current Year)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {academicLevels.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Academic Level / Grade (Optional Filter)
                      </label>
                      <select
                        value={String(formData.academicLevelId || '')}
                        onChange={(e) => setFormData({ ...formData, academicLevelId: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                      >
                        <option value="">All Levels</option>
                        {academicLevels.map((lvl) => (
                          <option key={lvl.id} value={String(lvl.id)}>
                            {lvl.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Target Class / Batch *
                    </label>
                    <select
                      required
                      value={String(formData.classId || '')}
                      onChange={(e) => handleClassChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    >
                      <option value="">Select Class / Batch</option>
                      {filteredFormClasses.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name} {c.section ? `(${c.section})` : ''}
                        </option>
                      ))}
                    </select>
                    {levelFilterFallback && (
                      <p className="text-[11px] text-amber-700 font-medium mt-1">
                        No classes linked to this grade — showing all classes.
                      </p>
                    )}
                    {classes.length === 0 && (
                      <p className="text-[11px] text-rose-600 font-medium mt-1">
                        No active classes found. Add a class in Academic Setup first.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
                      <span>Academic Subject *</span>
                      {classSubjectsLoading && <span className="text-[10px] text-slate-400 font-normal">Loading mapped subjects...</span>}
                    </label>
                    <select
                      required
                      value={String(formData.subjectId || '')}
                      onChange={(e) => setFormData({ ...formData, subjectId: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    >
                      <option value="">Select Subject</option>
                      {availableClassSubjects.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.name} ({s.code || 'SUB'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Assigned Teacher / Examiner (Optional)
                    </label>
                    <select
                      value={String(formData.teacherId || '')}
                      onChange={(e) => setFormData({ ...formData, teacherId: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    >
                      <option value="">Institute Admin / Default</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={String(t.id)}>
                          {t.name} {t.employeeId ? `(${t.employeeId})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* SECTION 2: EXAM DETAILS & FORMAT */}
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <BookOpen className="w-4 h-4 text-slate-900" />
                  <span>Section 2 — Exam Details & Format</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Examination Title *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Grade 10 Mathematics Mid-Term Live Assessment"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  {/* Exam Type Selector */}
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Examination Format / Mode *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, examType: 'MCQ' })}
                        className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                          formData.examType === 'MCQ'
                            ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <Radio className={`w-4 h-4 mt-0.5 shrink-0 ${formData.examType === 'MCQ' ? 'text-[#FFD978]' : 'text-slate-400'}`} />
                        <div>
                          <p className="text-xs font-bold">MCQ / Objective</p>
                          <p className={`text-[11px] mt-0.5 ${formData.examType === 'MCQ' ? 'text-slate-300' : 'text-slate-500'}`}>
                            Auto-graded timed multiple-choice questions.
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, examType: 'WRITTEN' })}
                        className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                          formData.examType === 'WRITTEN'
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <FileText className={`w-4 h-4 mt-0.5 shrink-0 ${formData.examType === 'WRITTEN' ? 'text-white' : 'text-indigo-500'}`} />
                        <div>
                          <p className="text-xs font-bold">Written Paper</p>
                          <p className={`text-[11px] mt-0.5 ${formData.examType === 'WRITTEN' ? 'text-indigo-100' : 'text-slate-500'}`}>
                            Upload PDF answer scripts to Marking Hub.
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, examType: 'MIXED' })}
                        className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                          formData.examType === 'MIXED'
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <Layers className={`w-4 h-4 mt-0.5 shrink-0 ${formData.examType === 'MIXED' ? 'text-slate-950' : 'text-amber-600'}`} />
                        <div>
                          <p className="text-xs font-bold">Mixed Format</p>
                          <p className={`text-[11px] mt-0.5 ${formData.examType === 'MIXED' ? 'text-slate-900/80' : 'text-slate-500'}`}>
                            Combines MCQ bank with written evaluation.
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Instructions for Students *
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Read each question carefully. Once time expires, answers will automatically submit."
                      value={formData.instructions}
                      onChange={(e) => setFormData({ ...formData, instructions: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 3: LIVE SCHEDULE & TIMING */}
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Clock className="w-4 h-4 text-slate-900" />
                  <span>Section 3 — Live Schedule & Availability Window</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Start Date & Time
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.startDateTime}
                      onChange={(e) => setFormData({ ...formData, startDateTime: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      End Date & Time
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.endDateTime}
                      onChange={(e) => setFormData({ ...formData, endDateTime: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Duration (Minutes) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={formData.durationMinutes}
                      onChange={(e) => setFormData({ ...formData, durationMinutes: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Max Attempts
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={formData.maxAttempts}
                      onChange={(e) => setFormData({ ...formData, maxAttempts: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 4: MARK SETTINGS */}
              <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Award className="w-4 h-4 text-slate-900" />
                  <span>Section 4 — Marks & Passing Threshold</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Total Marks *
                    </label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={formData.totalMarks}
                      onChange={(e) => setFormData({ ...formData, totalMarks: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-black focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Pass Mark *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={formData.passingMarks}
                      onChange={(e) => setFormData({ ...formData, passingMarks: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-black focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Pass Calculation Mode
                    </label>
                    <select
                      value={formData.passMarkType}
                      onChange={(e) => setFormData({ ...formData, passMarkType: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    >
                      <option value="MARKS">Absolute Marks</option>
                      <option value="PERCENTAGE">Percentage (%)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* SECTION 5: MCQ QUESTION BUILDER (MCQ OR MIXED) */}
              {(formData.examType === 'MCQ' || formData.examType === 'MIXED') && (
                <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                      <FileQuestion className="w-4 h-4 text-slate-900" />
                      <span>Section 5 — MCQ Questions Bank</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setShowInlineBulkImport((prev) => !prev)}
                        className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#FFD978]" />
                        <span>{showInlineBulkImport ? 'Hide Bulk Import' : 'Bulk Import MCQs'}</span>
                      </button>
                      <span className={`px-2.5 py-1 rounded-lg font-bold text-[11px] ${
                        Math.abs(calculatedQuestionTotal - parseFloat(formData.totalMarks || 0)) < 0.01
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}>
                        Questions Total: {calculatedQuestionTotal} / {formData.totalMarks} Marks
                      </span>
                      {calculatedQuestionTotal > 0 &&
                        Math.abs(calculatedQuestionTotal - parseFloat(formData.totalMarks || 0)) >= 0.01 && (
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({ ...prev, totalMarks: calculatedQuestionTotal }))
                            }
                            className="px-2 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 text-[11px] font-bold hover:bg-amber-50"
                          >
                            Sync Total
                          </button>
                        )}
                    </div>
                  </div>

                  {showInlineBulkImport && (
                    <BulkMcqImportPanel
                      onImport={handleInlineBulkImport}
                      onClose={() => setShowInlineBulkImport(false)}
                    />
                  )}

                  {/* Questions List */}
                  <div className="space-y-4">
                    {(formData.questions || []).map((q, qIdx) => (
                      <div key={qIdx} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-slate-900 text-[#FFD978] flex items-center justify-center font-bold text-xs">
                              {qIdx + 1}
                            </span>
                            <span className="text-xs font-bold text-slate-800">Question #{qIdx + 1}</span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <div className="flex items-center gap-1 mr-2">
                              <span className="text-[11px] font-semibold text-slate-500">Marks:</span>
                              <input
                                type="number"
                                min="0.5"
                                step="0.5"
                                value={q.marks}
                                onChange={(e) => handleUpdateQuestion(qIdx, 'marks', e.target.value)}
                                className="w-14 px-2 py-0.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-center"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => handleMoveQuestion(qIdx, -1)}
                              disabled={qIdx === 0}
                              className="p-1 rounded-lg text-slate-400 hover:text-slate-900 disabled:opacity-30"
                              title="Move Up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveQuestion(qIdx, 1)}
                              disabled={qIdx === (formData.questions.length - 1)}
                              className="p-1 rounded-lg text-slate-400 hover:text-slate-900 disabled:opacity-30"
                              title="Move Down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(qIdx)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600"
                              title="Delete Question"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <textarea
                            rows={2}
                            placeholder="Enter question statement here..."
                            value={q.question}
                            onChange={(e) => handleUpdateQuestion(qIdx, 'question', e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                          />
                        </div>

                        {/* Options A, B, C, D */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {['A', 'B', 'C', 'D'].map((optKey) => {
                            const optObj = (q.options || []).find((o) => o.id === optKey) || { id: optKey, text: '' };
                            const isCorrect = q.correctAnswer === optKey;

                            return (
                              <div
                                key={optKey}
                                className={`p-2.5 rounded-xl border transition-all flex items-center gap-2 ${
                                  isCorrect
                                    ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-400'
                                    : 'bg-slate-50/50 border-slate-200'
                                }`}
                              >
                                <label className="flex items-center gap-1.5 cursor-pointer shrink-0">
                                  <input
                                    type="radio"
                                    name={`correct_${qIdx}`}
                                    checked={isCorrect}
                                    onChange={() => handleUpdateQuestion(qIdx, 'correctAnswer', optKey)}
                                    className="w-3.5 h-3.5 text-emerald-600 focus:ring-emerald-500"
                                  />
                                  <span className={`text-[11px] font-mono font-bold ${isCorrect ? 'text-emerald-800' : 'text-slate-600'}`}>
                                    {optKey}:
                                  </span>
                                </label>
                                <input
                                  type="text"
                                  placeholder={`Option ${optKey} text...`}
                                  value={optObj.text || ''}
                                  onChange={(e) => handleUpdateOption(qIdx, optKey, e.target.value)}
                                  className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:ring-1 focus:ring-slate-900"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={handleAddQuestion}
                      className="w-full py-3 rounded-2xl border-2 border-dashed border-slate-200 hover:border-slate-400 text-slate-700 font-bold text-xs transition-colors flex items-center justify-center gap-2 bg-white"
                    >
                      <Plus className="w-4 h-4 text-slate-900" />
                      <span>+ Add MCQ Question</span>
                    </button>
                  </div>
                </div>
              )}

              {/* SECTION 6: ASSESSMENT & PROCTORING TOGGLES */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 pb-1 border-b border-slate-200">
                  <ShieldAlert className="w-4 h-4 text-slate-900" />
                  <span>Section 6 — Shuffling, Proctoring &amp; Result Rules</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="font-bold text-slate-800 block">Shuffle Questions</span>
                    <span className="text-[11px] text-slate-500">Randomize question order uniquely for each student</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.randomizeQuestions}
                    onChange={(e) => setFormData({ ...formData, randomizeQuestions: e.target.checked })}
                    className="w-4 h-4 rounded text-slate-900 focus:ring-[#FFD978] shrink-0"
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="font-bold text-slate-800 block">Shuffle Options</span>
                    <span className="text-[11px] text-slate-500">Randomize A, B, C, D answer choices per question</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.randomizeOptions}
                    onChange={(e) => setFormData({ ...formData, randomizeOptions: e.target.checked })}
                    className="w-4 h-4 rounded text-slate-900 focus:ring-[#FFD978] shrink-0"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-200/70">
                  <div>
                    <span className="font-bold text-slate-800 block">Tab-Switch Warning Limit</span>
                    <span className="text-[11px] text-slate-500">
                      Auto-submit exam if student switches tabs/apps too many times
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={formData.tabSwitchLimit}
                      onChange={(e) =>
                        setFormData({ ...formData, tabSwitchLimit: parseInt(e.target.value, 10) || 0 })
                      }
                      className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-slate-900"
                    >
                      <option value={0}>Disabled (Track Only)</option>
                      <option value={2}>Auto-submit after 2 switches</option>
                      <option value={3}>Auto-submit after 3 switches</option>
                      <option value={5}>Auto-submit after 5 switches</option>
                    </select>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-200/70">
                  <div>
                    <span className="font-bold text-slate-800 block">Display Result &amp; Scorecard Immediately</span>
                    <span className="text-[11px] text-slate-500">Show score and pass/fail status upon submission</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.publishResult}
                    onChange={(e) => setFormData({ ...formData, publishResult: e.target.checked })}
                    className="w-4 h-4 rounded text-slate-900 focus:ring-[#FFD978] shrink-0"
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-white text-xs font-semibold transition-colors"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={savingExam}
                  onClick={() => handleSaveExam('DRAFT')}
                  className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs transition-all disabled:opacity-50 flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-600" />
                  <span>Save as Draft</span>
                </button>

                <button
                  type="button"
                  disabled={savingExam}
                  onClick={() => handleSaveExam('PUBLISHED')}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  {savingExam ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Publish Live Exam</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------
          Modal: Publish Confirmation Dialog
      ------------------------------------------------------------- */}
      {publishConfirmExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="bg-white w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl shadow-lg border border-slate-200 p-6 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
              <Send className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900">
                Publish Live Examination?
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                <strong>{publishConfirmExam.title}</strong> will be published. Eligible students enrolled in <strong>{publishConfirmExam.class?.name}</strong> will see this examination according to its scheduled start and end time.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPublishConfirmExam(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishingAction}
                onClick={() => handleDirectPublish(publishConfirmExam.id)}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                {publishingAction ? 'Publishing...' : 'Confirm & Publish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------
          Modal: Question Builder (Standalone)
      ------------------------------------------------------------- */}
      {questionBuilderExam && (
        <QuestionBuilderModal
          exam={questionBuilderExam}
          onClose={() => {
            setQuestionBuilderExam(null);
            fetchExams();
          }}
        />
      )}

      {/* -------------------------------------------------------------
          Modal: Submissions & Attempt Monitor
      ------------------------------------------------------------- */}
      {monitorExam && (
        <AttemptMonitorModal
          exam={monitorExam}
          institute={institute}
          onClose={() => setMonitorExam(null)}
        />
      )}

      {/* -------------------------------------------------------------
          Modal: Real-time Analytics
      ------------------------------------------------------------- */}
      {analyticsExam && (
        <ExamAnalyticsModal
          exam={analyticsExam}
          institute={institute}
          onClose={() => setAnalyticsExam(null)}
        />
      )}
    </div>
  );
}

/**
 * Question Builder Component Modal
 */
function QuestionBuilderModal({ exam, onClose }) {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [publishing, setPublishing] = useState(false);

  // Add / Edit Question Form
  const [isAdding, setIsAdding] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkImporting, setBulkImporting] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [qForm, setQForm] = useState({
    question: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctAnswer: 'A',
    marks: 1,
    explanation: '',
  });

  const fetchQuestions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest(`/exams/${exam.id}`);
      if (res.success && res.data) {
        setQuestions(res.data.questions || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load questions.');
    } finally {
      setLoading(false);
    }
  }, [exam.id]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  const openNewQuestion = () => {
    setEditingQuestionId(null);
    setQForm({
      question: '',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      correctAnswer: 'A',
      marks: 1,
      explanation: '',
    });
    setIsAdding(true);
  };

  const openEditQuestion = (q) => {
    const opts = Array.isArray(q.options) ? q.options : JSON.parse(q.options || '[]');
    setEditingQuestionId(q.id);
    setQForm({
      question: q.question,
      optionA: opts[0]?.text || opts[0] || '',
      optionB: opts[1]?.text || opts[1] || '',
      optionC: opts[2]?.text || opts[2] || '',
      optionD: opts[3]?.text || opts[3] || '',
      correctAnswer: q.correctAnswer || 'A',
      marks: q.marks || 1,
      explanation: q.explanation || '',
    });
    setIsAdding(true);
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    if (!qForm.question.trim() || !qForm.optionA.trim() || !qForm.optionB.trim()) {
      alert('Question text and at least Options A and B are required.');
      return;
    }

    const options = [
      { id: 'A', text: qForm.optionA.trim() },
      { id: 'B', text: qForm.optionB.trim() },
      ...(qForm.optionC.trim() ? [{ id: 'C', text: qForm.optionC.trim() }] : []),
      ...(qForm.optionD.trim() ? [{ id: 'D', text: qForm.optionD.trim() }] : []),
    ];

    const payload = {
      question: qForm.question.trim(),
      options,
      correctAnswer: qForm.correctAnswer,
      marks: parseFloat(qForm.marks) || 1,
      explanation: qForm.explanation?.trim() || null,
    };

    try {
      if (editingQuestionId) {
        await apiRequest(`/exams/${exam.id}/questions/${editingQuestionId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest(`/exams/${exam.id}/questions`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      setIsAdding(false);
      fetchQuestions();
    } catch (err) {
      alert(err.message || 'Failed to save question.');
    }
  };

  const handleDeleteQuestion = async (qId) => {
    if (!window.confirm('Delete this question from the bank?')) return;
    try {
      await apiRequest(`/exams/${exam.id}/questions/${qId}`, { method: 'DELETE' });
      fetchQuestions();
    } catch (err) {
      alert(err.message || 'Failed to delete question.');
    }
  };

  const handleBulkImportQuestions = async (parsedQuestions) => {
    try {
      setBulkImporting(true);
      const res = await apiRequest(`/exams/${exam.id}/questions/bulk`, {
        method: 'POST',
        body: JSON.stringify({ questions: parsedQuestions }),
      });
      if (!res.success) {
        throw new Error(res.message || 'Failed to import questions.');
      }
      setShowBulkImport(false);
      await fetchQuestions();
    } catch (err) {
      alert(err.message || 'Failed to bulk import questions.');
    } finally {
      setBulkImporting(false);
    }
  };

  // Publish / Close Actions
  const handlePublish = async () => {
    try {
      setPublishing(true);
      const res = await apiRequest(`/exams/${exam.id}/publish`, { method: 'PATCH' });
      if (res.success) {
        alert('Exam published successfully!');
        onClose();
      }
    } catch (err) {
      alert(err.message || 'Failed to publish exam.');
    } finally {
      setPublishing(false);
    }
  };

  const calculatedMarksTotal = questions.reduce((acc, q) => acc + (q.marks || 0), 0);
  const isMarksMatching = Math.abs(calculatedMarksTotal - exam.totalMarks) < 0.01;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
      <div className="bg-white w-full max-w-3xl rounded-xl shadow-md border border-slate-100 overflow-hidden max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2">
              <FileQuestion className="w-5 h-5 text-[#FFD978]" />
              <span>Question Bank: {exam.title}</span>
            </h3>
            <p className="text-xs text-slate-400">
              Configure and validate multiple choice questions
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white rounded-xl">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Validation Bar */}
        <div className={`px-6 py-3 border-b flex items-center justify-between text-xs font-semibold ${
          isMarksMatching
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-amber-50 text-amber-900 border-amber-200'
        }`}>
          <div className="flex items-center gap-3">
            <span>Questions: <strong>{questions.length}</strong></span>
            <span>•</span>
            <span>Calculated Marks: <strong>{calculatedMarksTotal}</strong></span>
            <span>•</span>
            <span>Configured Total: <strong>{exam.totalMarks}</strong></span>
          </div>

          {!isMarksMatching && (
            <span className="text-[11px] font-bold text-amber-700 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> Marks mismatch
            </span>
          )}
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* Question Form */}
          {isAdding ? (
            <form onSubmit={handleSaveQuestion} className="bg-slate-50 p-6 rounded-xl border border-slate-200 space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {editingQuestionId ? 'Edit Question' : 'Add MCQ Question'}
              </h4>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Question Text *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="e.g. Which of the following is a primary color?"
                  value={qForm.question}
                  onChange={(e) => setQForm({ ...qForm, question: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>

              {/* Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {['A', 'B', 'C', 'D'].map((key) => {
                  const fieldKey = `option${key}`;
                  const isCorrect = qForm.correctAnswer === key;

                  return (
                    <div key={key} className={`p-3 rounded-2xl border transition-all ${
                      isCorrect ? 'bg-emerald-50/60 border-emerald-300 ring-1 ring-emerald-400' : 'bg-white border-slate-200'
                    }`}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-bold text-slate-700">Option {key}</span>
                        <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600 cursor-pointer">
                          <input
                            type="radio"
                            name="correctAnswerRadio"
                            checked={isCorrect}
                            onChange={() => setQForm({ ...qForm, correctAnswer: key })}
                            className="w-3.5 h-3.5 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className={isCorrect ? 'text-emerald-700' : ''}>Correct</span>
                        </label>
                      </div>
                      <input
                        type="text"
                        placeholder={`Option ${key} text...`}
                        value={qForm[fieldKey]}
                        onChange={(e) => setQForm({ ...qForm, [fieldKey]: e.target.value })}
                        className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Marks Awarded *
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    required
                    value={qForm.marks}
                    onChange={(e) => setQForm({ ...qForm, marks: e.target.value })}
                    className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Explanation (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Solution rationale..."
                    value={qForm.explanation}
                    onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })}
                    className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800"
                >
                  Save Question
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  onClick={() => {
                    setShowBulkImport(false);
                    openNewQuestion();
                  }}
                  className="w-full py-3 rounded-xl border-2 border-dashed border-slate-200 hover:border-slate-400 text-slate-700 hover:text-slate-900 font-bold text-xs transition-colors flex items-center justify-center gap-2 bg-white"
                >
                  <Plus className="w-4 h-4 text-slate-900" />
                  <span>Add Single MCQ Question</span>
                </button>
                <button
                  onClick={() => setShowBulkImport((prev) => !prev)}
                  className="w-full py-3 rounded-xl border border-amber-300 bg-amber-50/70 hover:bg-amber-100/70 text-slate-900 font-bold text-xs transition-colors flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4 text-amber-800" />
                  <span>{showBulkImport ? 'Hide Bulk Import' : 'Bulk Import MCQs (CSV / Paste)'}</span>
                </button>
              </div>
              {showBulkImport && (
                <BulkMcqImportPanel
                  importing={bulkImporting}
                  onImport={handleBulkImportQuestions}
                  onClose={() => setShowBulkImport(false)}
                />
              )}
            </div>
          )}

          {/* Questions List */}
          <div className="space-y-3">
            {questions.map((q, idx) => {
              const opts = Array.isArray(q.options) ? q.options : JSON.parse(q.options || '[]');
              return (
                <div key={q.id} className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-slate-900 text-[#FFD978] flex items-center justify-center font-bold text-xs">
                        {idx + 1}
                      </span>
                      <h5 className="text-xs font-bold text-slate-900">{q.question}</h5>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700">
                        {q.marks} {q.marks === 1 ? 'Mark' : 'Marks'}
                      </span>
                      <button
                        onClick={() => openEditQuestion(q)}
                        className="p-1.5 text-slate-400 hover:text-slate-900 rounded-lg"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteQuestion(q.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                    {opts.map((o, optIdx) => {
                      const optId = typeof o === 'object' ? (o.id || o.key) : String.fromCharCode(65 + optIdx);
                      const optText = typeof o === 'object' ? o.text : o;
                      const isCorrect = String(q.correctAnswer).trim().toUpperCase() === String(optId).trim().toUpperCase();

                      return (
                        <div key={optIdx} className={`p-2 rounded-xl border flex items-center gap-2 ${
                          isCorrect ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-bold' : 'bg-slate-50 border-slate-100 text-slate-600'
                        }`}>
                          <span className="w-4 h-4 rounded-full bg-white flex items-center justify-center text-[10px] shadow-2xs font-mono">
                            {optId}
                          </span>
                          <span className="truncate">{optText}</span>
                          {isCorrect && <Check className="w-3 h-3 text-emerald-600 ml-auto shrink-0" />}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-white text-xs font-semibold"
          >
            Close
          </button>

          <button
            onClick={handlePublish}
            disabled={publishing || !isMarksMatching || questions.length === 0}
            className="px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all disabled:opacity-40 flex items-center gap-2"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Publish Exam Now</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Submissions & Attempts Monitor Modal
 */
function AttemptMonitorModal({ exam, institute, onClose }) {
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    const fetchAttempts = async () => {
      try {
        setLoading(true);
        const res = await apiRequest(`/exams/${exam.id}/attempts`);
        if (res.success) setAttempts(res.data || []);
      } catch (err) {
        console.error('Failed to load attempts:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAttempts();
  }, [exam.id]);

  const rankedRows = useMemo(() => {
    return [...attempts]
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
      .map((att, idx) => ({
        rank: att.score !== null ? idx + 1 : null,
        id: att.id,
        studentName: att.student?.name || 'Student',
        rollNo: att.student?.admissionNumber || att.student?.rollNo || 'N/A',
        score: att.score,
        percentage:
          att.percentage !== null && att.percentage !== undefined
            ? att.percentage
            : att.score !== null && exam.totalMarks > 0
            ? Math.round((att.score / exam.totalMarks) * 10000) / 100
            : null,
        isPassed: att.isPassed,
        status: att.status,
        startedAt: att.startedAt,
        submittedAt: att.submittedAt,
        tabSwitches: att.tabSwitches ?? 0,
      }));
  }, [attempts, exam.totalMarks]);

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportExamResultsBrandedPdf({
        exam,
        analytics: null,
        rows: rankedRows,
        institute,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
      <div className="bg-white w-full max-w-4xl rounded-xl shadow-lg border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold flex items-center gap-2 truncate">
              <Users className="w-5 h-5 text-[#FFD978] shrink-0" />
              <span className="truncate">Student Submissions: {exam.title}</span>
            </h3>
            <p className="text-xs text-slate-400">
              Live audit of student attempts, scores &amp; proctoring tab switches
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white rounded-xl shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!loading && rankedRows.length > 0 && (
          <div className="px-5 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold text-slate-600">
              Total Submissions: <strong className="text-slate-900">{rankedRows.length}</strong>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadExamResultsCsv({ exam, rows: rankedRows })}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleExportPdf}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5 text-[#FFD978]" />
                <span>{exportingPdf ? 'Generating...' : 'Branded PDF'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0">
          {loading ? (
            <div className="py-12 flex justify-center">
              <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
            </div>
          ) : rankedRows.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No students have attempted this examination yet.
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                      <th className="py-3 px-3 text-center">Rank</th>
                      <th className="py-3 px-3">Student</th>
                      <th className="py-3 px-3">Submitted</th>
                      <th className="py-3 px-3 text-right">Score</th>
                      <th className="py-3 px-3 text-center">Result</th>
                      <th className="py-3 px-3 text-center">Tab Switches</th>
                      <th className="py-3 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rankedRows.map((att) => (
                      <tr key={att.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 text-center font-bold text-slate-700">
                          {att.rank ? `#${att.rank}` : '—'}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-bold text-slate-900">{att.studentName}</p>
                          <p className="text-[10px] text-slate-400 font-mono">{att.rollNo}</p>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {att.submittedAt
                            ? new Date(att.submittedAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'In Progress'}
                        </td>
                        <td className="py-3 px-3 text-right font-black text-slate-900 whitespace-nowrap">
                          {att.score !== null ? `${att.score} / ${exam.totalMarks}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {att.isPassed !== null ? (
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                att.isPassed
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {att.isPassed ? 'PASS' : 'FAIL'}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md font-bold text-[10px] ${
                              att.tabSwitches >= 3
                                ? 'bg-rose-100 text-rose-700'
                                : att.tabSwitches > 0
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {att.tabSwitches}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-lg whitespace-nowrap ${
                              att.status === 'SUBMITTED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : att.status === 'AUTO_SUBMITTED'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {att.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden space-y-2.5">
                {rankedRows.map((att) => (
                  <div
                    key={att.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {att.rank && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-[#FFD978] text-[10px] font-bold">
                              #{att.rank}
                            </span>
                          )}
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {att.studentName}
                          </p>
                        </div>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {att.rollNo}
                        </p>
                      </div>
                      {att.isPassed !== null && (
                        <span
                          className={`shrink-0 whitespace-nowrap text-[10px] font-black px-2 py-0.5 rounded-full ${
                            att.isPassed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {att.isPassed ? 'PASS' : 'FAIL'}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                      <span className="font-black text-slate-900">
                        Score: {att.score !== null ? `${att.score} / ${exam.totalMarks}` : '—'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            att.tabSwitches >= 3
                              ? 'bg-rose-100 text-rose-700'
                              : att.tabSwitches > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          Tab Switches: {att.tabSwitches}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                          {att.status}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Performance Analytics, Leaderboard & Branded Export Modal
 */
function ExamAnalyticsModal({ exam, institute, onClose }) {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        setLoading(true);
        const res = await apiRequest(`/exams/${exam.id}/analytics`);
        if (res.success) setAnalytics(res.data);
      } catch (err) {
        console.error('Failed to load exam analytics:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, [exam.id]);

  const leaderboard = analytics?.leaderboard || [];
  const effectiveInstitute = analytics?.institute || institute || {};

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportExamResultsBrandedPdf({
        exam,
        analytics,
        rows: leaderboard,
        institute: effectiveInstitute,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
      <div className="bg-white w-full max-w-4xl rounded-xl shadow-lg border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold flex items-center gap-2 truncate">
              <BarChart3 className="w-5 h-5 text-[#FFD978] shrink-0" />
              <span className="truncate">Exam Analytics &amp; Leaderboard: {exam.title}</span>
            </h3>
            <p className="text-xs text-slate-400">
              Class summary, student rankings, proctoring audit &amp; branded report export
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white rounded-xl shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Export Toolbar */}
        {!loading && analytics && (
          <div className="px-5 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="text-xs text-slate-600 font-medium">
              {analytics.className || exam.class?.name}
              {analytics.subjectName || exam.subject?.name
                ? ` • ${analytics.subjectName || exam.subject?.name}`
                : ''}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadExamResultsCsv({ exam, rows: leaderboard })}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={handleExportPdf}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5 text-[#FFD978]" />
                <span>{exportingPdf ? 'Generating...' : 'Export Branded PDF'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-6 overflow-y-auto flex-1 min-h-0 space-y-6">
          {loading ? (
            <div className="py-12 flex justify-center">
              <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
            </div>
          ) : analytics ? (
            <>
              {/* Summary KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center">
                  <span className="text-[10px] font-bold uppercase text-slate-500">Total Attempted</span>
                  <p className="text-xl font-black text-slate-900 mt-1">
                    {analytics.totalAttempted}
                    <span className="text-xs font-semibold text-slate-400">
                      {' '}/ {analytics.totalEligible}
                    </span>
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-center">
                  <span className="text-[10px] font-bold uppercase text-amber-800">Class Average</span>
                  <p className="text-xl font-black text-slate-900 mt-1">
                    {analytics.averageScore}
                    <span className="text-xs font-semibold text-slate-500"> / {exam.totalMarks}</span>
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-center">
                  <span className="text-[10px] font-bold uppercase text-emerald-700">Highest Score</span>
                  <p className="text-xl font-black text-emerald-800 mt-1">
                    {analytics.highestScore}
                    <span className="text-xs font-semibold text-emerald-600"> / {exam.totalMarks}</span>
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-center">
                  <span className="text-[10px] font-bold uppercase text-blue-700">Pass Rate %</span>
                  <p className="text-xl font-black text-blue-800 mt-1">{analytics.passRate}%</p>
                </div>
              </div>

              {/* Distribution & Pass/Fail */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Performance Breakdown
                  </h4>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-600">Passed Candidates</span>
                    <span className="font-black text-emerald-600">{analytics.passCount}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-600">Failed Candidates</span>
                    <span className="font-black text-rose-600">{analytics.failCount}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-600">Lowest Score Recorded</span>
                    <span className="font-black text-slate-900">
                      {analytics.lowestScore} / {exam.totalMarks}
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                    Score Distribution
                  </h4>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {(analytics.distribution || []).map((bin, idx) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-white border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500">{bin.range}</span>
                        <p className="text-base font-black text-slate-900 mt-0.5">{bin.count}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Student Leaderboard / Submissions Table */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-600" />
                    <span>Student Leaderboard &amp; Submissions ({leaderboard.length})</span>
                  </h4>
                </div>

                {leaderboard.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 border border-slate-200 rounded-xl bg-slate-50">
                    No student submissions recorded yet.
                  </div>
                ) : (
                  <>
                    {/* Desktop Table */}
                    <div className="hidden md:block border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                            <th className="py-2.5 px-3 text-center">Rank</th>
                            <th className="py-2.5 px-3">Student</th>
                            <th className="py-2.5 px-3 text-right">Score</th>
                            <th className="py-2.5 px-3 text-right">%</th>
                            <th className="py-2.5 px-3 text-center">Result</th>
                            <th className="py-2.5 px-3 text-center">Tab Switches</th>
                            <th className="py-2.5 px-3 text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {leaderboard.map((row) => (
                            <tr key={row.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 text-center font-black text-slate-800">
                                {row.rank ? (
                                  <span
                                    className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-[11px] ${
                                      row.rank === 1
                                        ? 'bg-amber-100 text-amber-900'
                                        : row.rank === 2
                                        ? 'bg-slate-200 text-slate-800'
                                        : row.rank === 3
                                        ? 'bg-orange-100 text-orange-900'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    #{row.rank}
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <p className="font-bold text-slate-900">{row.studentName}</p>
                                <p className="text-[10px] font-mono text-slate-400">{row.rollNo}</p>
                              </td>
                              <td className="py-2.5 px-3 text-right font-black text-slate-900">
                                {row.score !== null ? `${row.score} / ${exam.totalMarks}` : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-slate-700">
                                {row.percentage !== null ? `${row.percentage}%` : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {row.isPassed !== null ? (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                      row.isPassed
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-rose-100 text-rose-800'
                                    }`}
                                  >
                                    {row.isPassed ? 'PASS' : 'FAIL'}
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                    row.tabSwitches >= 3
                                      ? 'bg-rose-100 text-rose-700'
                                      : row.tabSwitches > 0
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {row.tabSwitches ?? 0}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                                  {row.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Stacked Cards */}
                    <div className="md:hidden space-y-2.5">
                      {leaderboard.map((row) => (
                        <div
                          key={row.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {row.rank && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-900 text-[#FFD978] text-[10px] font-bold">
                                    #{row.rank}
                                  </span>
                                )}
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {row.studentName}
                                </p>
                              </div>
                              <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                                {row.rollNo}
                              </p>
                            </div>
                            {row.isPassed !== null && (
                              <span
                                className={`shrink-0 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-black ${
                                  row.isPassed
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {row.isPassed ? 'PASS' : 'FAIL'}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                            <span className="font-black text-slate-900">
                              {row.score !== null ? `${row.score} / ${exam.totalMarks}` : '—'}
                              {row.percentage !== null ? ` (${row.percentage}%)` : ''}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                row.tabSwitches >= 3
                                  ? 'bg-rose-100 text-rose-700'
                                  : row.tabSwitches > 0
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              Tab Switches: {row.tabSwitches ?? 0}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              No analytics data available.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
