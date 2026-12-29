import prisma from '../config/prisma.js';
import path from 'path';
import fs from 'fs';
import {
  PUBLIC_LANDING_MEDIA_DIR,
  validateLandingMediaMagicBytes,
} from '../middleware/upload.middleware.js';
import { isR2Configured, uploadToR2, deleteFromR2, getObjectFromR2 } from './storage/r2Storage.service.js';

export function getDefaultSectionsConfig() {
  return [
    { id: 'hero', name: 'Hero Carousel', enabled: true, order: 0 },
    { id: 'value_strip', name: 'Platform Value Highlights', enabled: true, order: 1 },
    { id: 'features', name: 'Key Capabilities & Features', enabled: true, order: 2 },
    { id: 'showcase', name: 'Product Showcase & Mockups', enabled: true, order: 3 },
    { id: 'roles', name: 'Role-Based Portals', enabled: true, order: 4 },
    { id: 'how_it_works', name: 'How It Works', enabled: true, order: 5 },
    { id: 'promotion', name: 'Promotions & Special Offers', enabled: true, order: 6 },
    { id: 'pricing', name: 'Subscription Plans & Pricing', enabled: true, order: 7 },
    { id: 'testimonials', name: 'Verified Testimonials', enabled: true, order: 8 },
    { id: 'faq', name: 'Frequently Asked Questions', enabled: true, order: 9 },
    { id: 'cta', name: 'Call-to-Action Banner', enabled: true, order: 10 },
  ];
}

/**
 * Validates a safe URL format (rejects javascript:, data:, etc.)
 */
export function validateSafeLandingUrl(url, fieldName = 'URL') {
  if (!url || typeof url !== 'string' || url.trim() === '') return true;
  const trimmed = url.trim();
  const lower = trimmed.toLowerCase();

  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('file:') ||
    lower.startsWith('vbscript:')
  ) {
    const error = new Error(`Unsafe URL scheme in ${fieldName}. Only secure URLs (https://, http://, or relative paths) are allowed.`);
    error.status = 400;
    throw error;
  }

  if (trimmed.startsWith('/') || trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('#')) {
    return true;
  }

  const error = new Error(`Invalid URL format for ${fieldName}. Must start with /, https://, http://, or #.`);
  error.status = 400;
  throw error;
}

/**
 * Seed initial content for Landing Page if none exists.
 */
