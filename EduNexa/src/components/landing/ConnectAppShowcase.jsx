import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  ArrowRight,
  Clock,
  Smartphone,
  Sparkles,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';

const SRI_LANKA_DISTRICTS = [
  // Western Province
  { name: 'Colombo', province: 'Western Province', x: 72, y: 274 },
  { name: 'Gampaha', province: 'Western Province', x: 76, y: 246 },
  { name: 'Kalutara', province: 'Western Province', x: 82, y: 304 },
  // Central Province
  { name: 'Kandy', province: 'Central Province', x: 132, y: 238 },
  { name: 'Matale', province: 'Central Province', x: 130, y: 206 },
  { name: 'Nuwara Eliya', province: 'Central Province', x: 134, y: 272 },
  // Southern Province
  { name: 'Galle', province: 'Southern Province', x: 94, y: 346 },
  { name: 'Matara', province: 'Southern Province', x: 124, y: 356 },
  { name: 'Hambantota', province: 'Southern Province', x: 166, y: 340 },
  // Northern Province
  { name: 'Jaffna', province: 'Northern Province', x: 92, y: 34 },
  { name: 'Kilinochchi', province: 'Northern Province', x: 102, y: 62 },
  { name: 'Mannar', province: 'Northern Province', x: 78, y: 96 },
  { name: 'Vavuniya', province: 'Northern Province', x: 112, y: 108 },
  { name: 'Mullaitivu', province: 'Northern Province', x: 132, y: 78 },
  // Eastern Province
  { name: 'Trincomalee', province: 'Eastern Province', x: 162, y: 126 },
  { name: 'Batticaloa', province: 'Eastern Province', x: 192, y: 196 },
  { name: 'Ampara', province: 'Eastern Province', x: 202, y: 244 },
  // North Western Province
  { name: 'Kurunegala', province: 'North Western Province', x: 96, y: 206 },
  { name: 'Puttalam', province: 'North Western Province', x: 68, y: 178 },
  // North Central Province
  { name: 'Anuradhapura', province: 'North Central Province', x: 112, y: 146 },
  { name: 'Polonnaruwa', province: 'North Central Province', x: 154, y: 172 },
  // Uva Province
  { name: 'Badulla', province: 'Uva Province', x: 162, y: 258 },
  { name: 'Monaragala', province: 'Uva Province', x: 184, y: 286 },
  // Sabaragamuwa Province
  { name: 'Ratnapura', province: 'Sabaragamuwa Province', x: 116, y: 302 },
  { name: 'Kegalle', province: 'Sabaragamuwa Province', x: 102, y: 244 },
];

// Clean, lightweight inline SVG path of Sri Lanka (viewBox 0 0 260 400)
const SRI_LANKA_PATH =
  'M 88 20 C 96 18 110 22 114 30 C 117 36 106 42 104 48 C 112 50 124 58 134 72 C 146 88 158 106 168 124 C 176 138 184 156 192 174 C 201 194 211 214 214 236 C 217 258 212 280 202 302 C 193 322 178 340 160 352 C 142 364 120 370 102 364 C 86 359 76 344 70 326 C 63 306 58 286 56 264 C 54 242 56 218 54 196 C 52 174 54 154 62 134 C 68 118 64 102 72 88 C 78 76 88 68 88 56 C 88 46 76 42 74 34 C 72 26 80 22 88 20 Z';

