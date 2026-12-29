import React, { useState, useEffect, useMemo } from 'react';
import { apiRequest, resolveMediaUrl } from '../../../services/api';
import GlassCard from '../../../components/common/GlassCard';
import LandingPage from '../../public/LandingPage';
import {
  Sparkles,
  Save,
  Send,
  Eye,
  Image as ImageIcon,
  Video,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Upload,
  Target,
  Mail,
  X,
  Users,
  Globe,
  Tag,
  CreditCard,
  Rocket,
  Copy,
  LayoutGrid,
} from 'lucide-react';

const CMS_TABS = [
  { id: 'overview', label: 'Overview & Sections', icon: LayoutGrid },
  { id: 'hero', label: 'Hero Carousel', icon: Sparkles },
  { id: 'features', label: 'Features', icon: Target },
  { id: 'showcase', label: 'Showcase', icon: ImageIcon },
  { id: 'roles', label: 'Role Portals', icon: Users },
  { id: 'how_it_works', label: 'How It Works', icon: Rocket },
  { id: 'promotion', label: 'Promotions', icon: Tag },
  { id: 'pricing', label: 'Pricing Plans', icon: CreditCard },
  { id: 'testimonials', label: 'Testimonials', icon: CheckCircle2 },
  { id: 'faq', label: 'FAQ', icon: HelpCircle },
  { id: 'cta_footer', label: 'CTA & Footer', icon: Mail },
  { id: 'seo', label: 'SEO & Meta', icon: Globe },
  { id: 'media', label: 'Media Library', icon: ImageIcon },
];

const AVAILABLE_ICONS = [
  'Sparkles',
  'Shield',
  'Layers',
  'GraduationCap',
  'Users',
  'Building',
  'Building2',
  'CalendarCheck',
  'CheckSquare',
  'Clock',
  'CreditCard',
  'BookOpen',
  'ShieldCheck',
  'Rocket',
  'HelpCircle',
  'Lock',
  'Zap',
  'Award',
  'Globe',
  'Star',
];