export async function seedInitialLandingContent(userId = null) {
  const defaultSections = getDefaultSectionsConfig();

  const published = await prisma.landingPageContent.create({
    data: {
      status: 'PUBLISHED',
      version: 1,
      brandTagline: 'Next-Gen Multi-Institute Education Operating System',
      sectionsConfig: defaultSections,
      seoTitle: 'EduNexa | Next-Gen Multi-Institute Education Platform',
      seoDescription: 'Empower your educational institute with modern administration, live exams, automated grading, timetables, fee collection, and intelligent student portals.',
      seoKeywords: 'education management system, school LMS, tuition institute software, student portal, live MCQ exams, fee collection Sri Lanka',
      canonicalUrl: 'https://edunexa.lk',
      ogTitle: 'EduNexa - Unified Multi-Institute SaaS',
      ogDescription: 'Streamline school, campus, and tuition institute administration with automated attendance, exam grading, and parent engagement.',
      ogImage: '/logo.png',
      ctaHeadline: 'Ready to Transform Your Educational Institute?',
      ctaDescription: 'Join forward-thinking institutes and tuition centers scaling their academic excellence with EduNexa.',
      ctaPrimaryText: 'Get Started Free',
      ctaPrimaryUrl: '/register',
      ctaSecondaryText: 'Explore Demo Plans',
      ctaSecondaryUrl: '#pricing',
      footerDescription: 'EduNexa is a cloud-native, multi-tenant Education Management SaaS built for modern schools, academies, and private education networks.',
      footerEmail: 'mhdshafraz295@gmail.com',
      footerPhone: '+94 78 325 4552',
      footerWhatsapp: '+94 78 325 4552',
      footerAddress: '',
      socialFacebook: 'https://facebook.com',
      socialInstagram: 'https://instagram.com',
      socialLinkedin: 'https://linkedin.com',
      socialYoutube: 'https://youtube.com',
      socialTwitter: 'https://twitter.com',
      termsUrl: '/terms',
      privacyUrl: '/privacy',
      copyrightText: `© ${new Date().getFullYear()} EduNexa Technologies. All rights reserved.`,
      publishedAt: new Date(),
      createdById: userId,
      publishedById: userId,
      heroSlides: {
        create: [
          {
            headline: 'All-in-One Education Management Platform',
            highlightText: 'Built for Modern Institutes',
            subtitle: 'Empower administrators, teachers, students, and parents with intelligent academic operations, online exams, and instant fee tracking.',
            description: 'Scalable multi-tenant architecture designed for tuition networks, schools, and higher education centers.',
            badge: 'Enterprise-Grade SaaS',
            cta1Text: 'Start Free Trial',
            cta1Url: '/register',
            cta2Text: 'Explore Features',
            cta2Url: '#features',
            mediaType: 'image',
            mediaUrl: '',
            displayOrder: 0,
            isActive: true,
          },
          {
            headline: 'Live MCQ & Written Examination Hub',
            highlightText: 'Automated Real-Time Grading',
            subtitle: 'Conduct proctored online examinations, automated score calculations, and customizable digital report cards with complete analytics.',
            description: 'Instant marksheets and performance tracking tailored for teachers and students.',
            badge: 'Examinations Engine',
            cta1Text: 'View Exam Modules',
            cta1Url: '#features',
            cta2Text: 'Register Institute',
            cta2Url: '/register',
            mediaType: 'image',
            mediaUrl: '',
            displayOrder: 1,
            isActive: true,
          },
          {
            headline: 'Smart Parent & Student Portals',
            highlightText: 'Connected Learning Experience',
            subtitle: 'Real-time attendance notifications, timetable schedules, download study materials, and direct communication in one single place.',
            description: 'Foster parent engagement with digital transparency and instant academic updates.',
            badge: 'Portal Ecosystem',
            cta1Text: 'Get Started Now',
            cta1Url: '/register',
            cta2Text: 'Check Pricing',
            cta2Url: '#pricing',
            mediaType: 'image',
            mediaUrl: '',
            displayOrder: 2,
            isActive: true,
          },
        ],
      },
      features: {
        create: [
          {
            title: 'Student Management',
            description: 'Centralized student profiles, enrollment records, batch tracking, and personal academic histories.',
            iconKey: 'Users',
            category: 'Core Administration',
            badge: 'Essential',
            displayOrder: 0,
            isActive: true,
          },
          {
            title: 'Teacher & Faculty Hub',
            description: 'Manage subject assignments, teacher schedules, teaching logs, and faculty performance metrics.',
            iconKey: 'GraduationCap',
            category: 'Core Administration',
            badge: 'Faculty',
            displayOrder: 1,
            isActive: true,
          },
          {
            title: 'Live Online Exams & MCQ',
            description: 'Timed interactive tests, anti-cheat question randomization, instant result calculation, and grading.',
            iconKey: 'CheckSquare',
            category: 'Academics',
            badge: 'Interactive',
            displayOrder: 2,
            isActive: true,
          },
          {
            title: 'Written Exam Marking',
            description: 'Digital upload of handwritten answer sheets, rubrics-based grading, teacher remarks, and audit trails.',
            iconKey: 'FileText',
            category: 'Academics',
            badge: 'Hybrid',
            displayOrder: 3,
            isActive: true,
          },
          {
            title: 'Smart Attendance Tracking',
            description: 'Session-wise attendance logging, late/half-day indicators, and exportable attendance reports.',
            iconKey: 'CalendarCheck',
            category: 'Operations',
            badge: 'Productivity',
            displayOrder: 4,
            isActive: true,
          },
          {
            title: 'Timetable Scheduling',
            description: 'Conflict-free classroom timetabling, recurring class slots, and integrated Zoom link access.',
            iconKey: 'Clock',
            category: 'Operations',
            badge: 'Automated',
            displayOrder: 5,
            isActive: true,
          },
          {
            title: 'Fees & Invoicing System',
            description: 'Custom fee structures, partial payment tracking, bank slip uploads, and automated invoice receipts.',
            iconKey: 'CreditCard',
            category: 'Finance',
            badge: 'Billing',
            displayOrder: 6,
            isActive: true,
          },
          {
            title: 'Study Materials & Notes',
            description: 'Protected document viewer, lesson downloads, digital tutorial notes, and access control per class.',
            iconKey: 'BookOpen',
            category: 'E-Learning',
            badge: 'Content',
            displayOrder: 7,
            isActive: true,
          },
          {
            title: 'Parent & Guardian Portal',
            description: 'Transparent visibility into student attendance, examination results, fee balances, and teacher notes.',
            iconKey: 'ShieldCheck',
            category: 'Engagement',
            badge: 'Transparency',
            displayOrder: 8,
            isActive: true,
          },
        ],
      },
      roles: {
        create: [
          {
            roleKey: 'ADMIN',
            title: 'Institute Administrators',
            description: 'Complete operational command over multiple branches, student enrollments, teacher assignments, and financial cashflow.',
            iconKey: 'Building',
            benefits: [
              'Holistic real-time analytics on attendance, fees, and academic performance',
              'Branch and faculty assignment management with role permissions',
              'Custom branding with official institute logo, seal, and digital signatures',
              'Automated invoice generation and payment approval workflows',
            ],
            displayOrder: 0,
            isActive: true,
          },
          {
            roleKey: 'TEACHER',
            title: 'Faculty & Teachers',
            description: 'Focus on teaching while EduNexa handles attendance, exam grading, subject timetables, and resource sharing.',
            iconKey: 'GraduationCap',
            benefits: [
              'Effortless exam paper creation with automated MCQ evaluation',
              'Digital marking interface for written answer papers with student feedback',
              'Class-wise attendance logging with single-click reporting',
              'Direct study note uploads organized by academic levels and subjects',
            ],
            displayOrder: 1,
            isActive: true,
          },
          {
            roleKey: 'STUDENT',
            title: 'Students',
            description: 'An intuitive digital learning portal providing one-stop access to exams, schedules, study files, and performance analytics.',
            iconKey: 'User',
            benefits: [
              'Take timed online examinations with instant score transparency',
              'View interactive timetables with quick Zoom lecture links',
              'Download subject notes, tutorials, and class homework',
              'Track term report cards and grade improvements over time',
            ],
            displayOrder: 2,
            isActive: true,
          },
          {
            roleKey: 'PARENT',
            title: 'Parents & Guardians',
            description: 'Keep track of your child’s educational journey with transparent academic reports, attendance alerts, and fee status.',
            iconKey: 'Users',
            benefits: [
              'Real-time alerts on attendance sessions and missed classes',
              'Instant access to official term report cards and teacher remarks',
              'Clear visibility of invoice dues, paid receipts, and payment history',
              'Multi-child linking under a single unified parent dashboard',
            ],
            displayOrder: 3,
            isActive: true,
          },
        ],
      },
      steps: {
        create: [
          {
            stepNumber: 1,
            title: 'Register Institute',
            description: 'Create your institute workspace in less than two minutes with basic details and administrator credentials.',
            iconKey: 'Building2',
            displayOrder: 0,
            isActive: true,
          },
          {
            stepNumber: 2,
            title: 'Choose Subscription Plan',
            description: 'Select a flexible plan tailored to your student volume with clear feature limits and transparent pricing.',
            iconKey: 'CreditCard',
            displayOrder: 1,
            isActive: true,
          },
          {
            stepNumber: 3,
            title: 'Setup Classes & Faculty',
            description: 'Configure academic years, grades, classes, subjects, and invite teachers and staff members.',
            iconKey: 'Layers',
            displayOrder: 2,
            isActive: true,
          },
          {
            stepNumber: 4,
            title: 'Empower Learning & Operations',
            description: 'Enroll students, schedule timetables, conduct exams, collect fees, and track performance effortlessly.',
            iconKey: 'Rocket',
            displayOrder: 3,
            isActive: true,
          },
        ],
      },
      faqs: {
        create: [
          {
            question: 'What is EduNexa?',
            answer: 'EduNexa is a modern, cloud-based Education Management System designed for tuition institutes, schools, and academic centers. It unifies student records, examinations, timetables, fee collection, and role-based portals for teachers, students, and parents.',
            category: 'General',
            displayOrder: 0,
            isActive: true,
          },
          {
            question: 'How does student and parent portal access work?',
            answer: 'Each student and parent is assigned secure login credentials. Students can take online tests, review timetables, and download notes. Parents can monitor attendance, view term report cards, and track payment receipts.',
            category: 'Portals',
            displayOrder: 1,
            isActive: true,
          },
          {
            question: 'Can EduNexa support multiple branches and campuses?',
            answer: 'Yes. EduNexa supports multi-branch configurations under standard and premium plans, allowing administrators to manage multiple educational centers centrally.',
            category: 'Features',
            displayOrder: 2,
            isActive: true,
          },
          {
            question: 'What happens when a subscription expires?',
            answer: 'EduNexa follows a strict data-preservation rule: when a subscription expires, access to the institute dashboard is temporarily locked, but none of your institute data or student records are ever deleted. Renewing immediately restores full access.',
            category: 'Billing',
            displayOrder: 3,
            isActive: true,
          },
          {
            question: 'Is student data isolated and secure?',
            answer: 'Absolutely. Every institute operates inside an isolated tenant context with role-based access control, cryptographic password hashing, and Cloudflare R2 private file storage.',
            category: 'Security',
            displayOrder: 4,
            isActive: true,
          },
        ],
      },
    },
  });

  // Also create draft copy matching published
  await copyPublishedToDraft(published.id, userId);

  return published;
}

