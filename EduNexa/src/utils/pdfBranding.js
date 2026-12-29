import { resolveMediaUrl } from '../services/api';
import { resolveInstituteLogoUrl } from '../components/common/InstituteBrandingHeader';

export function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function loadImageAsDataUrl(url, timeoutMs = 5000) {
  if (!url || typeof url !== 'string') return null;
  if (url.startsWith('data:')) return url;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(url, { mode: 'cors', signal: controller.signal });
    clearTimeout(timer);
    if (response.ok) {
      const blob = await response.blob();
      if (blob && blob.type.startsWith('image/')) {
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
        if (dataUrl) return dataUrl;
      }
    }
  } catch {
    // Fall through to canvas fallback
  }

  return new Promise((resolve) => {
    let settled = false;
    const done = (res) => {
      if (!settled) {
        settled = true;
        resolve(res);
      }
    };
    const timer = setTimeout(() => done(null), timeoutMs);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width || 128;
          canvas.height = img.naturalHeight || img.height || 128;
          const ctx = canvas.getContext('2d');
          if (!ctx) return done(null);
          ctx.drawImage(img, 0, 0);
          done(canvas.toDataURL('image/png'));
        } catch {
          done(null);
        }
      };
      img.onerror = () => {
        clearTimeout(timer);
        done(null);
      };
      img.src = url;
    } catch {
      clearTimeout(timer);
      done(null);
    }
  });
}

export async function resolveInstituteLogoDataUrl(institute) {
  if (!institute?.logo) return null;
  const raw = resolveInstituteLogoUrl(institute.logo, institute.updatedAt, institute.id);
  const resolved = raw ? resolveMediaUrl(raw) : null;
  return resolved ? loadImageAsDataUrl(resolved) : null;
}
