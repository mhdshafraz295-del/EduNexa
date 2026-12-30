import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  FileText,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

/**
 * Single PDF page canvas with optional repeating diagonal Anti-Leak Watermark overlay.
 */
function PdfPageCanvas({ pdfDoc, pageNumber, containerWidth, zoom, watermarkText, onVisible }) {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const [pageError, setPageError] = useState('');

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || !onVisible) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            onVisible(pageNumber);
          }
        });
      },
      { threshold: 0.45 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [pageNumber, onVisible]);

  useEffect(() => {
    let cancelled = false;
    let renderTask = null;

    async function renderPage() {
      if (!pdfDoc || !canvasRef.current) return;
      try {
        setPageError('');
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const unscaledViewport = page.getViewport({ scale: 1 });
        const availableWidth = Math.max(260, (containerWidth || 720) - 16);
        const fitScale = Math.min(availableWidth / unscaledViewport.width, 1.6);
        const effectiveScale = Math.max(0.5, fitScale * zoom);
        const displayViewport = page.getViewport({ scale: effectiveScale });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        // Minimum 2x supersampling (capped at 3x) for razor-sharp text on high-DPI mobile & desktop screens
        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
        const displayWidth = Math.floor(displayViewport.width);
        const displayHeight = Math.floor(displayViewport.height);

        canvas.width = Math.floor(displayViewport.width * dpr);
        canvas.height = Math.floor(displayViewport.height * dpr);
        canvas.style.width = zoom > 1 ? `${displayWidth}px` : '100%';
        canvas.style.height = 'auto';
        canvas.style.maxWidth = `${displayWidth}px`;
        canvas.style.aspectRatio = `${displayWidth} / ${displayHeight}`;

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({
          canvasContext: ctx,
          viewport: displayViewport,
          transform: [dpr, 0, 0, dpr, 0, 0],
        });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled && err?.name !== 'RenderingCancelledException') {
          console.error(`[PdfCanvasViewer] Page ${pageNumber} render failed:`, err);
          setPageError(err?.message || 'Failed to render page.');
        }
      }
    }

    renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, containerWidth, zoom]);

  return (
    <div
      ref={wrapperRef}
      className="relative mx-auto w-fit max-w-full bg-white rounded-lg shadow-sm border border-slate-200/90 overflow-hidden"
    >
      {pageError ? (
        <div className="p-8 text-center text-xs text-rose-600">{pageError}</div>
      ) : (
        <canvas ref={canvasRef} className="block max-w-full h-auto" />
      )}

      {/* Non-blocking repeating diagonal Anti-Leak Watermark overlay directly over every page canvas */}
      {watermarkText && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 z-10 overflow-hidden flex flex-wrap items-center justify-center gap-x-14 gap-y-16 p-4"
        >
          {Array.from({ length: 12 }).map((_, idx) => (
            <span
              key={idx}
              className="text-[11px] sm:text-xs font-bold tracking-wide text-slate-900 opacity-[0.12] -rotate-45 whitespace-nowrap"
            >
              {watermarkText}
            </span>
          ))}
        </div>
      )}

      <div className="pointer-events-none absolute bottom-2 right-2.5 z-20 px-2 py-0.5 rounded bg-slate-900/65 text-white text-[10px] font-semibold">
        {pageNumber}
      </div>
    </div>
  );
}

/**
 * Cross-platform (Android, iOS, Desktop) Canvas-based PDF Viewer Modal using pdfjs-dist.
 * Renders crisp scrollable pages with zoom controls, page indicator, download, and optional anti-leak watermark overlay.
 */
