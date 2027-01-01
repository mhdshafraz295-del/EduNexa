import React, { useState, useMemo, useRef } from 'react';
import { Search, Plus, X, Check, Pencil } from 'lucide-react';

export const POPULAR_CONNECT_SUBJECTS = [
  'A/L Combined Maths',
  'A/L Physics',
  'A/L Chemistry',
  'A/L Biology',
  'A/L ICT',
  'A/L Accounting',
  'A/L Economics',
  'A/L Business Studies',
  'A/L Political Science',
  'A/L Islamic Civilization',
  'A/L Logic',
  'A/L Geography',
  'A/L History',
  'A/L Tamil',
  'A/L Sinhala',
  'A/L English',
  'O/L Mathematics',
  'O/L Science',
  'O/L English',
  'O/L ICT',
  'O/L Commerce',
  'Spoken English',
  'IELTS',
];

export default function ConnectSubjectPicker({
  selected = [],
  onChange,
  label = 'Subjects you are looking for *',
  helperText = 'Select at least 1 subject so institutes & AI can match you with the right classes',
  error = '',
}) {
  const [query, setQuery] = useState('');
  const [editingIndex, setEditingIndex] = useState(null);
  const [editingValue, setEditingValue] = useState('');
  const [localHint, setLocalHint] = useState('');
  const editInputRef = useRef(null);

  const normalizedSelected = useMemo(
    () => (Array.isArray(selected) ? selected.map((s) => String(s).trim()).filter(Boolean) : []),
    [selected]
  );

  const selectedLowerSet = useMemo(
    () => new Set(normalizedSelected.map((s) => s.toLowerCase())),
    [normalizedSelected]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return POPULAR_CONNECT_SUBJECTS;
    return POPULAR_CONNECT_SUBJECTS.filter((s) => s.toLowerCase().includes(q));
  }, [query]);

  const showHint = (msg) => {
    setLocalHint(msg);
    setTimeout(() => setLocalHint(''), 2500);
  };

  const toggleSubject = (subj) => {
    const clean = String(subj || '').trim();
    if (!clean) return;
    if (selectedLowerSet.has(clean.toLowerCase())) {
      const next = normalizedSelected.filter((s) => s.toLowerCase() !== clean.toLowerCase());
      setEditingIndex(null);
      onChange?.(next);
    } else {
      onChange?.([...normalizedSelected, clean]);
    }
  };

  const handleAddCustom = () => {
    const clean = query.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    if (selectedLowerSet.has(clean.toLowerCase())) {
      showHint(`"${clean}" is already selected.`);
      setQuery('');
      return;
    }
    onChange?.([...normalizedSelected, clean]);
    setQuery('');
    setLocalHint('');
  };

  const startEditingChip = (idx, currentVal) => {
    setEditingIndex(idx);
    setEditingValue(currentVal);
    setLocalHint('');
    setTimeout(() => {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }, 0);
  };

  const cancelEditingChip = () => {
    setEditingIndex(null);
    setEditingValue('');
  };

  const saveEditingChip = (idx) => {
    const clean = editingValue.trim().replace(/\s+/g, ' ');
    if (!clean) {
      cancelEditingChip();
      return;
    }
    const duplicateExists = normalizedSelected.some(
      (s, i) => i !== idx && s.toLowerCase() === clean.toLowerCase()
    );
    if (duplicateExists) {
      showHint(`"${clean}" is already in your selected subjects.`);
      return;
    }
    const next = normalizedSelected.map((s, i) => (i === idx ? clean : s));
    onChange?.(next);
    setEditingIndex(null);
    setEditingValue('');
  };

  return (
    <div className="space-y-2">
      <div>
        <label className="block text-xs font-semibold text-[#0F172A]">{label}</label>
        {helperText && (
          <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">{helperText}</p>
        )}
      </div>

      {/* Selected pills (with inline edit via pencil icon or double-click) */}
      {normalizedSelected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {normalizedSelected.map((subj, idx) => {
            const isEditingThis = editingIndex === idx;
            if (isEditingThis) {
              return (
                <div
                  key={`edit-${idx}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border-2 border-[#0F172A] shadow-2xs"
                >
                  <input
                    ref={editInputRef}
                    type="text"
                    value={editingValue}
                    onChange={(e) => setEditingValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        saveEditingChip(idx);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        cancelEditingChip();
                      }
                    }}
                    className="w-32 bg-transparent text-[11px] font-semibold text-[#0F172A] focus:outline-none"
                    aria-label="Edit subject name"
                  />
                  <button
                    type="button"
                    onClick={() => saveEditingChip(idx)}
                    className="p-0.5 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                    title="Save subject"
                    aria-label="Save subject"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={cancelEditingChip}
                    className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 cursor-pointer"
                    title="Cancel edit"
                    aria-label="Cancel edit"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            }

            return (
              <span
                key={`${subj}-${idx}`}
                onDoubleClick={() => startEditingChip(idx, subj)}
                title="Double-click or tap pencil to edit"
                className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-[#0F172A] text-white text-[11px] font-semibold"
              >
                <span>{subj}</span>
                <button
                  type="button"
                  onClick={() => startEditingChip(idx, subj)}
                  className="p-0.5 rounded-full text-slate-300 hover:text-[#F5B700] hover:bg-white/15 cursor-pointer"
                  aria-label={`Edit ${subj}`}
                  title={`Edit ${subj}`}
                >
                  <Pencil className="w-2.5 h-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleSubject(subj)}
                  className="p-0.5 rounded-full text-slate-300 hover:text-white hover:bg-white/20 cursor-pointer"
                  aria-label={`Remove ${subj}`}
                  title={`Remove ${subj}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Always-visible Search / Add Custom Subject input + "+ Add" button */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim()) {
                e.preventDefault();
                handleAddCustom();
              }
            }}
            placeholder="Search or type any custom subject..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
        </div>
        <button
          type="button"
          onClick={handleAddCustom}
          disabled={!query.trim()}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-[11px] font-semibold shrink-0 disabled:opacity-40 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-[#F5B700]" />
          Add
        </button>
      </div>

      {/* Scrollable selectable popular subjects */}
      <div className="max-h-32 overflow-y-auto p-2 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-wrap gap-1.5">
        {filteredOptions.map((subj) => {
          const isSelected = selectedLowerSet.has(subj.toLowerCase());
          return (
            <button
              key={subj}
              type="button"
              onClick={() => toggleSubject(subj)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-[#0F172A]'
              }`}
            >
              {isSelected && <Check className="w-3 h-3 text-[#F5B700]" />}
              <span>{subj}</span>
            </button>
          );
        })}
        {filteredOptions.length === 0 && (
          <span className="text-[11px] text-[#64748B] px-1 py-0.5">
            No preset match — tap &quot;+ Add&quot; or press Enter to add &quot;{query.trim()}&quot;.
          </span>
        )}
      </div>

      {localHint && <p className="text-[11px] font-semibold text-amber-700">{localHint}</p>}
      {error && <p className="text-[11px] font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
