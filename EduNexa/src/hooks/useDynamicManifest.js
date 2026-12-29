import { useEffect, useMemo } from 'react';
import { resolveMediaUrl } from '../services/api';
import { resolveInstituteLogoUrl } from '../components/common/InstituteBrandingHeader';

function toAbsoluteUrl(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    return new URL(url, window.location.origin).href;
  } catch {
    return url;
  }
}

/**
 * Dynamically generates and injects a multi-tenant Web App Manifest (Blob URL),
 * updates apple-touch-icon and apple-mobile-web-app-title for iOS Home Screen,
 * and returns the resolved display name & logo URL for the PWA install banner.
 */
export default function useDynamicManifest(institute) {
  const appName = useMemo(() => {
    const raw = institute?.name?.trim();
    return raw || 'EduNexa';
  }, [institute?.name]);

  const shortName = useMemo(() => {
    const customShort = institute?.shortName?.trim();
    if (customShort) return customShort.slice(0, 12);
    const raw = institute?.name?.trim();
    if (raw) return raw.slice(0, 12).trim();
    return 'EduNexa';
  }, [institute?.shortName, institute?.name]);

  const resolvedLogoUrl = useMemo(() => {
    const instLogo = resolveInstituteLogoUrl(
      institute?.logo,
      institute?.updatedAt,
      institute?.id
    );
    const mediaResolved = instLogo ? resolveMediaUrl(instLogo) : '/logo.png';
    return toAbsoluteUrl(mediaResolved || '/logo.png');
  }, [institute?.logo, institute?.updatedAt, institute?.id]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const startUrl = toAbsoluteUrl('/login');
    const scopeUrl = toAbsoluteUrl('/');
    const iconUrl = resolvedLogoUrl || toAbsoluteUrl('/logo.png');

    const manifest = {
      name: appName,
      short_name: shortName,
      description: `${appName} — Powered by EduNexa`,
      start_url: startUrl,
      scope: scopeUrl,
      display: 'standalone',
      orientation: 'portrait-primary',
      background_color: '#F8F7F4',
      theme_color: '#0f172a',
      icons: [
        {
          src: iconUrl,
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any maskable',
        },
        {
          src: iconUrl,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable',
        },
      ],
    };

    const blob = new Blob([JSON.stringify(manifest)], {
      type: 'application/manifest+json',
    });
    const blobUrl = URL.createObjectURL(blob);

    // Inject or replace <link rel="manifest">
    let manifestLink = document.querySelector('link[rel="manifest"]');
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      document.head.appendChild(manifestLink);
    }
    manifestLink.href = blobUrl;

    // Update iOS apple-touch-icon
    let appleIcon = document.querySelector('link[rel="apple-touch-icon"]');
    if (!appleIcon) {
      appleIcon = document.createElement('link');
      appleIcon.rel = 'apple-touch-icon';
      document.head.appendChild(appleIcon);
    }
    appleIcon.href = iconUrl;

    // Update iOS apple-mobile-web-app-title
    let appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (!appleTitle) {
      appleTitle = document.createElement('meta');
      appleTitle.name = 'apple-mobile-web-app-title';
      document.head.appendChild(appleTitle);
    }
    appleTitle.content = shortName;

    // Update document title when viewing an authenticated institute workspace
    if (institute?.name?.trim()) {
      document.title = `${appName} | EduNexa`;
    }

    return () => {
      URL.revokeObjectURL(blobUrl);
    };
  }, [appName, shortName, resolvedLogoUrl, institute?.name]);

  return {
    appName,
    shortName,
    logoUrl: resolvedLogoUrl,
  };
}
