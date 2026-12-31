import React from 'react';
import { Play, ExternalLink, FileText, Video, Globe } from 'lucide-react';

/**
 * Safely classifies any http/https URL (blocks javascript:/data: schemes).
 */
export function classifyLink(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const href = parsed.toString();

  // YouTube
  let videoId = '';
  if (host === 'youtu.be') {
    videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
  } else if (host === 'youtube.com' || host === 'm.youtube.com') {
    if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v') || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    }
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return { type: 'youtube', href, host, videoId, label: 'YouTube Video • Watch' };
  }

  // Google Drive / Docs / PDF
  if (
    host === 'drive.google.com' ||
    host === 'docs.google.com' ||
    parsed.pathname.toLowerCase().endsWith('.pdf')
  ) {
    return { type: 'document', href, host, label: 'Document / Notes' };
  }

  // Live Class (Zoom / Google Meet / Teams)
  if (
    host.endsWith('zoom.us') ||
    host === 'meet.google.com' ||
    host === 'teams.microsoft.com'
  ) {
    return { type: 'live', href, host, label: 'Live Class Link' };
  }

  return { type: 'web', href, host, label: host };
}

export function extractFirstUrl(text) {
  if (!text || typeof text !== 'string') return '';
  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  return match ? match[0] : '';
}

export function compressChatImage(file, maxDim = 900, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function formatExpiryRemaining(iso) {
  if (!iso) return '';
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return '';
  const hours = Math.ceil(diffMs / 3600000);
  if (hours >= 24) return `Expires in ${Math.ceil(hours / 24)}d`;
  return `Expires in ${hours}h`;
}

export function ConnectLinkPreviewCard({ rawUrl, dark = false }) {
  const info = classifyLink(rawUrl);
  if (!info) return null;

  if (info.type === 'youtube') {
    return (
      <a
        href={info.href}
        target="_blank"
        rel="noopener noreferrer"
        className={`mt-1.5 block rounded-xl border overflow-hidden transition-opacity hover:opacity-95 ${
          dark ? 'border-white/20 bg-white/10' : 'border-slate-200 bg-white'
        }`}
      >
        <div className="relative aspect-video bg-slate-800">
          <img
            src={`https://img.youtube.com/vi/${info.videoId}/hqdefault.jpg`}
            alt="YouTube preview"
            className="w-full h-full object-cover"
            loading="lazy"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/20">
            <span className="w-9 h-9 rounded-full bg-[#0F172A]/85 text-white flex items-center justify-center shadow">
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            </span>
          </div>
        </div>
        <div
          className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px] font-semibold ${
            dark ? 'text-white bg-white/10' : 'text-[#0F172A] bg-white border-t border-slate-200'
          }`}
        >
          <span className="truncate">{info.label}</span>
          <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
        </div>
      </a>
    );
  }

  const Icon =
    info.type === 'document' ? FileText : info.type === 'live' ? Video : Globe;

  return (
    <a
      href={info.href}
      target="_blank"
      rel="noopener noreferrer"
      className={`mt-1.5 flex items-center gap-2.5 p-2 rounded-xl border transition-colors ${
        dark
          ? 'border-white/20 bg-white/10 text-white hover:bg-white/15'
          : 'border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50'
      }`}
    >
      <div
        className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
          dark
            ? 'bg-white/10 border-white/20 text-white'
            : 'bg-[#F8FAFC] border-slate-200 text-[#0F172A]'
        }`}
      >
        <Icon className="w-3.5 h-3.5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold truncate">{info.label}</p>
        <p className={`text-[10px] truncate ${dark ? 'text-slate-300' : 'text-[#64748B]'}`}>
          {info.href}
        </p>
      </div>
      <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
    </a>
  );
}