/**
 * Copies a published record into a DRAFT record for editing.
 */
export async function copyPublishedToDraft(publishedId, userId = null) {
  const published = await prisma.landingPageContent.findUnique({
    where: { id: publishedId },
    include: {
      heroSlides: true,
      features: true,
      showcases: true,
      roles: true,
      steps: true,
      promotions: true,
      faqs: true,
      testimonials: true,
    },
  });

  if (!published) return null;

  // Remove existing drafts
  await prisma.landingPageContent.deleteMany({
    where: { status: 'DRAFT' },
  });

  const draft = await prisma.landingPageContent.create({
    data: {
      status: 'DRAFT',
      version: published.version,
      brandTagline: published.brandTagline,
      sectionsConfig: published.sectionsConfig,
      seoTitle: published.seoTitle,
      seoDescription: published.seoDescription,
      seoKeywords: published.seoKeywords,
      canonicalUrl: published.canonicalUrl,
      ogTitle: published.ogTitle,
      ogDescription: published.ogDescription,
      ogImage: published.ogImage,
      ctaHeadline: published.ctaHeadline,
      ctaDescription: published.ctaDescription,
      ctaPrimaryText: published.ctaPrimaryText,
      ctaPrimaryUrl: published.ctaPrimaryUrl,
      ctaSecondaryText: published.ctaSecondaryText,
      ctaSecondaryUrl: published.ctaSecondaryUrl,
      footerDescription: published.footerDescription,
      footerEmail: published.footerEmail,
      footerPhone: published.footerPhone,
      footerWhatsapp: published.footerWhatsapp,
      footerAddress: published.footerAddress,
      socialFacebook: published.socialFacebook,
      socialInstagram: published.socialInstagram,
      socialLinkedin: published.socialLinkedin,
      socialYoutube: published.socialYoutube,
      socialTwitter: published.socialTwitter,
      termsUrl: published.termsUrl,
      privacyUrl: published.privacyUrl,
      copyrightText: published.copyrightText,
      createdById: userId,
      updatedById: userId,
      heroSlides: {
        create: published.heroSlides.map((s) => ({
          headline: s.headline,
          highlightText: s.highlightText,
          subtitle: s.subtitle,
          description: s.description,
          badge: s.badge,
          cta1Text: s.cta1Text,
          cta1Url: s.cta1Url,
          cta2Text: s.cta2Text,
          cta2Url: s.cta2Url,
          mediaType: s.mediaType,
          mediaUrl: s.mediaUrl,
          mediaAlt: s.mediaAlt,
          posterUrl: s.posterUrl,
          displayOrder: s.displayOrder,
          isActive: s.isActive,
          startDate: s.startDate,
          endDate: s.endDate,
        })),
      },
      features: {
        create: published.features.map((f) => ({
          title: f.title,
          description: f.description,
          iconKey: f.iconKey,
          category: f.category,
          badge: f.badge,
          displayOrder: f.displayOrder,
          isActive: f.isActive,
        })),
      },
      showcases: {
        create: published.showcases.map((sc) => ({
          title: sc.title,
          description: sc.description,
          category: sc.category,
          imageUrl: sc.imageUrl,
          displayOrder: sc.displayOrder,
          isActive: sc.isActive,
        })),
      },
      roles: {
        create: published.roles.map((r) => ({
          roleKey: r.roleKey,
          title: r.title,
          description: r.description,
          iconKey: r.iconKey,
          benefits: r.benefits,
          displayOrder: r.displayOrder,
          isActive: r.isActive,
        })),
      },
      steps: {
        create: published.steps.map((st) => ({
          stepNumber: st.stepNumber,
          title: st.title,
          description: st.description,
          iconKey: st.iconKey,
          displayOrder: st.displayOrder,
          isActive: st.isActive,
        })),
      },
      promotions: {
        create: published.promotions.map((p) => ({
          title: p.title,
          subtitle: p.subtitle,
          description: p.description,
          badge: p.badge,
          ctaText: p.ctaText,
          ctaUrl: p.ctaUrl,
          mediaUrl: p.mediaUrl,
          startDate: p.startDate,
          endDate: p.endDate,
          displayOrder: p.displayOrder,
          isActive: p.isActive,
        })),
      },
      faqs: {
        create: published.faqs.map((q) => ({
          question: q.question,
          answer: q.answer,
          category: q.category,
          displayOrder: q.displayOrder,
          isActive: q.isActive,
        })),
      },
      testimonials: {
        create: published.testimonials.map((t) => ({
          name: t.name,
          institute: t.institute,
          role: t.role,
          quote: t.quote,
          photoUrl: t.photoUrl,
          rating: t.rating,
          displayOrder: t.displayOrder,
          isActive: t.isActive,
        })),
      },
    },
  });

  return draft;
}

