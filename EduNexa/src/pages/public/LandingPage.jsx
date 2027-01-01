import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, resolveMediaUrl } from '../../services/api';
import EduNexaLogo from '../../components/common/EduNexaLogo';
import ConnectAppShowcase from '../../components/landing/ConnectAppShowcase';
import WhatsNewShowcase from '../../components/landing/WhatsNewShowcase';
import AgentBhaiMascot from '../../components/admin/AgentBhaiMascot';
import { prefetchConnectApp } from '../../utils/prefetchConnect';
import {
  Sparkles,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Menu,
  X,
  Shield,
  Layers,
  GraduationCap,
  Users,
  Building,
  Building2,
  CalendarCheck,
  CheckSquare,
  Clock,
  CreditCard,
  BookOpen,
  ShieldCheck,
  Rocket,
  HelpCircle,
  Phone,
  Mail,
  MessageCircle,
  ChevronDown,
  Lock,
  Maximize2,
  Check,
  Zap,
  Award,
  Globe,
  Star,
  LayoutDashboard,
  FileSpreadsheet,
  Timer,
  BarChart3,
  UserCheck,
  Reply,
  Image as ImageIcon,
  Bell,
  Camera,
  Receipt,
  Smartphone,
  Cloud,
} from 'lucide-react';

// Official Contact Constants
const REAL_PHONE_DISPLAY = '+94 78 325 4552';
const REAL_PHONE_HREF = 'tel:+94783254552';
const REAL_WHATSAPP_HREF = 'https://wa.me/94783254552';
const REAL_EMAIL = 'mhdshafraz295@gmail.com';
const REAL_EMAIL_HREF = 'mailto:mhdshafraz295@gmail.com';

// Dynamic Lucide Icon Resolver
const ICON_MAP = {
  Sparkles,
  Shield,
  Layers,
  GraduationCap,
  Users,
  Building,
  Building2,
  CalendarCheck,
  CheckSquare,
  Clock,
  CreditCard,
  BookOpen,
  ShieldCheck,
  Rocket,
  HelpCircle,
  Lock,
  Zap,
  Award,
  Globe,
  Star,
};

function resolveIcon(iconKey, fallback = Sparkles) {
  if (!iconKey) return fallback;
  return ICON_MAP[iconKey] || fallback;
}

// Structured Platform Capabilities for "Explore Every Capability"
const CAPABILITY_CATEGORIES = [
  'All',
  'Academics & Exams',
  'Community & Media',
  'Operations & Finance',
  'Security & PWA',
];

const PLATFORM_CAPABILITIES = [
  {
    id: 'bulk-mcq-import',
    category: 'Academics & Exams',
    title: 'Bulk CSV & Quick-Paste MCQ Import',
    description: 'Upload structured CSV banks or quick-paste formatted questions in seconds.',
    icon: FileSpreadsheet,
  },
  {
    id: 'live-exams',
    category: 'Academics & Exams',
    title: 'Live Timed MCQ & Written Exams',
    description: 'Run countdown-enforced exams with question review flags and auto-submit.',
    icon: Timer,
  },
  {
    id: 'auto-grading',
    category: 'Academics & Exams',
    title: 'Instant Auto-Grading & Analytics',
    description: 'Generate immediate results, accuracy breakdowns, and batch score insights.',
    icon: BarChart3,
  },
  {
    id: 'live-enrollment',
    category: 'Academics & Exams',
    title: 'Live Enrollment Checks',
    description: 'Verify active student batch and subject enrollment in real time.',
    icon: UserCheck,
  },
  {
    id: 'stories-48h',
    category: 'Community & Media',
    title: '48h Expiring Stories & Media',
    description: 'Post ephemeral class updates and study clips that auto-expire in 48 hours.',
    icon: Clock,
  },
  {
    id: 'quoted-replies',
    category: 'Community & Media',
    title: 'WhatsApp-Style Quoted Replies',
    description: 'Keep batch conversations focused with threaded, inline quoted responses.',
    icon: Reply,
  },
  {
    id: 'fullscreen-lightbox',
    category: 'Community & Media',
    title: 'Fullscreen Media Lightbox',
    description: 'Inspect shared diagrams, notes, and lab photos in a crisp zoom viewer.',
    icon: ImageIcon,
  },
  {
    id: 'unread-badges',
    category: 'Community & Media',
    title: 'Real-Time Unread Badges',
    description: 'Track unread message counts instantaneously across every subject group.',
    icon: Bell,
  },
  {
    id: 'group-dps',
    category: 'Community & Media',
    title: 'Custom Group Display Pictures',
    description: 'Personalize batch and subject channels with custom group DPs.',
    icon: Camera,
  },
  {
    id: 'attendance-tracking',
    category: 'Operations & Finance',
    title: 'Smart Attendance Tracking',
    description: 'Record daily attendance with monthly calendars and average summaries.',
    icon: CalendarCheck,
  },
  {
    id: 'fee-tracking',
    category: 'Operations & Finance',
    title: 'Fee Tracking & Paid Receipts',
    description: 'Manage tuition invoices, payment methods, and instant paid receipts.',
    icon: Receipt,
  },
  {
    id: 'multi-role-portals',
    category: 'Operations & Finance',
    title: 'Multi-Role Portals',
    description: 'Dedicated workspaces tailored for Admins, Teachers, Students, and Parents.',
    icon: LayoutDashboard,
  },
  {
    id: 'institute-isolation',
    category: 'Security & PWA',
    title: 'Strict instituteId Isolation',
    description: 'Hard multi-tenant boundaries keep every institute workspace fully isolated.',
    icon: Lock,
  },
  {
    id: 'mobile-pwa',
    category: 'Security & PWA',
    title: 'Installable Mobile PWA',
    description: 'Install directly to mobile home screens for fast, app-like daily access.',
    icon: Smartphone,
  },
  {
    id: 'cloud-vault',
    category: 'Security & PWA',
    title: 'Role Access & Private R2 Vault',
    description: 'Granular role permissions paired with secure Cloudflare R2 document storage.',
    icon: Cloud,
  },
];

// Flagship 4-Pillar Showcase & Interactive Preview Data
const FLAGSHIP_SHOWCASES = [
  {
    id: 'portals',
    tabLabel: 'Admin Portal',
    badge: 'Smart Multi-Tenant Portals',
    workspaceUrl: 'edunexa.app / admin-portal',
    title: 'Unified Dashboards for Every Role',
    description:
      'Empower Admins, Teachers, Students, and Parents with dedicated workspaces—backed by strict instituteId isolation and live enrollment verification.',
    image: '/images/showcase/portals.png',
    highlights: [
      'Role-tailored Admin, Teacher, Student & Parent views',
      'Strict multi-tenant instituteId data isolation',
      'Live batch enrollment & access control checks',
    ],
  },
  {
    id: 'exams',
    tabLabel: 'Live Exams',
    badge: 'Live MCQ Exams & Analytics',
    workspaceUrl: 'edunexa.app / exam-center',
    title: 'Effortless Exam Creation & Instant Auto-Grading',
    description:
      'Import entire question banks via bulk CSV or quick-paste, run timed live MCQ assessments, and deliver instant auto-graded performance analytics.',
    image: '/images/showcase/exams.png',
    highlights: [
      'Bulk CSV & quick-paste MCQ question import',
      'Live countdown timer with mark-for-review navigation',
      'Instant auto-graded results & accuracy breakdown',
    ],
  },
  {
    id: 'community',
    tabLabel: 'Community Chat',
    badge: 'Real-Time Community & 48h Stories',
    workspaceUrl: 'edunexa.app / community-groups',
    title: 'Focused Batch Discussions & 48h Study Stories',
    description:
      'Keep students connected in isolated subject groups with 48-hour expiring stories, WhatsApp-style quoted replies, fullscreen media lightbox, and unread badges.',
    image: '/images/showcase/community.png',
    highlights: [
      '48-hour expiring stories & auto-cleaned study media',
      'WhatsApp-style quoted replies & fullscreen lightbox',
      'Custom group DPs & live unread message badges',
    ],
  },
  {
    id: 'operations-pwa',
    tabLabel: 'Mobile PWA',
    badge: 'Attendance, Fee Tracking & Mobile PWA',
    workspaceUrl: 'edunexa.app / operations-pwa',
    title: 'Daily Operations & Installable Mobile Experience',
    description:
      'Track monthly attendance calendars, issue clear paid fee receipts, and give every member one-tap access through an installable Mobile PWA.',
    image: '/images/showcase/operations-pwa.png',
    highlights: [
      'Monthly attendance tracker & student summaries',
      'Automated fee invoices & instant paid receipts',
      'Fast, offline-ready installable Mobile PWA',
    ],
  },
];

