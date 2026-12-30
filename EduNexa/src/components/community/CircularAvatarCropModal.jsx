import React, { useEffect, useRef, useState } from 'react';
import { X, Upload, ZoomIn, ZoomOut, Check, RefreshCw } from 'lucide-react';

/**
 * Pure HTML5 Canvas 1:1 Circular DP Crop & Zoom Modal.
 * Outputs a compressed 400x400 WebP/JPEG File ready for User or Group DP upload.
 */
export default function CircularAvatarCropModal({
  open,
  title = 'Upload Profile Picture',
  onClose,
  onUpload,
}) {
  const fileInputRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const [imageObj, setImageObj] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const VIEW_SIZE = 240;

  useEffect(() => {
    if (!open) {
      setImageObj(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setError('');
    }
  }, [open]);

  // Draw live circular crop preview onto canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !imageObj) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = VIEW_SIZE * dpr;
    canvas.height = VIEW_SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, VIEW_SIZE, VIEW_SIZE);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, VIEW_SIZE, VIEW_SIZE);

    const baseScale = Math.max(VIEW_SIZE / imageObj.width, VIEW_SIZE / imageObj.height);
    const scale = baseScale * zoom;
    const drawW = imageObj.width * scale;
    const drawH = imageObj.height * scale;
    const drawX = (VIEW_SIZE - drawW) / 2 + offset.x;
    const drawY = (VIEW_SIZE - drawH) / 2 + offset.y;

    ctx.save();
    ctx.beginPath();
    ctx.arc(VIEW_SIZE / 2, VIEW_SIZE / 2, VIEW_SIZE / 2 - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(imageObj, drawX, drawY, drawW, drawH);
    ctx.restore();

    // Subtle white ring outline
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(VIEW_SIZE / 2, VIEW_SIZE / 2, VIEW_SIZE / 2 - 2, 0, Math.PI * 2);
    ctx.stroke();
  }, [imageObj, zoom, offset]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, WEBP).');
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setImageObj(img);
        setZoom(1);
        setOffset({ x: 0, y: 0 });
      };
      img.onerror = () => setError('Could not load selected image.');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handlePointerDown = (e) => {
    if (!imageObj) return;
    setDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const handlePointerMove = (e) => {
    if (!dragging || !imageObj) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({ x: dragStartRef.current.ox + dx, y: dragStartRef.current.oy + dy });
  };

  const handlePointerUp = () => setDragging(false);

  const handleSave = async () => {
    if (!imageObj) return;
    setUploading(true);
    setError('');
    try {
      const OUT_SIZE = 400;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = OUT_SIZE;
      outCanvas.height = OUT_SIZE;
      const ctx = outCanvas.getContext('2d');

      const ratio = OUT_SIZE / VIEW_SIZE;
      const baseScale = Math.max(OUT_SIZE / imageObj.width, OUT_SIZE / imageObj.height);
      const scale = baseScale * zoom;
      const drawW = imageObj.width * scale;
      const drawH = imageObj.height * scale;
      const drawX = (OUT_SIZE - drawW) / 2 + offset.x * ratio;
      const drawY = (OUT_SIZE - drawH) / 2 + offset.y * ratio;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, OUT_SIZE, OUT_SIZE);
      ctx.drawImage(imageObj, drawX, drawY, drawW, drawH);

      const blob = await new Promise((resolve) =>
        outCanvas.toBlob(
          (b) => (b ? resolve(b) : outCanvas.toBlob(resolve, 'image/jpeg', 0.88)),
          'image/webp',
          0.88
        )
      );
      if (!blob) throw new Error('Failed to crop image.');

      const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      const file = new File([blob], `avatar_${Date.now()}.${ext}`, { type: blob.type });
      await onUpload(file);
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to upload picture.');
    } finally {
      setUploading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 overflow-hidden">
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          {!imageObj ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-10 border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-xl bg-slate-50 flex flex-col items-center justify-center gap-2 text-slate-600 transition-colors cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-white border border-slate-200 flex items-center justify-center text-emerald-600">
                <Upload className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-slate-800">Choose a photo to crop</span>
              <span className="text-[11px] text-slate-400">Compressed to 400×400 • Permanent DP</span>
            </button>
          ) : (
            <div className="flex flex-col items-center space-y-3">
              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                className="relative rounded-full overflow-hidden shadow-inner cursor-grab active:cursor-grabbing touch-none"
                style={{ width: VIEW_SIZE, height: VIEW_SIZE }}
              >
                <canvas
                  ref={previewCanvasRef}
                  style={{ width: VIEW_SIZE, height: VIEW_SIZE }}
                  className="block rounded-full"
                />
              </div>

              <div className="w-full flex items-center gap-2">
                <ZoomOut className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.05"
                  value={zoom}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  className="flex-1 accent-emerald-600 cursor-pointer"
                />
                <ZoomIn className="w-4 h-4 text-slate-400 shrink-0" />
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Choose different photo
              </button>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!imageObj || uploading}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            {uploading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Save DP</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
