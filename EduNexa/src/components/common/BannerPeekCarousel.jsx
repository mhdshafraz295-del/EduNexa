import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * MyDialog-style Pure-Image Horizontal Auto-Scrolling Peek Carousel.
 * - NO outer box, NO border, NO white/colored padding behind images.
 * - Hides completely if zero active banners exist.
 * - Auto-scrolls every 4s in a loop, pauses on touch/swipe/hover, supports native snap scrolling.
 */
export default function BannerPeekCarousel({ target = 'CONNECT', className = '' }) {
  const navigate = useNavigate();
  const cacheKey = `connect_banners_cache_${target}`;

  const [banners, setBanners] = useState(() => {
    try {
      const raw = sessionStorage.getItem(cacheKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [activeIndex, setActiveIndex] = useState(0);

  const trackRef = useRef(null);
  const pausedRef = useRef(false);
  const resumeTimerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const apiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
    fetch(`${apiBase}/connect/banners?target=${encodeURIComponent(target)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!cancelled && payload?.success && Array.isArray(payload.data)) {
          setBanners(payload.data);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify(payload.data));
          } catch {
            // ignore storage quota
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [target, cacheKey]);

  // Smooth auto-scroll every 4s when >1 banner exists and user is not interacting
  useEffect(() => {
    if (banners.length <= 1) return;
    const interval = setInterval(() => {
      if (pausedRef.current || document.hidden) return;
      const el = trackRef.current;
      if (!el) return;
      const slides = el.children;
      if (!slides || slides.length <= 1) return;

      setActiveIndex((prev) => {
        const next = (prev + 1) % banners.length;
        const targetSlide = slides[next];
        if (targetSlide) {
          el.scrollTo({
            left: targetSlide.offsetLeft - el.offsetLeft,
            behavior: 'smooth',
          });
        }
        return next;
      });
    }, 4000);

    return () => {
      clearInterval(interval);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, [banners.length]);

  const pauseTemporarily = (ms = 5500) => {
    pausedRef.current = true;
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      pausedRef.current = false;
    }, ms);
  };

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el || banners.length <= 1) return;
    const firstSlide = el.children?.[0];
    if (!firstSlide) return;
    const step = firstSlide.offsetWidth + 12; // slide width + gap-3 (12px)
    if (step > 0) {
      const idx = Math.min(banners.length - 1, Math.max(0, Math.round(el.scrollLeft / step)));
      setActiveIndex(idx);
    }
  };

  const handleBannerClick = (banner) => {
    const link = String(banner?.linkUrl || '').trim();
    if (!link) return;
    if (link.startsWith('/')) {
      navigate(link);
    } else if (/^https?:\/\//i.test(link)) {
      window.open(link, '_blank', 'noopener,noreferrer');
    }
  };

  if (!Array.isArray(banners) || banners.length === 0) return null;

  const isSingle = banners.length === 1;
  const slideWidthClass = isSingle
    ? 'w-full'
    : target === 'SAAS'
    ? 'w-[88%] sm:w-[72%] lg:w-[48%]'
    : 'w-[88%]';

  return (
    <div className={`w-full ${className}`}>
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onMouseEnter={() => {
          pausedRef.current = true;
        }}
        onMouseLeave={() => {
          pausedRef.current = false;
        }}
        onTouchStart={() => pauseTemporarily(6000)}
        onPointerDown={() => pauseTemporarily(6000)}
        className="flex items-stretch gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {banners.map((banner) => {
          const clickable = Boolean(banner.linkUrl);
          return (
            <div
              key={banner.id}
              onClick={clickable ? () => handleBannerClick(banner) : undefined}
              role={clickable ? 'button' : undefined}
              tabIndex={clickable ? 0 : undefined}
              onKeyDown={
                clickable
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleBannerClick(banner);
                      }
                    }
                  : undefined
              }
              className={`shrink-0 snap-start rounded-2xl overflow-hidden ${slideWidthClass} ${
                clickable ? 'cursor-pointer active:scale-[0.99] transition-transform' : ''
              }`}
            >
              <img
                src={banner.imageUrl}
                alt={banner.title || 'Announcement Banner'}
                loading="eager"
                className="w-full aspect-[16/7] sm:aspect-[16/6] object-cover block select-none"
                draggable={false}
              />
            </div>
          );
        })}
      </div>

      {/* Subtle Minimal Progress Dots (only when >1 banner) */}
      {banners.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 mt-2">
          {banners.map((b, idx) => (
            <button
              key={b.id}
              type="button"
              aria-label={`Banner ${idx + 1}`}
              onClick={() => {
                pauseTemporarily(5000);
                setActiveIndex(idx);
                const el = trackRef.current;
                const slide = el?.children?.[idx];
                if (el && slide) {
                  el.scrollTo({
                    left: slide.offsetLeft - el.offsetLeft,
                    behavior: 'smooth',
                  });
                }
              }}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === activeIndex ? 'w-5 bg-[#0F172A]' : 'w-1.5 bg-slate-300'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