// Understated, reduced-motion-safe scroll reveal wrapper
function Reveal({ children, className = '', delayMs = 0 }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setVisible(true);
      return;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`transition-all duration-500 ease-out motion-reduce:transition-none motion-reduce:opacity-100 motion-reduce:translate-y-0 ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export default function LandingPage({ previewData = null }) {
  const { user } = useAuth();

  const [landingData, setLandingData] = useState(previewData || null);
  const [loading, setLoading] = useState(!previewData);

  // Hero carousel state
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartXRef = useRef(null);

  // Mobile menu state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Active Role tab state
  const [activeRoleKey, setActiveRoleKey] = useState('ADMIN');

  // Interactive Capability Category Filter
  const [activeCapabilityCategory, setActiveCapabilityCategory] = useState('All');

  // FAQ accordion state
  const [openFaqIndices, setOpenFaqIndices] = useState([0]);

  // Product Showcase & Action Preview state
  const [activeShowcaseIndex, setActiveShowcaseIndex] = useState(0);
  const [lightboxImage, setLightboxImage] = useState(null);
  const [failedHeroMedia, setFailedHeroMedia] = useState({});

  // Fetch live published landing data
  useEffect(() => {
    if (previewData) {
      setLandingData(previewData);
      setLoading(false);
      return;
    }

    let isMounted = true;
    async function loadLanding() {
      try {
        setLoading(true);
        const res = await apiRequest('/landing-cms/public');
        if (isMounted && res.success && res.data) {
          setLandingData(res.data);
        }
      } catch (err) {
        console.error('Failed to load live landing content:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadLanding();
    return () => {
      isMounted = false;
    };
  }, [previewData]);

  // Dynamic SEO metadata injection
  useEffect(() => {
    if (landingData?.seo?.title) {
      document.title = landingData.seo.title;
    }
    if (landingData?.seo?.description) {
      let metaDesc = document.querySelector('meta[name="description"]');
      if (!metaDesc) {
        metaDesc = document.createElement('meta');
        metaDesc.name = 'description';
        document.head.appendChild(metaDesc);
      }
      metaDesc.content = landingData.seo.description;
    }
  }, [landingData]);

  // Auto-rotate Hero Slides
  const slides = landingData?.heroSlides || [];
  useEffect(() => {
    if (slides.length <= 1 || isPaused) return;

    const timer = setInterval(() => {
      setCurrentSlideIndex((prev) => (prev + 1) % slides.length);
    }, 6000);

    return () => clearInterval(timer);
  }, [slides.length, isPaused]);

  // Close lightbox with ESC key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Section order & enabled map
  const sectionsConfig = useMemo(() => {
    const defaultOrder = [
      'hero',
      'value_strip',
      'features',
      'showcase',
      'roles',
      'how_it_works',
      'promotion',
      'pricing',
      'testimonials',
      'faq',
      'cta',
    ];
    if (!landingData?.sectionsConfig || !Array.isArray(landingData.sectionsConfig)) {
      return defaultOrder.map((id, idx) => ({ id, enabled: true, order: idx }));
    }
    return [...landingData.sectionsConfig].sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [landingData?.sectionsConfig]);

  const isSectionEnabled = (sectionId) => {
    const item = sectionsConfig.find((s) => s.id === sectionId);
    return item ? item.enabled !== false : true;
  };

  // Determine role dashboard link for authenticated users
  const getDashboardLink = () => {
    if (!user) return '/login';
    switch (user.role) {
      case 'SUPER_ADMIN':
        return '/super-admin';
      case 'ADMIN':
        return '/admin';
      case 'TEACHER':
        return '/teacher';
      case 'STUDENT':
        return '/student';
      case 'PARENT':
        return '/parent';
      default:
        return '/login';
    }
  };

  // Touch handlers for mobile swipe on hero
  const handleTouchStart = (e) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    if (touchStartXRef.current === null || slides.length <= 1) return;
    const diffX = touchStartXRef.current - e.changedTouches[0].clientX;
    if (Math.abs(diffX) > 50) {
      if (diffX > 0) {
        setCurrentSlideIndex((prev) => (prev + 1) % slides.length);
      } else {
        setCurrentSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
      }
    }
    touchStartXRef.current = null;
  };

  const toggleFaq = (idx) => {
    setOpenFaqIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  if (loading && !landingData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="flex flex-col items-center gap-4">
          <EduNexaLogo size="lg" />
          <div className="w-6 h-6 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
          <p className="text-sm font-medium text-slate-500">Loading EduNexa...</p>
        </div>
      </div>
    );
  }

  const activeHeroSlide = slides[currentSlideIndex] || slides[0] || null;
  const footerData = landingData?.footer || {};

  return (
    <div className="min-h-screen bg-white text-slate-900 selection:bg-amber-200 selection:text-slate-900 font-sans overflow-x-hidden">
      {/* 1. CLEAN STICKY NAVBAR */}
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex items-center justify-between h-16">
            {/* Brand Logo */}
            <Link to="/" className="flex items-center gap-2 shrink-0">
              <EduNexaLogo size="sm" showTagline={false} />
            </Link>

            {/* Desktop Navigation Links */}
            <div className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
              {isSectionEnabled('features') && (
                <a href="#features" className="hover:text-slate-900 transition-colors duration-150 ease-out">
                  Features
                </a>
              )}
              {isSectionEnabled('showcase') && (
                <a href="#showcase" className="hover:text-slate-900 transition-colors duration-150 ease-out">
                  Showcase
                </a>
              )}
              {isSectionEnabled('roles') && (
                <a href="#roles" className="hover:text-slate-900 transition-colors duration-150 ease-out">
                  Portals
                </a>
              )}
              {isSectionEnabled('how_it_works') && (
                <a href="#how-it-works" className="hover:text-slate-900 transition-colors duration-150 ease-out">
                  How It Works
                </a>
              )}
              {isSectionEnabled('pricing') && (
                <a href="#pricing" className="hover:text-slate-900 transition-colors duration-150 ease-out">
                  Pricing
                </a>
              )}
              {isSectionEnabled('faq') && (
                <a href="#faq" className="hover:text-slate-900 transition-colors duration-150 ease-out">
                  FAQ
                </a>
              )}
              <a
                href="#edunexa-connect"
                onMouseEnter={prefetchConnectApp}
                onFocus={prefetchConnectApp}
                onClick={(e) => {
                  const el = document.getElementById('edunexa-connect');
                  if (el) {
                    e.preventDefault();
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] hover:text-slate-700 transition-colors duration-150 ease-out"
              >
                <span>Connect App</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
              </a>
            </div>

            {/* Navbar Actions */}
            <div className="hidden sm:flex items-center gap-2.5">
              {user ? (
                <Link
                  to={getDashboardLink()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-all duration-150 ease-out active:scale-[0.98]"
                >
                  <LayoutDashboard className="w-4 h-4 text-[#FFD978]" />
                  <span>Go to Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="px-3.5 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-all duration-150 ease-out"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 border border-amber-300/80 transition-all duration-150 ease-out active:scale-[0.98] inline-flex items-center gap-1.5"
                  >
                    <span>Register Institute</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </>
              )}
            </div>

            {/* Mobile Hamburger Toggle */}
            <div className="flex sm:hidden items-center">
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors duration-150 ease-out"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </nav>
        </div>

        {/* Mobile Slide-Out Drawer */}
        {mobileMenuOpen && (
          <div className="sm:hidden border-t border-slate-200 bg-white px-4 py-4 shadow-md">
            <div className="flex flex-col gap-1 font-medium text-slate-700 text-sm">
              <a
                href="#edunexa-connect"
                onTouchStart={prefetchConnectApp}
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  const el = document.getElementById('edunexa-connect');
                  if (el) {
                    e.preventDefault();
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                className="px-3 py-2 rounded-lg hover:bg-slate-50 text-[#0F172A] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Connect App</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
              </a>
              {isSectionEnabled('features') && (
                <a
                  href="#features"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  Features
                </a>
              )}
              {isSectionEnabled('showcase') && (
                <a
                  href="#showcase"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  Showcase
                </a>
              )}
              {isSectionEnabled('roles') && (
                <a
                  href="#roles"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  Portals
                </a>
              )}
              {isSectionEnabled('how_it_works') && (
                <a
                  href="#how-it-works"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  How It Works
                </a>
              )}
              {isSectionEnabled('pricing') && (
                <a
                  href="#pricing"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  Pricing
                </a>
              )}
              {isSectionEnabled('faq') && (
                <a
                  href="#faq"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  FAQ
                </a>
              )}
            </div>

            <div className="pt-3 mt-3 border-t border-slate-100 flex flex-col gap-2">
              {user ? (
                <Link
                  to={getDashboardLink()}
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full py-2.5 rounded-lg text-center text-sm font-semibold bg-slate-900 text-white flex items-center justify-center gap-2 transition-all duration-150 ease-out active:scale-[0.98]"
                >
                  <LayoutDashboard className="w-4 h-4 text-[#FFD978]" />
                  <span>Go to Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-2.5 rounded-lg text-center text-sm font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 transition-colors"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full py-2.5 rounded-lg text-center text-sm font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 border border-amber-300/80 transition-all duration-150 ease-out active:scale-[0.98]"
                  >
                    Register Institute
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* SECTIONS CONTAINER WITH DYNAMIC ORDERING */}
      <main>
        {sectionsConfig.map((section) => {
          if (!section.enabled) return null;

          switch (section.id) {
            case 'hero':
              return (
                <section
                  key="hero"
                  id="hero"
                  className="relative bg-white pt-12 pb-16 md:py-24"
                  onMouseEnter={() => setIsPaused(true)}
                  onMouseLeave={() => setIsPaused(false)}
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {activeHeroSlide && (
                      <Reveal>
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                          {/* Slide Text Content */}
                          <div className="lg:col-span-7 space-y-6 text-center lg:text-left min-w-0">
                            {/* Badge */}
                            {activeHeroSlide.badge && (
                              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-amber-50 border border-amber-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                <span className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                                  {activeHeroSlide.badge}
                                </span>
                              </div>
                            )}

                            {/* Headline */}
                            <h1 className="text-3xl sm:text-5xl lg:text-[3.25rem] font-semibold tracking-tight text-slate-900 leading-[1.12]">
                              {activeHeroSlide.headline}{' '}
                              {activeHeroSlide.highlightText && (
                                <span className="text-amber-600">
                                  {activeHeroSlide.highlightText}
                                </span>
                              )}
                            </h1>

                            {/* Subtitle & Description */}
                            {activeHeroSlide.subtitle && (
                              <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                                {activeHeroSlide.subtitle}
                              </p>
                            )}

                            {/* CTA Actions */}
                            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-2">
                              {activeHeroSlide.cta1Text && (
                                <a
                                  href={activeHeroSlide.cta1Url || '/register'}
                                  className="px-5 py-3 rounded-lg text-sm font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 border border-amber-300/80 transition-all duration-150 ease-out active:scale-[0.98] inline-flex items-center gap-2"
                                >
                                  <span>{activeHeroSlide.cta1Text}</span>
                                  <ArrowRight className="w-4 h-4" />
                                </a>
                              )}
                              {activeHeroSlide.cta2Text && (
                                <a
                                  href={activeHeroSlide.cta2Url || '#features'}
                                  className="px-5 py-3 rounded-lg text-sm font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 transition-all duration-150 ease-out active:scale-[0.98]"
                                >
                                  {activeHeroSlide.cta2Text}
                                </a>
                              )}
                            </div>
                          </div>

                          {/* Slide Media Display / Peeking Agent Bhai + Electric SVG Lines + Floating Feature Badges */}
                          <div className="lg:col-span-5 min-w-0">
                            <div className="relative mx-auto max-w-md lg:max-w-none pt-20 sm:pt-24 md:pb-16 overflow-visible">
                              {/* Animated Electric SVG Connector Lines (100% Locked Coordinates, Desktop/Tablet Only) */}
                              <svg
                                viewBox="0 0 600 460"
                                preserveAspectRatio="none"
                                fill="none"
                                aria-hidden="true"
                                className="hidden md:block pointer-events-none absolute inset-0 w-full h-full z-0 overflow-visible"
                              >
                                <defs>
                                  <linearGradient id="bhaiElectricPurple" x1="0%" y1="0%" x2="100%" y2="0%">
                                    <stop offset="0%" stopColor="#8B5CF6" />
                                    <stop offset="65%" stopColor="#A78BFA" />
                                    <stop offset="100%" stopColor="#C4B5FD" />
                                  </linearGradient>
                                  <linearGradient id="bhaiElectricAmber" x1="0%" y1="0%" x2="100%" y2="0%">
                                    <stop offset="0%" stopColor="#F59E0B" />
                                    <stop offset="65%" stopColor="#FBBF24" />
                                    <stop offset="100%" stopColor="#FDE68A" />
                                  </linearGradient>
                                </defs>

                                {/* Soft Static Base Tracks */}
                                {/* Top-Left (Purple): Mascot Left -> Badge Right */}
                                <path d="M 262 64 C 215 26, 175 26, 138 30" stroke="url(#bhaiElectricPurple)" strokeWidth="2.2" strokeOpacity="0.24" strokeLinecap="round" />
                                {/* Top-Right (Amber): Mascot Right -> Badge Left */}
                                <path d="M 338 64 C 385 26, 425 26, 462 30" stroke="url(#bhaiElectricAmber)" strokeWidth="2.2" strokeOpacity="0.24" strokeLinecap="round" />
                                {/* Bottom-Left (Amber): Card Bottom-Left -> Badge Top */}
                                <path d="M 150 378 C 122 396, 112 412, 110 432" stroke="url(#bhaiElectricAmber)" strokeWidth="2.2" strokeOpacity="0.24" strokeLinecap="round" />
                                {/* Bottom-Right (Purple): Card Bottom-Right -> Badge Top */}
                                <path d="M 450 378 C 468 396, 474 412, 476 432" stroke="url(#bhaiElectricPurple)" strokeWidth="2.2" strokeOpacity="0.24" strokeLinecap="round" />

                                {/* Animated Electric Pulses Flowing Outward */}
                                <path d="M 262 64 C 215 26, 175 26, 138 30" stroke="url(#bhaiElectricPurple)" strokeWidth="2.6" strokeLinecap="round" className="hero-electric-pulse" />
                                <path d="M 338 64 C 385 26, 425 26, 462 30" stroke="url(#bhaiElectricAmber)" strokeWidth="2.6" strokeLinecap="round" className="hero-electric-pulse hero-electric-delay-1" />
                                <path d="M 150 378 C 122 396, 112 412, 110 432" stroke="url(#bhaiElectricAmber)" strokeWidth="2.6" strokeLinecap="round" className="hero-electric-pulse hero-electric-delay-2" />
                                <path d="M 450 378 C 468 396, 474 412, 476 432" stroke="url(#bhaiElectricPurple)" strokeWidth="2.6" strokeLinecap="round" className="hero-electric-pulse hero-electric-delay-3" />
                              </svg>

                              {/* Peeking Agent Bhai Mascot (Behind the Card) */}
                              <div className="pointer-events-none select-none absolute top-1 sm:top-2 left-1/2 -translate-x-1/2 z-0">
                                <div className="relative flex items-center justify-center">
                                  <span className="absolute w-28 h-28 rounded-full bg-gradient-to-tr from-[#8B5CF6]/25 via-[#A78BFA]/20 to-[#F59E0B]/25 blur-xl" />
                                  <AgentBhaiMascot state="idle" size="hero" />
                                </div>
                              </div>

                              {/* 4 Floating Feature Badges at Exact SVG Endpoints (Desktop / Tablet) */}
                              <div className="hidden md:flex items-center gap-1.5 absolute left-0 top-3 z-20 px-3.5 py-1.5 rounded-full bg-white shadow-md border border-slate-100 text-xs font-semibold text-[#0F172A] whitespace-nowrap hero-float-1">
                                <span className="w-2 h-2 rounded-full bg-[#8B5CF6] shadow-[0_0_8px_#8B5CF6]" />
                                <span>24/7 AI Auto-Pilot</span>
                              </div>

                              <div className="hidden md:flex items-center gap-1.5 absolute right-0 top-3 z-20 px-3.5 py-1.5 rounded-full bg-white shadow-md border border-slate-100 text-xs font-semibold text-[#0F172A] whitespace-nowrap hero-float-2">
                                <span className="w-2 h-2 rounded-full bg-[#F59E0B] shadow-[0_0_8px_#F59E0B]" />
                                <span>Pending Fees AI</span>
                              </div>

                              <div className="hidden md:flex items-center gap-1.5 absolute left-0 bottom-1.5 z-20 px-3.5 py-1.5 rounded-full bg-white shadow-md border border-slate-100 text-xs font-semibold text-[#0F172A] whitespace-nowrap hero-float-3">
                                <span className="w-2 h-2 rounded-full bg-[#F59E0B] shadow-[0_0_8px_#F59E0B]" />
                                <span>Free Marketing (Connect)</span>
                              </div>

                              <div className="hidden md:flex items-center gap-1.5 absolute right-6 bottom-1.5 z-20 px-3.5 py-1.5 rounded-full bg-white shadow-md border border-slate-100 text-xs font-semibold text-[#0F172A] whitespace-nowrap hero-float-4">
                                <span className="w-2 h-2 rounded-full bg-[#8B5CF6] shadow-[0_0_8px_#8B5CF6]" />
                                <span>Instant SMS &amp; Alerts</span>
                              </div>

                              {/* Hero Dark Navy Card + 3D Resting Paws on Top Edge */}
                              <div className="relative z-10">
                                {/* Two Stylized Mascot Paws Resting on the Top Card Border Edge */}
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute -top-2 left-[calc(50%-42px)] z-20 w-7 h-4 rounded-full bg-gradient-to-b from-[#DDD6FE] via-[#A78BFA] to-[#7C3AED] border border-[#6D28D9]/40 shadow-md flex items-center justify-center"
                                >
                                  <span className="w-3 h-1 rounded-full bg-white/45 -mt-0.5" />
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute -top-2 left-[calc(50%+14px)] z-20 w-7 h-4 rounded-full bg-gradient-to-b from-[#DDD6FE] via-[#A78BFA] to-[#7C3AED] border border-[#6D28D9]/40 shadow-md flex items-center justify-center"
                                >
                                  <span className="w-3 h-1 rounded-full bg-white/45 -mt-0.5" />
                                </span>

                                <div className="rounded-2xl overflow-hidden bg-[#0B1221] border border-slate-800 shadow-2xl relative">
                                  {activeHeroSlide.mediaUrl && !failedHeroMedia[activeHeroSlide.mediaUrl] ? (
                                    activeHeroSlide.mediaType === 'video' ? (
                                      <video
                                        src={resolveMediaUrl(activeHeroSlide.mediaUrl)}
                                        poster={resolveMediaUrl(activeHeroSlide.posterUrl) || undefined}
                                        autoPlay
                                        muted
                                        loop
                                        playsInline
                                        className="w-full aspect-4/3 object-cover"
                                      />
                                    ) : (
                                      <img
                                        src={resolveMediaUrl(activeHeroSlide.mediaUrl)}
                                        alt={activeHeroSlide.mediaAlt || activeHeroSlide.headline}
                                        className="w-full aspect-4/3 object-cover"
                                        loading="eager"
                                        onError={() =>
                                          setFailedHeroMedia((prev) => ({
                                            ...prev,
                                            [activeHeroSlide.mediaUrl]: true,
                                          }))
                                        }
                                      />
                                    )
                                  ) : (
                                    <div className="w-full p-5 sm:p-6 flex flex-col justify-between gap-4 bg-[#0B1221] text-white">
                                      {/* Top Bar */}
                                      <div className="flex items-center justify-between gap-2">
                                        <EduNexaLogo size="sm" />
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 bg-slate-800/90 px-2.5 py-1 rounded-full border border-slate-700/80 whitespace-nowrap">
                                          AI OPERATIONS AGENT
                                        </span>
                                      </div>

                                      {/* Agent Bhai Headline & Subtext */}
                                      <div className="space-y-1.5">
                                        <p className="text-[11px] font-extrabold text-[#F5B700] uppercase tracking-wider">
                                          AGENT BHAI • 24/7 AUTO-PILOT
                                        </p>
                                        <h3 className="text-lg sm:text-xl font-bold text-white leading-snug tracking-tight">
                                          Automate Your Institute &amp; Get More Students
                                        </h3>
                                        <p className="text-xs text-slate-300 leading-relaxed">
                                          Ask in English, Tamil, or Tanglish — Agent Bhai handles daily operations and replies to student leads automatically.
                                        </p>
                                      </div>

                                      {/* 4 Mini Aligned Feature Tiles (2x2 Grid) */}
                                      <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-800/90">
                                        <div className="p-2.5 rounded-xl bg-slate-800/75 border border-slate-700/60">
                                          <p className="text-xs font-bold text-white leading-tight">Pending Fees AI</p>
                                          <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">Paid, Review &amp; Unpaid</p>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-slate-800/75 border border-slate-700/60">
                                          <p className="text-xs font-bold text-white leading-tight">Connect Auto-Pilot</p>
                                          <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">24/7 Student Replies</p>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-slate-800/75 border border-slate-700/60">
                                          <p className="text-xs font-bold text-white leading-tight">Smart Handoff</p>
                                          <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">Needs Admin Reply Alerts</p>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-slate-800/75 border border-slate-700/60">
                                          <p className="text-xs font-bold text-white leading-tight">SMS &amp; Push Alerts</p>
                                          <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">1-Click Fee &amp; Demo SMS</p>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Compact 2x2 Feature Badges Grid on Mobile (< md) */}
                              <div className="grid grid-cols-2 gap-2 mt-3 md:hidden">
                                <div className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-white shadow-sm border border-slate-100 text-[11px] font-semibold text-[#0F172A]">
                                  <span className="w-2 h-2 rounded-full bg-[#8B5CF6] shrink-0" />
                                  <span className="truncate">24/7 AI Auto-Pilot</span>
                                </div>
                                <div className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-white shadow-sm border border-slate-100 text-[11px] font-semibold text-[#0F172A]">
                                  <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                                  <span className="truncate">Pending Fees AI</span>
                                </div>
                                <div className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-white shadow-sm border border-slate-100 text-[11px] font-semibold text-[#0F172A]">
                                  <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                                  <span className="truncate">Free Marketing (Connect)</span>
                                </div>
                                <div className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-white shadow-sm border border-slate-100 text-[11px] font-semibold text-[#0F172A]">
                                  <span className="w-2 h-2 rounded-full bg-[#8B5CF6] shrink-0" />
                                  <span className="truncate">Instant SMS &amp; Alerts</span>
                                </div>
                              </div>

                              <style>{`
                                @keyframes heroElectricFlow {
                                  from { stroke-dashoffset: 44; }
                                  to { stroke-dashoffset: 0; }
                                }
                                @keyframes heroBadgeFloat {
                                  0%, 100% { transform: translateY(0px); }
                                  50% { transform: translateY(-4px); }
                                }
                                .hero-electric-pulse {
                                  stroke-dasharray: 12 32;
                                  animation: heroElectricFlow 1.8s linear infinite;
                                }
                                .hero-electric-delay-1 { animation-delay: -0.45s; }
                                .hero-electric-delay-2 { animation-delay: -0.9s; }
                                .hero-electric-delay-3 { animation-delay: -1.35s; }
                                .hero-float-1 { animation: heroBadgeFloat 3.6s ease-in-out infinite; }
                                .hero-float-2 { animation: heroBadgeFloat 3.6s ease-in-out 0.7s infinite; }
                                .hero-float-3 { animation: heroBadgeFloat 3.6s ease-in-out 1.4s infinite; }
                                .hero-float-4 { animation: heroBadgeFloat 3.6s ease-in-out 2.1s infinite; }
                              `}</style>
                            </div>
                          </div>
                        </div>
                      </Reveal>
                    )}

                    {/* Carousel Navigation Dots & Controls (Only if multiple slides) */}
                    {slides.length > 1 && (
                      <div className="flex items-center justify-center gap-4 mt-10">
                        <button
                          onClick={() =>
                            setCurrentSlideIndex(
                              (prev) => (prev - 1 + slides.length) % slides.length
                            )
                          }
                          className="p-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-all duration-150 ease-out cursor-pointer"
                          aria-label="Previous Slide"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>

                        <div className="flex items-center gap-2">
                          {slides.map((s, idx) => (
                            <button
                              key={s.id || idx}
                              onClick={() => setCurrentSlideIndex(idx)}
                              className={`h-2 rounded-md transition-all duration-200 cursor-pointer ${
                                idx === currentSlideIndex
                                  ? 'w-7 bg-slate-900'
                                  : 'w-2 bg-slate-300 hover:bg-slate-400'
                              }`}
                              aria-label={`Go to slide ${idx + 1}`}
                            />
                          ))}
                        </div>

                        <button
                          onClick={() =>
                            setCurrentSlideIndex((prev) => (prev + 1) % slides.length)
                          }
                          className="p-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-all duration-150 ease-out cursor-pointer"
                          aria-label="Next Slide"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              );

            case 'value_strip':
              return (
                <section
                  key="value_strip"
                  className="py-10 bg-slate-50 border-y border-slate-200"
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <Reveal>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-white border border-slate-200 text-amber-700 shrink-0">
                            <Building className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-sm font-semibold text-slate-900">Multi-Tenant Isolation</h4>
                            <p className="text-xs text-slate-500 mt-0.5">Dedicated institutional boundaries</p>
                          </div>
                        </div>

                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 shrink-0">
                            <CheckSquare className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-sm font-semibold text-slate-900">Hybrid Examination Hub</h4>
                            <p className="text-xs text-slate-500 mt-0.5">Live MCQ & written grading</p>
                          </div>
                        </div>

                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 shrink-0">
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-sm font-semibold text-slate-900">Role-Based Access Control</h4>
                            <p className="text-xs text-slate-500 mt-0.5">Admin, Teacher, Student & Parent</p>
                          </div>
                        </div>

                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 shrink-0">
                            <Lock className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-sm font-semibold text-slate-900">Cloudflare R2 Storage</h4>
                            <p className="text-xs text-slate-500 mt-0.5">Private encrypted document vaults</p>
                          </div>
                        </div>
                      </div>
                    </Reveal>
                  </div>
                </section>
              );

            case 'features': {
              const featureList = landingData?.features || [];
              const filteredCapabilities =
                activeCapabilityCategory === 'All'
                  ? PLATFORM_CAPABILITIES
                  : PLATFORM_CAPABILITIES.filter(
                      (cap) => cap.category === activeCapabilityCategory
                    );

              return (
                <React.Fragment key="features">
                <section id="features" className="py-16 md:py-24 bg-white">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {featureList.length > 0 && (
                      <>
                        <Reveal>
                          <div className="text-center max-w-3xl mx-auto space-y-3 mb-14">
                            <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                              Platform Capabilities
                            </span>
                            <h2 className="text-3xl sm:text-4xl font-semibold text-[#0B1120] tracking-tight">
                              Everything Required to Run an Academic Powerhouse
                            </h2>
                            <p className="text-base text-slate-600 leading-relaxed">
                              Modular tools designed specifically to modernize classroom management,
                              faculty operations, and student engagement.
                            </p>
                          </div>
                        </Reveal>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
                          {featureList.map((feat, idx) => {
                            const IconComp = resolveIcon(feat.iconKey, Sparkles);
                            return (
                              <Reveal key={feat.id} delayMs={Math.min(idx * 40, 200)}>
                                <div className="h-full bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4 transition-all duration-150 ease-out hover:border-slate-300 hover:shadow-sm">
                                  <div className="space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="p-2.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200/80">
                                        <IconComp className="w-5 h-5" />
                                      </div>
                                      {feat.badge && (
                                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                                          {feat.badge}
                                        </span>
                                      )}
                                    </div>
                                    <h3 className="text-base font-semibold text-[#0B1120] tracking-tight">
                                      {feat.title}
                                    </h3>
                                    <p className="text-sm text-slate-600 leading-relaxed">
                                      {feat.description}
                                    </p>
                                  </div>
                                  {feat.category && (
                                    <div className="pt-3 border-t border-slate-100">
                                      <span className="text-xs font-medium text-slate-500">
                                        {feat.category}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </Reveal>
                            );
                          })}
                        </div>
                      </>
                    )}

                    {/* INTERACTIVE CATEGORY TABS — EXPLORE EVERY CAPABILITY */}
                    <Reveal>
                      <div
                        className={
                          featureList.length > 0
                            ? 'pt-14 border-t border-slate-200/80'
                            : ''
                        }
                      >
                        <div className="text-center max-w-2xl mx-auto space-y-2.5 mb-8">
                          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                            Complete Feature Suite
                          </span>
                          <h3 className="text-2xl sm:text-3xl font-semibold text-[#0B1120] tracking-tight">
                            Explore Every Capability
                          </h3>
                          <p className="text-sm sm:text-base text-slate-600">
                            Filter by workflow to inspect every academic, community, financial, and
                            security feature built into EduNexa.
                          </p>
                        </div>

                        {/* Category Pill Tabs */}
                        <div
                          role="tablist"
                          aria-label="Filter platform capabilities by category"
                          className="flex flex-wrap items-center justify-center gap-2 mb-8"
                        >
                          {CAPABILITY_CATEGORIES.map((category) => {
                            const isActive = activeCapabilityCategory === category;
                            return (
                              <button
                                key={category}
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => setActiveCapabilityCategory(category)}
                                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 ease-out cursor-pointer border ${
                                  isActive
                                    ? 'bg-[#0B1120] text-white border-[#0B1120] shadow-xs'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-[#0B1120] hover:border-slate-300'
                                }`}
                              >
                                {category}
                              </button>
                            );
                          })}
                        </div>

                        {/* Compact 3-Column Capability Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {filteredCapabilities.map((cap) => {
                            const CapIcon = cap.icon;
                            return (
                              <div
                                key={cap.id}
                                className="group bg-white border border-slate-200/90 rounded-xl p-4 flex items-start gap-3.5 transition-all duration-150 ease-out hover:border-slate-300 hover:shadow-xs"
                              >
                                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700 flex items-center justify-center shrink-0 transition-colors duration-150 group-hover:bg-[#F5B841]/20 group-hover:text-[#0B1120]">
                                  <CapIcon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <h4 className="text-sm font-semibold text-[#0B1120] tracking-tight leading-snug">
                                    {cap.title}
                                  </h4>
                                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                    {cap.description}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </Reveal>
                  </div>
                </section>
                <WhatsNewShowcase />
                </React.Fragment>
              );
            }

            case 'showcase': {
              const activePreview =
                FLAGSHIP_SHOWCASES[activeShowcaseIndex] || FLAGSHIP_SHOWCASES[0];

              return (
                <React.Fragment key="showcase">
                <section
                  id="showcase"
                  className="py-16 md:py-24 bg-slate-50 border-y border-slate-200"
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {/* FLAGSHIP ZIG-ZAG SHOWCASE */}
                    <Reveal>
                      <div className="text-center max-w-3xl mx-auto space-y-3 mb-14 md:mb-16">
                        <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                          Flagship Showcase
                        </span>
                        <h2 className="text-3xl sm:text-4xl font-semibold text-[#0B1120] tracking-tight">
                          Four Pillars Engineered for Academic Excellence
                        </h2>
                        <p className="text-base text-slate-600 leading-relaxed">
                          From isolated multi-tenant portals and live exams to real-time batch
                          communities and installable mobile access.
                        </p>
                      </div>
                    </Reveal>

                    <div className="space-y-14 md:space-y-20">
                      {FLAGSHIP_SHOWCASES.map((item, idx) => {
                        const isReversed = idx % 2 === 1;
                        return (
                          <Reveal key={item.id} delayMs={Math.min(idx * 50, 150)}>
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                              {/* Showcase Image Card — Top on mobile, Alternating Left/Right on desktop */}
                              <div
                                className={`lg:col-span-7 ${
                                  isReversed ? 'lg:order-2' : 'lg:order-1'
                                }`}
                              >
                                <div
                                  onClick={() => setLightboxImage(item.image)}
                                  className="rounded-2xl bg-[#0B1120] p-2 sm:p-2.5 border border-slate-800 shadow-lg hover:shadow-xl transition-all duration-200 cursor-pointer group"
                                >
                                  <div className="rounded-xl overflow-hidden bg-[#0B1120] aspect-16/9 relative border border-slate-800/80">
                                    <img
                                      src={item.image}
                                      alt={item.title}
                                      loading="lazy"
                                      className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.015]"
                                    />
                                    <div className="absolute inset-0 bg-[#0B1120]/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                                      <span className="px-3.5 py-2 rounded-lg bg-white/95 text-[#0B1120] font-semibold text-xs border border-slate-200 shadow-sm flex items-center gap-1.5">
                                        <Maximize2 className="w-3.5 h-3.5" />
                                        Click to Zoom
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Showcase Copy Column — Bottom on mobile, Alternating Right/Left on desktop */}
                              <div
                                className={`lg:col-span-5 space-y-5 ${
                                  isReversed ? 'lg:order-1' : 'lg:order-2'
                                }`}
                              >
                                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#F5B841]" />
                                  {item.badge}
                                </span>

                                <h3 className="text-2xl sm:text-3xl font-semibold text-[#0B1120] tracking-tight leading-snug">
                                  {item.title}
                                </h3>

                                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                                  {item.description}
                                </p>

                                <ul className="space-y-2.5 pt-1">
                                  {item.highlights.map((bullet) => (
                                    <li
                                      key={bullet}
                                      className="flex items-start gap-2.5 text-sm text-slate-700"
                                    >
                                      <CheckCircle2 className="w-4 h-4 text-[#F5B841] shrink-0 mt-0.5" />
                                      <span>{bullet}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          </Reveal>
                        );
                      })}
                    </div>

                    {/* TABBED SCREENSHOT PREVIEW — SEE EDUNEXA IN ACTION */}
                    <Reveal>
                      <div className="mt-20 pt-16 border-t border-slate-200">
                        <div className="text-center max-w-3xl mx-auto space-y-3 mb-8">
                          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                            Interface Preview
                          </span>
                          <h2 className="text-3xl sm:text-4xl font-semibold text-[#0B1120] tracking-tight">
                            See EduNexa in Action
                          </h2>
                          <p className="text-base text-slate-600 leading-relaxed">
                            Switch between live workspaces to preview how EduNexa unifies portals,
                            exams, community chat, and mobile PWA access.
                          </p>
                        </div>

                        {/* Interactive Preview Tabs */}
                        <div
                          role="tablist"
                          aria-label="Preview EduNexa workspaces"
                          className="flex flex-wrap items-center justify-center gap-2 mb-8"
                        >
                          {FLAGSHIP_SHOWCASES.map((sc, idx) => {
                            const isActive = idx === activeShowcaseIndex;
                            return (
                              <button
                                key={sc.id}
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => setActiveShowcaseIndex(idx)}
                                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-150 ease-out cursor-pointer inline-flex items-center gap-2 border ${
                                  isActive
                                    ? 'bg-[#0B1120] text-white border-[#0B1120] shadow-xs'
                                    : 'bg-white hover:bg-slate-100 text-slate-600 hover:text-[#0B1120] border-slate-200'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full transition-colors ${
                                    isActive ? 'bg-[#F5B841]' : 'bg-slate-300'
                                  }`}
                                />
                                {sc.tabLabel}
                              </button>
                            );
                          })}
                        </div>

                        {/* Single Sleek Dark Preview Frame */}
                        <div className="max-w-5xl mx-auto">
                          <div className="rounded-2xl bg-[#0B1120] border border-slate-800 shadow-xl p-3 sm:p-4 space-y-3">
                            {/* Dark Browser Top Bar */}
                            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-400">
                              <div className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                                <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                                <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
                              </div>
                              <span className="font-mono text-[11px] truncate max-w-xs text-slate-300">
                                {activePreview.workspaceUrl}
                              </span>
                              <button
                                onClick={() => setLightboxImage(activePreview.image)}
                                className="p-1.5 rounded-md hover:bg-slate-800 text-slate-300 hover:text-[#F5B841] transition-colors cursor-pointer"
                                title="Expand Preview"
                                aria-label="Expand Preview"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Smooth Crossfade Image Viewport */}
                            <div
                              onClick={() => setLightboxImage(activePreview.image)}
                              className="relative rounded-xl overflow-hidden bg-[#0B1120] aspect-16/9 cursor-pointer group border border-slate-800/80"
                            >
                              {FLAGSHIP_SHOWCASES.map((sc, idx) => (
                                <img
                                  key={sc.id}
                                  src={sc.image}
                                  alt={sc.title}
                                  loading={idx === 0 ? 'eager' : 'lazy'}
                                  className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ease-out ${
                                    idx === activeShowcaseIndex
                                      ? 'opacity-100 z-10'
                                      : 'opacity-0 z-0 pointer-events-none'
                                  }`}
                                />
                              ))}
                              <div className="absolute inset-0 z-20 bg-[#0B1120]/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                                <span className="px-3.5 py-2 rounded-lg bg-white/95 text-[#0B1120] font-semibold text-xs border border-slate-200 shadow-sm flex items-center gap-1.5">
                                  <Maximize2 className="w-3.5 h-3.5" />
                                  Click to Zoom
                                </span>
                              </div>
                            </div>

                            {/* Dark Caption Footer */}
                            <div className="px-1.5 pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <h3 className="font-semibold text-white text-sm">
                                  {activePreview.title}
                                </h3>
                                <p className="text-xs text-slate-400 mt-0.5">
                                  {activePreview.description}
                                </p>
                              </div>
                              <span className="text-xs font-semibold text-[#F5B841] bg-[#F5B841]/10 px-2.5 py-1 rounded-md border border-[#F5B841]/25 self-start sm:self-auto shrink-0">
                                {activePreview.tabLabel}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </Reveal>
                  </div>
                </section>
                <ConnectAppShowcase />
                </React.Fragment>
              );
            }

            case 'roles': {
              const roles = landingData?.roles || [];
              if (roles.length === 0) return null;

              const activeRole =
                roles.find((r) => r.roleKey === activeRoleKey) || roles[0] || null;

              return (
                <section key="roles" id="roles" className="py-16 md:py-24 bg-white">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <Reveal>
                      <div className="text-center max-w-3xl mx-auto space-y-3 mb-10">
                        <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                          Tailored Portals
                        </span>
                        <h2 className="text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">
                          Built for Everyone in the Educational Community
                        </h2>
                        <p className="text-base text-slate-600 leading-relaxed">
                          Specialized role experiences ensuring teachers teach, students excel,
                          parents stay informed, and leaders stay in control.
                        </p>
                      </div>

                      {/* Role Selector Tabs */}
                      <div className="flex flex-wrap justify-center gap-2.5 mb-8">
                        {roles.map((r) => (
                          <button
                            key={r.id}
                            onClick={() => setActiveRoleKey(r.roleKey)}
                            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-150 ease-out flex items-center gap-2 cursor-pointer ${
                              r.roleKey === activeRole?.roleKey
                                ? 'bg-[#FFD978] text-slate-900 border border-amber-300/80'
                                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
                            }`}
                          >
                            <Shield className="w-4 h-4 text-amber-700" />
                            <span>{r.title}</span>
                          </button>
                        ))}
                      </div>

                      {/* Active Role Detailed Card */}
                      {activeRole && (
                        <div className="max-w-4xl mx-auto">
                          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                              <div>
                                <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                                  Portal Role: {activeRole.roleKey}
                                </span>
                                <h3 className="text-2xl font-semibold text-slate-900 tracking-tight mt-1">
                                  {activeRole.title}
                                </h3>
                              </div>
                              <Link
                                to="/register"
                                className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-all duration-150 ease-out active:scale-[0.98] inline-flex items-center gap-1.5 self-start sm:self-auto"
                              >
                                <span>Experience Portal</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            </div>

                            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                              {activeRole.description}
                            </p>

                            <div className="space-y-3 pt-1">
                              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                Core Capabilities & Benefits
                              </h4>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {(activeRole.benefits || []).map((b, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700"
                                  >
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                    <span>{b}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </Reveal>
                  </div>
                </section>
              );
            }

            case 'how_it_works': {
              const steps = landingData?.steps || [];
              if (steps.length === 0) return null;

              return (
                <section
                  key="how_it_works"
                  id="how-it-works"
                  className="py-16 md:py-24 bg-slate-50 border-y border-slate-200"
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <Reveal>
                      <div className="text-center max-w-3xl mx-auto space-y-3 mb-14">
                        <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                          Rapid Onboarding
                        </span>
                        <h2 className="text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">
                          Up and Running in 4 Straightforward Steps
                        </h2>
                        <p className="text-base text-slate-600 leading-relaxed">
                          No complex hardware installations or weeks of downtime. Begin managing
                          students today.
                        </p>
                      </div>
                    </Reveal>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                      {steps.map((st, idx) => {
                        const IconComp = resolveIcon(st.iconKey, Rocket);
                        return (
                          <Reveal key={st.id} delayMs={idx * 60}>
                            <div className="h-full p-6 rounded-xl bg-white border border-slate-200 space-y-4 flex flex-col justify-between transition-all duration-150 ease-out hover:border-slate-300">
                              <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="w-9 h-9 rounded-lg bg-amber-50 text-amber-900 font-semibold text-sm flex items-center justify-center border border-amber-200">
                                    {st.stepNumber || idx + 1}
                                  </span>
                                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-600">
                                    <IconComp className="w-4 h-4" />
                                  </div>
                                </div>
                                <h3 className="text-base font-semibold text-slate-900 tracking-tight">
                                  {st.title}
                                </h3>
                                <p className="text-sm text-slate-600 leading-relaxed">
                                  {st.description}
                                </p>
                              </div>
                            </div>
                          </Reveal>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            }

            case 'promotion': {
              const promotions = landingData?.promotions || [];
              if (promotions.length === 0) return null;
              const promo = promotions[0];

              return (
                <section key="promotion" className="py-12 bg-white">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <Reveal>
                      <div className="p-7 sm:p-9 rounded-xl bg-amber-50 border border-amber-200 flex flex-col md:flex-row items-center justify-between gap-6">
                        <div className="space-y-2 max-w-2xl text-center md:text-left">
                          {promo.badge && (
                            <span className="inline-block px-2.5 py-0.5 rounded-md bg-slate-900 text-[#FFD978] text-xs font-semibold uppercase tracking-wider">
                              {promo.badge}
                            </span>
                          )}
                          <h3 className="text-2xl font-semibold tracking-tight text-slate-900">
                            {promo.title}
                          </h3>
                          {promo.subtitle && (
                            <p className="text-sm sm:text-base font-medium text-slate-700">
                              {promo.subtitle}
                            </p>
                          )}
                          {promo.description && (
                            <p className="text-sm text-slate-600">{promo.description}</p>
                          )}
                        </div>
                        <div className="shrink-0">
                          <a
                            href={promo.ctaUrl || '/register'}
                            className="px-5 py-3 rounded-lg bg-slate-900 text-white font-semibold text-sm hover:bg-slate-800 transition-all duration-150 ease-out active:scale-[0.98] inline-flex items-center gap-2"
                          >
                            <span>{promo.ctaText || 'Claim Offer'}</span>
                            <ArrowRight className="w-4 h-4 text-[#FFD978]" />
                          </a>
                        </div>
                      </div>
                    </Reveal>
                  </div>
                </section>
              );
            }

            case 'pricing': {
              const plans = landingData?.pricing || [];
              if (plans.length === 0) return null;

              return (
                <section key="pricing" id="pricing" className="py-16 md:py-24 bg-white">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <Reveal>
                      <div className="text-center max-w-3xl mx-auto space-y-3 mb-14">
                        <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                          Transparent Investment
                        </span>
                        <h2 className="text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">
                          Predictable Plans Tailored to Your Scale
                        </h2>
                        <p className="text-base text-slate-600 leading-relaxed">
                          Choose the right tier for your tuition institute or school. All plans
                          feature zero data deletion upon renewal.
                        </p>
                      </div>
                    </Reveal>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
                      {plans.map((p, idx) => {
                        const isPopular = Boolean(p.isPopular);
                        return (
                          <Reveal key={p.id} delayMs={idx * 60}>
                            <div
                              className={`h-full rounded-xl p-6 sm:p-7 flex flex-col justify-between transition-all duration-150 ease-out relative bg-white ${
                                isPopular
                                  ? 'border-2 border-slate-900 shadow-sm'
                                  : 'border border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              {isPopular && (
                                <div className="absolute -top-3 left-6">
                                  <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-[#FFD978] text-[11px] font-semibold uppercase tracking-wider">
                                    Most Popular
                                  </span>
                                </div>
                              )}

                              <div className="space-y-5">
                                <div>
                                  <h3 className="text-lg font-semibold text-slate-900 tracking-tight">
                                    {p.name}
                                  </h3>
                                  {p.description && (
                                    <p className="text-xs text-slate-500 mt-1 min-h-[32px]">
                                      {p.description}
                                    </p>
                                  )}
                                </div>

                                <div className="pb-4 border-b border-slate-100">
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-xs font-semibold text-slate-500">
                                      {p.currency}
                                    </span>
                                    <span className="text-3xl font-semibold text-slate-900 tracking-tight">
                                      {p.price === 0 ? 'Free' : p.price.toLocaleString()}
                                    </span>
                                    {p.price > 0 && (
                                      <span className="text-xs text-slate-500 font-medium">
                                        /{p.duration}{' '}
                                        {p.durationType
                                          ? p.durationType.toLowerCase()
                                          : 'month'}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Configurable Limits Summary */}
                                <div className="space-y-2 text-xs text-slate-700">
                                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                    <span className="text-slate-500">Students Allowed</span>
                                    <span className="font-semibold text-slate-900">
                                      {p.limits?.students
                                        ? `${p.limits.students.toLocaleString()} Students`
                                        : 'Unlimited'}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                    <span className="text-slate-500">Teacher Accounts</span>
                                    <span className="font-semibold text-slate-900">
                                      {p.limits?.teachers
                                        ? `${p.limits.teachers} Teachers`
                                        : 'Unlimited'}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                                    <span className="text-slate-500">Cloud Storage</span>
                                    <span className="font-semibold text-slate-900">
                                      {p.limits?.storageGb
                                        ? `${p.limits.storageGb} GB R2 Vault`
                                        : 'Standard'}
                                    </span>
                                  </div>
                                </div>

                                {/* Features Checklist */}
                                <div className="space-y-2 pt-1">
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    Included Features
                                  </p>
                                  {(p.features || []).slice(0, 7).map((feat) => (
                                    <div
                                      key={feat.id}
                                      className="flex items-start gap-2 text-xs text-slate-700"
                                    >
                                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                      <span>{feat.name}</span>
                                    </div>
                                  ))}
                                  {(p.features || []).length > 7 && (
                                    <p className="text-xs font-medium text-amber-700 pt-1">
                                      + {(p.features || []).length - 7} more specialized features
                                    </p>
                                  )}
                                </div>
                              </div>

                              {/* Plan Registration CTA */}
                              <div className="pt-6">
                                <Link
                                  to={`/register?plan=${p.id}`}
                                  className={`w-full py-2.5 rounded-lg text-sm font-semibold text-center block transition-all duration-150 ease-out active:scale-[0.98] ${
                                    isPopular
                                      ? 'bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 border border-amber-300/80'
                                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                                  }`}
                                >
                                  Select {p.name}
                                </Link>
                              </div>
                            </div>
                          </Reveal>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            }

            case 'testimonials': {
              const testimonials = (landingData?.testimonials || []).filter(
                (t) => t && t.isActive !== false && t.name?.trim() && t.quote?.trim()
              );
              if (testimonials.length === 0) return null;

              return (
                <section
                  key="testimonials"
                  id="testimonials"
                  className="py-16 md:py-24 bg-slate-50 border-y border-slate-200"
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <Reveal>
                      <div className="text-center max-w-3xl mx-auto space-y-3 mb-14">
                        <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                          Verified Stories
                        </span>
                        <h2 className="text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">
                          Trusted by Dedicated Educators
                        </h2>
                      </div>
                    </Reveal>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {testimonials.map((t, idx) => (
                        <Reveal key={t.id} delayMs={idx * 60}>
                          <div className="h-full bg-white border border-slate-200 rounded-xl p-6 space-y-4 flex flex-col justify-between">
                            <div className="space-y-3">
                              <div className="flex items-center gap-1 text-amber-500">
                                {[...Array(t.rating || 5)].map((_, i) => (
                                  <Star key={i} className="w-4 h-4 fill-current" />
                                ))}
                              </div>
                              <p className="text-sm text-slate-700 leading-relaxed">
                                "{t.quote}"
                              </p>
                            </div>

                            <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
                              {t.photoUrl ? (
                                <img
                                  src={resolveMediaUrl(t.photoUrl)}
                                  alt={t.name}
                                  className="w-9 h-9 rounded-lg object-cover border border-slate-200 bg-slate-100"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-semibold flex items-center justify-center text-sm">
                                  {t.name.charAt(0)}
                                </div>
                              )}
                              <div>
                                <h4 className="text-sm font-semibold text-slate-900">{t.name}</h4>
                                <p className="text-xs text-slate-500">
                                  {t.role}, {t.institute}
                                </p>
                              </div>
                            </div>
                          </div>
                        </Reveal>
                      ))}
                    </div>
                  </div>
                </section>
              );
            }

            case 'faq': {
              const faqs = landingData?.faqs || [];
              if (faqs.length === 0) return null;

              return (
                <section key="faq" id="faq" className="py-16 md:py-24 bg-white">
                  <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
                    <Reveal>
                      <div className="text-center space-y-3 mb-12">
                        <span className="inline-block text-xs font-semibold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                          Answers & Guidance
                        </span>
                        <h2 className="text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">
                          Frequently Asked Questions
                        </h2>
                        <p className="text-base text-slate-600">
                          Have queries? Here are the most common details regarding EduNexa.
                        </p>
                      </div>

                      <div className="space-y-3">
                        {faqs.map((faq, idx) => {
                          const isOpen = openFaqIndices.includes(idx);
                          return (
                            <div
                              key={faq.id}
                              className="rounded-xl bg-white border border-slate-200 overflow-hidden transition-colors"
                            >
                              <button
                                onClick={() => toggleFaq(idx)}
                                className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors duration-150 ease-out cursor-pointer"
                              >
                                <span className="font-semibold text-slate-900 text-sm sm:text-base">
                                  {faq.question}
                                </span>
                                <ChevronDown
                                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                                    isOpen ? 'rotate-180 text-slate-900' : ''
                                  }`}
                                />
                              </button>
                              {isOpen && (
                                <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3 bg-slate-50/50">
                                  {faq.answer}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </Reveal>
                  </div>
                </section>
              );
            }

            case 'cta': {
              const cta = landingData?.cta;
              if (!cta || !cta.headline) return null;

              return (
                <section key="cta" className="py-16 bg-slate-50 border-t border-slate-200">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <Reveal>
                      <div className="p-8 sm:p-12 rounded-xl bg-slate-900 text-white border border-slate-800 text-center space-y-5">
                        <div className="max-w-3xl mx-auto space-y-4">
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-slate-800 border border-slate-700 text-xs font-semibold text-[#FFD978] uppercase tracking-wider">
                            <Rocket className="w-3.5 h-3.5" />
                            <span>Get Started Today</span>
                          </div>

                          <h2 className="text-3xl sm:text-4xl font-semibold text-white tracking-tight leading-tight">
                            {cta.headline}
                          </h2>

                          {cta.description && (
                            <p className="text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
                              {cta.description}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                            <a
                              href={cta.primaryUrl || '/register'}
                              className="px-6 py-3 rounded-lg text-sm font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 border border-amber-300/80 transition-all duration-150 ease-out active:scale-[0.98] inline-flex items-center gap-2"
                            >
                              <span>{cta.primaryText || 'Register Institute'}</span>
                              <ArrowRight className="w-4 h-4" />
                            </a>

                            {cta.secondaryText && (
                              <a
                                href={cta.secondaryUrl || '#pricing'}
                                className="px-6 py-3 rounded-lg text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-all duration-150 ease-out active:scale-[0.98]"
                              >
                                {cta.secondaryText}
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    </Reveal>
                  </div>
                </section>
              );
            }

            default:
              return null;
          }
        })}
      </main>

      {/* FOOTER */}
      <footer className="bg-slate-950 text-slate-400 text-sm border-t border-slate-800 pt-14 pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-10 border-b border-slate-800">
            {/* Brand Summary */}
            <div className="lg:col-span-2 space-y-4">
              <EduNexaLogo size="md" />
              <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                {footerData.description ||
                  'EduNexa is a cloud-native Education Management System engineered for tuition institutes, schools, and private academic networks.'}
              </p>
            </div>

            {/* Navigation Links */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Platform
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <a href="#features" className="hover:text-[#FFD978] transition-colors">
                    Core Features
                  </a>
                </li>
                <li>
                  <a href="#showcase" className="hover:text-[#FFD978] transition-colors">
                    Live Showcase
                  </a>
                </li>
                <li>
                  <a href="#roles" className="hover:text-[#FFD978] transition-colors">
                    Role Portals
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-[#FFD978] transition-colors">
                    Subscription Pricing
                  </a>
                </li>
                <li>
                  <Link to="/about" className="hover:text-[#FFD978] transition-colors">
                    About EduNexa
                  </Link>
                </li>
              </ul>
            </div>

            {/* Real Contact Information */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Direct Contact
              </h4>
              <ul className="space-y-2.5 text-xs">
                <li className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#FFD978] shrink-0" />
                  <a
                    href={REAL_PHONE_HREF}
                    className="hover:text-[#FFD978] transition-colors"
                  >
                    {REAL_PHONE_DISPLAY}
                  </a>
                </li>
                <li className="flex items-center gap-2">
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <a
                    href={REAL_WHATSAPP_HREF}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-emerald-400 transition-colors"
                  >
                    WhatsApp ({REAL_PHONE_DISPLAY})
                  </a>
                </li>
                <li className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-[#FFD978] shrink-0" />
                  <a
                    href={REAL_EMAIL_HREF}
                    className="hover:text-[#FFD978] transition-colors break-all"
                  >
                    {REAL_EMAIL}
                  </a>
                </li>
              </ul>
            </div>

            {/* Portal Access */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Access Portals
              </h4>
              <div className="flex flex-col gap-2 text-xs">
                {user ? (
                  <Link
                    to={getDashboardLink()}
                    className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-white font-semibold transition-all duration-150 ease-out flex items-center justify-between"
                  >
                    <span>Go to Dashboard</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#FFD978]" />
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-white font-semibold transition-all duration-150 ease-out flex items-center justify-between"
                    >
                      <span>Member Login</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#FFD978]" />
                    </Link>
                    <Link
                      to="/register"
                      className="p-2.5 rounded-lg bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 font-semibold transition-all duration-150 ease-out flex items-center justify-between"
                    >
                      <span>Register Institute</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-900" />
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Copyright & Legal */}
          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <p>
              {footerData.copyrightText ||
                `© ${new Date().getFullYear()} EduNexa Technologies. All rights reserved.`}
            </p>
            <div className="flex items-center gap-4">
              {footerData.termsUrl && (
                <Link to={footerData.termsUrl} className="hover:text-slate-300 transition-colors">
                  Terms of Service
                </Link>
              )}
              {footerData.privacyUrl && (
                <Link to={footerData.privacyUrl} className="hover:text-slate-300 transition-colors">
                  Privacy Policy
                </Link>
              )}
            </div>
          </div>
        </div>
      </footer>

      {/* FLOATING EDUNEXA CONNECT SHORTCUT (BOTTOM-RIGHT, ZERO OVERLAP) */}
      <Link
        to="/connect"
        onMouseEnter={prefetchConnectApp}
        onTouchStart={prefetchConnectApp}
        aria-label="Open & Install EduNexa Connect App"
        title="Open & Install EduNexa Connect"
        className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2.5 pl-3.5 pr-1.5 py-1.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_10px_28px_rgba(15,23,42,0.16)] hover:shadow-[0_12px_32px_rgba(15,23,42,0.22)] hover:-translate-y-0.5 transition-all group"
      >
        <div className="flex flex-col items-end leading-tight">
          <span className="text-[11px] font-extrabold text-[#0F172A] whitespace-nowrap">
            Connect App
          </span>
          <span className="text-[10px] font-bold text-[#8A6500] whitespace-nowrap">
            Install it
          </span>
        </div>
        <img
          src="/icons/connect-icon-192.png"
          alt="EduNexa Connect"
          className="w-11 h-11 rounded-xl shadow-sm object-cover border border-black/10 shrink-0 group-hover:scale-105 transition-transform"
        />
      </Link>

      {/* LIGHTBOX MODAL */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4 sm:p-8"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-6xl w-full max-h-[90vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setLightboxImage(null)}
              className="absolute -top-12 right-0 p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-colors cursor-pointer"
              aria-label="Close Lightbox"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImage}
              alt="EduNexa Interface Preview"
              className="w-full h-auto max-h-[85vh] object-contain rounded-xl shadow-md border border-slate-800"
            />
          </div>
        </div>
      )}
    </div>
  );
}