/**
 * Returns the currently live published landing page content.
 * Strictly isolates and returns published data only.
 * Multi-instance safe with ETag version calculation.
 */
export async function getPublishedLandingContent() {
  let published = await prisma.landingPageContent.findFirst({
    where: { status: 'PUBLISHED' },
    orderBy: { publishedAt: 'desc' },
    include: {
      heroSlides: {
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      },
      features: {
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      },
      showcases: {
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      },
      roles: {
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      },
      steps: {
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      },
      promotions: {
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      },
      faqs: {
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      },
      testimonials: {
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
      },
    },
  });

  if (!published) {
    await seedInitialLandingContent();
    return await getPublishedLandingContent();
  }

  // Filter dynamic promotions based on current server time
  const now = new Date();
  const validPromotions = (published.promotions || []).filter((p) => {
    if (p.startDate && new Date(p.startDate) > now) return false;
    if (p.endDate && new Date(p.endDate) < now) return false;
    return true;
  });

  // Filter dynamic hero slides with date scheduling if configured
  const validHeroSlides = (published.heroSlides || []).filter((s) => {
    if (s.startDate && new Date(s.startDate) > now) return false;
    if (s.endDate && new Date(s.endDate) < now) return false;
    return true;
  });

  // Fetch active public subscription plans from existing system
  const activePlans = await prisma.subscriptionPlan.findMany({
    where: {
      isActive: true,
      showOnLandingPage: true,
    },
    orderBy: [{ displayOrder: 'asc' }, { price: 'asc' }],
    include: {
      features: {
        where: { isEnabled: true },
        include: {
          feature: true,
        },
      },
    },
  });

  const formattedPlans = activePlans.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    price: parseFloat(p.price),
    currency: p.currency,
    duration: p.duration,
    durationType: p.durationType,
    isPopular: p.isPopular,
    displayOrder: p.displayOrder,
    limits: {
      students: p.studentLimit,
      teachers: p.teacherLimit,
      admins: p.adminLimit,
      classes: p.classLimit,
      courses: p.courseLimit,
      storageGb: p.storageLimitGb,
      branches: p.branchLimit,
    },
    features: p.features.map((f) => ({
      id: f.feature.id,
      code: f.feature.code,
      name: f.feature.name,
      description: f.feature.description,
    })),
  }));

  // Construct optimized public landing payload
  return {
    version: published.version,
    updatedAt: published.updatedAt,
    publishedAt: published.publishedAt,
    brandTagline: published.brandTagline,
    sectionsConfig: published.sectionsConfig || getDefaultSectionsConfig(),
    seo: {
      title: published.seoTitle,
      description: published.seoDescription,
      keywords: published.seoKeywords,
      canonicalUrl: published.canonicalUrl,
      ogTitle: published.ogTitle,
      ogDescription: published.ogDescription,
      ogImage: published.ogImage,
    },
    heroSlides: validHeroSlides.map((s) => ({
      id: s.id,
      headline: s.headline,
      highlightText: s.highlightText,
      subtitle: s.subtitle,
      description: s.description,
      badge: s.badge,
      cta1Text: s.cta1Text,
      cta1Url: s.cta1Url,
      cta2Text: s.cta2Text,
      cta2Url: s.cta2Url,
      mediaType: s.mediaType,
      mediaUrl: s.mediaUrl,
      mediaAlt: s.mediaAlt,
      posterUrl: s.posterUrl,
      displayOrder: s.displayOrder,
    })),
    features: (published.features || []).map((f) => ({
      id: f.id,
      title: f.title,
      description: f.description,
      iconKey: f.iconKey,
      category: f.category,
      badge: f.badge,
      displayOrder: f.displayOrder,
    })),
    showcases: (published.showcases || []).map((sc) => ({
      id: sc.id,
      title: sc.title,
      description: sc.description,
      category: sc.category,
      imageUrl: sc.imageUrl,
      displayOrder: sc.displayOrder,
    })),
    roles: (published.roles || []).map((r) => ({
      id: r.id,
      roleKey: r.roleKey,
      title: r.title,
      description: r.description,
      iconKey: r.iconKey,
      benefits: Array.isArray(r.benefits) ? r.benefits : [],
      displayOrder: r.displayOrder,
    })),
    steps: (published.steps || []).map((st) => ({
      id: st.id,
      stepNumber: st.stepNumber,
      title: st.title,
      description: st.description,
      iconKey: st.iconKey,
      displayOrder: st.displayOrder,
    })),
    promotions: validPromotions.map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: p.subtitle,
      description: p.description,
      badge: p.badge,
      ctaText: p.ctaText,
      ctaUrl: p.ctaUrl,
      mediaUrl: p.mediaUrl,
      displayOrder: p.displayOrder,
    })),
    pricing: formattedPlans,
    testimonials: (published.testimonials || [])
      .filter((t) => t && t.name?.trim() && t.quote?.trim())
      .map((t) => ({
        id: t.id,
        name: t.name,
        institute: t.institute,
        role: t.role,
        quote: t.quote,
        photoUrl: t.photoUrl,
        rating: t.rating,
        displayOrder: t.displayOrder,
      })),
    faqs: (published.faqs || []).map((q) => ({
      id: q.id,
      question: q.question,
      answer: q.answer,
      category: q.category,
      displayOrder: q.displayOrder,
    })),
    cta: {
      headline: published.ctaHeadline,
      description: published.ctaDescription,
      primaryText: published.ctaPrimaryText,
      primaryUrl: published.ctaPrimaryUrl,
      secondaryText: published.ctaSecondaryText,
      secondaryUrl: published.ctaSecondaryUrl,
    },
    footer: {
      description: published.footerDescription,
      email: published.footerEmail,
      phone: published.footerPhone,
      whatsapp: published.footerWhatsapp,
      address: published.footerAddress,
      social: {
        facebook: published.socialFacebook,
        instagram: published.socialInstagram,
        linkedin: published.socialLinkedin,
        youtube: published.socialYoutube,
        twitter: published.socialTwitter,
      },
      termsUrl: published.termsUrl,
      privacyUrl: published.privacyUrl,
      copyrightText: published.copyrightText,
    },
  };
}

