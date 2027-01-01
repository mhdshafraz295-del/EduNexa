import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SubscriptionProvider } from './context/SubscriptionContext';
import { PwaProvider } from './context/PwaContext';
import ProtectedRoute from './components/guards/ProtectedRoute';
import SubscriptionGuard from './components/guards/SubscriptionGuard';
import FeatureGuard from './components/guards/FeatureGuard';
import PwaInstallPrompt from './components/common/PwaInstallPrompt';
import ConnectErrorBoundary from './components/connect/ConnectErrorBoundary';
import { prefetchConnectApp } from './utils/prefetchConnect';

// Dynamic Public Landing Page & Super Admin Landing CMS (Lazy Loaded)
const LandingPage = lazy(() => import('./pages/public/LandingPage'));
const LandingCmsPage = lazy(() => import('./pages/super-admin/landing/LandingCmsPage'));
// Isolated EduNexa Connect PWA (Completely decoupled from SaaS providers)
const ConnectApp = lazy(() => import('./pages/connect/ConnectApp'));

function PageLoader() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center">
      <div className="w-8 h-8 border-3 border-amber-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function ConnectShellSkeleton() {
  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-[#F8FAFC] flex justify-center text-[#0F172A]">
      <div className="w-full md:max-w-md lg:max-w-7xl h-[100dvh] flex flex-col lg:grid lg:grid-cols-[240px_minmax(0,1fr)_300px] lg:gap-5 lg:px-5">
        <div className="hidden lg:flex flex-col py-4 space-y-4">
          <div className="h-10 rounded-xl bg-slate-200/70 animate-pulse" />
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-9 rounded-xl bg-slate-200/60 animate-pulse" />
            ))}
          </div>
        </div>
        <div className="flex-1 flex flex-col bg-white lg:border-x lg:border-slate-200">
          <div className="h-14 border-b border-slate-200 px-4 flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-slate-200 animate-pulse" />
            <div className="h-4 w-32 rounded bg-slate-200 animate-pulse" />
          </div>
          <div className="p-4 space-y-3 flex-1 bg-[#F8FAFC]">
            <div className="h-10 rounded-xl bg-white border border-slate-200 animate-pulse" />
            <div className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
            <div className="h-36 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          </div>
        </div>
        <div className="hidden lg:flex flex-col py-4 space-y-4">
          <div className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          <div className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

