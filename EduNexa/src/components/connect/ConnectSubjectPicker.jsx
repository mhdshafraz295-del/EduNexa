import React, { useState, useMemo } from 'react';
import { Search, Plus, X, Check } from 'lucide-react';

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

  const toggleSubject = (subj) => {
    const clean = String(subj || '').trim();
    if (!clean) return;
    if (selectedLowerSet.has(clean.toLowerCase())) {
      onChange?.(normalizedSelected.filter((s) => s.toLowerCase() !== clean.toLowerCase()));
    } else {
      onChange?.([...normalizedSelected, clean]);
    }
  };

  const handleAddCustom = () => {
    const clean = query.trim();
    if (!clean) return;
    if (!selectedLowerSet.has(clean.toLowerCase())) {
      onChange?.([...normalizedSelected, clean]);
    }
    setQuery('');
  };

  const canAddCustom =
    query.trim().length >= 2 &&
    !selectedLowerSet.has(query.trim().toLowerCase()) &&
    !POPULAR_CONNECT_SUBJECTS.some((s) => s.toLowerCase() === query.trim().toLowerCase());

  return (
    <div className="space-y-2">
      <div>
        <label className="block text-xs font-semibold text-[#0F172A]">{label}</label>
        {helperText && (
          <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">{helperText}</p>
        )}
      </div>

      {/* Selected pills */}
      {normalizedSelected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {normalizedSelected.map((subj) => (
            <span
              key={subj}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0F172A] text-white text-[11px] font-semibold"
            >
              <span>{subj}</span>
              <button
                type="button"
                onClick={() => toggleSubject(subj)}
                className="p-0.5 rounded-full hover:bg-white/20 cursor-pointer"
                aria-label={`Remove ${subj}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search / Add custom box */}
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
                if (filteredOptions.length === 1) {
                  toggleSubject(filteredOptions[0]);
                  setQuery('');
                } else {
                  handleAddCustom();
                }
              }
            }}
            placeholder="Search or type a subject (e.g. A/L Physics)..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
          />
        </div>
        {canAddCustom && (
          <button
            type="button"
            onClick={handleAddCustom}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0F172A] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#F5B700]" />
            Add
          </button>
        )}
      </div>

      {/* Scrollable selectable chips */}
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
        {filteredOptions.length === 0 && !canAddCustom && (
          <span className="text-[11px] text-[#64748B] px-1 py-0.5">No matching subjects.</span>
        )}
      </div>

      {error && <p className="text-[11px] font-semibold text-rose-600">{error}</p>}
    </div>
  );
}