/**
 * Returns current DRAFT content for Super Admin CMS.
 */
export async function getDraftLandingContent(userId = null) {
  let draft = await prisma.landingPageContent.findFirst({
    where: { status: 'DRAFT' },
    include: {
      heroSlides: { orderBy: { displayOrder: 'asc' } },
      features: { orderBy: { displayOrder: 'asc' } },
      showcases: { orderBy: { displayOrder: 'asc' } },
      roles: { orderBy: { displayOrder: 'asc' } },
      steps: { orderBy: { displayOrder: 'asc' } },
      promotions: { orderBy: { displayOrder: 'asc' } },
      faqs: { orderBy: { displayOrder: 'asc' } },
      testimonials: { orderBy: { displayOrder: 'asc' } },
    },
  });

  if (!draft) {
    const published = await prisma.landingPageContent.findFirst({
      where: { status: 'PUBLISHED' },
      orderBy: { publishedAt: 'desc' },
    });

    if (published) {
      draft = await copyPublishedToDraft(published.id, userId);
    } else {
      const newPublished = await seedInitialLandingContent(userId);
      draft = await copyPublishedToDraft(newPublished.id, userId);
    }
  }

  // Also query plans for CMS pricing management tab
  const plans = await prisma.subscriptionPlan.findMany({
    orderBy: [{ displayOrder: 'asc' }, { price: 'asc' }],
    include: {
      features: {
        where: { isEnabled: true },
        include: { feature: true },
      },
    },
  });

  // Query latest publish metadata
  const latestPublished = await prisma.landingPageContent.findFirst({
    where: { status: 'PUBLISHED' },
    select: { id: true, version: true, publishedAt: true },
    orderBy: { publishedAt: 'desc' },
  });

  return {
    draft,
    plans: plans.map((p) => ({
      id: p.id,
      name: p.name,
      price: parseFloat(p.price),
      currency: p.currency,
      duration: p.duration,
      durationType: p.durationType,
      isActive: p.isActive,
      showOnLandingPage: p.showOnLandingPage,
      isPopular: p.isPopular,
      displayOrder: p.displayOrder,
      featuresCount: p.features.length,
    })),
    liveMetadata: latestPublished,
  };
}

/**
 * Validates and saves changes to DRAFT state.
 */
