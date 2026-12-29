import React, { useState } from 'react';
import { MoreHorizontal, X } from 'lucide-react';

/**
 * Reusable Native-Feel Mobile Bottom Navigation Bar (visible < 768px / md:hidden)
 * Displays up to 4 primary tabs + a "More" bottom sheet for remaining tabs.
 */
export default function MobileBottomNav({
  tabs = [],
  primaryKeys = [],
  activeTab,
  onSelectTab,
}) {
  const [moreOpen, setMoreOpen] = useState(false);

  if (!tabs || tabs.length === 0) return null;

  // Build primary list in requested order (up to 4 if overflow exists, else up to 5)
  const orderedPrimary = primaryKeys
    .map((k) => tabs.find((t) => t.key === k))
    .filter(Boolean);

  // Fill with remaining tabs if fewer than 4 primary tabs matched
  for (const t of tabs) {
    if (orderedPrimary.length >= 4) break;
    if (!orderedPrimary.some((p) => p.key === t.key)) {
      orderedPrimary.push(t);
    }
  }

  const remainingTabs = tabs.filter(
    (t) => !orderedPrimary.some((p) => p.key === t.key)
  );

  // If only 1 remaining tab, show all 5 directly without needing a More menu
  const showMoreButton = remainingTabs.length > 1;
  const barTabs = showMoreButton ? orderedPrimary : [...orderedPrimary, ...remainingTabs];
  const overflowTabs = showMoreButton ? remainingTabs : [];
  const isOverflowActive = overflowTabs.some((t) => t.key === activeTab);

  const handleSelect = (key) => {
    setMoreOpen(false);
    onSelectTab(key);
  };

  return (
    <>
      {/* Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 border-t border-slate-200 px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-around gap-1 max-w-lg mx-auto">
          {barTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelect(tab.key)}
                className={`relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1.5 rounded-xl transition-all duration-150 ease-out active:scale-[0.96] cursor-pointer ${
                  isActive
                    ? 'bg-amber-100/90 text-slate-900'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <div className="relative">
                  <Icon
                    className={`w-5 h-5 ${
                      isActive ? 'text-slate-900 stroke-[2.25]' : 'text-slate-500'
                    }`}
                  />
                  {tab.badge > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center justify-center leading-none">
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[11px] leading-tight truncate max-w-full ${
                    isActive ? 'font-semibold text-slate-900' : 'font-medium text-slate-500'
                  }`}
                >
                  {tab.shortLabel || tab.label.split(' ')[0]}
                </span>
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}

          {showMoreButton && (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className={`relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-1.5 rounded-xl transition-all duration-150 ease-out active:scale-[0.96] cursor-pointer ${
                isOverflowActive || moreOpen
                  ? 'bg-amber-100/90 text-slate-900'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <MoreHorizontal
                className={`w-5 h-5 ${
                  isOverflowActive || moreOpen ? 'text-slate-900 stroke-[2.25]' : 'text-slate-500'
                }`}
              />
              <span
                className={`text-[11px] leading-tight ${
                  isOverflowActive || moreOpen
                    ? 'font-semibold text-slate-900'
                    : 'font-medium text-slate-500'
                }`}
              >
                More
              </span>
              {isOverflowActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full bg-amber-500" />
              )}
            </button>
          )}
        </div>
      </nav>

      {/* Bottom Sheet Drawer for Overflow Tabs */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-900/40 flex items-end overflow-hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-2xl border-t border-slate-200 shadow-lg max-h-[75vh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 tracking-tight">More Sections</h3>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 grid grid-cols-2 gap-2">
              {overflowTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => handleSelect(tab.key)}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer ${
                      isActive
                        ? 'bg-amber-50 border-amber-300 text-slate-900 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-[#FFD978] text-slate-900'
                          : 'bg-slate-50 border border-slate-200 text-slate-600'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs leading-snug truncate flex-1">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