function getRoleDashboardPath(role) {
  switch (role) {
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
}

function isStandalonePwa() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

function RootLandingRoute() {
  const { user, loading } = useAuth();
  const isStandalone = isStandalonePwa();

  if (isStandalone) {
    if (loading) return <PageLoader />;
    if (user) return <Navigate to={getRoleDashboardPath(user.role)} replace />;
    return <Navigate to="/login" replace />;
  }

  return (
    <Suspense fallback={<PageLoader />}>
      <LandingPage />
    </Suspense>
  );
}

function LoginRouteGuard() {
  const { user, loading } = useAuth();
  const isStandalone = isStandalonePwa();

  if (isStandalone && !loading && user) {
    return <Navigate to={getRoleDashboardPath(user.role)} replace />;
  }

  return <LoginPage />;
}

// Layouts
import SuperAdminLayout from './components/layout/SuperAdminLayout';
import InstituteLayout from './components/layout/InstituteLayout';

// Pages
import LoginPage from './pages/auth/LoginPage';
import RegisterInstitutePage from './pages/auth/RegisterInstitutePage';
import PublicStudentJoinPage from './pages/public/PublicStudentJoinPage';
import SuperAdminDashboard from './pages/super-admin/SuperAdminDashboard';
import InstitutesList from './pages/super-admin/InstitutesList';
import InstituteDetail from './pages/super-admin/InstituteDetail';
import PlatformUsers from './pages/super-admin/PlatformUsers';
import PlansManagementPage from './pages/super-admin/plans/PlansManagementPage';
import SubscriptionsListPage from './pages/super-admin/subscriptions/SubscriptionsListPage';
import BankAccountsPage from './pages/super-admin/payment-settings/BankAccountsPage';
import SuperAdminAnnouncementsPage from './pages/super-admin/announcements/SuperAdminAnnouncementsPage';
import ReferralCampaignsPage from './pages/super-admin/referrals/ReferralCampaignsPage';
import PlatformCmsPage from './pages/super-admin/cms/PlatformCmsPage';
import SuperAdminConnectPage from './pages/super-admin/connect/SuperAdminConnectPage';
import SuperAdminAiCreditsPage from './pages/super-admin/ai-credits/SuperAdminAiCreditsPage';

import InstituteDashboard from './pages/admin/InstituteDashboard';
import SubscriptionPage from './pages/admin/subscription/SubscriptionPage';
import ReferralProgramPage from './pages/admin/referrals/ReferralProgramPage';
import AcademicHubPage from './pages/admin/academic/AcademicHubPage';
import TimetablePage from './pages/admin/timetable/TimetablePage';
import AttendancePage from './pages/admin/attendance/AttendancePage';
import StudentsPage from './pages/admin/StudentsPage';
import TeachersPage from './pages/admin/TeachersPage';
import ParentsPage from './pages/admin/ParentsPage';
import InvoicesPage from './pages/admin/InvoicesPage';
import InstituteSettingsPage from './pages/admin/InstituteSettingsPage';
import ExamsPage from './pages/admin/exams/ExamsPage';
import WrittenMarkingPage from './pages/admin/exams/WrittenMarkingPage';
import TermReportCardPage from './pages/admin/exams/TermReportCardPage';
import GalleryManagementPage from './pages/admin/gallery/GalleryManagementPage';
import MessagesPage from './pages/admin/messages/MessagesPage';
import CommunityPage from './pages/admin/CommunityPage';
import StudyMaterialsPage from './pages/admin/StudyMaterialsPage';
import PollsManagementPage from './pages/admin/polls/PollsManagementPage';
import SmsBroadcastPage from './pages/admin/SmsBroadcastPage';
import ConnectAutopilotPage from './pages/admin/ConnectAutopilotPage';
import LiveExamPage from './pages/student/LiveExamPage';
import AboutEduNexaPage from './pages/common/AboutEduNexaPage';

import TeacherPortal from './pages/portals/TeacherPortal';
import StudentPortal from './pages/portals/StudentPortal';
import ParentPortal from './pages/portals/ParentPortal';

function SaaSAppShell() {
  return (
    <AuthProvider>
      <PwaProvider>
        <SubscriptionProvider>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<RootLandingRoute />} />
            <Route path="/login" element={<LoginRouteGuard />} />
            <Route path="/register" element={<RegisterInstitutePage />} />
            <Route path="/register-institute" element={<RegisterInstitutePage />} />
            <Route path="/join/:token" element={<PublicStudentJoinPage />} />
            <Route path="/about" element={<AboutEduNexaPage />} />

            {/* Super Admin Portal (Bypasses Institute Subscriptions) */}
            <Route
              path="/super-admin"
              element={
                <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                  <SuperAdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<SuperAdminDashboard />} />
              <Route path="institutes" element={<InstitutesList />} />
              <Route path="institutes/:id" element={<InstituteDetail />} />
              <Route
                path="landing-cms"
                element={
                  <Suspense fallback={<PageLoader />}>
                    <LandingCmsPage />
                  </Suspense>
                }
              />
              <Route path="platform-cms" element={<PlatformCmsPage />} />
              <Route path="announcements" element={<SuperAdminAnnouncementsPage />} />
              <Route path="referral-campaigns" element={<ReferralCampaignsPage />} />
              <Route path="plans" element={<PlansManagementPage />} />
              <Route path="subscriptions" element={<SubscriptionsListPage />} />
              <Route path="ai-credits" element={<SuperAdminAiCreditsPage />} />
              <Route path="payment-settings" element={<BankAccountsPage />} />
              <Route path="connect" element={<SuperAdminConnectPage />} />
              <Route path="users" element={<PlatformUsers />} />
            </Route>

            {/* Institute Admin Portal (Protected by SubscriptionGuard & FeatureGuards) */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <SubscriptionGuard>
                    <InstituteLayout />
                  </SubscriptionGuard>
                </ProtectedRoute>
              }
            >
              <Route index element={<InstituteDashboard />} />
              <Route path="subscription" element={<SubscriptionPage />} />
              <Route path="referrals" element={<ReferralProgramPage />} />
              <Route path="academic" element={<AcademicHubPage />} />
              <Route path="classes" element={<AcademicHubPage />} />
              <Route path="subjects" element={<AcademicHubPage />} />
              <Route
                path="timetable"
                element={
                  <FeatureGuard featureCode="TIMETABLE" featureName="Timetable Management">
                    <TimetablePage />
                  </FeatureGuard>
                }
              />
              <Route
                path="attendance"
                element={
                  <FeatureGuard featureCode="ATTENDANCE" featureName="Attendance Management">
                    <AttendancePage />
                  </FeatureGuard>
                }
              />
              <Route
                path="exams"
                element={
                  <FeatureGuard featureCode="ONLINE_EXAMS" featureName="Online Examinations">
                    <ExamsPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="exams/:id/marking"
                element={
                  <FeatureGuard featureCode="ONLINE_EXAMS" featureName="Online Examinations">
                    <WrittenMarkingPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="exams/term-reports"
                element={
                  <FeatureGuard featureCode="ONLINE_EXAMS" featureName="Online Examinations">
                    <TermReportCardPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="exams/term-reports/:id"
                element={
                  <FeatureGuard featureCode="ONLINE_EXAMS" featureName="Online Examinations">
                    <TermReportCardPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="study-materials"
                element={
                  <FeatureGuard featureCode="STUDY_MATERIALS" featureName="Study Notes & Materials">
                    <StudyMaterialsPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="polls"
                element={
                  <FeatureGuard featureCode="POLLS" featureName="Polls & Voting">
                    <PollsManagementPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="gallery"
                element={
                  <FeatureGuard featureCode="GALLERY" featureName="Gallery & Media Management">
                    <GalleryManagementPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="students"
                element={
                  <FeatureGuard featureCode="STUDENT_MANAGEMENT" featureName="Students Management">
                    <StudentsPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="teachers"
                element={
                  <FeatureGuard featureCode="TEACHER_MANAGEMENT" featureName="Faculty & Teachers">
                    <TeachersPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="parents"
                element={
                  <FeatureGuard featureCode="PARENT_PORTAL" featureName="Parent Management">
                    <ParentsPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="invoices"
                element={
                  <FeatureGuard featureCode="INVOICES" featureName="Invoices & Billing">
                    <InvoicesPage />
                  </FeatureGuard>
                }
              />
              <Route
                path="messages"
                element={
                  <FeatureGuard featureCode="INTERNAL_MESSAGES" featureName="Internal Direct Messaging">
                    <MessagesPage />
                  </FeatureGuard>
                }
              />
              <Route path="community" element={<CommunityPage />} />
              <Route path="sms" element={<SmsBroadcastPage />} />
              <Route path="connect-autopilot" element={<ConnectAutopilotPage />} />
              <Route path="settings" element={<InstituteSettingsPage />} />
              <Route path="about" element={<AboutEduNexaPage />} />
            </Route>

            {/* Role Portals */}
            <Route
              path="/teacher"
              element={
                <ProtectedRoute allowedRoles={['TEACHER']}>
                  <SubscriptionGuard>
                    <TeacherPortal />
                  </SubscriptionGuard>
                </ProtectedRoute>
              }
            />

            <Route
              path="/student"
              element={
                <ProtectedRoute allowedRoles={['STUDENT']}>
                  <SubscriptionGuard>
                    <StudentPortal />
                  </SubscriptionGuard>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/:tab"
              element={
                <ProtectedRoute allowedRoles={['STUDENT']}>
                  <SubscriptionGuard>
                    <StudentPortal />
                  </SubscriptionGuard>
                </ProtectedRoute>
              }
            />

            {/* Timed Live Student Examination Room */}
            <Route
              path="/student/exam/:id"
              element={
                <ProtectedRoute allowedRoles={['STUDENT']}>
                  <SubscriptionGuard>
                    <FeatureGuard featureCode="ONLINE_EXAMS" featureName="Online Examinations">
                      <LiveExamPage />
                    </FeatureGuard>
                  </SubscriptionGuard>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/exams/:id"
              element={
                <ProtectedRoute allowedRoles={['STUDENT']}>
                  <SubscriptionGuard>
                    <FeatureGuard featureCode="ONLINE_EXAMS" featureName="Online Examinations">
                      <LiveExamPage />
                    </FeatureGuard>
                  </SubscriptionGuard>
                </ProtectedRoute>
              }
            />

            <Route
              path="/parent"
              element={
                <ProtectedRoute allowedRoles={['PARENT']}>
                  <SubscriptionGuard>
                    <ParentPortal />
                  </SubscriptionGuard>
                </ProtectedRoute>
              }
            />
            <Route
              path="/parent/:tab"
              element={
                <ProtectedRoute allowedRoles={['PARENT']}>
                  <SubscriptionGuard>
                    <ParentPortal />
                  </SubscriptionGuard>
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <PwaInstallPrompt />
        </SubscriptionProvider>
      </PwaProvider>
    </AuthProvider>
  );
}

export default function App() {
  // Prefetch the isolated /connect chunk on idle so opening Connect feels instant
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(() => prefetchConnectApp(), { timeout: 2000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(() => prefetchConnectApp(), 1500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Router>
      <Routes>
        {/* Isolated EduNexa Connect App — zero SaaS Auth/Tenant/Subscription coupling */}
        <Route
          path="/connect/*"
          element={
            <ConnectErrorBoundary>
              <Suspense fallback={<ConnectShellSkeleton />}>
                <ConnectApp />
              </Suspense>
            </ConnectErrorBoundary>
          }
        />
        {/* Existing Multi-Tenant EduNexa SaaS Platform (Unchanged) */}
        <Route path="/*" element={<SaaSAppShell />} />
      </Routes>
    </Router>
  );
}
