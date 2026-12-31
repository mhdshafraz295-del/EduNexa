import React, { useState, useEffect } from 'react';
import { MoreHorizontal, X, Download, Share } from 'lucide-react';
import { usePwaInstall } from '../../context/PwaContext';
import { updateAppBadge } from '../../utils/appBadge';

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
  const [installTip, setInstallTip] = useState('');
  const { appName, isInstalled, isIos, promptInstall } = usePwaInstall();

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

  // Sum unread/badge counts across all overflow tabs inside "More"
  const moreUnreadCount = overflowTabs.reduce((sum, t) => {
    const numericBadge = Number(t.badge) || 0;
    if (numericBadge > 0) return sum + numericBadge;
    if (t.hasUnread) return sum + 1;
    return sum;
  }, 0);

  // Sum total unread/badge counts across all tabs for the PWA Home Screen App Icon Badge
  const totalUnreadCount = tabs.reduce((sum, t) => {
    const numericBadge = Number(t.badge) || 0;
    if (numericBadge > 0) return sum + numericBadge;
    if (t.hasUnread) return sum + 1;
    return sum;
  }, 0);

  useEffect(() => {
    updateAppBadge(totalUnreadCount);
  }, [totalUnreadCount]);

  const handleSelect = (key) => {
    setMoreOpen(false);
    setInstallTip('');
    onSelectTab(key);
  };

  const handleInstallFromMenu = async () => {
    const result = await promptInstall();
    if (result === 'accepted') {
      setMoreOpen(false);
      setInstallTip('');
    } else if (result === 'ios') {
      setInstallTip("Tap the Share button in Safari, then choose 'Add to Home Screen'.");
    } else if (result === 'unavailable') {
      setInstallTip("Open your browser menu (⋮) and tap 'Install App' or 'Add to Home Screen'.");
    }
  };

  return (
    <>
      {/* Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        data-mobile-chat-hide="true"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-1.5 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-around gap-0.5 max-w-lg mx-auto">
          {barTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelect(tab.key)}
                className={`relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-0.5 rounded-xl transition-all duration-150 ease-out active:scale-[0.96] cursor-pointer ${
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
                    <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10px] leading-tight whitespace-nowrap ${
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
              className={`relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-1.5 px-0.5 rounded-xl transition-all duration-150 ease-out active:scale-[0.96] cursor-pointer ${
                isOverflowActive || moreOpen
                  ? 'bg-amber-100/90 text-slate-900'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div className="relative">
                <MoreHorizontal
                  className={`w-5 h-5 ${
                    isOverflowActive || moreOpen ? 'text-slate-900 stroke-[2.25]' : 'text-slate-500'
                  }`}
                />
                {moreUnreadCount > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center leading-none">
                    {moreUnreadCount > 99 ? '99+' : moreUnreadCount}
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] leading-tight whitespace-nowrap ${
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

            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
              {/* Install App Action Item (shown whenever app is not yet installed) */}
              {!isInstalled && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleInstallFromMenu}
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white border border-slate-800 transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#FFD978] text-slate-900 flex items-center justify-center shrink-0">
                        <Download className="w-4 h-4" />
                      </div>
                      <div className="text-left min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          Install {appName}
                        </p>
                        <p className="text-[11px] text-slate-300 truncate">
                          Add app to your phone home screen
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-white/10 text-[#FFD978] shrink-0">
                      Install
                    </span>
                  </button>

                  {installTip && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2 leading-relaxed">
                      {isIos ? (
                        <Share className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      ) : (
                        <Download className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      )}
                      <span>{installTip}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {overflowTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.key;
                  const badgeCount = Number(tab.badge) || 0;
                  const cleanLabel =
                    badgeCount > 0
                      ? tab.label.replace(/\s*\(\d+\)$/, '')
                      : tab.label;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => handleSelect(tab.key)}
                      className={`flex items-center gap-2 p-3 rounded-xl border text-left transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer ${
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
                      <span className="text-xs leading-snug truncate flex-1">{cleanLabel}</span>
                      {badgeCount > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center leading-none shrink-0">
                          {badgeCount > 99 ? '99+' : badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
