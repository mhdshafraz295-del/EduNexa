import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { FileText, Lock } from 'lucide-react';
import { fetchStudyMaterialPdfAsset } from '../../services/api';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

// Lightweight in-memory cache of rendered Page-1 JPEG data URLs so switching filters/tabs is instant
const thumbnailCache = new Map();

/**
 * Lazy-loaded PDF Page-1 Thumbnail component using pdfjs-dist.
 * Uses IntersectionObserver to fetch & render only Page 1 at low scale when visible.
 * Falls back cleanly to a crisp PDF icon placeholder while loading, when locked, or on error.
 */
export default function PdfThumbnail({
  materialId,
  isAdmin = false,
  locked = false,
  title = 'PDF Document',
  className = 'h-36',
  compact = false,
}) {
  const containerRef = useRef(null);
  const cacheKey = `${isAdmin ? 'admin' : 'student'}:${materialId}`;
  const [thumbUrl, setThumbUrl] = useState(() => thumbnailCache.get(cacheKey) || null);
  const [shouldLoad, setShouldLoad] = useState(() => Boolean(thumbnailCache.get(cacheKey)));
  const [loading, setLoading] = useState(false);

  // Lazy-trigger only when card enters viewport
  useEffect(() => {
    if (locked || thumbUrl || !materialId) return;
    const el = containerRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '140px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [locked, thumbUrl, materialId]);

  // Fetch & render Page 1 to an offscreen canvas, then cache as JPEG data URL
  useEffect(() => {
    if (!shouldLoad || locked || thumbUrl || !materialId) return;

    const cached = thumbnailCache.get(cacheKey);
    if (cached) {
      setThumbUrl(cached);
      return;
    }

    let cancelled = false;
    let loadingTask = null;
    let loadedDoc = null;
    let blobUrlToRevoke = null;

    async function renderFirstPage() {
      setLoading(true);
      try {
        const { arrayBuffer, blobUrl } = await fetchStudyMaterialPdfAsset(materialId, isAdmin);
        blobUrlToRevoke = blobUrl;
        if (cancelled) return;

        const dataCopy = new Uint8Array(arrayBuffer.slice(0));
        loadingTask = pdfjsLib.getDocument({ data: dataCopy });
        const doc = await loadingTask.promise;
        loadedDoc = doc;
        if (cancelled) return;

        const page = await doc.getPage(1);
        if (cancelled) return;

        const unscaled = page.getViewport({ scale: 1 });
        const targetWidth = compact ? 120 : 340;
        const scale = Math.min(Math.max(targetWidth / unscaled.width, 0.3), 1.0);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport }).promise;
        if (cancelled) return;

        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        thumbnailCache.set(cacheKey, dataUrl);
        setThumbUrl(dataUrl);
      } catch (err) {
        // Silent graceful fallback to PDF icon card
        console.debug(`[PdfThumbnail] Skipped thumbnail for material #${materialId}:`, err?.message);
      } finally {
        if (blobUrlToRevoke) {
          try {
            URL.revokeObjectURL(blobUrlToRevoke);
          } catch {}
        }
        if (loadedDoc) {
          try {
            loadedDoc.destroy();
          } catch {}
        }
        if (!cancelled) setLoading(false);
      }
    }

    renderFirstPage();

    return () => {
      cancelled = true;
      if (loadingTask) {
        try {
          loadingTask.destroy();
        } catch {}
      }
    };
  }, [shouldLoad, locked, thumbUrl, materialId, isAdmin, cacheKey, compact]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden bg-slate-100 flex items-center justify-center ${className}`}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={`${title} cover preview`}
          className="w-full h-full object-cover object-top transition-opacity duration-200"
          loading="lazy"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400 select-none">
          <div
            className={`${
              compact ? 'w-7 h-7 rounded-md' : 'w-11 h-11 rounded-xl'
            } bg-white border border-slate-200 shadow-2xs flex items-center justify-center ${
              locked ? 'text-amber-600' : 'text-rose-500'
            }`}
          >
            {locked ? (
              <Lock className={compact ? 'w-3.5 h-3.5' : 'w-5 h-5'} />
            ) : (
              <FileText className={compact ? 'w-3.5 h-3.5' : 'w-5 h-5'} />
            )}
          </div>
          {!compact && (
            <span className="text-[10px] font-semibold text-slate-400">
              {locked ? 'Locked Paid Note' : loading ? 'Loading preview...' : 'PDF Document'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
