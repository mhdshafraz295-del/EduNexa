import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { apiRequest } from '../../services/api';
import { updateAppBadge } from '../../utils/appBadge';
import EduNexaLogo from '../common/EduNexaLogo';
import InstituteBrandingHeader from '../common/InstituteBrandingHeader';
import AdminAiWidget from '../admin/AdminAiWidget';
import AgentBhaiMascot from '../admin/AgentBhaiMascot';
import NotificationToggleButton from '../common/NotificationToggleButton';
import {
  LayoutDashboard,
  GraduationCap,
  Users,
  Receipt,
  CreditCard,
  Settings,
  LogOut,
  Menu,
  X,
  Calendar,
  UserCheck,
  AlertTriangle,
  ArrowRight,
  Award,
  Image as GalleryIcon,
  MessageSquare,
  Gift,
  Info,
  BookOpen,
  Vote,
  Send,
} from 'lucide-react';

export default function InstituteLayout() {
  const { user, institute, logout } = useAuth();
  const { hasFeature, isExpiringSoon, daysRemaining } = useSubscription();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadCommunity, setUnreadCommunity] = useState(0);

  // Sync Community unread count on mount + live custom events from CommunityWorkspace
  useEffect(() => {
    let active = true;
    const loadCommunityUnread = async () => {
      try {
        const res = await apiRequest('/groups');
        if (active && res?.success) {
          const total =
            typeof res.totalUnread === 'number'
              ? res.totalUnread
              : (res.data || []).reduce((sum, g) => sum + (g.unreadCount || 0), 0);
          setUnreadCommunity(total);
        }
      } catch {}
    };
    loadCommunityUnread();
    const onUnreadEvt = (e) => {
      if (typeof e?.detail?.totalUnread === 'number') {
        setUnreadCommunity(e.detail.totalUnread);
      }
    };
    window.addEventListener('edunexa:community-unread', onUnreadEvt);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') loadCommunityUnread();
    }, 15000);
    return () => {
      active = false;
      window.removeEventListener('edunexa:community-unread', onUnreadEvt);
      clearInterval(interval);
    };
  }, []);

  // Fetch unread count if feature enabled
  useEffect(() => {
    if (!hasFeature('INTERNAL_MESSAGES')) return;

    let isMounted = true;
    const fetchUnread = async () => {
      try {
        const res = await apiRequest('/messages/unread-count');
        if (res.success && isMounted) {
          const count = res.unreadCount || 0;
          setUnreadMessages(count);
          updateAppBadge(count);
        }
      } catch {
        // non-blocking
      }
    };

    fetchUnread();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchUnread();
      }
    }, 20000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [hasFeature, location.pathname]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Lock body scroll and listen for Escape key when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e) => {
        if (e.key === 'Escape') setMobileMenuOpen(false);
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = '';
        window.removeEventListener('keydown', handleKeyDown);
      };
    } else {
      document.body.style.overflow = '';
    }
  }, [mobileMenuOpen]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const allNavItems = [
    { label: 'Dashboard', path: '/admin', icon: LayoutDashboard, end: true },
    { label: 'Subscription & Billing', path: '/admin/subscription', icon: CreditCard },
    { label: 'Referral Rewards', path: '/admin/referrals', icon: Gift },
    { label: 'Academics Hub', path: '/admin/academic', icon: GraduationCap },
    { label: 'Timetable & Classes', path: '/admin/timetable', icon: Calendar, feature: 'TIMETABLE' },
    { label: 'Attendance', path: '/admin/attendance', icon: UserCheck, feature: 'ATTENDANCE' },
    { label: 'Exams / Live Exams', path: '/admin/exams', icon: Award, feature: 'ONLINE_EXAMS' },
    { label: 'Study Notes & Tutes', path: '/admin/study-materials', icon: BookOpen, feature: 'STUDY_MATERIALS' },
    { label: 'Polls & Voting', path: '/admin/polls', icon: Vote, feature: 'POLLS' },
    { label: 'Gallery Management', path: '/admin/gallery', icon: GalleryIcon, feature: 'GALLERY' },
    { label: 'Messages', path: '/admin/messages', icon: MessageSquare, feature: 'INTERNAL_MESSAGES', badge: unreadMessages },
    { label: 'SMS Broadcast', path: '/admin/sms', icon: Send },
    { label: 'Connect Auto-Pilot', path: '/admin/connect-autopilot', isMascot: true },
    { label: 'Community & Stories', path: '/admin/community', icon: Users, badge: unreadCommunity },
    { label: 'Students Directory', path: '/admin/students', icon: Users, feature: 'STUDENT_MANAGEMENT' },
    { label: 'Teachers & Faculty', path: '/admin/teachers', icon: Users, feature: 'TEACHER_MANAGEMENT' },
    { label: 'Parent Management', path: '/admin/parents', icon: Users, feature: 'PARENT_PORTAL' },
    { label: 'Invoices & Fees', path: '/admin/invoices', icon: Receipt, feature: 'INVOICES' },
    { label: 'Institute Profile & Settings', path: '/admin/settings', icon: Settings },
    { label: 'About EduNexa', path: '/admin/about', icon: Info },
  ];

  const navItems = allNavItems.filter((item) => {
    if (!item.feature) return true;
    return hasFeature(item.feature);
  });

  return (
    <div className="h-screen w-full flex flex-col md:flex-row overflow-hidden bg-[#F8F7F4]">
      {/* Mobile Top Header */}
      <div className="md:hidden shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white border-b border-slate-200 z-40">
        <div className="min-w-0 shrink">
          <EduNexaLogo size="sm" />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 whitespace-nowrap shrink-0">
            {institute?.code || 'EDU'}
          </span>
          <NotificationToggleButton compact />
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 transition-colors duration-150 ease-out shrink-0"
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Backdrop Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 md:hidden transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar (Desktop + Mobile Drawer) */}
      <aside
        style={{ backgroundColor: '#ffffff' }}
        className={`fixed inset-y-0 left-0 md:static h-full z-50 w-72 max-w-[85vw] md:w-68 bg-white opacity-100 border-r border-slate-200 flex flex-col shrink-0 transition-transform duration-200 ease-out ${
          mobileMenuOpen ? 'translate-x-0 shadow-lg md:shadow-none' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="p-4 md:p-5 flex-1 min-h-0 overflow-y-auto space-y-5">
          {/* Platform Brand Header */}
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <EduNexaLogo size="sm" />
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200">
                Admin
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="md:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                aria-label="Close navigation drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Institute Tenant Card */}
          <InstituteBrandingHeader institute={institute} variant="card" />

          {/* Navigation Links */}
          <nav className="space-y-0.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 py-1.5">
              Management Portal
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2 rounded-lg text-xs md:text-[13px] transition-all duration-150 ease-out border ${
                      isActive
                        ? 'bg-amber-50 text-slate-900 font-semibold border-amber-200/80'
                        : 'text-slate-600 font-medium border-transparent hover:bg-slate-50 hover:text-slate-900'
                    }`
                  }
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.isMascot ? (
                      <span className="w-5 h-5 -ml-0.5 inline-flex items-center justify-center shrink-0 overflow-hidden">
                        <AgentBhaiMascot state="idle" size="xs" />
                      </span>
                    ) : (
                      <Icon className="w-4 h-4 shrink-0" />
                    )}
                    <span className="truncate">{item.label}</span>
                  </div>
                  {Boolean(item.badge && item.badge > 0) && (
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#FFD978] text-slate-900 rounded-md border border-amber-300 shrink-0">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* User Profile & Logout */}
        <div className="shrink-0 p-4 border-t border-slate-200 bg-white">
          <div className="flex items-center gap-3 px-2 py-1.5 mb-2">
            <div className="w-8 h-8 rounded-lg bg-[#FFD978] border border-amber-300/80 text-slate-900 flex items-center justify-center font-semibold text-xs shrink-0">
              {user?.name?.slice(0, 2).toUpperCase() || 'AD'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{user?.name || user?.username}</p>
              <p className="text-[11px] text-slate-500 truncate">Administrator</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-all duration-150 ease-out cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main
        className={`flex-1 min-w-0 h-full flex flex-col overflow-x-hidden bg-[#F8F7F4] ${
          location.pathname === '/admin/messages' || location.pathname === '/admin/community'
            ? 'overflow-hidden'
            : 'overflow-y-auto'
        }`}
      >
        {/* Expiry Warning Banner (7 days or less remaining) */}
        {isExpiringSoon() && user?.role === 'ADMIN' && (
          <div className="shrink-0 bg-amber-50 border-b border-amber-200 text-amber-950 px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-medium">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Subscription expires in <strong>{daysRemaining()} days</strong>. Renew now to avoid feature locking.
              </span>
            </div>
            <button
              onClick={() => navigate('/admin/subscription')}
              className="px-3 py-1.5 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-all duration-150 ease-out active:scale-[0.98] font-semibold text-[11px] inline-flex items-center gap-1 shrink-0 self-start sm:self-auto cursor-pointer"
            >
              <span>Renew Subscription</span>
              <ArrowRight className="w-3 h-3 text-[#FFD978]" />
            </button>
          </div>
        )}

        {/* Sticky Desktop Header */}
        <header className="hidden md:flex shrink-0 items-center justify-between px-8 h-16 bg-white border-b border-slate-200 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-slate-900 tracking-tight truncate">{institute?.name}</h1>
              <p className="text-xs text-slate-500 truncate">EduNexa Multi-Institute Tenant Environment</p>
            </div>
            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-slate-50 text-slate-700 border border-slate-200 shrink-0">
              {institute?.code}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <NotificationToggleButton />
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Active Workspace</span>
            </div>
          </div>
        </header>

        {/* Routed Page Content */}
        <div
          className={
            location.pathname === '/admin/messages' || location.pathname === '/admin/community'
              ? 'p-0 md:p-4 flex-1 min-h-0 flex flex-col w-full max-w-7xl mx-auto min-w-0 overflow-hidden'
              : 'p-4 md:p-8 flex-1 w-full max-w-7xl mx-auto min-w-0'
          }
        >
          <Outlet />
        </div>
      </main>

      {/* Admin-Only Floating AI Operations Agent */}
      <AdminAiWidget />
    </div>
  );
}