export async function saveDraftLandingContent(payload, user) {
  // Validate URLs
  validateSafeLandingUrl(payload.canonicalUrl, 'Canonical URL');
  validateSafeLandingUrl(payload.ctaPrimaryUrl, 'CTA Primary URL');
  validateSafeLandingUrl(payload.ctaSecondaryUrl, 'CTA Secondary URL');
  validateSafeLandingUrl(payload.termsUrl, 'Terms URL');
  validateSafeLandingUrl(payload.privacyUrl, 'Privacy URL');
  validateSafeLandingUrl(payload.socialFacebook, 'Facebook URL');
  validateSafeLandingUrl(payload.socialInstagram, 'Instagram URL');
  validateSafeLandingUrl(payload.socialLinkedin, 'LinkedIn URL');
  validateSafeLandingUrl(payload.socialYoutube, 'YouTube URL');
  validateSafeLandingUrl(payload.socialTwitter, 'Twitter URL');

  let draft = await prisma.landingPageContent.findFirst({
    where: { status: 'DRAFT' },
  });

  if (!draft) {
    draft = await prisma.landingPageContent.create({
      data: {
        status: 'DRAFT',
        version: 1,
        createdById: user.id,
      },
    });
  }

  // Update root fields
  await prisma.landingPageContent.update({
    where: { id: draft.id },
    data: {
      brandTagline: payload.brandTagline,
      sectionsConfig: payload.sectionsConfig,
      seoTitle: payload.seoTitle,
      seoDescription: payload.seoDescription,
      seoKeywords: payload.seoKeywords,
      canonicalUrl: payload.canonicalUrl,
      ogTitle: payload.ogTitle,
      ogDescription: payload.ogDescription,
      ogImage: payload.ogImage,
      ctaHeadline: payload.ctaHeadline,
      ctaDescription: payload.ctaDescription,
      ctaPrimaryText: payload.ctaPrimaryText,
      ctaPrimaryUrl: payload.ctaPrimaryUrl,
      ctaSecondaryText: payload.ctaSecondaryText,
      ctaSecondaryUrl: payload.ctaSecondaryUrl,
      footerDescription: payload.footerDescription,
      footerEmail: payload.footerEmail,
      footerPhone: payload.footerPhone,
      footerWhatsapp: payload.footerWhatsapp,
      footerAddress: payload.footerAddress,
      socialFacebook: payload.socialFacebook,
      socialInstagram: payload.socialInstagram,
      socialLinkedin: payload.socialLinkedin,
      socialYoutube: payload.socialYoutube,
      socialTwitter: payload.socialTwitter,
      termsUrl: payload.termsUrl,
      privacyUrl: payload.privacyUrl,
      copyrightText: payload.copyrightText,
      updatedById: user.id,
    },
  });

  // Replace child collections cleanly if provided
  if (Array.isArray(payload.heroSlides)) {
    await prisma.landingHeroSlide.deleteMany({ where: { contentId: draft.id } });
    if (payload.heroSlides.length > 0) {
      await prisma.landingHeroSlide.createMany({
        data: payload.heroSlides.map((s, idx) => ({
          contentId: draft.id,
          headline: s.headline || 'Slide Headline',
          highlightText: s.highlightText || '',
          subtitle: s.subtitle || '',
          description: s.description || '',
          badge: s.badge || '',
          cta1Text: s.cta1Text || '',
          cta1Url: s.cta1Url || '',
          cta2Text: s.cta2Text || '',
          cta2Url: s.cta2Url || '',
          mediaType: s.mediaType || 'image',
          mediaUrl: s.mediaUrl || '',
          mediaAlt: s.mediaAlt || '',
          posterUrl: s.posterUrl || '',
          displayOrder: typeof s.displayOrder === 'number' ? s.displayOrder : idx,
          isActive: s.isActive !== false,
          startDate: s.startDate ? new Date(s.startDate) : null,
          endDate: s.endDate ? new Date(s.endDate) : null,
        })),
      });
    }
  }

  if (Array.isArray(payload.features)) {
    await prisma.landingFeature.deleteMany({ where: { contentId: draft.id } });
    if (payload.features.length > 0) {
      await prisma.landingFeature.createMany({
        data: payload.features.map((f, idx) => ({
          contentId: draft.id,
          title: f.title || 'Feature Title',
          description: f.description || '',
          iconKey: f.iconKey || 'Sparkles',
          category: f.category || 'General',
          badge: f.badge || '',
          displayOrder: typeof f.displayOrder === 'number' ? f.displayOrder : idx,
          isActive: f.isActive !== false,
        })),
      });
    }
  }

  if (Array.isArray(payload.showcases)) {
    await prisma.landingShowcase.deleteMany({ where: { contentId: draft.id } });
    if (payload.showcases.length > 0) {
      await prisma.landingShowcase.createMany({
        data: payload.showcases.map((sc, idx) => ({
          contentId: draft.id,
          title: sc.title || 'Showcase',
          description: sc.description || '',
          category: sc.category || 'Dashboard',
          imageUrl: sc.imageUrl || '',
          displayOrder: typeof sc.displayOrder === 'number' ? sc.displayOrder : idx,
          isActive: sc.isActive !== false,
        })),
      });
    }
  }

  if (Array.isArray(payload.roles)) {
    await prisma.landingRole.deleteMany({ where: { contentId: draft.id } });
    if (payload.roles.length > 0) {
      await prisma.landingRole.createMany({
        data: payload.roles.map((r, idx) => ({
          contentId: draft.id,
          roleKey: r.roleKey || 'ROLE',
          title: r.title || 'Role Title',
          description: r.description || '',
          iconKey: r.iconKey || 'User',
          benefits: Array.isArray(r.benefits) ? r.benefits : [],
          displayOrder: typeof r.displayOrder === 'number' ? r.displayOrder : idx,
          isActive: r.isActive !== false,
        })),
      });
    }
  }

  if (Array.isArray(payload.steps)) {
    await prisma.landingStep.deleteMany({ where: { contentId: draft.id } });
    if (payload.steps.length > 0) {
      await prisma.landingStep.createMany({
        data: payload.steps.map((st, idx) => ({
          contentId: draft.id,
          stepNumber: st.stepNumber || idx + 1,
          title: st.title || `Step ${idx + 1}`,
          description: st.description || '',
          iconKey: st.iconKey || 'Check',
          displayOrder: typeof st.displayOrder === 'number' ? st.displayOrder : idx,
          isActive: st.isActive !== false,
        })),
      });
    }
  }

  if (Array.isArray(payload.promotions)) {
    await prisma.landingPromotion.deleteMany({ where: { contentId: draft.id } });
    if (payload.promotions.length > 0) {
      await prisma.landingPromotion.createMany({
        data: payload.promotions.map((p, idx) => ({
          contentId: draft.id,
          title: p.title || 'Offer',
          subtitle: p.subtitle || '',
          description: p.description || '',
          badge: p.badge || '',
          ctaText: p.ctaText || '',
          ctaUrl: p.ctaUrl || '',
          mediaUrl: p.mediaUrl || '',
          startDate: p.startDate ? new Date(p.startDate) : null,
          endDate: p.endDate ? new Date(p.endDate) : null,
          displayOrder: typeof p.displayOrder === 'number' ? p.displayOrder : idx,
          isActive: p.isActive !== false,
        })),
      });
    }
  }

  if (Array.isArray(payload.faqs)) {
    await prisma.landingFaq.deleteMany({ where: { contentId: draft.id } });
    if (payload.faqs.length > 0) {
      await prisma.landingFaq.createMany({
        data: payload.faqs.map((q, idx) => ({
          contentId: draft.id,
          question: q.question || 'FAQ Question',
          answer: q.answer || '',
          category: q.category || 'General',
          displayOrder: typeof q.displayOrder === 'number' ? q.displayOrder : idx,
          isActive: q.isActive !== false,
        })),
      });
    }
  }

  if (Array.isArray(payload.testimonials)) {
    await prisma.landingTestimonial.deleteMany({ where: { contentId: draft.id } });
    if (payload.testimonials.length > 0) {
      await prisma.landingTestimonial.createMany({
        data: payload.testimonials.map((t, idx) => ({
          contentId: draft.id,
          name: t.name || '',
          institute: t.institute || '',
          role: t.role || '',
          quote: t.quote || '',
          photoUrl: t.photoUrl || '',
          rating: t.rating || 5,
          displayOrder: typeof t.displayOrder === 'number' ? t.displayOrder : idx,
          isActive: t.isActive !== false,
        })),
      });
    }
  }

  // If plans visibility updates were passed
  if (Array.isArray(payload.planVisibilities)) {
    for (const pv of payload.planVisibilities) {
      if (pv.id) {
        await prisma.subscriptionPlan.update({
          where: { id: pv.id },
          data: {
            showOnLandingPage: pv.showOnLandingPage !== false,
            displayOrder: typeof pv.displayOrder === 'number' ? pv.displayOrder : undefined,
          },
        });
      }
    }
  }

  // Audit log using existing PlatformCmsAuditLog
  await prisma.platformCmsAuditLog.create({
    data: {
      action: 'LANDING_CMS_DRAFT_SAVED',
      performedById: user.id,
      details: JSON.stringify({
        message: 'Saved changes to Landing Page CMS draft',
        updatedSections: Object.keys(payload).filter((k) => payload[k] !== undefined),
      }),
    },
  });

  return { success: true, message: 'Landing page draft saved successfully.' };
}

/**
 * Publishes the DRAFT content to live PUBLISHED status.
 * Replaces or increments published version.
 */
