import React, { useEffect, useState } from 'react';
import { fetchProtectedAssetBlobUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

// In-memory cache of fetched protected blob URLs so avatars & photos render instantaneously
const blobCache = new Map();

export function useProtectedMediaUrl(url) {
  const { token: ctxToken } = useAuth() || {};
  const effectiveToken = ctxToken || localStorage.getItem('edunexa_token') || null;

  const [src, setSrc] = useState(() => (url ? blobCache.get(url) || null : null));
  const [expired, setExpired] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!url) {
      setSrc(null);
      setExpired(false);
      return;
    }
    if (
      url.startsWith('blob:') ||
      url.startsWith('data:') ||
      url.startsWith('http://') ||
      url.startsWith('https://')
    ) {
      setSrc(url);
      setExpired(false);
      return;
    }

    const cached = blobCache.get(url);
    if (cached) {
      setSrc(cached);
      setExpired(false);
      return;
    }

    // Wait until auth token is available (prevents locking into fallback on hard refresh before hydration)
    if (!effectiveToken) {
      return;
    }

    let cancelled = false;
    setLoading(true);
    setExpired(false);

    fetchProtectedAssetBlobUrl(url)
      .then((blobUrl) => {
        if (cancelled) return;
        blobCache.set(url, blobUrl);
        setSrc(blobUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('[ProtectedCommunityImage] Failed to fetch protected media:', url, err?.message || err);
        const isPermanentAvatar = typeof url === 'string' && url.includes('/media/avatars/');
        if (!isPermanentAvatar && err?.status === 410) {
          setExpired(true);
        }
        setSrc(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [url, effectiveToken]);

  return { src, expired, loading };
}

export default function ProtectedCommunityImage({
  url,
  alt = '',
  className = '',
  fallback = null,
  loadingFallback = null,
  eager = false,
  onClick,
}) {
  // Instant 0ms render for Base64 Data URLs (permanent DPs stored in DB — zero fetch, works offline)
  const isDirectDataUrl = typeof url === 'string' && url.startsWith('data:image/');
  const { src, expired, loading } = useProtectedMediaUrl(isDirectDataUrl ? null : url);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [url, src]);

  if (isDirectDataUrl) {
    return (
      <img
        src={url}
        alt={alt}
        onClick={onClick}
        className={className}
        onError={() => {
          console.warn('[ProtectedCommunityImage] Direct data URL image failed to render');
          setImgError(true);
        }}
      />
    );
  }

  if (loading && !src) {
    return loadingFallback;
  }

  if (!src || expired || imgError) {
    return fallback;
  }

  return (
    <img
      src={src}
      alt={alt}
      onClick={onClick}
      className={className}
      loading={eager ? 'eager' : 'lazy'}
      onError={() => {
        console.warn('[ProtectedCommunityImage] Image element failed to load:', url);
        setImgError(true);
      }}
    />
  );
}
