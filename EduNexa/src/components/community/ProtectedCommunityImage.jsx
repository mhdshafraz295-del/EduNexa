import React, { useEffect, useState } from 'react';
import { fetchProtectedAssetBlobUrl } from '../../services/api';

// In-memory cache of fetched protected blob URLs so avatars & photos render instantaneously
const blobCache = new Map();

export function useProtectedMediaUrl(url) {
  const [src, setSrc] = useState(() => (url ? blobCache.get(url) || null : null));
  const [expired, setExpired] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!url) {
      setSrc(null);
      setExpired(false);
      return;
    }
    if (url.startsWith('blob:') || url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://')) {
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
  }, [url]);

  return { src, expired, loading };
}

export default function ProtectedCommunityImage({
  url,
  alt = '',
  className = '',
  fallback = null,
  onClick,
}) {
  const { src, expired } = useProtectedMediaUrl(url);

  if (!src || expired) {
    return fallback;
  }

  return (
    <img
      src={src}
      alt={alt}
      onClick={onClick}
      className={className}
      loading="lazy"
    />
  );
}
