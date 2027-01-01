import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import EduNexaLogo from '../common/EduNexaLogo';
import {
  LayoutDashboard,
  Building2,
  Users,
  CreditCard,
  LogOut,
  Menu,
  X,
  Shield,
  Megaphone,
  Gift,
  Layers,
  Globe,
  Compass,
  Sparkles,
} from 'lucide-react';

export default function SuperAdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  const navItems = [
    { label: 'Dashboard', path: '/super-admin', icon: LayoutDashboard, end: true },
    { label: 'Institutes Directory', path: '/super-admin/institutes', icon: Building2 },
    { label: 'Landing Page CMS', path: '/super-admin/landing-cms', icon: Globe },
    { label: 'About Page CMS', path: '/super-admin/platform-cms', icon: Layers },
    { label: 'Platform Announcements', path: '/super-admin/announcements', icon: Megaphone },
    { label: 'Referral Campaigns', path: '/super-admin/referral-campaigns', icon: Gift },
    { label: 'Subscription Plans', path: '/super-admin/plans', icon: CreditCard },
    { label: 'Subscriptions & Approvals', path: '/super-admin/subscriptions', icon: Shield },
    { label: 'AI Credits & Plans', path: '/super-admin/ai-credits', icon: Sparkles },
    { label: 'Payment Settings', path: '/super-admin/payment-settings', icon: Building2 },
    { label: 'EduNexa Connect', path: '/super-admin/connect', icon: Compass },
    { label: 'Platform Users', path: '/super-admin/users', icon: Users },
  ];

  return (
    <div className="h-screen w-full flex flex-col md:flex-row overflow-hidden bg-[#F8F7F4]">
      {/* Mobile Top Bar */}
      <div className="md:hidden shrink-0 flex items-center justify-between px-4 py-3 bg-white border-b border-slate-200 z-40">
        <EduNexaLogo size="sm" />
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors duration-150 ease-out"
          aria-label="Toggle platform menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Backdrop Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 md:hidden transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        style={{ backgroundColor: '#ffffff' }}
        className={`fixed inset-y-0 left-0 md:static h-full z-50 w-72 max-w-[85vw] md:w-68 bg-white opacity-100 border-r border-slate-200 flex flex-col shrink-0 transition-transform duration-200 ease-out ${
          mobileMenuOpen ? 'translate-x-0 shadow-lg md:shadow-none' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="p-4 md:p-5 flex-1 min-h-0 overflow-y-auto space-y-5">
          {/* Platform Header & Official Logo */}
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <EduNexaLogo size="sm" />
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-900 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                <Shield className="w-3 h-3 text-amber-700" />
                Super Admin
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="md:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                aria-label="Close menu drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-0.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 py-1.5">
              Platform Governance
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
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </div>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* User Info & Logout Footer */}
        <div className="shrink-0 p-4 border-t border-slate-200 bg-white">
          <div className="flex items-center gap-3 px-2 py-1.5 mb-2">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-[#FFD978] flex items-center justify-center font-semibold text-xs shrink-0">
              SA
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{user?.name || user?.username}</p>
              <p className="text-[11px] text-slate-500 truncate">Platform Super Admin</p>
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
      <main className="flex-1 min-w-0 h-full flex flex-col overflow-y-auto overflow-x-hidden bg-[#F8F7F4]">
        {/* Top Header */}
        <header className="hidden md:flex items-center justify-between px-8 h-16 bg-white border-b border-slate-200 sticky top-0 z-30">
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-slate-900 tracking-tight truncate">
              EduNexa Platform Administration
            </h1>
            <p className="text-xs text-slate-500 truncate">Multi-Institute SaaS Platform Infrastructure</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs font-medium px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>SaaS Engine Active</span>
            </div>
          </div>
        </header>

        {/* Routed Page Content */}
        <div className="p-4 md:p-8 flex-1 w-full max-w-7xl mx-auto min-w-0">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
