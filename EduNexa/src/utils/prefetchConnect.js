let prefetched = false;

/**
 * Prefetches the EduNexa Connect route chunk on hover/idle so opening /connect feels instant.
 */
export function prefetchConnectApp() {
  if (prefetched) return;
  prefetched = true;
  import('../pages/connect/ConnectApp').catch(() => {
    prefetched = false;
  });
}