export default function PdfCanvasViewer({
  open,
  title = 'Document Preview',
  pdfData = null,
  blobUrl = null,
  loading = false,
  error = '',
  watermarkText = '',
  watermarkBadge = '',
  onDownload,
  onClose,
}) {
  const scrollContainerRef = useRef(null);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState('');
  const [containerWidth, setContainerWidth] = useState(760);

  // Measure container width responsively so pages fit mobile & desktop cleanly
  useEffect(() => {
    if (!open) return;
    const updateWidth = () => {
      if (scrollContainerRef.current) {
        const w = scrollContainerRef.current.clientWidth;
        if (w > 0) setContainerWidth(Math.min(w - 16, 920));
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [open]);

  // Parse PDF ArrayBuffer via pdfjs-dist
  useEffect(() => {
    if (!open || !pdfData) {
      setPdfDoc(null);
      setNumPages(0);
      setCurrentPage(1);
      setParseError('');
      return;
    }

    let cancelled = false;
    let loadingTask = null;
    let loadedDoc = null;

    async function loadPdf() {
      setParsing(true);
      setParseError('');
      setZoom(1);
      setCurrentPage(1);
      try {
        // Clone byte array so pdf.js worker transfer never detaches the caller's ArrayBuffer
        const dataCopy =
          pdfData instanceof ArrayBuffer
            ? new Uint8Array(pdfData.slice(0))
            : new Uint8Array(pdfData.buffer ? pdfData.buffer.slice(0) : pdfData);
        loadingTask = pdfjsLib.getDocument({ data: dataCopy });
        const doc = await loadingTask.promise;
        if (cancelled) {
          doc.destroy();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages || 0);
      } catch (err) {
        console.error('[PdfCanvasViewer] Failed to load PDF document:', err);
        if (!cancelled) {
          setParseError(err?.message || 'Unable to render this PDF document.');
        }
      } finally {
        if (!cancelled) setParsing(false);
      }
    }

    loadPdf();

    return () => {
      cancelled = true;
      if (loadingTask) {
        try {
          loadingTask.destroy();
        } catch {
          // ignore
        }
      }
      if (loadedDoc) {
        try {
          loadedDoc.destroy();
        } catch {
          // ignore
        }
      }
    };
  }, [open, pdfData]);

  if (!open) return null;

  const displayError = error || parseError;
  const isBusy = loading || parsing;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-slate-900/75 overflow-hidden">
      <div className="relative w-full h-[100dvh] sm:h-[92vh] sm:max-w-5xl bg-white sm:rounded-xl border-0 sm:border sm:border-slate-200 shadow-lg flex flex-col overflow-hidden">
        {/* Sticky Header */}
        <div className="shrink-0 px-3 sm:px-5 py-3 border-b border-slate-200 bg-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">{title}</h3>
              {watermarkBadge && (
                <div className="inline-flex items-center gap-1 mt-0.5 text-[10px] sm:text-[11px] font-semibold text-emerald-700 max-w-[190px] sm:max-w-none">
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span className="truncate">{watermarkBadge}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {blobUrl && (
              <a
                href={blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open in New Tab"
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>New Tab</span>
              </a>
            )}
            {onDownload && (
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-[#FFD978] text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden xs:inline sm:inline">Download</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF viewer"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Zoom & Page Indicator Bar */}
        {!isBusy && !displayError && numPages > 0 && (
          <div className="shrink-0 px-3 sm:px-5 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700">
              Page <span className="text-slate-900">{currentPage}</span> / {numPages}
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
                disabled={zoom <= 0.75}
                title="Zoom Out"
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset Zoom"
                className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100 min-w-[52px] text-center cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.25, +(z + 0.25).toFixed(2)))}
                disabled={zoom >= 2.25}
                title="Zoom In"
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {zoom !== 1 && (
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  title="Reset"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable PDF Pages Area */}
        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-auto overscroll-contain bg-slate-100 px-2 sm:px-6 py-4 space-y-4"
        >
          {isBusy ? (
            <div className="h-full min-h-[280px] flex flex-col items-center justify-center gap-3 text-slate-500">
              <RefreshCw className="w-7 h-7 animate-spin text-amber-600" />
              <p className="text-xs font-semibold">Rendering PDF pages...</p>
            </div>
          ) : displayError ? (
            <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center p-6 space-y-3">
              <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-900">Unable to preview PDF</p>
              <p className="text-xs text-slate-500 max-w-sm">{displayError}</p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {blobUrl && (
                  <a
                    href={blobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in New Tab</span>
                  </a>
                )}
                {onDownload && (
                  <button
                    type="button"
                    onClick={onDownload}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-[#FFD978] text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                )}
              </div>
            </div>
          ) : pdfDoc && numPages > 0 ? (
            Array.from({ length: numPages }, (_, idx) => (
              <PdfPageCanvas
                key={`${numPages}-${idx + 1}`}
                pdfDoc={pdfDoc}
                pageNumber={idx + 1}
                containerWidth={containerWidth}
                zoom={zoom}
                watermarkText={watermarkText}
                onVisible={setCurrentPage}
              />
            ))
          ) : (
            <div className="h-full min-h-[240px] flex items-center justify-center text-xs text-slate-400">
              No pages found in this document.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
