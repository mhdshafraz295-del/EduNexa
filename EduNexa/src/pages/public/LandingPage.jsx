import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/api';
import EduNexaLogo from '../../components/common/EduNexaLogo';
import GlassCard from '../../components/common/GlassCard';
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
  MapPin,
  MessageCircle,
  ExternalLink,
  ChevronDown,
  Lock,
  Play,
  Maximize2,
  Check,
  Zap,
  Award,
  Globe,
  Star,
  LayoutDashboard,
} from 'lucide-react';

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

export default function LandingPage({ previewData = null }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [landingData, setLandingData] = useState(previewData || null);
  const [loading, setLoading] = useState(!previewData);
  const [error, setError] = useState(null);

  // Hero carousel state
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartXRef = useRef(null);

  // Mobile menu state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Active Role tab state
  const [activeRoleKey, setActiveRoleKey] = useState('ADMIN');

  // FAQ accordion state
  const [openFaqIndices, setOpenFaqIndices] = useState([0]);

  // Product Showcase lightbox
  const [activeShowcaseIndex, setActiveShowcaseIndex] = useState(0);
  const [lightboxImage, setLightboxImage] = useState(null);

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
        if (isMounted) setError(err.message);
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
        // Swipe left -> next slide
        setCurrentSlideIndex((prev) => (prev + 1) % slides.length);
      } else {
        // Swipe right -> prev slide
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
      <div className="min-h-screen flex items-center justify-center bg-[#f8f9fb]">
        <div className="flex flex-col items-center gap-4">
          <EduNexaLogo size="lg" />
          <div className="w-8 h-8 border-3 border-amber-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-slate-500">Loading EduNexa...</p>
        </div>
      </div>
    );
  }

  const activeHeroSlide = slides[currentSlideIndex] || slides[0] || null;

  return (
    <div className="min-h-screen bg-[#f8f9fb] text-slate-900 selection:bg-amber-200 selection:text-slate-900 font-sans overflow-x-hidden">
      {/* 1. STICKY GLASS NAVBAR */}
      <header className="sticky top-0 z-50 transition-all duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 pb-2">
          <nav className="flex items-center justify-between px-5 py-3 rounded-2xl bg-white/80 backdrop-blur-md border border-slate-200/80 shadow-xs">
            {/* Brand Logo */}
            <Link to="/" className="flex items-center gap-2 group">
              <EduNexaLogo size="sm" showTagline={false} />
            </Link>

            {/* Desktop Navigation Links */}
            <div className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-700">
              {isSectionEnabled('features') && (
                <a href="#features" className="hover:text-amber-700 transition-colors">
                  Features
                </a>
              )}
              {isSectionEnabled('showcase') && (
                <a href="#showcase" className="hover:text-amber-700 transition-colors">
                  Showcase
                </a>
              )}
              {isSectionEnabled('roles') && (
                <a href="#roles" className="hover:text-amber-700 transition-colors">
                  Portals
                </a>
              )}
              {isSectionEnabled('how_it_works') && (
                <a href="#how-it-works" className="hover:text-amber-700 transition-colors">
                  How It Works
                </a>
              )}
              {isSectionEnabled('pricing') && (
                <a href="#pricing" className="hover:text-amber-700 transition-colors">
                  Pricing
                </a>
              )}
              {isSectionEnabled('faq') && (
                <a href="#faq" className="hover:text-amber-700 transition-colors">
                  FAQ
                </a>
              )}
            </div>

            {/* Navbar Actions */}
            <div className="hidden sm:flex items-center gap-3">
              {user ? (
                <Link
                  to={getDashboardLink()}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-slate-900 text-white hover:bg-slate-800 transition-all shadow-xs"
                >
                  <LayoutDashboard className="w-4 h-4 text-[#FFD978]" />
                  <span>Go to Dashboard</span>
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="px-4 py-2 rounded-xl text-sm font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-all"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    className="px-4 py-2 rounded-xl text-sm font-bold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 transition-all shadow-xs border border-amber-300/80 flex items-center gap-1.5"
                  >
                    <span>Start Free</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </>
              )}
            </div>

            {/* Mobile Hamburger Toggle */}
            <div className="flex sm:hidden items-center gap-2">
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </nav>
        </div>

        {/* Mobile Slide-Out Drawer */}
        {mobileMenuOpen && (
          <div className="sm:hidden px-4 pb-4">
            <div className="p-5 rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-xl space-y-4">
              <div className="flex flex-col gap-3 font-semibold text-slate-700 text-base">
                {isSectionEnabled('features') && (
                  <a
                    href="#features"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-1 hover:text-amber-700 transition-colors"
                  >
                    Features
                  </a>
                )}
                {isSectionEnabled('showcase') && (
                  <a
                    href="#showcase"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-1 hover:text-amber-700 transition-colors"
                  >
                    Showcase
                  </a>
                )}
                {isSectionEnabled('roles') && (
                  <a
                    href="#roles"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-1 hover:text-amber-700 transition-colors"
                  >
                    Portals
                  </a>
                )}
                {isSectionEnabled('how_it_works') && (
                  <a
                    href="#how-it-works"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-1 hover:text-amber-700 transition-colors"
                  >
                    How It Works
                  </a>
                )}
                {isSectionEnabled('pricing') && (
                  <a
                    href="#pricing"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-1 hover:text-amber-700 transition-colors"
                  >
                    Pricing
                  </a>
                )}
                {isSectionEnabled('faq') && (
                  <a
                    href="#faq"
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-1 hover:text-amber-700 transition-colors"
                  >
                    FAQ
                  </a>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
                {user ? (
                  <Link
                    to={getDashboardLink()}
                    className="w-full py-2.5 rounded-xl text-center text-sm font-bold bg-slate-900 text-white flex items-center justify-center gap-2"
                  >
                    <LayoutDashboard className="w-4 h-4 text-[#FFD978]" />
                    <span>Open Dashboard</span>
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      className="w-full py-2.5 rounded-xl text-center text-sm font-bold bg-slate-100 text-slate-800"
                    >
                      Login
                    </Link>
                    <Link
                      to="/register"
                      className="w-full py-2.5 rounded-xl text-center text-sm font-bold bg-[#FFD978] text-slate-900 shadow-xs"
                    >
                      Start Free Trial
                    </Link>
                  </>
                )}
              </div>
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
                  className="relative pt-6 pb-16 md:py-20 overflow-hidden"
                  onMouseEnter={() => setIsPaused(true)}
                  onMouseLeave={() => setIsPaused(false)}
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                >
                  {/* Subtle Background Glows */}
                  <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-gradient-to-tr from-amber-200/30 via-purple-200/20 to-transparent blur-3xl pointer-events-none -z-10" />

                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {activeHeroSlide && (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                        {/* Slide Text Content */}
                        <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
                          {/* Badge */}
                          {activeHeroSlide.badge && (
                            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-amber-300/80 shadow-2xs">
                              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                              <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                                {activeHeroSlide.badge}
                              </span>
                            </div>
                          )}

                          {/* Headline */}
                          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.15]">
                            {activeHeroSlide.headline}{' '}
                            {activeHeroSlide.highlightText && (
                              <span className="bg-gradient-to-r from-amber-600 via-amber-500 to-amber-700 bg-clip-text text-transparent underline decoration-amber-300/60 decoration-wavy decoration-2">
                                {activeHeroSlide.highlightText}
                              </span>
                            )}
                          </h1>

                          {/* Subtitle & Description */}
                          {activeHeroSlide.subtitle && (
                            <p className="text-lg sm:text-xl font-medium text-slate-600 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                              {activeHeroSlide.subtitle}
                            </p>
                          )}

                          {/* CTA Actions */}
                          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-2">
                            {activeHeroSlide.cta1Text && (
                              <a
                                href={activeHeroSlide.cta1Url || '/register'}
                                className="px-6 py-3.5 rounded-2xl text-base font-bold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-950 shadow-md hover:shadow-lg transition-all flex items-center gap-2 border border-amber-300"
                              >
                                <span>{activeHeroSlide.cta1Text}</span>
                                <ArrowRight className="w-5 h-5" />
                              </a>
                            )}
                            {activeHeroSlide.cta2Text && (
                              <a
                                href={activeHeroSlide.cta2Url || '#features'}
                                className="px-6 py-3.5 rounded-2xl text-base font-bold bg-white/90 hover:bg-white text-slate-800 border border-slate-200/90 shadow-2xs hover:shadow-xs transition-all"
                              >
                                {activeHeroSlide.cta2Text}
                              </a>
                            )}
                          </div>
                        </div>

                        {/* Slide Media Display / Interactive Mockup Frame */}
                        <div className="lg:col-span-5">
                          <div className="relative mx-auto max-w-md lg:max-w-none">
                            {/* Glass Surface Backdrop */}
                            <div className="p-3 sm:p-4 rounded-3xl bg-white/70 backdrop-blur-xl border border-white shadow-xl relative group">
                              <div className="rounded-2xl overflow-hidden bg-slate-900 aspect-4/3 flex items-center justify-center relative">
                                {activeHeroSlide.mediaUrl ? (
                                  activeHeroSlide.mediaType === 'video' ? (
                                    <video
                                      src={activeHeroSlide.mediaUrl}
                                      poster={activeHeroSlide.posterUrl || undefined}
                                      autoPlay
                                      muted
                                      loop
                                      playsInline
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <img
                                      src={activeHeroSlide.mediaUrl}
                                      alt={activeHeroSlide.mediaAlt || activeHeroSlide.headline}
                                      className="w-full h-full object-cover"
                                      loading="eager"
                                      onError={(e) => {
                                        e.target.style.display = 'none';
                                      }}
                                    />
                                  )
                                ) : (
                                  /* Clean fallback gradient graphic when no image is uploaded */
                                  <div className="w-full h-full p-8 flex flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 text-white">
                                    <div className="flex items-center justify-between">
                                      <EduNexaLogo size="sm" />
                                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#FFD978] bg-white/10 px-2.5 py-1 rounded-full border border-white/10">
                                        Multi-Institute SaaS
                                      </span>
                                    </div>
                                    <div className="space-y-2">
                                      <p className="text-xs font-semibold text-amber-300 uppercase tracking-wider">
                                        Cloud Platform Active
                                      </p>
                                      <h3 className="text-xl font-bold text-white leading-snug">
                                        {activeHeroSlide.headline}
                                      </h3>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 text-center pt-4 border-t border-white/10 text-xs">
                                      <div className="p-2 rounded-lg bg-white/5">
                                        <p className="font-bold text-white">Live Exams</p>
                                        <p className="text-[10px] text-slate-400">MCQ & Written</p>
                                      </div>
                                      <div className="p-2 rounded-lg bg-white/5">
                                        <p className="font-bold text-white">Portals</p>
                                        <p className="text-[10px] text-slate-400">4 Roles</p>
                                      </div>
                                      <div className="p-2 rounded-lg bg-white/5">
                                        <p className="font-bold text-white">Finance</p>
                                        <p className="text-[10px] text-slate-400">Invoices & Fees</p>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Carousel Navigation Dots & Controls (Only if multiple slides) */}
                    {slides.length > 1 && (
                      <div className="flex items-center justify-center gap-4 mt-8">
                        <button
                          onClick={() =>
                            setCurrentSlideIndex(
                              (prev) => (prev - 1 + slides.length) % slides.length
                            )
                          }
                          className="p-2 rounded-full bg-white/80 hover:bg-white text-slate-700 border border-slate-200/80 shadow-2xs hover:shadow-xs transition-all"
                          aria-label="Previous Slide"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>

                        <div className="flex items-center gap-2">
                          {slides.map((s, idx) => (
                            <button
                              key={s.id || idx}
                              onClick={() => setCurrentSlideIndex(idx)}
                              className={`h-2.5 rounded-full transition-all duration-300 ${
                                idx === currentSlideIndex
                                  ? 'w-8 bg-amber-500'
                                  : 'w-2.5 bg-slate-300 hover:bg-slate-400'
                              }`}
                              aria-label={`Go to slide ${idx + 1}`}
                            />
                          ))}
                        </div>

                        <button
                          onClick={() =>
                            setCurrentSlideIndex((prev) => (prev + 1) % slides.length)
                          }
                          className="p-2 rounded-full bg-white/80 hover:bg-white text-slate-700 border border-slate-200/80 shadow-2xs hover:shadow-xs transition-all"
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
                  className="py-8 bg-white/60 border-y border-slate-200/70 backdrop-blur-xs"
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
                      <div className="space-y-1">
                        <div className="inline-flex p-2 rounded-xl bg-amber-100 text-amber-800 mb-1">
                          <Building className="w-5 h-5" />
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">Multi-Tenant Isolation</h4>
                        <p className="text-xs text-slate-500">Dedicated institutional boundaries</p>
                      </div>

                      <div className="space-y-1">
                        <div className="inline-flex p-2 rounded-xl bg-purple-100 text-purple-800 mb-1">
                          <CheckSquare className="w-5 h-5" />
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">Hybrid Examination Hub</h4>
                        <p className="text-xs text-slate-500">Live MCQ & written grading</p>
                      </div>

                      <div className="space-y-1">
                        <div className="inline-flex p-2 rounded-xl bg-blue-100 text-blue-800 mb-1">
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">Role-Based Access Control</h4>
                        <p className="text-xs text-slate-500">Admin, Teacher, Student & Parent</p>
                      </div>

                      <div className="space-y-1">
                        <div className="inline-flex p-2 rounded-xl bg-emerald-100 text-emerald-800 mb-1">
                          <Lock className="w-5 h-5" />
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">Cloudflare R2 Storage</h4>
                        <p className="text-xs text-slate-500">Private encrypted document vaults</p>
                      </div>
                    </div>
                  </div>
                </section>
              );

            case 'features': {
              const featureList = landingData?.features || [];
              if (featureList.length === 0) return null;

              return (
                <section key="features" id="features" className="py-16 md:py-24">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-3xl mx-auto space-y-4 mb-12">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-3 py-1 rounded-full border border-amber-200">
                        Platform Capabilities
                      </span>
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                        Everything Required to Run an Academic Powerhouse
                      </h2>
                      <p className="text-base sm:text-lg text-slate-600">
                        Modular tools designed specifically to modernize classroom management,
                        faculty operations, and student engagement.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {featureList.map((feat) => {
                        const IconComp = resolveIcon(feat.iconKey, Sparkles);
                        return (
                          <GlassCard
                            key={feat.id}
                            hoverEffect
                            padding="p-6"
                            className="space-y-4 flex flex-col justify-between"
                          >
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <div className="p-3 rounded-2xl bg-gradient-to-tr from-amber-100 to-amber-50 text-amber-800 border border-amber-200/80 shadow-2xs">
                                  <IconComp className="w-6 h-6" />
                                </div>
                                {feat.badge && (
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                                    {feat.badge}
                                  </span>
                                )}
                              </div>
                              <h3 className="text-lg font-bold text-slate-900">{feat.title}</h3>
                              <p className="text-sm text-slate-600 leading-relaxed">
                                {feat.description}
                              </p>
                            </div>
                            {feat.category && (
                              <div className="pt-2 border-t border-slate-100">
                                <span className="text-xs font-semibold text-slate-400">
                                  {feat.category}
                                </span>
                              </div>
                            )}
                          </GlassCard>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            }

            case 'showcase': {
              const showcases = landingData?.showcases || [];
              if (showcases.length === 0) return null;

              const activeShowcase = showcases[activeShowcaseIndex] || showcases[0];

              return (
                <section
                  key="showcase"
                  id="showcase"
                  className="py-16 md:py-24 bg-gradient-to-b from-transparent via-amber-50/40 to-transparent"
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-3xl mx-auto space-y-4 mb-12">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-3 py-1 rounded-full border border-amber-200">
                        Interface Experience
                      </span>
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                        Designed for Clarity, Speed, and Focus
                      </h2>
                      <p className="text-base sm:text-lg text-slate-600">
                        Explore actual EduNexa management screens tailored for intuitive daily usage.
                      </p>
                    </div>

                    {/* Showcase Navigation Tabs */}
                    <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
                      {showcases.map((sc, idx) => (
                        <button
                          key={sc.id}
                          onClick={() => setActiveShowcaseIndex(idx)}
                          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                            idx === activeShowcaseIndex
                              ? 'bg-slate-900 text-white shadow-xs'
                              : 'bg-white/80 hover:bg-white text-slate-600 border border-slate-200/80'
                          }`}
                        >
                          {sc.title}
                        </button>
                      ))}
                    </div>

                    {/* Active Screenshot Display with Lightbox Trigger */}
                    {activeShowcase && (
                      <div className="max-w-5xl mx-auto">
                        <div className="p-3 sm:p-5 rounded-3xl bg-white/80 backdrop-blur-xl border border-white shadow-2xl space-y-4">
                          {/* Browser Mockup Top Bar */}
                          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 border border-slate-200/80 text-xs text-slate-500">
                            <div className="flex items-center gap-1.5">
                              <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                            </div>
                            <span className="font-mono text-[11px] truncate max-w-xs text-slate-600">
                              https://edunexa.lk/app
                            </span>
                            <button
                              onClick={() => setLightboxImage(activeShowcase.imageUrl)}
                              className="p-1 rounded-md hover:bg-slate-200 text-slate-600 transition-colors"
                              title="Expand Screenshot"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Screenshot Container */}
                          <div
                            onClick={() => setLightboxImage(activeShowcase.imageUrl)}
                            className="rounded-2xl overflow-hidden bg-slate-950 aspect-16/10 cursor-pointer group relative"
                          >
                            <img
                              src={activeShowcase.imageUrl}
                              alt={activeShowcase.title}
                              className="w-full h-full object-cover group-hover:scale-[1.01] transition-transform duration-300"
                              loading="lazy"
                            />
                            <div className="absolute inset-0 bg-slate-900/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <span className="px-4 py-2 rounded-xl bg-white/95 text-slate-900 font-bold text-xs shadow-lg flex items-center gap-1.5">
                                <Maximize2 className="w-4 h-4" />
                                Click to Zoom
                              </span>
                            </div>
                          </div>

                          {/* Showcase Caption */}
                          <div className="px-2 pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <h3 className="font-bold text-slate-900 text-base">
                                {activeShowcase.title}
                              </h3>
                              {activeShowcase.description && (
                                <p className="text-xs text-slate-500">
                                  {activeShowcase.description}
                                </p>
                              )}
                            </div>
                            {activeShowcase.category && (
                              <span className="text-xs font-semibold text-amber-700 bg-amber-100 px-2.5 py-1 rounded-lg border border-amber-200 self-start sm:self-auto">
                                {activeShowcase.category}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              );
            }

            case 'roles': {
              const roles = landingData?.roles || [];
              if (roles.length === 0) return null;

              const activeRole =
                roles.find((r) => r.roleKey === activeRoleKey) || roles[0] || null;

              return (
                <section key="roles" id="roles" className="py-16 md:py-24">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-3xl mx-auto space-y-4 mb-12">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-3 py-1 rounded-full border border-amber-200">
                        Tailored Portals
                      </span>
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                        Built for Everyone in the Educational Community
                      </h2>
                      <p className="text-base sm:text-lg text-slate-600">
                        Specialized role experiences ensuring teachers teach, students excel,
                        parents stay informed, and leaders stay in control.
                      </p>
                    </div>

                    {/* Role Selector Tabs */}
                    <div className="flex flex-wrap justify-center gap-3 mb-8">
                      {roles.map((r) => (
                        <button
                          key={r.id}
                          onClick={() => setActiveRoleKey(r.roleKey)}
                          className={`px-5 py-2.5 rounded-2xl text-sm font-bold transition-all flex items-center gap-2 ${
                            r.roleKey === activeRole?.roleKey
                              ? 'bg-[#FFD978] text-slate-950 shadow-xs border border-amber-300'
                              : 'bg-white/80 hover:bg-white text-slate-700 border border-slate-200'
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
                        <GlassCard padding="p-8 sm:p-10" className="space-y-6">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                            <div>
                              <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
                                Portal Role: {activeRole.roleKey}
                              </span>
                              <h3 className="text-2xl font-extrabold text-slate-900 mt-1">
                                {activeRole.title}
                              </h3>
                            </div>
                            <Link
                              to="/register"
                              className="px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-slate-900 text-white hover:bg-slate-800 transition-colors flex items-center gap-1.5 self-start sm:self-auto"
                            >
                              <span>Experience Portal</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>

                          <p className="text-base text-slate-600 leading-relaxed">
                            {activeRole.description}
                          </p>

                          <div className="space-y-3 pt-2">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                              Core Capabilities & Benefits
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {(activeRole.benefits || []).map((b, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-800"
                                >
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                  <span>{b}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </GlassCard>
                      </div>
                    )}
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
                  className="py-16 md:py-24 bg-white/60 border-y border-slate-200/80"
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-3xl mx-auto space-y-4 mb-16">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-3 py-1 rounded-full border border-amber-200">
                        Rapid Onboarding
                      </span>
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                        Up and Running in 4 Straightforward Steps
                      </h2>
                      <p className="text-base sm:text-lg text-slate-600">
                        No complex hardware installations or weeks of downtime. Begin managing
                        students today.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 relative">
                      {steps.map((st, idx) => {
                        const IconComp = resolveIcon(st.iconKey, Rocket);
                        return (
                          <div
                            key={st.id}
                            className="p-6 rounded-3xl bg-white/90 border border-slate-200 shadow-soft space-y-4 relative flex flex-col justify-between"
                          >
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-900 font-extrabold text-lg flex items-center justify-center border border-amber-200">
                                  {st.stepNumber || idx + 1}
                                </span>
                                <div className="p-2 rounded-xl bg-slate-50 text-slate-600">
                                  <IconComp className="w-5 h-5" />
                                </div>
                              </div>
                              <h3 className="text-lg font-bold text-slate-900">{st.title}</h3>
                              <p className="text-sm text-slate-600 leading-relaxed">
                                {st.description}
                              </p>
                            </div>
                          </div>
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
                <section key="promotion" className="py-10">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="p-8 sm:p-10 rounded-3xl bg-gradient-to-r from-amber-500 via-amber-400 to-[#FFD978] text-slate-950 shadow-xl border border-amber-300 relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
                      <div className="space-y-2 max-w-2xl text-center md:text-left">
                        {promo.badge && (
                          <span className="inline-block px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-extrabold uppercase tracking-wider">
                            {promo.badge}
                          </span>
                        )}
                        <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
                          {promo.title}
                        </h3>
                        {promo.subtitle && (
                          <p className="text-base font-semibold text-slate-900/90">
                            {promo.subtitle}
                          </p>
                        )}
                        {promo.description && (
                          <p className="text-sm text-slate-900/80">{promo.description}</p>
                        )}
                      </div>
                      <div className="shrink-0">
                        <a
                          href={promo.ctaUrl || '/register'}
                          className="px-6 py-3 rounded-2xl bg-slate-950 text-white font-bold text-sm hover:bg-slate-900 transition-all shadow-md flex items-center gap-2"
                        >
                          <span>{promo.ctaText || 'Claim Offer'}</span>
                          <ArrowRight className="w-4 h-4 text-amber-400" />
                        </a>
                      </div>
                    </div>
                  </div>
                </section>
              );
            }

            case 'pricing': {
              const plans = landingData?.pricing || [];
              if (plans.length === 0) return null;

              return (
                <section key="pricing" id="pricing" className="py-16 md:py-24">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-3xl mx-auto space-y-4 mb-16">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-3 py-1 rounded-full border border-amber-200">
                        Transparent Investment
                      </span>
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                        Predictable Plans Tailored to Your Scale
                      </h2>
                      <p className="text-base sm:text-lg text-slate-600">
                        Choose the right tier for your tuition institute or school. All plans
                        feature zero data deletion upon renewal.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 items-stretch">
                      {plans.map((p) => {
                        const isPopular = Boolean(p.isPopular);
                        return (
                          <div
                            key={p.id}
                            className={`rounded-3xl p-8 flex flex-col justify-between transition-all duration-300 relative ${
                              isPopular
                                ? 'bg-white border-2 border-amber-400 shadow-xl scale-[1.02]'
                                : 'bg-white/80 border border-slate-200/90 shadow-soft hover:shadow-md'
                            }`}
                          >
                            {/* Popular Highlight Badge */}
                            {isPopular && (
                              <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                                <span className="px-3.5 py-1 rounded-full bg-slate-900 text-[#FFD978] text-[11px] font-extrabold uppercase tracking-widest shadow-xs">
                                  Most Popular
                                </span>
                              </div>
                            )}

                            <div className="space-y-6">
                              <div>
                                <h3 className="text-xl font-extrabold text-slate-900">{p.name}</h3>
                                {p.description && (
                                  <p className="text-xs text-slate-500 mt-1 min-h-[32px]">
                                    {p.description}
                                  </p>
                                )}
                              </div>

                              <div className="pb-4 border-b border-slate-100">
                                <div className="flex items-baseline gap-1">
                                  <span className="text-xs font-bold text-slate-500">
                                    {p.currency}
                                  </span>
                                  <span className="text-4xl font-black text-slate-900">
                                    {p.price === 0 ? 'Free' : p.price.toLocaleString()}
                                  </span>
                                  {p.price > 0 && (
                                    <span className="text-xs text-slate-500 font-semibold">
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
                                <div className="flex items-center justify-between py-1 border-b border-slate-50">
                                  <span className="text-slate-500">Students Allowed:</span>
                                  <span className="font-bold text-slate-900">
                                    {p.limits?.students ? `${p.limits.students.toLocaleString()} Students` : 'Unlimited'}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between py-1 border-b border-slate-50">
                                  <span className="text-slate-500">Teacher Accounts:</span>
                                  <span className="font-bold text-slate-900">
                                    {p.limits?.teachers ? `${p.limits.teachers} Teachers` : 'Unlimited'}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between py-1 border-b border-slate-50">
                                  <span className="text-slate-500">Cloud Storage:</span>
                                  <span className="font-bold text-slate-900">
                                    {p.limits?.storageGb ? `${p.limits.storageGb} GB R2 Vault` : 'Standard'}
                                  </span>
                                </div>
                              </div>

                              {/* Features Checklist */}
                              <div className="space-y-2.5 pt-2">
                                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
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
                                  <p className="text-[11px] font-semibold text-amber-700 pt-1">
                                    + {(p.features || []).length - 7} more specialized features
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Plan Registration CTA */}
                            <div className="pt-6">
                              <Link
                                to={`/register?plan=${p.id}`}
                                className={`w-full py-3 rounded-2xl text-sm font-bold text-center block transition-all ${
                                  isPopular
                                    ? 'bg-[#FFD978] hover:bg-[#F5CC64] text-slate-950 shadow-xs border border-amber-300'
                                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                                }`}
                              >
                                Select {p.name}
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            }

            case 'testimonials': {
              const testimonials = landingData?.testimonials || [];
              // Condition 4: Gracefully omit if no verified testimonials exist
              if (testimonials.length === 0) return null;

              return (
                <section
                  key="testimonials"
                  id="testimonials"
                  className="py-16 md:py-24 bg-white/60 border-y border-slate-200/80"
                >
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center max-w-3xl mx-auto space-y-4 mb-16">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-3 py-1 rounded-full border border-amber-200">
                        Verified Stories
                      </span>
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                        Trusted by Dedicated Educators
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {testimonials.map((t) => (
                        <GlassCard
                          key={t.id}
                          padding="p-6"
                          className="space-y-4 flex flex-col justify-between"
                        >
                          <div className="space-y-3">
                            <div className="flex items-center gap-1 text-amber-500">
                              {[...Array(t.rating || 5)].map((_, i) => (
                                <Star key={i} className="w-4 h-4 fill-current" />
                              ))}
                            </div>
                            <p className="text-sm text-slate-700 italic leading-relaxed">
                              "{t.quote}"
                            </p>
                          </div>

                          <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
                            {t.photoUrl ? (
                              <img
                                src={t.photoUrl}
                                alt={t.name}
                                className="w-10 h-10 rounded-full object-cover border border-slate-200"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-900 font-bold flex items-center justify-center text-sm">
                                {t.name.charAt(0)}
                              </div>
                            )}
                            <div>
                              <h4 className="text-sm font-bold text-slate-900">{t.name}</h4>
                              <p className="text-xs text-slate-500">
                                {t.role}, {t.institute}
                              </p>
                            </div>
                          </div>
                        </GlassCard>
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
                <section key="faq" id="faq" className="py-16 md:py-24">
                  <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="text-center space-y-4 mb-12">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-3 py-1 rounded-full border border-amber-200">
                        Answers & Guidance
                      </span>
                      <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                        Frequently Asked Questions
                      </h2>
                      <p className="text-base text-slate-600">
                        Have queries? Here are the most common details regarding EduNexa.
                      </p>
                    </div>

                    <div className="space-y-4">
                      {faqs.map((faq, idx) => {
                        const isOpen = openFaqIndices.includes(idx);
                        return (
                          <div
                            key={faq.id}
                            className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden shadow-2xs transition-all"
                          >
                            <button
                              onClick={() => toggleFaq(idx)}
                              className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                            >
                              <span className="font-bold text-slate-900 text-base">
                                {faq.question}
                              </span>
                              <ChevronDown
                                className={`w-5 h-5 text-slate-400 shrink-0 transition-transform duration-200 ${
                                  isOpen ? 'rotate-180 text-amber-600' : ''
                                }`}
                              />
                            </button>
                            {isOpen && (
                              <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3 bg-slate-50/50">
                                {faq.answer}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            }

            case 'cta': {
              const cta = landingData?.cta;
              if (!cta || !cta.headline) return null;

              return (
                <section key="cta" className="py-16">
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="p-8 sm:p-14 rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white border border-slate-800 shadow-2xl relative overflow-hidden text-center space-y-6">
                      {/* Background Glow */}
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-amber-500/10 blur-3xl pointer-events-none" />

                      <div className="relative z-10 max-w-3xl mx-auto space-y-4">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/10 text-xs font-bold text-[#FFD978] uppercase tracking-wider">
                          <Rocket className="w-3.5 h-3.5" />
                          <span>Get Started Today</span>
                        </div>

                        <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
                          {cta.headline}
                        </h2>

                        {cta.description && (
                          <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
                            {cta.description}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
                          <a
                            href={cta.primaryUrl || '/register'}
                            className="px-8 py-3.5 rounded-2xl text-base font-bold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-950 shadow-md transition-all flex items-center gap-2 border border-amber-300"
                          >
                            <span>{cta.primaryText || 'Register Institute'}</span>
                            <ArrowRight className="w-5 h-5" />
                          </a>

                          {cta.secondaryText && (
                            <a
                              href={cta.secondaryUrl || '#pricing'}
                              className="px-8 py-3.5 rounded-2xl text-base font-bold bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-all"
                            >
                              {cta.secondaryText}
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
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
      {landingData?.footer && (
        <footer className="bg-slate-950 text-slate-400 text-sm border-t border-slate-800/80 pt-16 pb-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-slate-800">
              {/* Brand Summary */}
              <div className="lg:col-span-2 space-y-4">
                <EduNexaLogo size="md" />
                <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                  {landingData.footer.description ||
                    'EduNexa is a cloud-native Education Management System engineered for tuition institutes, schools, and private academic networks.'}
                </p>
                {landingData.footer.address && (
                  <div className="flex items-start gap-2 text-xs text-slate-400">
                    <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>{landingData.footer.address}</span>
                  </div>
                )}
              </div>

              {/* Navigation Links */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Platform
                </h4>
                <ul className="space-y-2 text-xs">
                  <li>
                    <a href="#features" className="hover:text-amber-400 transition-colors">
                      Core Features
                    </a>
                  </li>
                  <li>
                    <a href="#showcase" className="hover:text-amber-400 transition-colors">
                      Live Showcase
                    </a>
                  </li>
                  <li>
                    <a href="#roles" className="hover:text-amber-400 transition-colors">
                      Role Portals
                    </a>
                  </li>
                  <li>
                    <a href="#pricing" className="hover:text-amber-400 transition-colors">
                      Subscription Pricing
                    </a>
                  </li>
                  <li>
                    <Link to="/about" className="hover:text-amber-400 transition-colors">
                      About EduNexa
                    </Link>
                  </li>
                </ul>
              </div>

              {/* Contact Information */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Direct Contact
                </h4>
                <ul className="space-y-2 text-xs">
                  {landingData.footer.phone && (
                    <li className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-amber-400" />
                      <a
                        href={`tel:${landingData.footer.phone}`}
                        className="hover:text-amber-400 transition-colors"
                      >
                        {landingData.footer.phone}
                      </a>
                    </li>
                  )}
                  {landingData.footer.whatsapp && (
                    <li className="flex items-center gap-2">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <a
                        href={`https://wa.me/${landingData.footer.whatsapp.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-emerald-400 transition-colors"
                      >
                        WhatsApp Desk
                      </a>
                    </li>
                  )}
                  {landingData.footer.email && (
                    <li className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-amber-400" />
                      <a
                        href={`mailto:${landingData.footer.email}`}
                        className="hover:text-amber-400 transition-colors"
                      >
                        {landingData.footer.email}
                      </a>
                    </li>
                  )}
                </ul>
              </div>

              {/* Portal Access */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Access Portals
                </h4>
                <div className="flex flex-col gap-2 text-xs">
                  <Link
                    to="/login"
                    className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-white font-bold transition-all flex items-center justify-between"
                  >
                    <span>Member Login</span>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
                  </Link>
                  <Link
                    to="/register"
                    className="p-2.5 rounded-xl bg-amber-400/10 border border-amber-400/30 hover:border-amber-400/50 text-[#FFD978] font-bold transition-all flex items-center justify-between"
                  >
                    <span>Register Institute</span>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Bottom Copyright & Legal */}
            <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
              <p>
                {landingData.footer.copyrightText ||
                  `© ${new Date().getFullYear()} EduNexa Technologies. All rights reserved.`}
              </p>
              <div className="flex items-center gap-4">
                {landingData.footer.termsUrl && (
                  <Link to={landingData.footer.termsUrl} className="hover:text-slate-400">
                    Terms of Service
                  </Link>
                )}
                {landingData.footer.privacyUrl && (
                  <Link to={landingData.footer.privacyUrl} className="hover:text-slate-400">
                    Privacy Policy
                  </Link>
                )}
              </div>
            </div>
          </div>
        </footer>
      )}

      {/* LIGHTBOX MODAL */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-6xl w-full max-h-[90vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setLightboxImage(null)}
              className="absolute -top-12 right-0 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              aria-label="Close Lightbox"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={lightboxImage}
              alt="EduNexa Interface Preview"
              className="w-full h-auto max-h-[85vh] object-contain rounded-2xl shadow-2xl border border-white/10"
            />
          </div>
        </div>
      )}
    </div>
  );
}

