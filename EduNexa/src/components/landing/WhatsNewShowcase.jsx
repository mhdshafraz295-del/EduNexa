import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Send,
  Smartphone,
  UserCheck,
  BookOpen,
  CheckCircle2,
  ArrowRight,
  Sparkles,
} from 'lucide-react';

function FeatureScreenshot({ sources = [], alt }) {
  const [srcIdx, setSrcIdx] = useState(0);
  const activeSrc = sources[srcIdx] || sources[sources.length - 1];

  return (
    <div className="relative w-full h-56 sm:h-64 bg-slate-50 border-b border-slate-200/80 overflow-hidden flex items-center justify-center">
      {activeSrc && (
        <img
          src={activeSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => {
            if (srcIdx + 1 < sources.length) {
              setSrcIdx((i) => i + 1);
            }
          }}
          className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
        />
      )}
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
    sources: [
      '/screenshots/connect-profile.png',
      '/screenshots/connect-profile.jpg',
      '/screenshots/connect-profile.jpeg',
      '/images/showcase/community.png',
    ],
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
    sources: [
      '/screenshots/mobile-portal.png',
      '/screenshots/mobile-portal.jpg',
      '/screenshots/mobile-portal.jpeg',
      '/images/showcase/portals.png',
    ],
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
    sources: [
      '/screenshots/notes-hub.png',
      '/screenshots/notes-hub.jpg',
      '/screenshots/notes-hub.jpeg',
      '/images/showcase/exams.png',
    ],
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
                <FeatureScreenshot sources={item.sources} alt={item.title} />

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
