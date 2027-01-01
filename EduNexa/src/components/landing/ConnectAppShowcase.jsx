import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { prefetchConnectApp } from '../../utils/prefetchConnect';
import {
  MapPin,
  ArrowRight,
  Clock,
  Users,
  Sparkles,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';

// Uniform geographic projection for Sri Lanka (lat 5.916..9.835, lon 79.652..81.879) -> viewBox 0 0 260 400
const projectSL = (lat, lon) => ({
  x: Math.round((27.5 + (lon - 79.652) * 92.0) * 10) / 10,
  y: Math.round((18.0 + (9.835 - lat) * 92.88) * 10) / 10,
});

// Accurate Sri Lanka coastline polyline derived from geographic [lat, lon] coordinates
// Covers Point Pedro, Jaffna Peninsula, Mannar Gulf, Kalpitiya, Colombo, Galle, Dondra, Hambantota, Pottuvil, Batticaloa, Trincomalee, Mullaitivu
const SRI_LANKA_COAST_COORDS = [
  [9.825, 80.21],  // Point Pedro (Northern tip)
  [9.79, 80.02],   // Kankesanthurai
  [9.74, 79.90],   // Karainagar / Jaffna West
  [9.66, 79.99],   // Jaffna town coast
  [9.61, 80.08],   // Jaffna Lagoon mouth
  [9.53, 80.13],   // Pooneryn
  [9.38, 80.06],   // Pallavarayankaddu
  [9.18, 80.04],   // Vidattaltivu
  [9.04, 79.90],   // Mannar causeway / Gulf of Mannar
  [8.97, 79.82],   // Mannar Island west
  [8.86, 79.93],   // Arippu
  [8.66, 79.94],   // Wilpattu coast
  [8.47, 79.85],   // Kudremalai
  [8.24, 79.77],   // Kalpitiya peninsula tip
  [8.02, 79.79],   // Mundel / Puttalam west coast
  [7.75, 79.80],   // Chilaw
  [7.46, 79.82],   // Wennappuwa
  [7.21, 79.83],   // Negombo
  [6.93, 79.84],   // Colombo
  [6.71, 79.90],   // Panadura
  [6.58, 79.96],   // Kalutara
  [6.42, 79.99],   // Bentota
  [6.24, 80.05],   // Ambalangoda
  [6.13, 80.10],   // Hikkaduwa
  [6.03, 80.22],   // Galle
  [5.97, 80.42],   // Weligama
  [5.92, 80.59],   // Dondra Head / Matara (Southern tip)
  [6.02, 80.79],   // Tangalle
  [6.12, 81.12],   // Hambantota
  [6.27, 81.36],   // Kirinda
  [6.41, 81.53],   // Yala coast
  [6.66, 81.75],   // Panama
  [6.87, 81.84],   // Pottuvil / Arugam Bay
  [7.02, 81.88],   // Sangaman Kanda (Easternmost point)
  [7.25, 81.86],   // Akkaraipattu / Kalmunai
  [7.42, 81.83],   // Kalmunai north
  [7.72, 81.71],   // Batticaloa
  [7.92, 81.56],   // Pasikudah / Valaichchenai
  [8.16, 81.44],   // Vakarai
  [8.36, 81.40],   // Verugal
  [8.50, 81.24],   // Koddiyar Bay south
  [8.57, 81.23],   // Trincomalee harbor
  [8.69, 81.19],   // Nilaveli
  [8.91, 81.01],   // Pulmoddai
  [9.04, 80.92],   // Kokkilai lagoon
  [9.27, 80.81],   // Mullaitivu
  [9.46, 80.62],   // Chundikkulam
  [9.63, 80.41],   // Nagarkovil
  [9.76, 80.30],   // Vallipuram
];

const SRI_LANKA_PATH =
  SRI_LANKA_COAST_COORDS.map(([lat, lon], idx) => {
    const { x, y } = projectSL(lat, lon);
    return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ') + ' Z';

// All 25 districts of Sri Lanka with true geographic [lat, lon] coordinates
const SRI_LANKA_DISTRICTS = [
  // Western Province
  { name: 'Colombo', province: 'Western Province', lat: 6.9271, lon: 79.8612, labelSide: 'left' },
  { name: 'Gampaha', province: 'Western Province', lat: 7.0873, lon: 79.9925, labelSide: 'left' },
  { name: 'Kalutara', province: 'Western Province', lat: 6.5854, lon: 79.9607, labelSide: 'left' },
  // Central Province
  { name: 'Kandy', province: 'Central Province', lat: 7.2906, lon: 80.6337, labelSide: 'right' },
  { name: 'Matale', province: 'Central Province', lat: 7.4675, lon: 80.6234, labelSide: 'right' },
  { name: 'Nuwara Eliya', province: 'Central Province', lat: 6.9497, lon: 80.7891, labelSide: 'right' },
  // Southern Province
  { name: 'Galle', province: 'Southern Province', lat: 6.0535, lon: 80.221, labelSide: 'left' },
  { name: 'Matara', province: 'Southern Province', lat: 5.9549, lon: 80.555, labelSide: 'right' },
  { name: 'Hambantota', province: 'Southern Province', lat: 6.1429, lon: 81.1212, labelSide: 'right' },
  // Northern Province
  { name: 'Jaffna', province: 'Northern Province', lat: 9.6615, lon: 80.0255, labelSide: 'right' },
  { name: 'Kilinochchi', province: 'Northern Province', lat: 9.3803, lon: 80.377, labelSide: 'right' },
  { name: 'Mannar', province: 'Northern Province', lat: 8.981, lon: 79.9044, labelSide: 'left' },
  { name: 'Vavuniya', province: 'Northern Province', lat: 8.7514, lon: 80.4971, labelSide: 'right' },
  { name: 'Mullaitivu', province: 'Northern Province', lat: 9.2671, lon: 80.8142, labelSide: 'right' },
  // Eastern Province
  { name: 'Trincomalee', province: 'Eastern Province', lat: 8.5874, lon: 81.2152, labelSide: 'left' },
  { name: 'Batticaloa', province: 'Eastern Province', lat: 7.731, lon: 81.6747, labelSide: 'left' },
  { name: 'Ampara', province: 'Eastern Province', lat: 7.2975, lon: 81.682, labelSide: 'left' },
  // North Western Province
  { name: 'Kurunegala', province: 'North Western Province', lat: 7.4863, lon: 80.3623, labelSide: 'left' },
  { name: 'Puttalam', province: 'North Western Province', lat: 8.0362, lon: 79.8283, labelSide: 'left' },
  // North Central Province
  { name: 'Anuradhapura', province: 'North Central Province', lat: 8.3114, lon: 80.4037, labelSide: 'right' },
  { name: 'Polonnaruwa', province: 'North Central Province', lat: 7.9403, lon: 81.0188, labelSide: 'right' },
  // Uva Province
  { name: 'Badulla', province: 'Uva Province', lat: 6.9934, lon: 81.055, labelSide: 'right' },
  { name: 'Monaragala', province: 'Uva Province', lat: 6.8728, lon: 81.3507, labelSide: 'left' },
  // Sabaragamuwa Province
  { name: 'Ratnapura', province: 'Sabaragamuwa Province', lat: 6.6828, lon: 80.3992, labelSide: 'right' },
  { name: 'Kegalle', province: 'Sabaragamuwa Province', lat: 7.2513, lon: 80.3464, labelSide: 'left' },
].map((d) => ({ ...d, ...projectSL(d.lat, d.lon) }));

function AnimatedStatNumber({ target, active }) {
  const safeTarget = Math.max(0, Number(target) || 0);
  const [display, setDisplay] = useState(safeTarget >= 1 ? 1 : 0);

  useEffect(() => {
    if (!active) return;
    if (safeTarget <= 1) {
      setDisplay(safeTarget);
      return;
    }

    let rafId = null;
    const duration = Math.min(1100, Math.max(450, safeTarget * 18));
    const startTs = performance.now();
    const startVal = 1;

    const tick = (now) => {
      const progress = Math.min(1, (now - startTs) / duration);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(startVal + (safeTarget - startVal) * eased);
      setDisplay(nextVal);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [safeTarget, active]);

  return (
    <span className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tabular-nums tracking-tight leading-none">
      {display.toLocaleString()}
      {safeTarget > 0 ? '+' : ''}
    </span>
  );
}

export default function ConnectAppShowcase() {
  const [selectedName, setSelectedName] = useState('Colombo');
  const [hoveredName, setHoveredName] = useState(null);
  const [publicStats, setPublicStats] = useState(null);
  const [statsInView, setStatsInView] = useState(false);
  const statsContainerRef = useRef(null);

  useEffect(() => {
    const el = statsContainerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setStatsInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setStatsInView(true);
          prefetchConnectApp();
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [publicStats]);

  useEffect(() => {
    let cancelled = false;
    const apiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
    fetch(`${apiBase}/connect/public-stats`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!cancelled && payload?.success && payload?.data) {
          setPublicStats(payload.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const sortedDistricts = useMemo(
    () => [...SRI_LANKA_DISTRICTS].sort((a, b) => a.name.localeCompare(b.name)),
    []
  );

  const selectedDistrict = useMemo(
    () => SRI_LANKA_DISTRICTS.find((d) => d.name === selectedName) || SRI_LANKA_DISTRICTS[0],
    [selectedName]
  );

  const activeDistrictUrl = `/connect?district=${encodeURIComponent(selectedDistrict.name)}`;

  return (
    <section
      id="edunexa-connect"
      className="py-16 md:py-24 bg-[#F8FAFC] border-y border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-10 lg:p-12 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
            {/* LEFT COLUMN: App Showcase & Messaging */}
            <div className="space-y-6">
              {/* App Identity Header */}
              <div className="flex items-center gap-4">
                <div className="p-0.5 rounded-2xl bg-gradient-to-br from-[#FFD966] via-[#F5B700] to-[#D99B00] shadow-sm shrink-0">
                  <img
                    src="/icons/connect-logo.png"
                    alt="EduNexa Connect App Icon"
                    className="w-14 h-14 rounded-[14px] object-cover block"
                    loading="lazy"
                  />
                </div>
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-[#F5B700]/15 text-[#8A6500] border border-[#F5B700]/35">
                    <Sparkles className="w-3 h-3" />
                    FREE APP • ALL 25 DISTRICTS
                  </span>
                  <p className="text-xs font-semibold text-slate-500">
                    EduNexa Connect • Sri Lanka
                  </p>
                </div>
              </div>

              {/* Headline & Description */}
              <div className="space-y-3">
                <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0F172A] tracking-tight leading-[1.15]">
                  Connecting Teachers &amp; Students Across{' '}
                  <span className="text-[#D99B00]">Sri Lanka</span>
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  Find verified teachers in your district or learn online — in Tamil, Sinhala, or
                  English. Message tutors directly, book a 15-minute free demo class, and start
                  learning in minutes.
                </p>
              </div>

              {/* 3 Compact Feature Pills */}
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800">
                  <Users className="w-3.5 h-3.5 text-emerald-600" />
                  Teachers &amp; Students
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800">
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  15-Min Free Demos
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800">
                  <MapPin className="w-3.5 h-3.5 text-[#D99B00]" />
                  All 25 Districts
                </span>
              </div>

              {/* Live Connect Usage Stats Strip (Real DB Counts Only + Animated Count-Up) */}
              {publicStats && (
                <div ref={statsContainerRef} className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-3.5 py-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <AnimatedStatNumber target={publicStats.totalUsers} active={statsInView} />
                    </div>
                    <p className="text-[11px] font-semibold text-[#64748B] mt-1.5">Active Users</p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-3.5 py-3">
                    <AnimatedStatNumber target={publicStats.approvedTeachers} active={statsInView} />
                    <p className="text-[11px] font-semibold text-[#64748B] mt-1.5">Verified Teachers</p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-3.5 py-3">
                    <AnimatedStatNumber target={publicStats.studyCirclesCount} active={statsInView} />
                    <p className="text-[11px] font-semibold text-[#64748B] mt-1.5">Study Circles</p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 px-3.5 py-3">
                    <AnimatedStatNumber target={publicStats.postsCount} active={statsInView} />
                    <p className="text-[11px] font-semibold text-[#64748B] mt-1.5">Q&amp;A Posts</p>
                  </div>
                </div>
              )}

              {/* CTAs */}
              <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3.5">
                <Link
                  to="/connect"
                  onMouseEnter={prefetchConnectApp}
                  onFocus={prefetchConnectApp}
                  onTouchStart={prefetchConnectApp}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-sm shadow-sm transition-all active:scale-[0.98]"
                >
                  <span>Open EduNexa Connect</span>
                  <ArrowRight className="w-4 h-4 text-[#F5B700]" />
                </Link>

                <Link
                  to="/connect"
                  className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0F172A] transition-colors px-1 py-1"
                >
                  <span>Works on Mobile &amp; Desktop • Add to Home Screen</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </Link>
              </div>
            </div>

            {/* RIGHT COLUMN: Pure Black Interactive 25-District Sri Lanka SVG Map Card */}
            <div className="rounded-3xl bg-black border border-zinc-800 p-5 sm:p-6 text-white shadow-xl">
              {/* Top Header Bar */}
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-zinc-800">
                <div className="inline-flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F5B700] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#F5B700]" />
                  </span>
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-zinc-200">
                    ISLAND-WIDE
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-zinc-950 border border-zinc-800 text-[11px] font-bold tracking-wider text-[#F5B700]">
                  25 DISTRICTS
                </span>
              </div>

              {/* Center Interactive Real Sri Lanka SVG Map */}
              <div className="my-3 flex items-center justify-center">
                <svg
                  viewBox="0 0 260 400"
                  className="w-full max-w-[240px] sm:max-w-[260px] h-auto select-none overflow-visible"
                  role="img"
                  aria-label="Interactive geographic map of all 25 districts in Sri Lanka"
                >
                  {/* Real Geographic Sri Lanka Coastline */}
                  <path
                    d={SRI_LANKA_PATH}
                    fill="#18181B"
                    stroke="#3F3F46"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />

                  {/* 25 Geographically Aligned Clickable District Dot Markers */}
                  {SRI_LANKA_DISTRICTS.map((d) => {
                    const isSelected = d.name === selectedDistrict.name;
                    const isHovered = d.name === hoveredName;
                    const labelOnLeft = d.labelSide === 'left' || d.x > 175;
                    const pillWidth = Math.max(58, d.name.length * 6.3 + 14);
                    const rectX = labelOnLeft
                      ? Math.max(2, d.x - 10 - pillWidth)
                      : Math.min(258 - pillWidth, d.x + 10);
                    const rectY = Math.max(4, Math.min(376, d.y - 10));

                    return (
                      <g
                        key={d.name}
                        onClick={() => setSelectedName(d.name)}
                        onMouseEnter={() => setHoveredName(d.name)}
                        onMouseLeave={() => setHoveredName(null)}
                        className="cursor-pointer"
                        role="button"
                        tabIndex={0}
                        aria-label={`Select ${d.name} district (${d.province})`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedName(d.name);
                          }
                        }}
                      >
                        {/* Generous invisible touch target for effortless mobile tapping */}
                        <circle cx={d.x} cy={d.y} r="9" fill="transparent" />

                        {/* Active golden pulse ring */}
                        {isSelected && (
                          <>
                            <circle
                              cx={d.x}
                              cy={d.y}
                              r="11"
                              fill="#F5B700"
                              fillOpacity="0.22"
                              className="animate-pulse"
                            />
                            <circle
                              cx={d.x}
                              cy={d.y}
                              r="7.2"
                              fill="none"
                              stroke="#F5B700"
                              strokeWidth="1.4"
                              strokeOpacity="0.9"
                            />
                          </>
                        )}

                        {/* Marker dot */}
                        <circle
                          cx={d.x}
                          cy={d.y}
                          r={isSelected ? 4.2 : isHovered ? 3.6 : 2.7}
                          fill={isSelected ? '#F5B700' : isHovered ? '#FDE047' : '#A1A1AA'}
                          stroke="#000000"
                          strokeWidth="1.1"
                        />

                        {/* Floating label tag rendered cleanly without overlapping neighboring dots */}
                        {(isSelected || isHovered) && (
                          <g pointerEvents="none">
                            <rect
                              x={rectX}
                              y={rectY}
                              width={pillWidth}
                              height="19"
                              rx="6"
                              fill={isSelected ? '#F5B700' : '#18181B'}
                              stroke={isSelected ? '#F5B700' : '#52525B'}
                              strokeWidth="0.9"
                            />
                            <text
                              x={rectX + pillWidth / 2}
                              y={rectY + 12.8}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill={isSelected ? '#000000' : '#FFFFFF'}
                            >
                              {d.name}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Compact Mobile/Quick-Select District Dropdown */}
              <div className="mb-4">
                <label htmlFor="connect-district-select" className="sr-only">
                  Quick-select district
                </label>
                <div className="relative">
                  <select
                    id="connect-district-select"
                    value={selectedDistrict.name}
                    onChange={(e) => setSelectedName(e.target.value)}
                    className="w-full appearance-none rounded-xl bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 pl-3.5 pr-9 py-2 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#F5B700]/60 cursor-pointer transition-colors"
                  >
                    {sortedDistricts.map((d) => (
                      <option key={d.name} value={d.name} className="bg-black text-white">
                        {d.name} — {d.province}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none w-4 h-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {/* Bottom Dynamic Readout + CTA */}
              <div className="pt-4 border-t border-zinc-800 space-y-3.5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      Selected District
                    </p>
                    <h3 className="text-2xl font-black tracking-tight text-white leading-tight mt-0.5">
                      {selectedDistrict.name}
                    </h3>
                    <p className="text-xs font-semibold text-[#F5B700] mt-0.5">
                      {selectedDistrict.province}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5 text-[#F5B700]" />
                  </div>
                </div>

                <Link
                  to={activeDistrictUrl}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-white hover:bg-zinc-100 text-black font-extrabold text-sm shadow-sm transition-all active:scale-[0.98]"
                >
                  <span>Browse Tutors in {selectedDistrict.name}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