export async function publishLandingContent(user) {
  const draft = await prisma.landingPageContent.findFirst({
    where: { status: 'DRAFT' },
    include: {
      heroSlides: true,
      features: true,
      showcases: true,
      roles: true,
      steps: true,
      promotions: true,
      faqs: true,
      testimonials: true,
    },
  });

  if (!draft) {
    throw new Error('No draft found to publish.');
  }

  // Determine next version
  const lastPublished = await prisma.landingPageContent.findFirst({
    where: { status: 'PUBLISHED' },
    orderBy: { version: 'desc' },
  });
  const nextVersion = (lastPublished?.version || 0) + 1;

  // Create new published snapshot
  const published = await prisma.landingPageContent.create({
    data: {
      status: 'PUBLISHED',
      version: nextVersion,
      brandTagline: draft.brandTagline,
      sectionsConfig: draft.sectionsConfig,
      seoTitle: draft.seoTitle,
      seoDescription: draft.seoDescription,
      seoKeywords: draft.seoKeywords,
      canonicalUrl: draft.canonicalUrl,
      ogTitle: draft.ogTitle,
      ogDescription: draft.ogDescription,
      ogImage: draft.ogImage,
      ctaHeadline: draft.ctaHeadline,
      ctaDescription: draft.ctaDescription,
      ctaPrimaryText: draft.ctaPrimaryText,
      ctaPrimaryUrl: draft.ctaPrimaryUrl,
      ctaSecondaryText: draft.ctaSecondaryText,
      ctaSecondaryUrl: draft.ctaSecondaryUrl,
      footerDescription: draft.footerDescription,
      footerEmail: draft.footerEmail,
      footerPhone: draft.footerPhone,
      footerWhatsapp: draft.footerWhatsapp,
      footerAddress: draft.footerAddress,
      socialFacebook: draft.socialFacebook,
      socialInstagram: draft.socialInstagram,
      socialLinkedin: draft.socialLinkedin,
      socialYoutube: draft.socialYoutube,
      socialTwitter: draft.socialTwitter,
      termsUrl: draft.termsUrl,
      privacyUrl: draft.privacyUrl,
      copyrightText: draft.copyrightText,
      publishedAt: new Date(),
      publishedById: user.id,
      createdById: user.id,
      updatedById: user.id,
      heroSlides: {
        create: draft.heroSlides.map((s) => ({
          headline: s.headline,
          highlightText: s.highlightText,
          subtitle: s.subtitle,
          description: s.description,
          badge: s.badge,
          cta1Text: s.cta1Text,
          cta1Url: s.cta1Url,
          cta2Text: s.cta2Text,
          cta2Url: s.cta2Url,
          mediaType: s.mediaType,
          mediaUrl: s.mediaUrl,
          mediaAlt: s.mediaAlt,
          posterUrl: s.posterUrl,
          displayOrder: s.displayOrder,
          isActive: s.isActive,
          startDate: s.startDate,
          endDate: s.endDate,
        })),
      },
      features: {
        create: draft.features.map((f) => ({
          title: f.title,
          description: f.description,
          iconKey: f.iconKey,
          category: f.category,
          badge: f.badge,
          displayOrder: f.displayOrder,
          isActive: f.isActive,
        })),
      },
      showcases: {
        create: draft.showcases.map((sc) => ({
          title: sc.title,
          description: sc.description,
          category: sc.category,
          imageUrl: sc.imageUrl,
          displayOrder: sc.displayOrder,
          isActive: sc.isActive,
        })),
      },
      roles: {
        create: draft.roles.map((r) => ({
          roleKey: r.roleKey,
          title: r.title,
          description: r.description,
          iconKey: r.iconKey,
          benefits: r.benefits,
          displayOrder: r.displayOrder,
          isActive: r.isActive,
        })),
      },
      steps: {
        create: draft.steps.map((st) => ({
          stepNumber: st.stepNumber,
          title: st.title,
          description: st.description,
          iconKey: st.iconKey,
          displayOrder: st.displayOrder,
          isActive: st.isActive,
        })),
      },
      promotions: {
        create: draft.promotions.map((p) => ({
          title: p.title,
          subtitle: p.subtitle,
          description: p.description,
          badge: p.badge,
          ctaText: p.ctaText,
          ctaUrl: p.ctaUrl,
          mediaUrl: p.mediaUrl,
          startDate: p.startDate,
          endDate: p.endDate,
          displayOrder: p.displayOrder,
          isActive: p.isActive,
        })),
      },
      faqs: {
        create: draft.faqs.map((q) => ({
          question: q.question,
          answer: q.answer,
          category: q.category,
          displayOrder: q.displayOrder,
          isActive: q.isActive,
        })),
      },
      testimonials: {
        create: draft.testimonials.map((t) => ({
          name: t.name,
          institute: t.institute,
          role: t.role,
          quote: t.quote,
          photoUrl: t.photoUrl,
          rating: t.rating,
          displayOrder: t.displayOrder,
          isActive: t.isActive,
        })),
      },
    },
  });

  // Keep max 10 historical published versions to avoid table bloat
  const oldPublished = await prisma.landingPageContent.findMany({
    where: { status: 'PUBLISHED', id: { not: published.id } },
    orderBy: { version: 'desc' },
    skip: 9,
  });
  if (oldPublished.length > 0) {
    const idsToDelete = oldPublished.map((p) => p.id);
    await prisma.landingPageContent.deleteMany({
      where: { id: { in: idsToDelete } },
    });
  }

  // Audit log
  await prisma.platformCmsAuditLog.create({
    data: {
      action: 'LANDING_CMS_PUBLISHED',
      performedById: user.id,
      details: JSON.stringify({
        message: `Published Landing Page version ${nextVersion}`,
        version: nextVersion,
        publishedAt: published.publishedAt,
      }),
    },
  });

  return {
    success: true,
    message: `Landing page version ${nextVersion} published successfully.`,
    version: nextVersion,
    publishedAt: published.publishedAt,
  };
}

/**
 * Uploads a landing media asset (image/video) to R2 / local disk
 * and registers it in LandingMedia.
 */
