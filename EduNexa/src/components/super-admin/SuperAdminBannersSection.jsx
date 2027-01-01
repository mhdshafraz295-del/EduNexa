import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../../services/api';
import {
  UploadCloud,
  Trash2,
  Edit3,
  Save,
  X,
  Link2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';

const TARGET_OPTIONS = [
  { value: 'CONNECT', label: 'Connect App', short: 'Connect' },
  { value: 'SAAS', label: 'SaaS Dashboard', short: 'SaaS' },
  { value: 'BOTH', label: 'Both', short: 'Both' },
];

function compressBannerImage(file, maxWidth = 1440, quality = 0.84) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result || ''));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / (img.width || maxWidth));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function TargetBadge({ target }) {
  const upper = String(target || 'BOTH').toUpperCase();
  const styles =
    upper === 'CONNECT'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : upper === 'SAAS'
      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
      : 'bg-slate-900 text-white border-slate-900';
  const label = upper === 'CONNECT' ? 'Connect' : upper === 'SAAS' ? 'SaaS' : 'Both';
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${styles}`}>
      {label}
    </span>
  );
}

export default function SuperAdminBannersSection() {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [batchTarget, setBatchTarget] = useState('BOTH');
  const [pendingFiles, setPendingFiles] = useState([]); // [{ id, name, imageUrl, title, linkUrl, target }]
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ title: '', linkUrl: '', target: 'BOTH' });
  const [savingId, setSavingId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const flash = (text, type = 'success') => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  };

  const loadBanners = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/connect/super-admin/banners');
      if (res?.success) {
        setBanners(Array.isArray(res.data) ? res.data : []);
      }
    } catch (err) {
      flash(err?.message || 'Failed to load banners.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBanners();
  }, [loadBanners]);

  const handleSelectFiles = async (e) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (files.length === 0) return;

    const prepared = [];
    for (const file of files.slice(0, 15)) {
      try {
        const compressed = await compressBannerImage(file);
        prepared.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          imageUrl: compressed,
          title: '',
          linkUrl: '',
          target: batchTarget,
        });
      } catch {
        // skip unreadable file
      }
    }
    if (prepared.length > 0) {
      setPendingFiles((prev) => [...prev, ...prepared].slice(0, 15));
    }
  };

  const handleBatchTargetChange = (nextTarget) => {
    setBatchTarget(nextTarget);
    setPendingFiles((prev) => prev.map((item) => ({ ...item, target: nextTarget })));
  };

  const handleUploadAll = async (e) => {
    e.preventDefault();
    if (pendingFiles.length === 0 || uploading) return;
    setUploading(true);
    try {
      const res = await apiRequest('/connect/super-admin/banners', {
        method: 'POST',
        body: JSON.stringify({
          defaultTarget: batchTarget,
          banners: pendingFiles.map((p) => ({
            imageUrl: p.imageUrl,
            title: p.title.trim(),
            linkUrl: p.linkUrl.trim(),
            target: p.target || batchTarget,
          })),
        }),
      });
      if (res?.success) {
        setPendingFiles([]);
        flash(res.message || 'Banners uploaded!');
        loadBanners();
      }
    } catch (err) {
      flash(err?.message || 'Could not upload banners.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEdit = async (id) => {
    setSavingId(id);
    try {
      const res = await apiRequest(`/connect/super-admin/banners/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editForm.title.trim(),
          linkUrl: editForm.linkUrl.trim(),
          target: editForm.target,
        }),
      });
      if (res?.success) {
        setEditingId(null);
        flash('Banner updated!');
        loadBanners();
      }
    } catch (err) {
      flash(err?.message || 'Could not update banner.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleActive = async (banner) => {
    setSavingId(banner.id);
    try {
      const res = await apiRequest(`/connect/super-admin/banners/${banner.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !banner.isActive }),
      });
      if (res?.success) {
        setBanners((prev) =>
          prev.map((b) => (b.id === banner.id ? { ...b, isActive: !banner.isActive } : b))
        );
      }
    } catch (err) {
      flash(err?.message || 'Could not toggle status.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (banner) => {
    if (!window.confirm('Delete this banner permanently?')) return;
    setSavingId(banner.id);
    try {
      const res = await apiRequest(`/connect/super-admin/banners/${banner.id}`, {
        method: 'DELETE',
      });
      if (res?.success) {
        setBanners((prev) => prev.filter((b) => b.id !== banner.id));
        flash('Banner deleted.');
      }
    } catch (err) {
      flash(err?.message || 'Could not delete banner.', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="p-5 space-y-6">
      {feedback.text && (
        <div
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border ${
            feedback.type === 'error'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Multi-Image Upload Form */}
      <form onSubmit={handleUploadAll} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Upload Multi-Image Banners / Announcements
            </h3>
            <p className="text-xs text-slate-500">
              Recommended wide landscape images (16:6 or 16:7). Shown edge-to-edge with auto-scroll peek.
            </p>
          </div>

          {/* Batch Publish To Selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600">Publish To:</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {TARGET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleBatchTargetChange(opt.value)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    batchTarget === opt.value
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Dropzone */}
        <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-slate-300 hover:border-slate-900 bg-slate-50/70 hover:bg-slate-50 transition-colors cursor-pointer">
          <UploadCloud className="w-7 h-7 text-slate-500" />
          <div className="text-center">
            <p className="text-xs font-bold text-slate-900">
              Click to select one or multiple banner images
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              JPG, PNG, or WebP • Up to 15 banners per upload
            </p>
          </div>
          <input
            type="file"
            multiple
            accept="image/*"
            onChange={handleSelectFiles}
            className="hidden"
          />
        </label>

        {/* Pre-Upload Preview Cards */}
        {pendingFiles.length > 0 && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pendingFiles.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5"
                >
                  <div className="relative rounded-xl overflow-hidden bg-slate-100 aspect-[16/6]">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPendingFiles((prev) => prev.filter((p) => p.id !== item.id))
                      }
                      className="absolute top-2 right-2 p-1 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
                      aria-label="Remove image"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) =>
                        setPendingFiles((prev) =>
                          prev.map((p) =>
                            p.id === item.id ? { ...p, title: e.target.value } : p
                          )
                        )
                      }
                      placeholder="Optional title (admin note)"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    />
                    <input
                      type="text"
                      value={item.linkUrl}
                      onChange={(e) =>
                        setPendingFiles((prev) =>
                          prev.map((p) =>
                            p.id === item.id ? { ...p, linkUrl: e.target.value } : p
                          )
                        )
                      }
                      placeholder="Optional click URL (/connect or https://...)"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500 truncate">
                      Publish to:
                    </span>
                    <select
                      value={item.target}
                      onChange={(e) =>
                        setPendingFiles((prev) =>
                          prev.map((p) =>
                            p.id === item.id ? { ...p, target: e.target.value } : p
                          )
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-800"
                    >
                      {TARGET_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingFiles([])}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Clear All
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-3.5 h-3.5" />
                    Publish {pendingFiles.length} {pendingFiles.length === 1 ? 'Banner' : 'Banners'}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Existing Uploaded Banners List */}
      <div className="space-y-3 pt-4 border-t border-slate-200">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Uploaded Banners ({banners.length})
          </h3>
          <button
            type="button"
            onClick={loadBanners}
            className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 cursor-pointer"
            title="Refresh banners"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500">Loading banners...</div>
        ) : banners.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 rounded-xl bg-slate-50 border border-slate-200">
            No banners uploaded yet. Upload images above to display them on Connect App or SaaS Dashboard.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {banners.map((b) => {
              const isEditing = editingId === b.id;
              return (
                <div
                  key={b.id}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs flex flex-col"
                >
                  <div className="relative aspect-[16/6] bg-slate-100">
                    <img
                      src={b.imageUrl}
                      alt={b.title || `Banner #${b.id}`}
                      className={`w-full h-full object-cover ${!b.isActive ? 'opacity-50 grayscale' : ''}`}
                    />
                    <div className="absolute top-2 left-2 flex items-center gap-1.5">
                      <TargetBadge target={b.target} />
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          b.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-300'
                        }`}
                      >
                        {b.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editForm.title}
                          onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                          placeholder="Optional title"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                        />
                        <input
                          type="text"
                          value={editForm.linkUrl}
                          onChange={(e) => setEditForm({ ...editForm, linkUrl: e.target.value })}
                          placeholder="Click link URL (/connect or https://...)"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                        />
                        <select
                          value={editForm.target}
                          onChange={(e) => setEditForm({ ...editForm, target: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800"
                        >
                          {TARGET_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              Publish to: {opt.label}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={savingId === b.id}
                            onClick={() => handleSaveEdit(b.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                          >
                            <Save className="w-3 h-3" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1">
                          {b.title && (
                            <p className="text-xs font-bold text-slate-900 truncate">{b.title}</p>
                          )}
                          <p className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                            <Link2 className="w-3 h-3 shrink-0" />
                            {b.linkUrl ? (
                              <a
                                href={b.linkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-slate-700 hover:underline inline-flex items-center gap-1 truncate"
                              >
                                <span className="truncate">{b.linkUrl}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                            ) : (
                              <span className="italic">No click link</span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            disabled={savingId === b.id}
                            onClick={() => handleToggleActive(b)}
                            className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
                          >
                            {b.isActive ? 'Set Inactive' : 'Set Active'}
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(b.id);
                                setEditForm({
                                  title: b.title || '',
                                  linkUrl: b.linkUrl || '',
                                  target: b.target || 'BOTH',
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={savingId === b.id}
                              onClick={() => handleDelete(b)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[11px] font-bold text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
