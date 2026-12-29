/**
 * Safe wrapper around the PWA App Badging API (navigator.setAppBadge / clearAppBadge).
 * Fails silently with zero errors on unsupported browsers.
 */
export function isAppBadgeSupported() {
  return (
    typeof navigator !== 'undefined' &&
    'setAppBadge' in navigator &&
    'clearAppBadge' in navigator &&
    typeof navigator.setAppBadge === 'function' &&
    typeof navigator.clearAppBadge === 'function'
  );
}

export function updateAppBadge(count) {
  if (!isAppBadgeSupported()) return;

  const normalized = Math.max(0, Math.floor(Number(count) || 0));

  try {
    if (normalized > 0) {
      navigator.setAppBadge(normalized).catch(() => {});
    } else {
      navigator.clearAppBadge().catch(() => {});
    }
  } catch {
    // Ignore synchronous exceptions on restricted contexts
  }
}
