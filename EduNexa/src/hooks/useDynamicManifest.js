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
 * Composites an institute logo centered on a solid #FFFFFF square canvas with ~18% outer padding
 * so it sits comfortably inside Android's squircle / maskable safe zone without black corners or clipped edges.
 */
function buildPaddedWhiteIconDataUrl(imageUrl, size = 192) {
  return new Promise((resolve) => {
    if (!imageUrl) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);

        // Solid crisp white background (eliminates transparent/black edges on Android & iOS)
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);

        // 18% outer safe-zone padding on each side (inner artwork = 64% of canvas)
        const maxInner = size * 0.64;
        const scale = Math.min(maxInner / (img.width || 1), maxInner / (img.height || 1));
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        const drawX = (size - drawW) / 2;
        const drawY = (size - drawH) / 2;

        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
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

    let cancelled = false;
    let currentBlobUrl = null;

    const injectManifest = (icon192, icon512) => {
      if (cancelled) return;
      const startUrl = toAbsoluteUrl('/login');
      const scopeUrl = toAbsoluteUrl('/');

      const manifest = {
        name: appName,
        short_name: shortName,
        description: `${appName} — Powered by EduNexa`,
        start_url: startUrl,
        scope: scopeUrl,
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#FFFFFF',
        theme_color: '#0f172a',
        icons: [
          {
            src: icon192,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: icon192,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: icon512,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: icon512,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      };

      const blob = new Blob([JSON.stringify(manifest)], {
        type: 'application/manifest+json',
      });
      const blobUrl = URL.createObjectURL(blob);
      if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
      currentBlobUrl = blobUrl;

      let manifestLink = document.querySelector('link[rel="manifest"]');
      if (!manifestLink) {
        manifestLink = document.createElement('link');
        manifestLink.rel = 'manifest';
        document.head.appendChild(manifestLink);
      }
      manifestLink.href = blobUrl;

      // Update iOS apple-touch-icon with solid white padded icon
      let appleIcon = document.querySelector('link[rel="apple-touch-icon"]');
      if (!appleIcon) {
        appleIcon = document.createElement('link');
        appleIcon.rel = 'apple-touch-icon';
        document.head.appendChild(appleIcon);
      }
      appleIcon.href = icon192;

      // Update iOS apple-mobile-web-app-title
      let appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (!appleTitle) {
        appleTitle = document.createElement('meta');
        appleTitle.name = 'apple-mobile-web-app-title';
        document.head.appendChild(appleTitle);
      }
      appleTitle.content = shortName;

      if (institute?.name?.trim()) {
        document.title = `${appName} | EduNexa`;
      }
    };

    const fallbackIconUrl = resolvedLogoUrl || toAbsoluteUrl('/logo.png');
    // Inject immediately with raw URL, then upgrade seamlessly to padded white-background PNGs
    injectManifest(fallbackIconUrl, fallbackIconUrl);

    Promise.all([
      buildPaddedWhiteIconDataUrl(fallbackIconUrl, 192),
      buildPaddedWhiteIconDataUrl(fallbackIconUrl, 512),
    ]).then(([padded192, padded512]) => {
      if (!cancelled && (padded192 || padded512)) {
        injectManifest(padded192 || fallbackIconUrl, padded512 || padded192 || fallbackIconUrl);
      }
    });

    return () => {
      cancelled = true;
      if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
    };
  }, [appName, shortName, resolvedLogoUrl, institute?.name]);

  return {
    appName,
    shortName,
    logoUrl: resolvedLogoUrl,
  };
}