export default function ConnectAppShowcase() {
  const [selectedName, setSelectedName] = useState('Colombo');
  const [hoveredName, setHoveredName] = useState(null);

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
                    PUBLIC APP • FREE TO JOIN
                  </span>
                  <p className="text-xs font-semibold text-slate-500">
                    Standalone Mobile-First Network by EduNexa
                  </p>
                </div>
              </div>

              {/* Headline & Description */}
              <div className="space-y-3">
                <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0F172A] tracking-tight leading-[1.15]">
                  EduNexa Connect — Find Verified Tutors Across All{' '}
                  <span className="text-[#D99B00]">25 Districts</span>
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  EduNexa Connect is our separate, installable mobile-first app connecting students,
                  parents, and verified tutors across Sri Lanka for both online and physical classes —
                  completely independent of the institute management portal.
                </p>
              </div>

              {/* 3 Compact Feature Pills */}
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800">
                  <MapPin className="w-3.5 h-3.5 text-[#D99B00]" />
                  25 Districts
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800">
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  15-Min Free Demos
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                  Installable PWA
                </span>
              </div>

              {/* CTAs */}
              <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3.5">
                <Link
                  to="/connect"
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

            {/* RIGHT COLUMN: Interactive 25-District Sri Lanka SVG Map Card */}
            <div className="rounded-3xl bg-[#0F172A] border border-slate-800 p-5 sm:p-6 text-white shadow-xl relative overflow-hidden">
              {/* Subtle executive ambient glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-indigo-500/15 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 -left-16 w-56 h-56 rounded-full bg-[#F5B700]/10 blur-3xl"
              />

              {/* Top Header Bar */}
              <div className="relative flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                <div className="inline-flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F5B700] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#F5B700]" />
                  </span>
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-200">
                    ISLAND-WIDE
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] font-bold tracking-wider text-[#F5B700]">
                  25 DISTRICTS
                </span>
              </div>

              {/* Center Interactive SVG Map */}
              <div className="relative my-3 flex items-center justify-center">
                <svg
                  viewBox="0 0 260 400"
                  className="w-full max-w-[235px] sm:max-w-[255px] h-auto select-none"
                  role="img"
                  aria-label="Interactive map of all 25 districts in Sri Lanka"
                >
                  <defs>
                    <linearGradient id="slLandFill" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#1E293B" />
                      <stop offset="100%" stopColor="#172033" />
                    </linearGradient>
                  </defs>

                  {/* Sri Lanka Island Silhouette */}
                  <path
                    d={SRI_LANKA_PATH}
                    fill="url(#slLandFill)"
                    stroke="#334155"
                    strokeWidth="1.75"
                    strokeLinejoin="round"
                  />

                  {/* 25 Clickable District Dot Markers */}
                  {SRI_LANKA_DISTRICTS.map((d) => {
                    const isSelected = d.name === selectedDistrict.name;
                    const isHovered = d.name === hoveredName;
                    const labelOnLeft = d.x > 160;
                    const labelX = labelOnLeft ? d.x - 10 : d.x + 10;
                    const textAnchor = labelOnLeft ? 'end' : 'start';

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
                        {/* Larger invisible touch target for effortless mobile tapping */}
                        <circle cx={d.x} cy={d.y} r="10" fill="transparent" />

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
                              r="7.5"
                              fill="none"
                              stroke="#F5B700"
                              strokeWidth="1.5"
                              strokeOpacity="0.85"
                            />
                          </>
                        )}

                        {/* Marker dot */}
                        <circle
                          cx={d.x}
                          cy={d.y}
                          r={isSelected ? 4.4 : isHovered ? 3.8 : 2.9}
                          fill={isSelected ? '#F5B700' : isHovered ? '#FDE047' : '#94A3B8'}
                          stroke={isSelected ? '#0F172A' : '#1E293B'}
                          strokeWidth="1.2"
                        />

                        {/* Floating label tag for selected or hovered district */}
                        {(isSelected || isHovered) && (
                          <g pointerEvents="none">
                            <rect
                              x={labelOnLeft ? labelX - Math.max(58, d.name.length * 6.4 + 12) : labelX - 4}
                              y={d.y - 10}
                              width={Math.max(58, d.name.length * 6.4 + 12)}
                              height="19"
                              rx="6"
                              fill={isSelected ? '#F5B700' : '#1E293B'}
                              stroke={isSelected ? '#F5B700' : '#475569'}
                              strokeWidth="0.9"
                            />
                            <text
                              x={labelOnLeft ? labelX - 6 : labelX + 2}
                              y={d.y + 3}
                              textAnchor={textAnchor}
                              fontSize="9.5"
                              fontWeight="700"
                              fill={isSelected ? '#0F172A' : '#F8FAFC'}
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
              <div className="relative mb-4">
                <label htmlFor="connect-district-select" className="sr-only">
                  Quick-select district
                </label>
                <div className="relative">
                  <select
                    id="connect-district-select"
                    value={selectedDistrict.name}
                    onChange={(e) => setSelectedName(e.target.value)}
                    className="w-full appearance-none rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 pl-3.5 pr-9 py-2 text-xs font-semibold text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#F5B700]/60 cursor-pointer transition-colors"
                  >
                    {sortedDistricts.map((d) => (
                      <option key={d.name} value={d.name} className="bg-[#0F172A] text-white">
                        {d.name} — {d.province}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {/* Bottom Dynamic Readout + CTA */}
              <div className="relative pt-4 border-t border-white/10 space-y-3.5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Selected District
                    </p>
                    <h3 className="text-2xl font-black tracking-tight text-white leading-tight mt-0.5">
                      {selectedDistrict.name}
                    </h3>
                    <p className="text-xs font-semibold text-[#F5B700] mt-0.5">
                      {selectedDistrict.province}
                    </p>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5 text-[#F5B700]" />
                  </div>
                </div>

                <Link
                  to={activeDistrictUrl}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-white hover:bg-slate-100 text-[#0F172A] font-extrabold text-sm shadow-sm transition-all active:scale-[0.98]"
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
