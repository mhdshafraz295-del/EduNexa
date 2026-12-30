import React, { useState, useEffect, useMemo } from 'react';
import { apiRequest } from '../../../services/api';
import { BookOpen, Check, AlertCircle, X, Search } from 'lucide-react';

export default function ClassSubjectsModal({ isOpen, onClose, targetClass, allSubjects, onSaved }) {
  const [selectedSubjectIds, setSelectedSubjectIds] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!targetClass || !isOpen) return;

    const fetchClassSubjects = async () => {
      try {
        setLoading(true);
        setError('');
        setSearchTerm('');
        const res = await apiRequest(`/academic/classes/${targetClass.id}/subjects`);
        if (res.success && Array.isArray(res.data)) {
          const ids = res.data.map((cs) => Number(cs.subjectId));
          setSelectedSubjectIds(ids);
        } else {
          setSelectedSubjectIds([]);
        }
      } catch (err) {
        setError(err.message || 'Failed to fetch class subjects.');
      } finally {
        setLoading(false);
      }
    };

    fetchClassSubjects();
  }, [targetClass, isOpen]);

  const filteredSubjects = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return allSubjects;
    return allSubjects.filter(
      (s) =>
        s.name?.toLowerCase().includes(q) ||
        s.code?.toLowerCase().includes(q)
    );
  }, [allSubjects, searchTerm]);

  const toggleSubject = (id) => {
    const numId = Number(id);
    setSelectedSubjectIds((prev) =>
      prev.includes(numId) ? prev.filter((sid) => sid !== numId) : [...prev, numId]
    );
  };

  const handleSelectAll = () => {
    const ids = filteredSubjects.map((s) => Number(s.id));
    setSelectedSubjectIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const handleClearAll = () => {
    if (searchTerm.trim()) {
      const filteredSet = new Set(filteredSubjects.map((s) => Number(s.id)));
      setSelectedSubjectIds((prev) => prev.filter((sid) => !filteredSet.has(sid)));
    } else {
      setSelectedSubjectIds([]);
    }
  };

  const handleSave = async () => {
    try {
      setSubmitting(true);
      setError('');
      const res = await apiRequest(`/academic/classes/${targetClass.id}/subjects`, {
        method: 'POST',
        body: JSON.stringify({ subjectIds: selectedSubjectIds }),
      });

      if (res.success) {
        // Reset checked state fresh from authoritative backend response
        if (Array.isArray(res.data)) {
          setSelectedSubjectIds(res.data.map((cs) => Number(cs.subjectId)));
        }
        onSaved();
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Failed to sync class subjects.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !targetClass) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg max-h-[90vh] flex flex-col bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Curriculum Setup</span>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5 truncate">
              Assign Subjects: {targetClass.name} {targetClass.section ? `(${targetClass.section})` : ''}
            </h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <p className="text-xs text-slate-500">
            Tick subjects to assign and untick to remove from this class. Changes sync immediately on Save without deleting historical exam or attendance records.
          </p>

          {/* Search + Select All / Clear All */}
          {!loading && allSubjects.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Filter subjects..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-slate-900 focus:bg-white"
                />
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold"
                >
                  Clear All
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="py-8 flex justify-center">
              <div className="w-6 h-6 border-3 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
            </div>
          ) : (
            <div className="space-y-2">
              {filteredSubjects.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  {allSubjects.length === 0
                    ? 'No subjects found. Create subjects first in the Subjects tab.'
                    : 'No subjects match your search.'}
                </p>
              ) : (
                filteredSubjects.map((sub) => {
                  const isSelected = selectedSubjectIds.includes(Number(sub.id));
                  return (
                    <button
                      type="button"
                      key={sub.id}
                      onClick={() => toggleSubject(sub.id)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all text-left cursor-pointer ${
                        isSelected
                          ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold shrink-0 ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {sub.code || 'SUB'}
                        </span>
                        <span className="text-xs font-bold truncate">{sub.name}</span>
                      </div>

                      <div className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                        isSelected ? 'bg-[#FFD978] border-[#FFD978] text-slate-950' : 'border-slate-300'
                      }`}>
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-slate-600">
            {selectedSubjectIds.length} Selected
          </span>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-slate-900 text-[#FFD978] font-bold text-xs hover:bg-slate-800 transition-colors shadow-xs disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Subjects'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
