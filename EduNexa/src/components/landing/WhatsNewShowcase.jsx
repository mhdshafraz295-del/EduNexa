import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Send,
  Smartphone,
  UserCheck,
  BookOpen,
  CheckCircle2,
  ArrowRight,
  Pencil,
  ExternalLink,
  Home,
  Award,
  FileText,
  MoreHorizontal,
  Sparkles,
} from 'lucide-react';

function ScreenshotOrMockup({ sources = [], alt, children }) {
  const [srcIdx, setSrcIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);

  const activeSrc = srcIdx < sources.length ? sources[srcIdx] : null;

  return (
    <div className="relative w-full h-56 sm:h-64 bg-slate-50 border-b border-slate-200/80 overflow-hidden flex items-center justify-center">
      {activeSrc && (
        <img
          src={activeSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(false);
            setSrcIdx((i) => i + 1);
          }}
          className={`w-full h-full object-cover object-top transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0 absolute inset-0'
          }`}
        />
      )}
      {!loaded && (
        <div className="w-full h-full p-4 sm:p-5 flex items-center justify-center">
          {children}
        </div>
      )}
    </div>
  );
}

function SmsBroadcastMockup() {
  return (
    <div className="w-full max-w-md grid grid-cols-12 gap-2.5 items-center">
      {/* Left mini composer */}
      <div className="col-span-7 bg-white rounded-xl border border-slate-200 p-2.5 shadow-xs space-y-2">
        <div className="flex flex-wrap gap-1">
          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-slate-900 text-[9px] font-bold">
            No Class Today
          </span>
          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-semibold">
            Fee Reminder
          </span>
        </div>
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-2 text-[9px] text-slate-700 leading-snug">
          Hi, there is no class today. We will inform you about the next class soon.
        </div>
        <div className="flex items-center justify-between px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[9px] font-semibold text-emerald-700">
          <span>12 unique numbers ready</span>
          <span>1-Click</span>
        </div>
      </div>

      {/* Right phone SMS preview */}
      <div className="col-span-5 bg-slate-900 rounded-2xl p-2 shadow-md border border-slate-800">
        <div className="bg-white rounded-xl p-2 text-[8.5px] leading-snug text-slate-800 font-mono whitespace-pre-line">
          <span className="font-bold text-slate-900">IMRAN EDUCATION</span>
          {'\n---\nHi, there is no class today.\n\nSent by Imran Education'}
        </div>
        <div className="mt-1.5 text-center text-[8px] font-semibold text-amber-300">
          GSM-7 • 1 Credit
        </div>
      </div>
    </div>
  );
}

function ConnectProfileMockup() {
  return (
    <div className="w-full max-w-[260px] bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 space-y-2.5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-[#0F172A] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
            NI
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-slate-900 truncate flex items-center gap-1">
              <span>N. Imran</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
            </div>
            <div className="text-[9px] text-slate-500">Colombo • Tamil Medium</div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-[9px] font-semibold text-slate-800">
          <Pencil className="w-2.5 h-2.5" />
          Edit
        </span>
      </div>

      <div className="flex flex-wrap gap-1">
        <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[9px] font-semibold text-slate-800">
          A/L Political Science
        </span>
        <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[9px] font-semibold text-slate-800">
          Islamic Civ
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
          <div className="text-[8px] uppercase font-semibold text-slate-400">Qualification</div>
          <div className="text-[10px] font-bold text-slate-900">BA, BIT</div>
        </div>
        <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
          <div className="text-[8px] uppercase font-semibold text-slate-400">Hourly Fee</div>
          <div className="text-[10px] font-bold text-slate-900">LKR 2,500</div>
        </div>
      </div>

      <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-[9px] font-semibold text-emerald-800">
        <span>WhatsApp & Portal Links</span>
        <span className="inline-flex items-center gap-0.5">
          Added <ExternalLink className="w-2.5 h-2.5" />
        </span>
      </div>
    </div>
  );
}