export async function uploadLandingMediaAsset(file, user) {
  if (!file) {
    throw new Error('No media file provided.');
  }

  const filePath = file.path;
  const originalName = file.originalname;
  const mimeType = file.mimetype;
  const sizeBytes = file.size;
  const filename = path.basename(filePath);

  // Validate magic bytes
  if (!validateLandingMediaMagicBytes(filePath)) {
    // delete invalid file
    try { fs.unlinkSync(filePath); } catch (e) { /* ignore */ }
    const error = new Error('File failed magic-byte verification. Unsupported or corrupted media format.');
    error.status = 400;
    throw error;
  }

  const isVideo = mimeType.startsWith('video/');
  const mediaType = isVideo ? 'VIDEO' : 'IMAGE';
  const storageKey = `landing-cms/media/${filename}`;

  // If Cloudflare R2 is configured, upload to R2
  if (isR2Configured()) {
    const buffer = fs.readFileSync(filePath);
    await uploadToR2({
      buffer,
      key: storageKey,
      contentType: mimeType,
    });
  }

  const publicUrl = `/api/landing-cms/media/${filename}`;

  // Register in DB
  const mediaRecord = await prisma.landingMedia.create({
    data: {
      originalName,
      storageKey,
      url: publicUrl,
      mimeType,
      sizeBytes,
      mediaType,
      isPublic: true,
      uploadedById: user.id,
    },
  });

  // Audit log
  await prisma.platformCmsAuditLog.create({
    data: {
      action: 'LANDING_MEDIA_UPLOADED',
      performedById: user.id,
      details: JSON.stringify({
        mediaId: mediaRecord.id,
        originalName,
        storageKey,
        mimeType,
        sizeBytes,
      }),
    },
  });

  return mediaRecord;
}

/**
 * Returns media library items.
 */
export async function getLandingMediaList() {
  return await prisma.landingMedia.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      originalName: true,
      storageKey: true,
      url: true,
      mimeType: true,
      sizeBytes: true,
      mediaType: true,
      createdAt: true,
    },
  });
}

/**
 * Helper to test if a content string references a given LandingMedia asset.
 * Checks against media.url, media.storageKey, and the unique filename.
 */
function isMediaReferencedInField(fieldVal, media) {
  if (!fieldVal || typeof fieldVal !== 'string') return false;
  const val = fieldVal.trim();
  if (val === media.url) return true;
  if (val === media.storageKey) return true;
  const filename = path.basename(media.storageKey);
  if (filename && val.includes(filename)) return true;
  return false;
}

/**
 * Checks whether a landing media item is referenced anywhere in DRAFT or PUBLISHED content.
 */
export async function checkLandingMediaReferences(mediaId) {
  const media = await prisma.landingMedia.findUnique({
    where: { id: mediaId },
  });
  if (!media) return null;

  const references = [];

  // 1. Check LandingPageContent (both DRAFT and PUBLISHED)
  const contents = await prisma.landingPageContent.findMany({
    select: {
      id: true,
      status: true,
      ogImage: true,
    },
  });

  for (const c of contents) {
    if (isMediaReferencedInField(c.ogImage, media)) {
      references.push(`SEO – Open Graph Image (${c.status})`);
    }
  }

  // 2. Check LandingHeroSlide
  const heroSlides = await prisma.landingHeroSlide.findMany({
    select: {
      id: true,
      headline: true,
      mediaUrl: true,
      posterUrl: true,
      content: { select: { status: true } },
    },
  });

  for (const s of heroSlides) {
    const status = s.content?.status || 'Active';
    const label = s.headline ? `"${s.headline}"` : `#${s.id}`;
    if (isMediaReferencedInField(s.mediaUrl, media)) {
      references.push(`Hero Slide: ${label} [Media] (${status})`);
    }
    if (isMediaReferencedInField(s.posterUrl, media)) {
      references.push(`Hero Slide: ${label} [Poster] (${status})`);
    }
  }

  // 3. Check LandingShowcase
  const showcases = await prisma.landingShowcase.findMany({
    select: {
      id: true,
      title: true,
      imageUrl: true,
      content: { select: { status: true } },
    },
  });

  for (const sc of showcases) {
    const status = sc.content?.status || 'Active';
    const label = sc.title ? `"${sc.title}"` : `#${sc.id}`;
    if (isMediaReferencedInField(sc.imageUrl, media)) {
      references.push(`Product Showcase: ${label} (${status})`);
    }
  }

  // 4. Check LandingPromotion
  const promotions = await prisma.landingPromotion.findMany({
    select: {
      id: true,
      title: true,
      mediaUrl: true,
      content: { select: { status: true } },
    },
  });

  for (const p of promotions) {
    const status = p.content?.status || 'Active';
    const label = p.title ? `"${p.title}"` : `#${p.id}`;
    if (isMediaReferencedInField(p.mediaUrl, media)) {
      references.push(`Promotion: ${label} (${status})`);
    }
  }

  // 5. Check LandingTestimonial
  const testimonials = await prisma.landingTestimonial.findMany({
    select: {
      id: true,
      name: true,
      photoUrl: true,
      content: { select: { status: true } },
    },
  });

  for (const t of testimonials) {
    const status = t.content?.status || 'Active';
    const label = t.name ? `"${t.name}"` : `#${t.id}`;
    if (isMediaReferencedInField(t.photoUrl, media)) {
      references.push(`Testimonial: ${label} Photo (${status})`);
    }
  }

  return { media, references };
}

/**
 * Deletes a landing media item if safe.
 * Blocks deletion if the media is referenced anywhere in draft or published content.
 */
export async function deleteLandingMediaAsset(mediaId, user) {
  const check = await checkLandingMediaReferences(mediaId);
  if (!check) {
    const error = new Error('Media asset not found.');
    error.status = 404;
    throw error;
  }

  const { media, references } = check;

  if (references.length > 0) {
    const error = new Error('This media is currently in use. Remove or replace it from the referenced landing content before deleting.');
    error.status = 409;
    error.inUse = true;
    error.references = references;
    throw error;
  }

  // Delete from R2 if configured
  if (isR2Configured()) {
    await deleteFromR2(media.storageKey);
  }

  // Delete from local disk if present
  const filename = path.basename(media.storageKey);
  const localPath = path.join(PUBLIC_LANDING_MEDIA_DIR, filename);
  if (fs.existsSync(localPath)) {
    try {
      fs.unlinkSync(localPath);
    } catch (e) {
      console.warn('Failed to delete local landing media file:', e.message);
    }
  }

  await prisma.landingMedia.delete({
    where: { id: mediaId },
  });

  // Audit log
  await prisma.platformCmsAuditLog.create({
    data: {
      action: 'LANDING_MEDIA_DELETED',
      performedById: user.id,
      details: JSON.stringify({
        mediaId,
        storageKey: media.storageKey,
        originalName: media.originalName,
      }),
    },
  });

  return { success: true, message: 'Media asset deleted successfully.' };
}
