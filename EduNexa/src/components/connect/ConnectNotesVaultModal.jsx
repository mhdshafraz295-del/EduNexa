import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  Copy,
  Play,
  ChevronDown,
} from 'lucide-react';

const GRADE_OPTIONS = ['All', 'A/L', 'O/L', 'Grade 11', 'Grade 10', 'Grade 6-9', 'Other'];
const MEDIUM_OPTIONS = ['All', 'Tamil', 'Sinhala', 'English'];
const RESOURCE_TYPES = ['Past Paper', 'Short Note', 'Marking Scheme', 'Video'];
const TYPE_FILTER_CHIPS = ['All', ...RESOURCE_TYPES];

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
  const [selectedType, setSelectedType] = useState('All');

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

  const visibleResources = useMemo(() => {
    if (selectedType === 'All') return resources;
    return resources.filter((r) => r.resourceType === selectedType);
  }, [resources, selectedType]);

  const handleCopyLink = async (rawUrl) => {
    const info = classifyLink(rawUrl);
    const target = info?.href || rawUrl;
    if (!target) return;
    try {
      await navigator.clipboard?.writeText(target);
      showToast?.('Link copied!');
    } catch {
      showToast?.('Link copied!');
    }
  };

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
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center md:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-[100dvh] md:h-auto md:max-h-[85vh] md:max-w-3xl md:rounded-2xl md:shadow-2xl md:border md:border-slate-200 bg-[#F8FAFC] flex flex-col overflow-hidden"
      >
        {/* Crisp Sticky Header */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-4 md:px-6 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 -ml-1 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold text-[#0F172A] tracking-tight truncate">
                  Notes &amp; Past Papers
                </h2>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700] shrink-0" />
              </div>
              <p className="text-[10px] text-[#64748B] truncate">
                Free study vault shared by verified teachers
              </p>
            </div>
          </div>

          {isApprovedTeacher && (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          )}
        </div>

        {/* Tight Monochrome Filter Controls */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-4 md:px-6 py-3 space-y-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search past papers, subjects, or notes..."
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0F172A]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A]"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="relative">
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                aria-label="Filter by grade"
                className="w-full h-10 pl-3 pr-8 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-[#0F172A] appearance-none focus:outline-none focus:bg-white focus:border-[#0F172A]"
              >
                {GRADE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g === 'All' ? 'All Grades' : g}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>

            <div className="relative">
              <select
                value={medium}
                onChange={(e) => setMedium(e.target.value)}
                aria-label="Filter by medium"
                className="w-full h-10 pl-3 pr-8 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-[#0F172A] appearance-none focus:outline-none focus:bg-white focus:border-[#0F172A]"
              >
                {MEDIUM_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m === 'All' ? 'All Mediums' : `${m} Medium`}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* Slim Resource Type Filter Chips */}
          <div className="-mx-4 md:-mx-6 px-4 md:px-6 flex items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {TYPE_FILTER_CHIPS.map((typeChip) => {
              const active = selectedType === typeChip;
              return (
                <button
                  key={typeChip}
                  type="button"
                  onClick={() => setSelectedType(typeChip)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                    active
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-[#F8FAFC] text-[#64748B] border-slate-200 hover:border-slate-300 hover:text-[#0F172A]'
                  }`}
                >
                  {typeChip}
                </button>
              );
            })}
            <span className="w-2 shrink-0" aria-hidden="true" />
          </div>
        </div>

        {/* Scrollable Resource List */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 md:p-6 space-y-3">
          {/* Muted Count Row */}
          {!loading && (
            <div className="px-0.5 text-[11px] font-semibold text-[#64748B]">
              {visibleResources.length}{' '}
              {visibleResources.length === 1 ? 'resource' : 'resources'} found
            </div>
          )}

          {loading ? (
            <div className="py-10 flex justify-center">
              <div className="w-5 h-5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : visibleResources.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2">
              <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
                <BookOpen className="w-4 h-4" />
              </div>
              <p className="text-sm font-bold text-[#0F172A]">No study notes found</p>
              <p className="text-xs text-[#64748B] max-w-xs mx-auto leading-relaxed">
                {selectedType !== 'All' || query || grade !== 'All' || medium !== 'All'
                  ? 'Try adjusting your filters or search keyword.'
                  : isApprovedTeacher
                  ? 'Share a Google Drive PDF, past paper, or marking scheme link for students.'
                  : 'Free past papers and short notes shared by verified teachers will appear here.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
              {visibleResources.map((r) => {
                const linkInfo = classifyLink(r.linkUrl);
                const Icon =
                  linkInfo?.type === 'youtube'
                    ? Play
                    : linkInfo?.type === 'live' || r.resourceType === 'Video'
                    ? Video
                    : linkInfo?.type === 'document'
                    ? FileText
                    : Globe;

                return (
                  <article
                    key={r.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between"
                  >
                    <div>
                      {/* Row 1: Header (Icon Box + Title & Author + Optional Delete) */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#0F172A] shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 pt-0.5">
                            <h3 className="text-xs font-bold text-[#0F172A] leading-snug line-clamp-2">
                              {r.title}
                            </h3>
                            <p className="text-[11px] text-[#64748B] mt-1 inline-flex items-center gap-1.5 max-w-full">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700] shrink-0" />
                              <span className="truncate">
                                Shared by {r.uploader?.name || 'Verified Teacher'}
                              </span>
                            </p>
                          </div>
                        </div>

                        {r.isOwn && (
                          <button
                            type="button"
                            onClick={() => handleDelete(r.id)}
                            className="p-1.5 -mr-1 -mt-1 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 shrink-0 transition-colors"
                            aria-label="Delete resource"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Row 2: Full-Width Metadata Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-3">
                        <span className="px-2.5 py-0.5 rounded-md bg-slate-900/5 text-[10px] font-bold text-[#0F172A]">
                          {r.resourceType}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#64748B]">
                          {r.subject}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#64748B]">
                          {r.grade} • {r.medium}
                        </span>
                      </div>
                    </div>

                    {/* Row 3: Action Bar */}
                    {linkInfo && (
                      <div className="flex items-center justify-end gap-2 mt-3 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleCopyLink(r.linkUrl)}
                          className="p-2 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] transition-colors"
                          aria-label="Copy link"
                          title="Copy link"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={linkInfo.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold shrink-0 transition-colors"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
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
                  className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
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
                    className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#0F172A]">Type</label>
                  <select
                    value={resourceType}
                    onChange={(e) => setResourceType(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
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
                    className="w-full h-10 px-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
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
                    className="w-full h-10 px-2.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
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
                  className="w-full h-10 px-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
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
