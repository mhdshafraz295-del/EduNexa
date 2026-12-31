import React, { useState, useEffect, useCallback } from 'react';
import { connectRequest } from './connectApi';
import { classifyLink } from './connectMediaHelpers';
import {
  ArrowLeft,
  Search,
  FileText,
  Video,
  Globe,
  ExternalLink,
  Plus,
  Trash2,
  X,
  BookOpen,
} from 'lucide-react';

const GRADE_OPTIONS = ['All', 'A/L', 'O/L', 'Grade 11', 'Grade 10', 'Grade 6-9', 'Other'];
const MEDIUM_OPTIONS = ['All', 'Tamil', 'Sinhala', 'English'];
const RESOURCE_TYPES = ['Past Paper', 'Short Note', 'Marking Scheme', 'Video'];

export default function ConnectNotesVaultModal({
  currentUser,
  onClose,
  showToast,
}) {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [grade, setGrade] = useState('All');
  const [medium, setMedium] = useState('All');

  // Share Note Modal (Approved Teachers)
  const [shareOpen, setShareOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(
    (currentUser?.subjects || '').split(',')[0]?.trim() || ''
  );
  const [formGrade, setFormGrade] = useState('A/L');
  const [formMedium, setFormMedium] = useState(currentUser?.medium || 'English');
  const [resourceType, setResourceType] = useState('Past Paper');
  const [linkUrl, setLinkUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isApprovedTeacher = currentUser?.role === 'TEACHER' && currentUser?.status === 'APPROVED';

  const fetchResources = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (grade !== 'All') params.set('grade', grade);
      if (medium !== 'All') params.set('medium', medium);
      if (query.trim()) params.set('q', query.trim());
      const qs = params.toString();
      const res = await connectRequest(`/resources${qs ? `?${qs}` : ''}`);
      if (res.success) setResources(res.data || []);
    } catch {
      setResources([]);
    } finally {
      setLoading(false);
    }
  }, [grade, medium, query]);

  useEffect(() => {
    const timer = setTimeout(() => fetchResources(), 180);
    return () => clearTimeout(timer);
  }, [fetchResources]);

  const handleShareSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim() || !linkUrl.trim() || submitting) return;
    if (!classifyLink(linkUrl)) {
      showToast?.('Please enter a valid http:// or https:// link', 'error');
      return;
    }
    try {
      setSubmitting(true);
      const res = await connectRequest('/resources', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          subject: subject.trim(),
          grade: formGrade,
          medium: formMedium,
          resourceType,
          linkUrl: linkUrl.trim(),
        }),
      });
      if (res.success && res.data) {
        setResources((prev) => [res.data, ...prev]);
        setTitle('');
        setLinkUrl('');
        setShareOpen(false);
        showToast?.('Note added to Vault');
      }
    } catch (err) {
      showToast?.(err.message || 'Could not share resource', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      const res = await connectRequest(`/resources/${id}`, { method: 'DELETE' });
      if (res.success) {
        setResources((prev) => prev.filter((r) => r.id !== id));
        showToast?.('Resource removed');
      }
    } catch (err) {
      showToast?.(err.message || 'Could not delete resource', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex justify-center">
      <div className="w-full md:max-w-md h-[100dvh] bg-[#F8FAFC] md:border-x md:border-slate-200 flex flex-col overflow-hidden">
        {/* Pinned Header */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 -ml-1 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold text-[#0F172A] truncate">Notes &amp; Past Papers</h2>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700] shrink-0" />
              </div>
              <p className="text-[10px] text-[#64748B]">Free study vault shared by verified teachers</p>
            </div>
          </div>

          {isApprovedTeacher && (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Share Note</span>
            </button>
          )}
        </div>

        {/* Filter Bar */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-2.5 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search past papers, subjects, or notes..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-[#0F172A]"
            >
              {GRADE_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g === 'All' ? 'All Grades' : g}
                </option>
              ))}
            </select>

            <select
              value={medium}
              onChange={(e) => setMedium(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-[#0F172A]"
            >
              {MEDIUM_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m === 'All' ? 'All Mediums' : `${m} Medium`}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Scrollable Resource List */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2.5">
          {loading ? (
            <div className="py-10 flex justify-center">
              <div className="w-5 h-5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : resources.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2">
              <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
                <BookOpen className="w-4 h-4" />
              </div>
              <p className="text-sm font-bold text-[#0F172A]">No study notes yet</p>
              <p className="text-xs text-[#64748B] max-w-xs mx-auto">
                {isApprovedTeacher
                  ? 'Share a Google Drive PDF, past paper, or marking scheme link for students.'
                  : 'Free past papers and short notes shared by verified teachers will appear here.'}
              </p>
            </div>
          ) : (
            resources.map((r) => {
              const linkInfo = classifyLink(r.linkUrl);
              const Icon =
                linkInfo?.type === 'youtube' || r.resourceType === 'Video'
                  ? Video
                  : linkInfo?.type === 'document'
                  ? FileText
                  : Globe;

              return (
                <div
                  key={r.id}
                  className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#0F172A] shrink-0 mt-0.5">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-[#0F172A] leading-snug">{r.title}</h3>
                        <p className="text-[11px] text-[#64748B] mt-0.5 truncate">
                          Shared by {r.uploader?.name || 'Teacher'}
                        </p>
                      </div>
                    </div>

                    {r.isOwn && (
                      <button
                        type="button"
                        onClick={() => handleDelete(r.id)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 shrink-0"
                        aria-label="Delete resource"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-bold text-[#0F172A]">
                        {r.resourceType}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#64748B]">
                        {r.subject}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#64748B]">
                        {r.grade} • {r.medium}
                      </span>
                    </div>

                    {linkInfo && (
                      <a
                        href={linkInfo.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-semibold"
                      >
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Share Note Modal (Approved Teachers) */}
      {shareOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShareOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-[#0F172A]">Share Free Note / Past Paper</h3>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleShareSubmit} className="space-y-2.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 2024 A/L Physics Past Paper + Marking"
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#0F172A]">Subject</label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Physics"
                    className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#0F172A]">Type</label>
                  <select
                    value={resourceType}
                    onChange={(e) => setResourceType(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  >
                    {RESOURCE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#0F172A]">Grade</label>
                  <select
                    value={formGrade}
                    onChange={(e) => setFormGrade(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  >
                    {GRADE_OPTIONS.filter((g) => g !== 'All').map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#0F172A]">Medium</label>
                  <select
                    value={formMedium}
                    onChange={(e) => setFormMedium(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  >
                    {MEDIUM_OPTIONS.filter((m) => m !== 'All').map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">
                  Drive / PDF / YouTube Link
                </label>
                <input
                  type="url"
                  required
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40"
              >
                {submitting ? 'Sharing...' : 'Share to Vault'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