export default function LandingCmsPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // CMS State
  const [draft, setDraft] = useState(null);
  const [plans, setPlans] = useState([]);
  const [liveMetadata, setLiveMetadata] = useState(null);
  const [mediaList, setMediaList] = useState([]);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [copiedMediaKey, setCopiedMediaKey] = useState(null);
  const [failedImages, setFailedImages] = useState({});

  // Preview Modal
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Load draft data
  const fetchDraftData = async () => {
    try {
      setLoading(true);
      setErrorMessage('');
      const res = await apiRequest('/landing-cms/admin/draft');
      if (res.success && res.data) {
        setDraft(res.data.draft);
        setPlans(res.data.plans || []);
        setLiveMetadata(res.data.liveMetadata || null);
      }
    } catch (err) {
      console.error('Failed to load draft data:', err);
      setErrorMessage(err.message || 'Failed to load landing draft.');
    } finally {
      setLoading(false);
    }
  };

  const fetchMediaList = async () => {
    try {
      const res = await apiRequest('/landing-cms/admin/media');
      if (res.success) {
        setMediaList(res.data || []);
      }
    } catch (err) {
      console.error('Failed to load media list:', err);
    }
  };

  useEffect(() => {
    fetchDraftData();
    fetchMediaList();
  }, []);

  const showSuccess = (msg) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(''), 5000);
  };

  const showError = (msg) => {
    setErrorMessage(msg);
    setTimeout(() => setErrorMessage(''), 7000);
  };

  // -------------------------------------------------------------
  // SAVE DRAFT ACTION
  // -------------------------------------------------------------
  const handleSaveDraft = async ({ silent = false } = {}) => {
    if (!draft) {
      showError('Draft data is not loaded yet.');
      return false;
    }

    try {
      setSaving(true);
      setErrorMessage('');

      const payload = {
        ...draft,
        planVisibilities: plans.map((p) => ({
          id: p.id,
          showOnLandingPage: p.showOnLandingPage !== false,
          displayOrder: p.displayOrder,
        })),
      };

      const res = await apiRequest('/landing-cms/admin/draft', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      if (res.success) {
        if (!silent) {
          showSuccess('Draft saved successfully. Live public site is untouched until published.');
          await fetchDraftData();
        }
        return true;
      }

      showError(res.message || 'Failed to save draft.');
      return false;
    } catch (err) {
      console.error('Failed to save draft:', err);
      showError(err.message || 'Failed to save draft.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  // -------------------------------------------------------------
  // PUBLISH ACTION
  // -------------------------------------------------------------
  const handlePublish = async () => {
    const confirmed = window.confirm(
      'Are you sure you want to publish the current draft? This will immediately make all changes live to the public landing page.'
    );
    if (!confirmed) return;

    try {
      setPublishing(true);
      setErrorMessage('');

      // First save draft to ensure pending form edits are captured
      const saved = await handleSaveDraft({ silent: true });
      if (!saved) {
        return;
      }

      const res = await apiRequest('/landing-cms/admin/publish', {
        method: 'POST',
      });

      if (res.success) {
        showSuccess(`Landing Page v${res.version} is now live to all public visitors!`);
        await fetchDraftData();
      } else {
        showError(res.message || 'Failed to publish landing page.');
      }
    } catch (err) {
      console.error('Failed to publish:', err);
      showError(err.message || 'Failed to publish landing page.');
    } finally {
      setPublishing(false);
    }
  };

  // -------------------------------------------------------------
  // MEDIA UPLOAD ACTION
  // -------------------------------------------------------------
  const handleMediaUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      setMediaUploading(true);
      const res = await apiRequest('/landing-cms/admin/media', {
        method: 'POST',
        body: formData,
      });

      if (res.success) {
        showSuccess('Media asset uploaded successfully.');
        fetchMediaList();
      }
    } catch (err) {
      console.error('Failed to upload media:', err);
      showError(err.message || 'Failed to upload media.');
    } finally {
      setMediaUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteMedia = async (id) => {
    if (!window.confirm('Delete this media file?')) return;
    try {
      const res = await apiRequest(`/landing-cms/admin/media/${id}`, {
        method: 'DELETE',
      });
      if (res.success) {
        showSuccess('Media file deleted.');
        fetchMediaList();
      }
    } catch (err) {
      if (err.status === 409 && err.data?.references && err.data.references.length > 0) {
        const refList = err.data.references.map((r) => `• ${r}`).join('\n');
        alert(`Cannot delete media asset because it is currently in use:\n\n${refList}\n\nPlease remove or replace it from the referenced landing content before deleting.`);
        showError(`Media is in use in ${err.data.references.length} section(s).`);
      } else {
        showError(err.message || 'Failed to delete media.');
      }
    }
  };

  const handleCopyUrl = (url, id) => {
    const resolved = resolveMediaUrl(url);
    navigator.clipboard.writeText(resolved);
    setCopiedMediaKey(id);
    setTimeout(() => setCopiedMediaKey(null), 2500);
  };

  const markImageFailed = (key) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  // -------------------------------------------------------------
  // FORM MUTATION HELPERS
  // -------------------------------------------------------------
  const updateRootField = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  // Section Ordering & Visibility
  const sectionsConfig = draft?.sectionsConfig || [];
  const handleMoveSection = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sectionsConfig.length) return;
    const next = [...sectionsConfig];
    const temp = next[index];
    next[index] = next[targetIndex];
    next[targetIndex] = temp;
    const reordered = next.map((s, idx) => ({ ...s, order: idx }));
    updateRootField('sectionsConfig', reordered);
  };

  const handleToggleSection = (index) => {
    const next = [...sectionsConfig];
    next[index] = { ...next[index], enabled: !next[index].enabled };
    updateRootField('sectionsConfig', next);
  };

  // Slide Management
  const heroSlides = draft?.heroSlides || [];
  const handleAddSlide = () => {
    const newSlide = {
      headline: 'New Slide Headline',
      highlightText: 'Highlight',
      subtitle: 'Slide subtitle description goes here.',
      description: '',
      badge: 'Special Feature',
      cta1Text: 'Start Free',
      cta1Url: '/register',
      cta2Text: 'Learn More',
      cta2Url: '#features',
      mediaType: 'image',
      mediaUrl: '',
      displayOrder: heroSlides.length,
      isActive: true,
    };
    updateRootField('heroSlides', [...heroSlides, newSlide]);
  };

  const handleUpdateSlide = (index, field, value) => {
    const next = [...heroSlides];
    next[index] = { ...next[index], [field]: value };
    updateRootField('heroSlides', next);
  };

  const handleDeleteSlide = (index) => {
    if (heroSlides.length <= 1) {
      showError('You must maintain at least one hero slide.');
      return;
    }
    updateRootField(
      'heroSlides',
      heroSlides.filter((_, i) => i !== index)
    );
  };

  const handleMoveSlide = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= heroSlides.length) return;
    const next = [...heroSlides];
    const temp = next[index];
    next[index] = next[targetIndex];
    next[targetIndex] = temp;
    updateRootField(
      'heroSlides',
      next.map((s, idx) => ({ ...s, displayOrder: idx }))
    );
  };

  // Feature Management
  const features = draft?.features || [];
  const handleAddFeature = () => {
    const newFeat = {
      title: 'New Feature Title',
      description: 'Feature description explaining the capability.',
      iconKey: 'Sparkles',
      category: 'Academics',
      badge: '',
      displayOrder: features.length,
      isActive: true,
    };
    updateRootField('features', [...features, newFeat]);
  };

  const handleUpdateFeature = (index, field, value) => {
    const next = [...features];
    next[index] = { ...next[index], [field]: value };
    updateRootField('features', next);
  };

  const handleDeleteFeature = (index) => {
    updateRootField(
      'features',
      features.filter((_, i) => i !== index)
    );
  };

  // Showcase Management
  const showcases = draft?.showcases || [];
  const handleAddShowcase = () => {
    const newSc = {
      title: 'Admin Dashboard Overview',
      description: 'Central operational control interface',
      category: 'Dashboard',
      imageUrl: '/logo.png',
      displayOrder: showcases.length,
      isActive: true,
    };
    updateRootField('showcases', [...showcases, newSc]);
  };

  const handleUpdateShowcase = (index, field, value) => {
    const next = [...showcases];
    next[index] = { ...next[index], [field]: value };
    updateRootField('showcases', next);
  };

  const handleDeleteShowcase = (index) => {
    updateRootField(
      'showcases',
      showcases.filter((_, i) => i !== index)
    );
  };

  // Role Benefits Management
  const roles = draft?.roles || [];
  const handleUpdateRole = (index, field, value) => {
    const next = [...roles];
    next[index] = { ...next[index], [field]: value };
    updateRootField('roles', next);
  };

  const handleAddRoleBenefit = (roleIndex) => {
    const role = roles[roleIndex];
    const benefits = Array.isArray(role.benefits) ? role.benefits : [];
    handleUpdateRole(roleIndex, 'benefits', [...benefits, 'New benefit capability']);
  };

  const handleUpdateRoleBenefit = (roleIndex, benefitIndex, value) => {
    const role = roles[roleIndex];
    const benefits = [...(role.benefits || [])];
    benefits[benefitIndex] = value;
    handleUpdateRole(roleIndex, 'benefits', benefits);
  };

  const handleDeleteRoleBenefit = (roleIndex, benefitIndex) => {
    const role = roles[roleIndex];
    const benefits = (role.benefits || []).filter((_, i) => i !== benefitIndex);
    handleUpdateRole(roleIndex, 'benefits', benefits);
  };

  // How It Works Steps
  const steps = draft?.steps || [];
  const handleAddStep = () => {
    const newStep = {
      stepNumber: steps.length + 1,
      title: 'Next Step',
      description: 'Description of the step sequence.',
      iconKey: 'Rocket',
      displayOrder: steps.length,
      isActive: true,
    };
    updateRootField('steps', [...steps, newStep]);
  };

  const handleUpdateStep = (index, field, value) => {
    const next = [...steps];
    next[index] = { ...next[index], [field]: value };
    updateRootField('steps', next);
  };

  const handleDeleteStep = (index) => {
    updateRootField(
      'steps',
      steps
        .filter((_, i) => i !== index)
        .map((st, idx) => ({ ...st, stepNumber: idx + 1, displayOrder: idx }))
    );
  };

  // Promotions Management
  const promotions = draft?.promotions || [];
  const handleAddPromotion = () => {
    const newPromo = {
      title: '1 Month Free Trial Access',
      subtitle: 'Full Enterprise Capabilities Included',
      description: 'Sign up your tuition institute today and get the first month completely on us.',
      badge: 'Limited Time Offer',
      ctaText: 'Claim 1 Month Free',
      ctaUrl: '/register',
      mediaUrl: '',
      displayOrder: promotions.length,
      isActive: true,
    };
    updateRootField('promotions', [...promotions, newPromo]);
  };

  const handleUpdatePromotion = (index, field, value) => {
    const next = [...promotions];
    next[index] = { ...next[index], [field]: value };
    updateRootField('promotions', next);
  };

  const handleDeletePromotion = (index) => {
    updateRootField(
      'promotions',
      promotions.filter((_, i) => i !== index)
    );
  };

  // Plan Visibility Toggle (Pricing Tab)
  const handleTogglePlanLandingVisibility = (planId) => {
    setPlans((prev) =>
      prev.map((p) =>
        p.id === planId ? { ...p, showOnLandingPage: !p.showOnLandingPage } : p
      )
    );
  };

  // Testimonials Management
  const testimonials = draft?.testimonials || [];
  const handleAddTestimonial = () => {
    const newT = {
      name: 'Educator Name',
      institute: 'Institute Name',
      role: 'Principal / Director',
      quote: 'EduNexa streamlined our student records and examination marking remarkably.',
      photoUrl: '',
      rating: 5,
      displayOrder: testimonials.length,
      isActive: true,
    };
    updateRootField('testimonials', [...testimonials, newT]);
  };

  const handleUpdateTestimonial = (index, field, value) => {
    const next = [...testimonials];
    next[index] = { ...next[index], [field]: value };
    updateRootField('testimonials', next);
  };

  const handleDeleteTestimonial = (index) => {
    updateRootField(
      'testimonials',
      testimonials.filter((_, i) => i !== index)
    );
  };

  // FAQ Management
  const faqs = draft?.faqs || [];
  const handleAddFaq = () => {
    const newFaq = {
      question: 'Frequently Asked Question',
      answer: 'Answer text providing guidance to institutes or parents.',
      category: 'General',
      displayOrder: faqs.length,
      isActive: true,
    };
    updateRootField('faqs', [...faqs, newFaq]);
  };

  const handleUpdateFaq = (index, field, value) => {
    const next = [...faqs];
    next[index] = { ...next[index], [field]: value };
    updateRootField('faqs', next);
  };

  const handleDeleteFaq = (index) => {
    updateRootField(
      'faqs',
      faqs.filter((_, i) => i !== index)
    );
  };

  // Build structured preview payload matching LandingPage's public API contract
  const previewPayload = useMemo(() => {
    if (!draft) return null;
    const now = new Date();
    return {
      version: draft.version || 1,
      brandTagline: draft.brandTagline,
      sectionsConfig: draft.sectionsConfig || [],
      seo: {
        title: draft.seoTitle,
        description: draft.seoDescription,
        keywords: draft.seoKeywords,
        canonicalUrl: draft.canonicalUrl,
        ogTitle: draft.ogTitle,
        ogDescription: draft.ogDescription,
        ogImage: draft.ogImage,
      },
      heroSlides: (draft.heroSlides || []).filter((s) => s.isActive !== false),
      features: (draft.features || []).filter((f) => f.isActive !== false),
      showcases: (draft.showcases || []).filter((sc) => sc.isActive !== false),
      roles: (draft.roles || []).filter((r) => r.isActive !== false),
      steps: (draft.steps || []).filter((st) => st.isActive !== false),
      promotions: (draft.promotions || []).filter((p) => {
        if (p.isActive === false) return false;
        if (p.startDate && new Date(p.startDate) > now) return false;
        if (p.endDate && new Date(p.endDate) < now) return false;
        return true;
      }),
      pricing: (plans || [])
        .filter((p) => p.isActive !== false && p.showOnLandingPage !== false)
        .map((p) => ({
          ...p,
          limits: p.limits || {},
          features: p.features || [],
        })),
      testimonials: (draft.testimonials || []).filter(
        (t) => t.isActive !== false && t.name?.trim() && t.quote?.trim()
      ),
      faqs: (draft.faqs || []).filter((q) => q.isActive !== false),
      cta: {
        headline: draft.ctaHeadline,
        description: draft.ctaDescription,
        primaryText: draft.ctaPrimaryText,
        primaryUrl: draft.ctaPrimaryUrl,
        secondaryText: draft.ctaSecondaryText,
        secondaryUrl: draft.ctaSecondaryUrl,
      },
      footer: {
        description: draft.footerDescription,
        email: draft.footerEmail,
        phone: draft.footerPhone,
        whatsapp: draft.footerWhatsapp,
        address: draft.footerAddress,
        termsUrl: draft.termsUrl,
        privacyUrl: draft.privacyUrl,
        copyrightText: draft.copyrightText,
      },
    };
  }, [draft, plans]);

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-amber-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-slate-500">Loading Landing Page CMS...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto p-3 sm:p-6 lg:p-8 space-y-6 min-w-0 overflow-x-hidden">
      {/* Top Header & Publishing Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Landing Page CMS
            </h1>
            <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-amber-50 text-amber-900 border border-amber-200">
              Draft Version {draft?.version || 1}
            </span>
            {liveMetadata && (
              <span className="inline-flex px-2.5 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
                Live v{liveMetadata.version}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Control live public landing sections, hero carousel slides, and subscription pricing.
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPreviewModal(true)}
            disabled={!draft}
            className="px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 transition-all duration-150 ease-out active:scale-[0.98] flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Eye className="w-4 h-4 text-slate-500" />
            <span>Preview Draft</span>
          </button>

          <button
            type="button"
            onClick={() => handleSaveDraft()}
            disabled={saving || publishing || !draft}
            className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-slate-900 hover:bg-slate-800 text-white transition-all duration-150 ease-out active:scale-[0.98] flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4 text-[#FFD978]" />
            <span>{saving ? 'Saving...' : 'Save Draft'}</span>
          </button>

          <button
            type="button"
            onClick={handlePublish}
            disabled={saving || publishing || !draft}
            className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 border border-amber-300/80 transition-all duration-150 ease-out active:scale-[0.98] flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{publishing ? 'Publishing...' : 'Publish to Live'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {successMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={fetchDraftData}
            className="px-2.5 py-1 rounded-md bg-white border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Tabbed Navigation Strip (Clean wrapping on all viewports) */}
      <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-slate-200 text-xs sm:text-sm">
        {CMS_TABS.map((tab) => {
          const IconComp = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap flex items-center gap-1.5 font-semibold transition-all duration-150 ease-out border cursor-pointer ${
                isActive
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <IconComp className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#FFD978]' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT AREA */}
      <div className="space-y-6">
        {/* ========================================================= */}
        {/* 1. OVERVIEW & SECTION ORDERING TAB */}
        {/* ========================================================= */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <GlassCard padding="p-6" className="space-y-4">
              <h3 className="text-lg font-bold text-slate-900">Brand Tagline</h3>
              <input
                type="text"
                value={draft?.brandTagline || ''}
                onChange={(e) => updateRootField('brandTagline', e.target.value)}
                placeholder="e.g. Next-Gen Multi-Institute Education Platform"
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-400"
              />
            </GlassCard>

            <GlassCard padding="p-6" className="space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Global Section Ordering & Visibility
                </h3>
                <p className="text-xs text-slate-500">
                  Reorder or toggle visibility for sections rendered on the public landing page.
                </p>
              </div>

              <div className="space-y-2.5">
                {sectionsConfig.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                      <span className="w-6 h-6 rounded-md bg-slate-100 border border-slate-200 font-mono text-xs font-semibold flex items-center justify-center text-slate-600 shrink-0 mt-0.5 sm:mt-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 break-words">{sec.name}</p>
                        <p className="text-[11px] font-mono text-slate-500 break-all">ID: {sec.id}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-end sm:justify-start gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleToggleSection(idx)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          sec.enabled
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                      >
                        {sec.enabled ? 'Visible' : 'Hidden'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMoveSection(idx, -1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-30 cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMoveSection(idx, 1)}
                        disabled={idx === sectionsConfig.length - 1}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-30 cursor-pointer"
                        title="Move Down"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        )}

        {/* ========================================================= */}
        {/* 2. HERO CAROUSEL TAB */}
        {/* ========================================================= */}
        {activeTab === 'hero' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900">Hero Carousel Slides</h3>
                <p className="text-xs text-slate-500">
                  Multiple dynamic slides rotate automatically every 6 seconds on the landing page.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddSlide}
                className="self-start sm:self-auto px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 flex items-center gap-1.5 border border-amber-300 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Slide</span>
              </button>
            </div>

            <div className="space-y-4">
              {heroSlides.map((slide, idx) => (
                <GlassCard key={idx} padding="p-4 sm:p-6" className="space-y-4 relative min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-md bg-amber-100 text-amber-900 font-semibold text-xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-semibold text-slate-800 break-words min-w-0">
                        Slide {idx + 1}: {slide.headline || 'Untitled'}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 shrink-0">
                      <button
                        onClick={() => handleUpdateSlide(idx, 'isActive', !slide.isActive)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                          slide.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {slide.isActive ? 'Active' : 'Inactive'}
                      </button>
                      <button
                        onClick={() => handleMoveSlide(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 rounded-md border border-slate-200 text-slate-600 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleMoveSlide(idx, 1)}
                        disabled={idx === heroSlides.length - 1}
                        className="p-1 rounded-md border border-slate-200 text-slate-600 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteSlide(idx)}
                        className="p-1 rounded-md text-rose-600 hover:bg-rose-50"
                        title="Delete Slide"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Headline *</label>
                      <input
                        type="text"
                        value={slide.headline || ''}
                        onChange={(e) => handleUpdateSlide(idx, 'headline', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Highlight Text</label>
                      <input
                        type="text"
                        value={slide.highlightText || ''}
                        onChange={(e) => handleUpdateSlide(idx, 'highlightText', e.target.value)}
                        placeholder="e.g. Next-Gen OS"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Badge</label>
                      <input
                        type="text"
                        value={slide.badge || ''}
                        onChange={(e) => handleUpdateSlide(idx, 'badge', e.target.value)}
                        placeholder="e.g. Enterprise-Grade SaaS"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="font-bold text-slate-700 block mb-1">Media URL (Image or Video)</label>
                      <input
                        type="text"
                        value={slide.mediaUrl || ''}
                        onChange={(e) => handleUpdateSlide(idx, 'mediaUrl', e.target.value)}
                        placeholder="/api/landing-cms/media/... or paste from Media Library"
                        className="w-full min-w-0 px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 text-sm"
                      />
                      {slide.mediaUrl && (
                        <div className="mt-2 w-full h-36 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                          {failedImages[`slide-${idx}-${slide.mediaUrl}`] ? (
                            <span className="text-xs text-slate-500 px-3 text-center">Preview unavailable for this URL</span>
                          ) : (
                            <img
                              src={resolveMediaUrl(slide.mediaUrl)}
                              alt={slide.headline || `Slide ${idx + 1}`}
                              className="w-full h-full object-cover"
                              onError={() => markImageFailed(`slide-${idx}-${slide.mediaUrl}`)}
                            />
                          )}
                        </div>
                      )}
                    </div>
                    <div className="md:col-span-2">
                      <label className="font-bold text-slate-700 block mb-1">Subtitle</label>
                      <textarea
                        rows={2}
                        value={slide.subtitle || ''}
                        onChange={(e) => handleUpdateSlide(idx, 'subtitle', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">CTA 1 Text</label>
                      <input
                        type="text"
                        value={slide.cta1Text || ''}
                        onChange={(e) => handleUpdateSlide(idx, 'cta1Text', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">CTA 1 URL</label>
                      <input
                        type="text"
                        value={slide.cta1Url || ''}
                        onChange={(e) => handleUpdateSlide(idx, 'cta1Url', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">CTA 2 Text</label>
                      <input
                        type="text"
                        value={slide.cta2Text || ''}
                        onChange={(e) => handleUpdateSlide(idx, 'cta2Text', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">CTA 2 URL</label>
                      <input
                        type="text"
                        value={slide.cta2Url || ''}
                        onChange={(e) => handleUpdateSlide(idx, 'cta2Url', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm"
                      />
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 3. FEATURES TAB */}
        {/* ========================================================= */}
        {activeTab === 'features' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900">Feature Cards</h3>
                <p className="text-xs text-slate-500">
                  Manage capabilities displayed in the key features section.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddFeature}
                className="self-start sm:self-auto px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 flex items-center gap-1.5 border border-amber-300 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Feature</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {features.map((feat, idx) => (
                <GlassCard key={idx} padding="p-5" className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-700">Feature #{idx + 1}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleUpdateFeature(idx, 'isActive', !feat.isActive)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          feat.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {feat.isActive ? 'Active' : 'Hidden'}
                      </button>
                      <button
                        onClick={() => handleDeleteFeature(idx)}
                        className="p-1 rounded text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Title</label>
                      <input
                        type="text"
                        value={feat.title || ''}
                        onChange={(e) => handleUpdateFeature(idx, 'title', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Description</label>
                      <textarea
                        rows={2}
                        value={feat.description || ''}
                        onChange={(e) => handleUpdateFeature(idx, 'description', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Icon</label>
                        <select
                          value={feat.iconKey || 'Sparkles'}
                          onChange={(e) => handleUpdateFeature(idx, 'iconKey', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                        >
                          {AVAILABLE_ICONS.map((ic) => (
                            <option key={ic} value={ic}>
                              {ic}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Category</label>
                        <input
                          type="text"
                          value={feat.category || ''}
                          onChange={(e) => handleUpdateFeature(idx, 'category', e.target.value)}
                          placeholder="e.g. Core Administration"
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 4. SHOWCASE TAB */}
        {/* ========================================================= */}
        {activeTab === 'showcase' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900">Product Interface Showcases</h3>
                <p className="text-xs text-slate-500">
                  Screenshots of actual EduNexa interfaces shown inside device mockups.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddShowcase}
                className="self-start sm:self-auto px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 flex items-center gap-1.5 border border-amber-300 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Showcase</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {showcases.map((sc, idx) => (
                <GlassCard key={idx} padding="p-5" className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-700">Showcase #{idx + 1}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleUpdateShowcase(idx, 'isActive', !sc.isActive)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          sc.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {sc.isActive ? 'Active' : 'Hidden'}
                      </button>
                      <button
                        onClick={() => handleDeleteShowcase(idx)}
                        className="p-1 rounded text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Title</label>
                      <input
                        type="text"
                        value={sc.title || ''}
                        onChange={(e) => handleUpdateShowcase(idx, 'title', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Image URL</label>
                      <input
                        type="text"
                        value={sc.imageUrl || ''}
                        onChange={(e) => handleUpdateShowcase(idx, 'imageUrl', e.target.value)}
                        placeholder="URL or paste from Media Library"
                        className="w-full min-w-0 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs"
                      />
                      {sc.imageUrl && (
                        <div className="mt-2 w-full h-40 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                          {failedImages[`showcase-${idx}-${sc.imageUrl}`] ? (
                            <span className="text-xs text-slate-500 px-3 text-center">Preview unavailable for this URL</span>
                          ) : (
                            <img
                              src={resolveMediaUrl(sc.imageUrl)}
                              alt={sc.title || `Showcase ${idx + 1}`}
                              className="w-full h-40 object-cover rounded-lg bg-slate-100"
                              loading="lazy"
                              onError={() => markImageFailed(`showcase-${idx}-${sc.imageUrl}`)}
                            />
                          )}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Category</label>
                      <input
                        type="text"
                        value={sc.category || ''}
                        onChange={(e) => handleUpdateShowcase(idx, 'category', e.target.value)}
                        placeholder="e.g. Dashboard"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                      />
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 5. ROLE PORTALS TAB */}
        {/* ========================================================= */}
        {activeTab === 'roles' && (
          <div className="space-y-6">
            <h3 className="text-lg font-bold text-slate-900">Role Capabilities & Benefits</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {roles.map((r, roleIdx) => (
                <GlassCard key={r.id || roleIdx} padding="p-6" className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
                      {r.roleKey}
                    </span>
                    <span className="text-xs text-slate-400 font-semibold">{r.title}</span>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Display Title</label>
                      <input
                        type="text"
                        value={r.title || ''}
                        onChange={(e) => handleUpdateRole(roleIdx, 'title', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Description</label>
                      <textarea
                        rows={2}
                        value={r.description || ''}
                        onChange={(e) => handleUpdateRole(roleIdx, 'description', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                      />
                    </div>

                    {/* Bullet Benefits */}
                    <div className="space-y-2 pt-2">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-slate-700">Bullet Benefits</label>
                        <button
                          onClick={() => handleAddRoleBenefit(roleIdx)}
                          className="text-[11px] font-bold text-amber-700 hover:text-amber-800"
                        >
                          + Add Bullet
                        </button>
                      </div>

                      {(r.benefits || []).map((b, bIdx) => (
                        <div key={bIdx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={b}
                            onChange={(e) =>
                              handleUpdateRoleBenefit(roleIdx, bIdx, e.target.value)
                            }
                            className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                          />
                          <button
                            onClick={() => handleDeleteRoleBenefit(roleIdx, bIdx)}
                            className="p-1 rounded text-rose-600 hover:bg-rose-50"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 6. HOW IT WORKS TAB */}
        {/* ========================================================= */}
        {activeTab === 'how_it_works' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900">How It Works Steps</h3>
                <p className="text-xs text-slate-500">
                  Sequential onboarding steps shown on the landing page.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddStep}
                className="self-start sm:self-auto px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 flex items-center gap-1.5 border border-amber-300 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Step</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {steps.map((st, idx) => (
                <GlassCard key={idx} padding="p-5" className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="w-6 h-6 rounded-md bg-amber-100 font-bold text-xs flex items-center justify-center text-amber-900">
                      {st.stepNumber || idx + 1}
                    </span>
                    <button
                      onClick={() => handleDeleteStep(idx)}
                      className="p-1 rounded text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Title</label>
                      <input
                        type="text"
                        value={st.title || ''}
                        onChange={(e) => handleUpdateStep(idx, 'title', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Description</label>
                      <textarea
                        rows={3}
                        value={st.description || ''}
                        onChange={(e) => handleUpdateStep(idx, 'description', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                      />
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 7. PROMOTIONS TAB */}
        {/* ========================================================= */}
        {activeTab === 'promotion' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900">Promotions & Campaign Banners</h3>
                <p className="text-xs text-slate-500">
                  Create promotional banners with optional start and end dates (auto-expires when
                  finished).
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddPromotion}
                className="self-start sm:self-auto px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 flex items-center gap-1.5 border border-amber-300 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Promotion</span>
              </button>
            </div>

            {promotions.length === 0 ? (
              <GlassCard padding="p-8" className="text-center text-slate-500 text-sm">
                No active promotional campaigns. Click "Add Promotion" to create one.
              </GlassCard>
            ) : (
              <div className="space-y-4">
                {promotions.map((p, idx) => (
                  <GlassCard key={idx} padding="p-6" className="space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <span className="font-bold text-slate-800 text-sm">
                        Promotion #{idx + 1}: {p.title || 'Untitled'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleUpdatePromotion(idx, 'isActive', !p.isActive)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                            p.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {p.isActive ? 'Active' : 'Inactive'}
                        </button>
                        <button
                          onClick={() => handleDeletePromotion(idx)}
                          className="p-1 rounded text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Title *</label>
                        <input
                          type="text"
                          value={p.title || ''}
                          onChange={(e) => handleUpdatePromotion(idx, 'title', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Subtitle</label>
                        <input
                          type="text"
                          value={p.subtitle || ''}
                          onChange={(e) => handleUpdatePromotion(idx, 'subtitle', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Badge</label>
                        <input
                          type="text"
                          value={p.badge || ''}
                          onChange={(e) => handleUpdatePromotion(idx, 'badge', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">CTA Text</label>
                        <input
                          type="text"
                          value={p.ctaText || ''}
                          onChange={(e) => handleUpdatePromotion(idx, 'ctaText', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">CTA URL</label>
                        <input
                          type="text"
                          value={p.ctaUrl || ''}
                          onChange={(e) => handleUpdatePromotion(idx, 'ctaUrl', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">End Date (Auto-Expire)</label>
                        <input
                          type="date"
                          value={p.endDate ? p.endDate.split('T')[0] : ''}
                          onChange={(e) => handleUpdatePromotion(idx, 'endDate', e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                        />
                      </div>
                    </div>
                  </GlassCard>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* 8. PRICING PLANS TAB (REUSES EXISTING SUBSCRIPTION) */}
        {/* ========================================================= */}
        {activeTab === 'pricing' && (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
              <strong>Dynamic Architecture Note:</strong> Landing page pricing is directly tied to
              existing EduNexa <code>SubscriptionPlan</code> records. Toggle which active plans are
              visible on the public landing page below.
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {plans.map((p) => (
                <GlassCard key={p.id} padding="p-6" className="space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <h4 className="font-extrabold text-slate-900 text-base">{p.name}</h4>
                    <button
                      onClick={() => handleTogglePlanLandingVisibility(p.id)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                        p.showOnLandingPage !== false
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {p.showOnLandingPage !== false ? 'Shown on Landing' : 'Hidden on Landing'}
                    </button>
                  </div>

                  <div className="space-y-2 text-xs text-slate-600">
                    <div className="flex justify-between">
                      <span>Price:</span>
                      <span className="font-bold text-slate-900">
                        {p.currency} {p.price.toLocaleString()} / {p.duration}{' '}
                        {p.durationType.toLowerCase()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>System Status:</span>
                      <span className="font-bold">{p.isActive ? 'Active' : 'Inactive'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Popular Highlight:</span>
                      <span className="font-bold">{p.isPopular ? 'Yes' : 'No'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Features Enabled:</span>
                      <span className="font-bold">{p.featuresCount} Features</span>
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 9. TESTIMONIALS TAB */}
        {/* ========================================================= */}
        {activeTab === 'testimonials' && (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700 text-xs leading-relaxed">
              <strong>Strict Production Rule:</strong> Never enter fake testimonials or fake
              ratings. If no real verified customer quotes are added here, the Testimonials section
              is automatically omitted from the public landing page.
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-lg font-semibold text-slate-900">Verified Testimonials</h3>
              <button
                type="button"
                onClick={handleAddTestimonial}
                className="self-start sm:self-auto px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 flex items-center gap-1.5 border border-amber-300 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Testimonial</span>
              </button>
            </div>

            {testimonials.length === 0 ? (
              <GlassCard padding="p-8" className="text-center text-slate-500 text-sm">
                No testimonials added yet. Section will stay hidden on public site.
              </GlassCard>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {testimonials.map((t, idx) => (
                  <GlassCard key={idx} padding="p-5" className="space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-700">Quote #{idx + 1}</span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleUpdateTestimonial(idx, 'isActive', !t.isActive)}
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            t.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {t.isActive ? 'Active' : 'Hidden'}
                        </button>
                        <button
                          onClick={() => handleDeleteTestimonial(idx)}
                          className="p-1 rounded text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Author Name *</label>
                        <input
                          type="text"
                          value={t.name || ''}
                          onChange={(e) => handleUpdateTestimonial(idx, 'name', e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="font-bold text-slate-700 block mb-1">Role</label>
                          <input
                            type="text"
                            value={t.role || ''}
                            onChange={(e) => handleUpdateTestimonial(idx, 'role', e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                          />
                        </div>
                        <div>
                          <label className="font-bold text-slate-700 block mb-1">Institute</label>
                          <input
                            type="text"
                            value={t.institute || ''}
                            onChange={(e) =>
                              handleUpdateTestimonial(idx, 'institute', e.target.value)
                            }
                            className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Quote</label>
                        <textarea
                          rows={2}
                          value={t.quote || ''}
                          onChange={(e) => handleUpdateTestimonial(idx, 'quote', e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                        />
                      </div>
                    </div>
                  </GlassCard>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* 10. FAQ TAB */}
        {/* ========================================================= */}
        {activeTab === 'faq' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900">FAQ Questions & Answers</h3>
                <p className="text-xs text-slate-500">
                  Manage accordion entries displayed on the landing page.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddFaq}
                className="self-start sm:self-auto px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 flex items-center gap-1.5 border border-amber-300 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add FAQ</span>
              </button>
            </div>

            <div className="space-y-3">
              {faqs.map((q, idx) => (
                <GlassCard key={idx} padding="p-5" className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-700">Question #{idx + 1}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleUpdateFaq(idx, 'isActive', !q.isActive)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          q.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {q.isActive ? 'Active' : 'Hidden'}
                      </button>
                      <button
                        onClick={() => handleDeleteFaq(idx)}
                        className="p-1 rounded text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Question</label>
                      <input
                        type="text"
                        value={q.question || ''}
                        onChange={(e) => handleUpdateFaq(idx, 'question', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Answer</label>
                      <textarea
                        rows={3}
                        value={q.answer || ''}
                        onChange={(e) => handleUpdateFaq(idx, 'answer', e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                      />
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* 11. CTA & FOOTER TAB */}
        {/* ========================================================= */}
        {activeTab === 'cta_footer' && (
          <div className="space-y-6">
            <GlassCard padding="p-6" className="space-y-4">
              <h3 className="text-lg font-bold text-slate-900">Final Call to Action (CTA)</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="md:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Headline</label>
                  <input
                    type="text"
                    value={draft?.ctaHeadline || ''}
                    onChange={(e) => updateRootField('ctaHeadline', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={draft?.ctaDescription || ''}
                    onChange={(e) => updateRootField('ctaDescription', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Primary Button Text</label>
                  <input
                    type="text"
                    value={draft?.ctaPrimaryText || ''}
                    onChange={(e) => updateRootField('ctaPrimaryText', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Primary Button URL</label>
                  <input
                    type="text"
                    value={draft?.ctaPrimaryUrl || ''}
                    onChange={(e) => updateRootField('ctaPrimaryUrl', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Secondary Button Text</label>
                  <input
                    type="text"
                    value={draft?.ctaSecondaryText || ''}
                    onChange={(e) => updateRootField('ctaSecondaryText', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Secondary Button URL</label>
                  <input
                    type="text"
                    value={draft?.ctaSecondaryUrl || ''}
                    onChange={(e) => updateRootField('ctaSecondaryUrl', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>
            </GlassCard>

            <GlassCard padding="p-6" className="space-y-4">
              <h3 className="text-lg font-bold text-slate-900">Footer Details & Contact Info</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="md:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Brand Description</label>
                  <textarea
                    rows={2}
                    value={draft?.footerDescription || ''}
                    onChange={(e) => updateRootField('footerDescription', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={draft?.footerEmail || ''}
                    onChange={(e) => updateRootField('footerEmail', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Contact Phone</label>
                  <input
                    type="text"
                    value={draft?.footerPhone || ''}
                    onChange={(e) => updateRootField('footerPhone', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">WhatsApp Number</label>
                  <input
                    type="text"
                    value={draft?.footerWhatsapp || ''}
                    onChange={(e) => updateRootField('footerWhatsapp', e.target.value)}
                    placeholder="+94 77 123 4567"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Address</label>
                  <input
                    type="text"
                    value={draft?.footerAddress || ''}
                    onChange={(e) => updateRootField('footerAddress', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Copyright Text</label>
                  <input
                    type="text"
                    value={draft?.copyrightText || ''}
                    onChange={(e) => updateRootField('copyrightText', e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                  />
                </div>
              </div>
            </GlassCard>
          </div>
        )}

        {/* ========================================================= */}
        {/* 12. SEO & META TAB */}
        {/* ========================================================= */}
        {activeTab === 'seo' && (
          <GlassCard padding="p-6" className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900">SEO & OpenGraph Configuration</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="md:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Page Meta Title</label>
                <input
                  type="text"
                  value={draft?.seoTitle || ''}
                  onChange={(e) => updateRootField('seoTitle', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold"
                />
              </div>
              <div className="md:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Meta Description</label>
                <textarea
                  rows={3}
                  value={draft?.seoDescription || ''}
                  onChange={(e) => updateRootField('seoDescription', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Keywords</label>
                <input
                  type="text"
                  value={draft?.seoKeywords || ''}
                  onChange={(e) => updateRootField('seoKeywords', e.target.value)}
                  placeholder="lms, education management, school system"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Canonical URL</label>
                <input
                  type="text"
                  value={draft?.canonicalUrl || ''}
                  onChange={(e) => updateRootField('canonicalUrl', e.target.value)}
                  placeholder="https://edunexa.lk"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm"
                />
              </div>
            </div>
          </GlassCard>
        )}

        {/* ========================================================= */}
        {/* 13. MEDIA LIBRARY TAB */}
        {/* ========================================================= */}
        {activeTab === 'media' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-slate-900">Cloudflare R2 Media Library</h3>
                <p className="text-xs text-slate-500">
                  Upload images and videos used across hero slides, showcases, and promotions.
                </p>
              </div>

              <label className="self-start sm:self-auto px-4 py-2 rounded-lg text-xs font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 cursor-pointer flex items-center gap-1.5 border border-amber-300 shrink-0">
                <Upload className="w-4 h-4" />
                <span>{mediaUploading ? 'Uploading...' : 'Upload Asset'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,.jpg,.jpeg,.png,.webp,.mp4,.webm"
                  onChange={handleMediaUpload}
                  disabled={mediaUploading}
                  className="hidden"
                />
              </label>
            </div>

            {mediaList.length === 0 ? (
              <GlassCard padding="p-8 sm:p-12" className="text-center space-y-3">
                <ImageIcon className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-500">
                  No assets uploaded yet. Upload images (JPEG, PNG, WebP up to 10MB) or MP4/WebM videos (up to
                  50MB). SVG uploads are disabled for security.
                </p>
              </GlassCard>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {mediaList.map((m) => {
                  const isVid = m.mediaType === 'VIDEO';
                  const resolvedSrc = resolveMediaUrl(m.url);
                  const imgFailed = Boolean(failedImages[`media-${m.id}`]);
                  return (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5 min-w-0 flex flex-col justify-between"
                    >
                      <div className="w-full h-40 rounded-lg overflow-hidden bg-slate-100 border border-slate-200/70 relative flex items-center justify-center">
                        {isVid ? (
                          <div className="flex flex-col items-center text-slate-700 gap-1">
                            <Video className="w-8 h-8 text-amber-600" />
                            <span className="text-[10px] font-semibold uppercase">Video</span>
                          </div>
                        ) : imgFailed ? (
                          <div className="flex flex-col items-center justify-center text-slate-400 gap-1.5 p-3 text-center">
                            <ImageIcon className="w-7 h-7 text-slate-300" />
                            <span className="text-[11px] font-medium">Preview unavailable</span>
                          </div>
                        ) : (
                          <img
                            src={resolvedSrc}
                            alt={m.originalName}
                            className="w-full h-40 object-cover rounded-lg bg-slate-100"
                            loading="lazy"
                            onError={() => markImageFailed(`media-${m.id}`)}
                          />
                        )}
                      </div>

                      <div className="space-y-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate" title={m.originalName}>
                          {m.originalName}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {(m.sizeBytes / 1024).toFixed(0)} KB • {m.mimeType}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleCopyUrl(m.url, m.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedMediaKey === m.id ? 'Copied!' : 'Copy URL'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteMedia(m.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                          title="Delete asset"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* DRAFT PREVIEW MODAL */}
      {showPreviewModal && previewPayload && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 flex flex-col overflow-hidden">
          {/* Top Bar for Preview Exit */}
          <div className="px-6 py-3 bg-slate-950 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#FFD978]" />
              <span className="text-xs sm:text-sm font-semibold">
                Live Draft Preview (Visitors do not see these changes until published)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowPreviewModal(false)}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Exit Preview</span>
            </button>
          </div>

          {/* Render Landing Page with Structured Draft Preview Data */}
          <div className="flex-1 min-h-0 overflow-y-auto bg-white">
            <LandingPage previewData={previewPayload} />
          </div>
        </div>
      )}
    </div>
  );
}