function MobilePortalMockup() {
  return (
    <div className="w-full max-w-[235px] bg-white rounded-2xl border-2 border-slate-900 shadow-md overflow-hidden flex flex-col">
      {/* Fixed top header */}
      <div className="px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-5 h-5 rounded-md bg-slate-900 text-[#F5B700] text-[8px] font-bold flex items-center justify-center shrink-0">
            ED
          </div>
          <span className="text-[10px] font-bold text-slate-900 truncate">Al-Hikma Academy</span>
        </div>
        <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
          EDU0001
        </span>
      </div>

      {/* Scrollable body */}
      <div className="p-2.5 bg-[#F4F6FA] space-y-2">
        <div className="rounded-xl bg-slate-900 text-white p-2.5">
          <div className="text-[8px] font-semibold text-amber-300 uppercase">Student Workspace</div>
          <div className="text-[11px] font-bold mt-0.5">Welcome, Amina</div>
          <div className="text-[8.5px] text-slate-300 mt-0.5">Today: 2 Live Classes</div>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <div className="rounded-lg bg-white border border-slate-200 p-2">
            <div className="text-[8px] text-slate-400 font-semibold">Attendance</div>
            <div className="text-[11px] font-bold text-emerald-600">96%</div>
          </div>
          <div className="rounded-lg bg-white border border-slate-200 p-2">
            <div className="text-[8px] text-slate-400 font-semibold">Next Exam</div>
            <div className="text-[11px] font-bold text-slate-900">Physics MCQ</div>
          </div>
        </div>
      </div>

      {/* Fixed bottom nav */}
      <div className="px-2 py-1.5 bg-white border-t border-slate-200 grid grid-cols-5 text-center">
        {[
          { label: 'Home', icon: Home, active: true },
          { label: 'Exams', icon: Award },
          { label: 'Notes', icon: FileText },
          { label: 'Attend', icon: UserCheck },
          { label: 'More', icon: MoreHorizontal },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className={`flex flex-col items-center gap-0.5 py-0.5 rounded-md ${
                item.active ? 'bg-amber-100 text-slate-900' : 'text-slate-400'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span className="text-[7.5px] font-semibold leading-none">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NotesHubMockup() {
  return (
    <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-bold text-slate-900">Notes & Live MCQ Hub</div>
        <div className="flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[8.5px] font-semibold">தமிழ்</span>
          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[8.5px] font-semibold">English</span>
          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[8.5px] font-semibold">සිංහල</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <FileText className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-900 truncate">Unit 04 — Mechanics Short Notes.pdf</div>
              <div className="text-[8.5px] text-slate-500">A/L Physics • தமிழ் Medium</div>
            </div>
          </div>
          <span className="text-[8.5px] font-bold px-2 py-0.5 rounded bg-slate-900 text-white shrink-0">PDF</span>
        </div>

        <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Award className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-900 truncate">Term 2 Live MCQ Exam (40 Qs)</div>
              <div className="text-[8.5px] text-slate-500">Auto-Graded • Instant Rank</div>
            </div>
          </div>
          <span className="text-[8.5px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 shrink-0">
            LIVE
          </span>
        </div>
      </div>
    </div>
  );
}

const WHATS_NEW_ITEMS = [
  {
    id: 'sms-broadcast',
    badge: 'SMS & ALERTS',
    title: 'Instant SMS Broadcast & Auto-Alerts',
    description:
      'Reach every student and parent across Dialog, Mobitel, Hutch & Airtel in pure GSM-7 ASCII — zero garbled characters and 160 chars per credit.',
    bullets: [
      '1-click plain text presets (No Class Today, Fee Reminder, Class Update)',
      'Smart bulk paste from Excel, WhatsApp, or Notepad with auto-deduplication',
      'Automatic SMS alerts for Fee Receipts, Absentees & Exam Results',
    ],
    icon: Send,
    sources: ['/screenshots/sms-broadcast.jpg', '/screenshots/sms-broadcast.png'],
    mockup: <SmsBroadcastMockup />,
  },
  {
    id: 'connect-profiles',
    badge: 'EDUNEXA CONNECT',
    title: 'EduNexa Connect — Mobile-First Profiles & Bookings',
    description:
      'Connect teachers and students across all 25 Sri Lankan districts with clean View/Edit profile cards, subject pills, and verified booking flows.',
    bullets: [
      'Crisp View/Edit summary cards with full Tamil, Sinhala & English bios',
      'Hourly fees, availability badges, and weekly class schedules',
      'Automatic WhatsApp & Student Portal link unlocking after payment approval',
    ],
    icon: UserCheck,
    sources: ['/screenshots/connect-profile.png', '/screenshots/connect-profile.jpg'],
    mockup: <ConnectProfileMockup />,
    cta: { label: 'Explore EduNexa Connect', to: '/connect' },
  },
  {
    id: 'mobile-portal',
    badge: 'MOBILE APP UX',
    title: 'Native-App Mobile Experience (Student & Parent Portals)',
    description:
      'Built to feel like an installed native app on every phone — with permanently pinned navigation bars and distraction-free sub-screens.',
    bullets: [
      'Fixed sticky top header & bottom nav bar (Home | Exams | Notes | Attendance | More)',
      'Compact page titles on sub-tabs so more content fits above the fold',
      'Zero-overlap mobile scrolling with safe-area padding on iOS & Android',
    ],
    icon: Smartphone,
    sources: ['/screenshots/mobile-portal.png', '/screenshots/mobile-portal.jpg'],
    mockup: <MobilePortalMockup />,
  },
  {
    id: 'notes-exams',
    badge: 'ACADEMIC HUB',
    title: 'Live MCQ Exams & Multi-Language Notes Hub',
    description:
      'Organize digital PDF tutes, past papers, and timed online exams effortlessly for தமிழ், English, and සිංහල medium classes.',
    bullets: [
      'Structured PDF notes & tutes by grade, subject, and medium',
      'Timed Live MCQ & Written Exams with instant grading and report cards',
      'Unified attendance tracking synced straight to parent dashboards',
    ],
    icon: BookOpen,
    sources: ['/screenshots/notes-hub.png', '/screenshots/notes-hub.jpg'],
    mockup: <NotesHubMockup />,
  },
];

export default function WhatsNewShowcase() {
  return (
    <section
      id="whats-new"
      className="py-16 md:py-24 bg-[#F8FAFC] border-t border-slate-200"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-2xl mx-auto text-center mb-12 md:mb-16">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-800 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-[#F5B700]" />
            What&apos;s New in EduNexa
          </span>
          <h2 className="mt-4 text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">
            Built for Sri Lankan Institutes, Teachers &amp; Students
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
            Faster SMS communication, native-feel mobile portals, and seamless teacher-student discovery — ready out of the box.
          </p>
        </div>

        {/* 2x2 Responsive Showcase Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
          {WHATS_NEW_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.id}
                className="group bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col"
              >
                {/* Visual Preview / Real Screenshot Slot */}
                <ScreenshotOrMockup sources={item.sources} alt={item.title}>
                  {item.mockup}
                </ScreenshotOrMockup>

                {/* Copy & Highlights */}
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                        <Icon className="w-3.5 h-3.5 text-[#F5B700]" />
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {item.badge}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                      {item.title}
                    </h3>

                    <p className="text-sm text-slate-600 leading-relaxed">
                      {item.description}
                    </p>

                    <ul className="space-y-2 pt-1">
                      {item.bullets.map((bullet) => (
                        <li
                          key={bullet}
                          className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {item.cta && (
                    <div className="pt-2">
                      <Link
                        to={item.cta.to}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 hover:text-slate-700"
                      >
                        {item.cta.label}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
