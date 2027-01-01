import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { apiRequest, downloadAuthenticatedFile } from '../../services/api';
import EduNexaLogo from '../../components/common/EduNexaLogo';
import InstituteBrandingHeader from '../../components/common/InstituteBrandingHeader';
import GlassCard from '../../components/common/GlassCard';
import StatCard from '../../components/common/StatCard';
import PageHeader from '../../components/common/PageHeader';
import EmptyState from '../../components/common/EmptyState';
import StatusBadge from '../../components/common/StatusBadge';
import LockedFeaturePage from '../../components/common/LockedFeaturePage';
import {
 AnalyticsCard,
 ResponsiveBarChart,
 ResponsiveDonutChart,
} from '../../components/charts';
import InstituteGalleryViewer from '../../components/gallery/InstituteGalleryViewer';
import MessagingWorkspace from '../../components/messaging/MessagingWorkspace';
import CommunityWorkspace from '../../components/community/CommunityWorkspace';
import PlatformAboutViewer from '../../components/cms/PlatformAboutViewer';
import StudentStudyMaterialsTab from '../../components/student/StudentStudyMaterialsTab';
import RecipientPollsTab from '../../components/common/RecipientPollsTab';
import PortalFeeSlipsTab from '../../components/fees/PortalFeeSlipsTab';
import MobileBottomNav from '../../components/common/MobileBottomNav';
import NotificationToggleButton from '../../components/common/NotificationToggleButton';
import {
 GraduationCap,
 Users,
 Receipt,
 BookOpen,
 Calendar,
 LogOut,
 Video,
 Clock,
 MapPin,
 ExternalLink,
 School,
 Sparkles,
 RefreshCw,
 CalendarRange,
 PieChart as PieIcon,
 UserCheck,
 CheckCircle2,
 XCircle,
 AlertCircle,
 Award,
 Send,
 Play,
 Check,
 FileText,
 Download,
 RotateCcw,
 ChevronRight,
 Lock,
 Image as GalleryIcon,
 MessageSquare,
 Info,
 Vote,
} from 'lucide-react';

const DAYS_ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

export default function StudentPortal() {
 const { user, institute, logout } = useAuth();
 const { tab } = useParams();
 const navigate = useNavigate();
 const { hasFeature } = useSubscription();

 const hasExamsFeature = hasFeature('ONLINE_EXAMS');
 const hasAttendanceFeature = hasFeature('ATTENDANCE');
 const hasTimetableFeature = hasFeature('TIMETABLE');

 const [dashboardData, setDashboardData] = useState(null);
 const [analytics, setAnalytics] = useState(null);
 const [activeTab, setActiveTab] = useState(tab || 'overview');
 const [selectedDay, setSelectedDay] = useState('');
 const [loading, setLoading] = useState(true);
 const [downloadingTermPdf, setDownloadingTermPdf] = useState({});
 const [downloadingScorecardPdf, setDownloadingScorecardPdf] = useState(false);
 const [analyticsLoading, setAnalyticsLoading] = useState(true);
 const [error, setError] = useState('');
 const [analyticsError, setAnalyticsError] = useState('');
 const [unreadMessages, setUnreadMessages] = useState(0);
 const [unreadCommunity, setUnreadCommunity] = useState(0);

 useEffect(() => {
 let active = true;
 const loadCommunityUnread = async () => {
 try {
 const res = await apiRequest('/groups');
 if (active && res?.success) {
 const total = typeof res.totalUnread === 'number'
 ? res.totalUnread
 : (res.data || []).reduce((sum, g) => sum + (g.unreadCount || 0), 0);
 setUnreadCommunity(total);
 }
 } catch {}
 };
 loadCommunityUnread();
 const onUnreadEvt = (e) => {
 if (typeof e?.detail?.totalUnread === 'number') setUnreadCommunity(e.detail.totalUnread);
 };
 window.addEventListener('edunexa:community-unread', onUnreadEvt);
 const timer = setInterval(() => {
 if (document.visibilityState === 'visible') loadCommunityUnread();
 }, 15000);
 return () => {
 active = false;
 window.removeEventListener('edunexa:community-unread', onUnreadEvt);
 clearInterval(timer);
 };
 }, []);
 const [joiningSessionId, setJoiningSessionId] = useState(null);
 const [liveClassToast, setLiveClassToast] = useState('');

 // Fetch unread messages count periodically if feature enabled
 useEffect(() => {
 if (!hasFeature('INTERNAL_MESSAGES')) return;
 let isMounted = true;
 const fetchUnread = async () => {
 try {
 const res = await apiRequest('/messages/unread-count');
 if (res.success && isMounted) {
 setUnreadMessages(res.unreadCount || 0);
 }
 } catch {
 // non-blocking
 }
 };
 fetchUnread();
 const interval = setInterval(() => {
 if (document.visibilityState === 'visible') fetchUnread();
 }, 20000);
 return () => {
 isMounted = false;
 clearInterval(interval);
 };
 }, [hasFeature]);

 // Synchronize activeTab state with URL tab param
 useEffect(() => {
 if (tab) {
 setActiveTab(tab);
 } else {
 setActiveTab('overview');
 }
 }, [tab]);

 const handleTabChange = (key) => {
 setActiveTab(key);
 navigate(key === 'overview' ? '/student' : `/student/${key}`);
 };

 // Attendance State
 const [attendanceData, setAttendanceData] = useState(null);
 const [attLoading, setAttLoading] = useState(false);
 const [attError, setAttError] = useState('');

 // Online Exams State
 const [examsData, setExamsData] = useState({ upcoming: [], available: [], completed: [] });
 const [examsLoading, setExamsLoading] = useState(false);
 const [examsError, setExamsError] = useState('');
 const [selectedResult, setSelectedResult] = useState(null);

 const fetchStudentAttendance = async () => {
 setAttLoading(true);
 setAttError('');
 try {
 const res = await apiRequest('/attendance/student');
 if (res.success) {
 setAttendanceData(res.data);
 } else {
 setAttError(res.message);
 }
 } catch (err) {
 setAttError(err.message || 'Failed to load attendance.');
 } finally {
 setAttLoading(false);
 }
 };

 const fetchStudentExams = async () => {
 setExamsLoading(true);
 setExamsError('');
 try {
 const res = await apiRequest('/exams/student/list');
 if (res.success && res.data) {
 setExamsData(res.data);
 } else {
 setExamsError(res.message);
 }
 } catch (err) {
 setExamsError(err.message || 'Failed to load exams.');
 } finally {
 setExamsLoading(false);
 }
 };

 // Term Reports State
 const [termReports, setTermReports] = useState([]);
 const [termReportsLoading, setTermReportsLoading] = useState(false);
 const [termReportsError, setTermReportsError] = useState('');

 const fetchTermReports = async () => {
 setTermReportsLoading(true);
 setTermReportsError('');
 try {
 const res = await apiRequest('/exam-groups/student/my-reports');
 if (res.success && res.data) {
 setTermReports(res.data);
 } else {
 setTermReportsError(res.message);
 }
 } catch (err) {
 setTermReportsError(err.message || 'Failed to load term reports.');
 } finally {
 setTermReportsLoading(false);
 }
 };

 useEffect(() => {
 if (activeTab === 'attendance' && hasAttendanceFeature) {
 fetchStudentAttendance();
 } else if (activeTab === 'exams' && hasExamsFeature) {
 fetchStudentExams();
 } else if (activeTab === 'term_reports' && hasExamsFeature) {
 fetchTermReports();
 }
 }, [activeTab, hasExamsFeature, hasAttendanceFeature]);

 const fetchStudentData = async () => {
 try {
 setLoading(true);
 setError('');
 const res = await apiRequest('/portal/student/dashboard');
 if (res.success) {
 setDashboardData(res.data);
 setSelectedDay(res.data.todayDayOfWeek || 'MONDAY');
 }
 } catch (err) {
 setError(err.message || 'Failed to load student workspace.');
 } finally {
 setLoading(false);
 }
 };

 const fetchStudentAnalytics = async () => {
 try {
 setAnalyticsLoading(true);
 setAnalyticsError('');
 const res = await apiRequest('/portal/student/analytics');
 if (res.success) {
 setAnalytics(res.data);
 }
 } catch (err) {
 setAnalyticsError(err.message || 'Unable to load schedule overview.');
 } finally {
 setAnalyticsLoading(false);
 }
 };

 useEffect(() => {
 fetchStudentData();
 fetchStudentAnalytics();
 if (hasExamsFeature) {
 fetchStudentExams();
 }
 }, [hasExamsFeature]);

 const student = dashboardData?.student;
 const currentClass = dashboardData?.currentClass;
 const activeEnrollment = dashboardData?.activeEnrollment;
 const subjects = dashboardData?.subjects || [];
 const todaySessions = dashboardData?.todaySessions || [];
 const weeklyTimetable = dashboardData?.weeklyTimetable || [];
 const stats = dashboardData?.stats || {};

 // Group timetable sessions by day of week
 const sessionsByDay = weeklyTimetable.reduce((acc, sess) => {
 const day = sess.dayOfWeek;
 if (!acc[day]) acc[day] = [];
 acc[day].push(sess);
 return acc;
 }, {});

 const handleJoinLiveClass = async (sess) => {
 if (!sess?.meetingUrl) return;
 const fallbackUrl = sess.meetingUrl;
 setJoiningSessionId(sess.id);

 // Open tab synchronously on click to avoid mobile popup blockers
 const popup = window.open('about:blank', '_blank', 'noopener,noreferrer');

 try {
 const res = await apiRequest('/attendance/join-live-class', {
 method: 'POST',
 body: JSON.stringify({
 classId: sess.classId || currentClass?.id,
 subjectId: sess.subjectId || sess.subject?.id,
 timetableSessionId: sess.id,
 meetingUrl: fallbackUrl,
 }),
 });

 const targetUrl = res?.data?.meetingUrl || fallbackUrl;
 const statusLabel =
 res?.data?.status === 'LATE'
 ? 'Attendance Marked (Late) ✓'
 : 'Attendance Marked ✓';

 setLiveClassToast(statusLabel);
 setTimeout(() => setLiveClassToast(''), 4000);

 if (popup) {
 popup.location.href = targetUrl;
 } else {
 window.open(targetUrl, '_blank', 'noopener,noreferrer');
 }
 } catch (err) {
 console.warn('Live class auto-attendance warning:', err.message);
 if (popup) {
 popup.location.href = fallbackUrl;
 } else {
 window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
 }
 } finally {
 setJoiningSessionId(null);
 }
 };

 const currentDaySessions = sessionsByDay[selectedDay] || [];

 const visibleStudentTabs = [
 { key: 'overview', label: 'Overview', shortLabel: 'Home', icon: Clock },
 {
 key: 'exams',
 label: `Live Exams${(examsData.available?.length || 0) + (examsData.upcoming?.length || 0) > 0 ? ` (${(examsData.available?.length || 0) + (examsData.upcoming?.length || 0)})` : ''}`,
 shortLabel: 'Exams',
 badge: (examsData.available?.length || 0) + (examsData.upcoming?.length || 0),
 icon: Award,
 feature: 'ONLINE_EXAMS',
 },
 { key: 'term_reports', label: 'Report Cards', shortLabel: 'Reports', icon: FileText, feature: 'ONLINE_EXAMS' },
 { key: 'attendance', label: 'Attendance', shortLabel: 'Attendance', icon: UserCheck, feature: 'ATTENDANCE' },
 { key: 'fees', label: 'Fees & Slips', shortLabel: 'Fees', icon: Receipt, feature: 'INVOICES' },
 {
 key: 'messages',
 label: unreadMessages > 0 ? `Messages (${unreadMessages})` : 'Messages',
 shortLabel: 'Messages',
 badge: unreadMessages,
 icon: MessageSquare,
 feature: 'INTERNAL_MESSAGES',
 },
 {
 key: 'community',
 label: unreadCommunity > 0 ? `Community (${unreadCommunity})` : 'Community',
 shortLabel: 'Community',
 badge: unreadCommunity,
 icon: Users,
 },
 { key: 'gallery', label: 'Gallery', shortLabel: 'Gallery', icon: GalleryIcon, feature: 'GALLERY' },
 {
 key: 'study_materials',
 label: 'Study Notes',
 shortLabel: 'Notes',
 icon: BookOpen,
 feature: 'STUDY_MATERIALS',
 },
 { key: 'polls', label: 'Polls', shortLabel: 'Polls', icon: Vote, feature: 'POLLS' },
 { key: 'subjects', label: `Subjects (${stats.enrolledSubjectsCount || 0})`, shortLabel: 'Subjects', icon: BookOpen },
 { key: 'timetable', label: `Timetable (${stats.weeklySessionsCount || 0})`, shortLabel: 'Timetable', icon: Calendar, feature: 'TIMETABLE' },
 { key: 'profile', label: 'Profile', shortLabel: 'Profile', icon: GraduationCap },
 { key: 'about', label: 'About', shortLabel: 'About', icon: Info },
 ].filter((t) => !t.feature || hasFeature(t.feature));

 const activeStudentTabMeta = visibleStudentTabs.find((t) => t.key === activeTab);

 return (
 <div className="min-h-screen flex flex-col bg-[#F4F6FA] md:bg-[#F8F7F4] overflow-x-hidden">
 {/* Fixed Top Header on Mobile, Static on Desktop */}
 <header className="fixed top-0 left-0 right-0 z-40 h-14 md:static md:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3.5 sm:px-6 flex items-center justify-between gap-2">
 <div className="flex items-center gap-2.5 min-w-0 flex-1">
 <InstituteBrandingHeader
 institute={institute}
 variant="portal"
 showPlatformBadge={true}
 />
 </div>

 <div className="flex items-center gap-2 shrink-0">
 <NotificationToggleButton compact />
 <div className="text-right hidden sm:block">
 <p className="text-xs font-semibold text-slate-900">{student?.name || user?.name || user?.email}</p>
 <p className="text-[11px] text-slate-500 font-medium">
 {currentClass ? `${currentClass.name} ${currentClass.section ? `(${currentClass.section})` : ''}` : 'Enrolled Student'}
 </p>
 </div>
 <button
 onClick={logout}
 className="shrink-0 w-8 h-8 sm:w-auto sm:h-auto inline-flex items-center justify-center gap-1.5 sm:px-3 sm:py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg transition-all duration-150 ease-out cursor-pointer"
 title="Sign Out"
 >
 <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
 <span className="hidden sm:inline">Sign Out</span>
 </button>
 </div>
 </header>

 {/* Main Workspace */}
 <main className={`max-w-6xl mx-auto flex-1 w-full min-w-0 ${activeTab === 'messages' || activeTab === 'community' ? 'pt-14 pb-20 md:pt-5 md:pb-5 md:px-6 lg:px-8 space-y-0 md:space-y-4' : 'pt-16 pb-24 px-3.5 sm:px-4 md:px-6 lg:px-8 md:py-5 space-y-4 sm:space-y-5'}`}>
 {/* Welcome Banner (Home Tab Only) / Compact Sub-Tab Title Bar */}
 {activeTab === 'overview' ? (
 <GlassCard
 padding="p-4 sm:p-6"
 className="flex bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white border-slate-800 md:bg-gradient-to-r md:from-amber-50/90 md:via-orange-50/40 md:to-white md:text-slate-900 md:border-amber-200/70 flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4"
 >
 <div className="min-w-0">
 <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
 <span className="px-2 py-0.5 rounded-md text-[11px] sm:text-xs font-semibold bg-white/10 text-amber-300 border border-white/15 md:bg-amber-50 md:text-amber-900 md:border-amber-200">
 Student Workspace
 </span>
 {currentClass && (
 <span className="font-semibold text-[11px] sm:text-xs px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-200 border border-amber-400/30 md:bg-slate-900 md:text-[#FFD978] md:border-slate-900">
 {currentClass.name} {currentClass.section ? `• ${currentClass.section}` : ''}
 </span>
 )}
 {student?.admissionNumber && (
 <span className="hidden sm:inline-block font-mono text-xs font-medium px-2 py-0.5 rounded-md bg-white/10 text-slate-200 border border-white/15 md:bg-slate-50 md:text-slate-600 md:border-slate-200">
 Adm: {student.admissionNumber}
 </span>
 )}
 </div>
 <h2 className="text-lg sm:text-2xl font-semibold text-white md:text-slate-900 tracking-tight mt-1.5 sm:mt-2 truncate">
 Welcome, {student?.name || user?.name || 'Student'}
 </h2>
 <p className="text-xs sm:text-sm text-slate-300 md:text-slate-600 mt-0.5 sm:mt-1 truncate">
 Enrolled at <strong className="text-white md:text-slate-900 font-semibold">{institute?.name}</strong>
 <span className="hidden sm:inline"> ({institute?.code})</span>
 </p>
 </div>

 <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
 <div className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg bg-amber-400 text-slate-900 md:bg-amber-100 md:text-amber-800 text-[11px] sm:text-xs font-semibold border border-amber-300/60 md:border-amber-200">
 <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-900 md:text-amber-700" />
 <span>Today: {todaySessions.length} {todaySessions.length === 1 ? 'Class' : 'Classes'}</span>
 </div>
 <button
 onClick={fetchStudentData}
 className="p-1.5 sm:p-2 bg-white/10 text-white border border-white/15 hover:bg-white/20 md:bg-white md:text-slate-700 md:border-slate-200 md:hover:bg-slate-50 rounded-lg transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer"
 title="Refresh Workspace"
 >
 <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
 </button>
 </div>
 </GlassCard>
 ) : activeTab !== 'messages' && activeTab !== 'community' ? (
 <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-2xs">
 <div className="flex items-center gap-2 min-w-0">
 {activeStudentTabMeta?.icon && (
 <activeStudentTabMeta.icon className="w-4 h-4 text-slate-700 shrink-0" />
 )}
 <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
 {activeStudentTabMeta?.label || 'Student Portal'}
 </h1>
 </div>
 <button
 onClick={fetchStudentData}
 className="p-1.5 bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100 rounded-lg transition-all cursor-pointer shrink-0"
 title="Refresh"
 >
 <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
 </button>
 </div>
 ) : null}

 {error && (
 <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm font-medium">
 {error}
 </div>
 )}

 {/* Tablet (horizontal pill bar) & Desktop (balanced 2-row 7-col grid) Navigation Tabs */}
 <div className="hidden md:flex md:flex-nowrap md:overflow-x-auto no-scrollbar lg:grid lg:grid-cols-7 lg:overflow-visible gap-2 pb-2.5 border-b border-slate-200">
 {visibleStudentTabs.map((t) => {
 const Icon = t.icon;
 const isActive = activeTab === t.key;
 return (
 <button
 key={t.key}
 onClick={() => handleTabChange(t.key)}
 className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-semibold transition-all duration-150 ease-out active:scale-[0.98] whitespace-nowrap shrink-0 text-[13px] cursor-pointer ${
 isActive
 ? 'bg-[#FFD978] text-slate-900 border border-amber-300/80 shadow-2xs'
 : 'bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-slate-200'
 }`}
 >
 <Icon className="w-4 h-4 shrink-0" />
 <span className="truncate">{t.label}</span>
 </button>
 );
 })}
 </div>

 {/* Tab Content Area */}
 {loading && !dashboardData ? (
 <div className="py-16 flex justify-center">
 <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
 </div>
 ) : (
 <>
 {/* 1. OVERVIEW & TODAY'S CLASSES */}
 {activeTab === 'overview' && (
 <div className="space-y-6">
 <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
 <StatCard
 title="Current Class"
 mobileTitle="Class"
 mobileVariant="indigo"
 value={currentClass ? currentClass.name : 'Unassigned'}
 subtitle={currentClass?.section ? `Section ${currentClass.section}` : 'Standard'}
 icon={School}
 />
 <StatCard
 title="Enrolled Subjects"
 mobileTitle="Subjects"
 mobileVariant="emerald"
 value={stats.enrolledSubjectsCount || 0}
 icon={BookOpen}
 />
 <StatCard
 title="Today's Classes"
 mobileTitle="Today"
 mobileVariant="amber"
 value={todaySessions.length}
 icon={Clock}
 />
 <StatCard
 title="Weekly Periods"
 mobileTitle="Weekly"
 mobileVariant="violet"
 value={stats.weeklySessionsCount || 0}
 icon={Calendar}
 />
 </div>

 {/* Real Academic Timetable & Subject Overview Charts */}
 <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 md:gap-6">
 {/* Weekly Sessions by Day */}
 <AnalyticsCard
 title="Weekly Class Schedule Distribution"
 subtitle="Number of scheduled periods across the week"
 icon={CalendarRange}
 loading={analyticsLoading}
 error={analyticsError}
 isEmpty={!analytics?.weeklySessions || analytics.weeklySessions.every((d) => d.sessions === 0)}
 emptyMessage="No scheduled weekly periods."
 >
 <ResponsiveBarChart
 data={analytics?.weeklySessions || []}
 xKey="day"
 yKey="sessions"
 unit="periods"
 barColor="#FFD978"
 />
 </AnalyticsCard>

 {/* Subjects Distribution */}
 <AnalyticsCard
 title="Curriculum Subjects Load"
 subtitle="Periods allocated per enrolled subject"
 icon={PieIcon}
 loading={analyticsLoading}
 error={analyticsError}
 isEmpty={!analytics?.subjectsDistribution || analytics.subjectsDistribution.length === 0}
 emptyMessage="No subject periods mapped."
 >
 <ResponsiveBarChart
 data={analytics?.subjectsDistribution || []}
 xKey="name"
 yKey="periodsCount"
 unit="periods"
 barColor="#94a3b8"
 />
 </AnalyticsCard>
 </div>

 {/* Live / Upcoming Exams Quick Section */}
 {hasExamsFeature && (
 <GlassCard padding="p-6 md:p-8" className="space-y-4">
 <div className="flex items-center justify-between pb-3 border-b border-slate-100">
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center font-bold shadow-xs shrink-0">
 <Award className="w-5 h-5" />
 </div>
 <div>
 <h3 className="text-base font-black text-slate-900">
 Live & Upcoming Examinations
 </h3>
 <p className="text-xs text-slate-400">Scheduled online assessments and active tests.</p>
 </div>
 </div>
 <button
 onClick={() => handleTabChange('exams')}
 className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-2xs transition-colors"
 >
 <span>View Exams</span>
 <ChevronRight className="w-3.5 h-3.5 text-[#FFD978]" />
 </button>
 </div>

 {examsLoading && !examsData.available.length && !examsData.upcoming.length ? (
 <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400 font-semibold">
 <RefreshCw className="w-4 h-4 animate-spin text-slate-900" />
 <span>Loading exam schedules...</span>
 </div>
 ) : examsData.available.length > 0 ? (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 {examsData.available.slice(0, 2).map((exam) => (
 <div
 key={exam.id}
 className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex flex-col justify-between space-y-3"
 >
 <div className="flex items-center justify-between">
 <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 tracking-wider">
 LIVE NOW
 </span>
 <span className="text-xs font-mono font-bold text-emerald-900">
 {exam.durationMinutes} Mins
 </span>
 </div>
 <div>
 <h4 className="text-sm font-black text-slate-900 line-clamp-1">{exam.title}</h4>
 <p className="text-xs text-slate-600 font-medium mt-0.5">
 {exam.subject?.name} {exam.subject?.code ? `(${exam.subject.code})` : ''} • Total Marks: {exam.totalMarks}
 </p>
 {exam.class && (
 <p className="text-[11px] text-slate-500 mt-0.5">
 Class: {exam.class.name} {exam.class.section ? `• Sec ${exam.class.section}` : ''}
 </p>
 )}
 </div>
 <button
 onClick={() => navigate(`/student/exams/${exam.id}`)}
 className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-colors"
 >
 {exam.hasActiveAttempt ? (
 <>
 <RotateCcw className="w-3.5 h-3.5 text-[#FFD978]" />
 <span>Resume Exam</span>
 </>
 ) : (
 <>
 <Play className="w-3.5 h-3.5 text-[#FFD978]" />
 <span>Start Exam</span>
 </>
 )}
 </button>
 </div>
 ))}
 </div>
 ) : examsData.upcoming.length > 0 ? (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 {examsData.upcoming.slice(0, 2).map((exam) => (
 <div
 key={exam.id}
 className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-3"
 >
 <div className="flex items-center justify-between">
 <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-amber-100 text-amber-900">
 SCHEDULED
 </span>
 <span className="text-xs font-mono text-slate-500">
 {exam.durationMinutes} Mins
 </span>
 </div>
 <div>
 <h4 className="text-sm font-bold text-slate-900 line-clamp-1">{exam.title}</h4>
 <p className="text-xs text-slate-500 mt-0.5">
 {exam.subject?.name} {exam.subject?.code ? `(${exam.subject.code})` : ''} • Starts: {exam.startDateTime ? new Date(exam.startDateTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'TBD'}
 </p>
 </div>
 <div className="text-[11px] font-semibold text-slate-500 bg-white p-2 rounded-xl border border-slate-200 text-center">
 Starts {exam.startDateTime ? new Date(exam.startDateTime).toLocaleString() : 'Soon'}
 </div>
 </div>
 ))}
 </div>
 ) : (
 <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/60 text-center text-xs text-slate-500 font-medium">
 No live or upcoming online exams scheduled right now.
 </div>
 )}
 </GlassCard>
 )}

 {/* Today's Classes List */}
 <GlassCard padding="p-6 md:p-8" className="space-y-4">
 <div className="flex items-center justify-between pb-3 border-b border-slate-100">
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 rounded-2xl bg-slate-900 text-[#FFD978] flex items-center justify-center font-bold shadow-xs shrink-0">
 <Clock className="w-5 h-5" />
 </div>
 <div>
 <h3 className="text-base font-black text-slate-900">
 Today's Class Schedule ({dashboardData?.todayDayOfWeek || 'Today'})
 </h3>
 <p className="text-xs text-slate-400">Live lecture schedule for your enrolled class.</p>
 </div>
 </div>
 <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
 {todaySessions.length} Periods Scheduled
 </span>
 </div>

 {todaySessions.length === 0 ? (
 <EmptyState
 icon={Clock}
 title="No Scheduled Classes Today"
 description="Enjoy your day! Check back tomorrow for your next classes."
 />
 ) : (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 {todaySessions.map((sess) => (
 <div
 key={sess.id}
 className="p-5 rounded-2xl bg-slate-50/80 border border-slate-200 shadow-2xs space-y-3"
 >
 <div className="flex items-start justify-between">
 <div className="flex items-center gap-2">
 <span className="font-mono text-xs font-black px-2.5 py-1 rounded-xl bg-slate-900 text-[#FFD978]">
 {sess.startTime} - {sess.endTime}
 </span>
 <StatusBadge status={sess.classType} />
 </div>

 {sess.room && (
 <span className="text-xs text-slate-500 font-semibold flex items-center gap-1">
 <MapPin className="w-3.5 h-3.5 text-slate-400" />
 {sess.room}
 </span>
 )}
 </div>

 <div>
 <h4 className="text-base font-black text-slate-900">{sess.subject?.name}</h4>
 <p className="text-xs text-slate-500 mt-0.5 font-medium">
 Instructor: {sess.teacher ? sess.teacher.name || `${sess.teacher.firstName || ''} ${sess.teacher.lastName || ''}`.trim() : 'Faculty Member'}
 </p>
 </div>

 {(sess.classType === 'ONLINE' || sess.classType === 'HYBRID') && sess.meetingUrl && sess.meetingUrl.startsWith('https://') && (
 <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap">
 <span className="text-[10px] text-slate-500 font-mono">
 {sess.meetingPassword ? `Passcode: ${sess.meetingPassword}` : 'Online Class Ready'}
 </span>
 <button
 type="button"
 disabled={joiningSessionId === sess.id}
 onClick={() => handleJoinLiveClass(sess)}
 className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold active:scale-[0.98] disabled:opacity-60 cursor-pointer"
 >
 <Video className="w-3.5 h-3.5" />
 <span>{joiningSessionId === sess.id ? 'Joining...' : 'Join Live Class'}</span>
 <ExternalLink className="w-3 h-3 opacity-70" />
 </button>
 </div>
 )}
 </div>
 ))}
 </div>
 )}
 </GlassCard>
 </div>
 )}

 {/* 2. MY SUBJECTS TAB */}
 {activeTab === 'subjects' && (
 <GlassCard padding="p-6 md:p-8" className="space-y-4">
 <div className="pb-3 border-b border-slate-100">
 <h3 className="text-base font-black text-slate-900">Enrolled Curriculum Subjects</h3>
 <p className="text-xs text-slate-400">All academic subjects assigned to your class.</p>
 </div>

 {subjects.length === 0 ? (
 <EmptyState
 icon={BookOpen}
 title="No Subjects Enrolled"
 description="No curriculum subjects have been mapped to your class yet."
 />
 ) : (
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
 {subjects.map((sub) => (
 <div key={sub.id} className="p-5 rounded-2xl bg-slate-50/80 border border-slate-200 shadow-2xs space-y-2">
 <div className="flex items-center justify-between">
 <h4 className="font-bold text-slate-900 text-base">{sub.name}</h4>
 <span className="text-xs font-mono font-bold px-2 py-0.5 bg-blue-50 text-blue-800 border border-blue-200 rounded">
 {sub.code}
 </span>
 </div>
 {sub.description && (
 <p className="text-xs text-slate-500 leading-relaxed">{sub.description}</p>
 )}
 {sub.teacherAssignments && sub.teacherAssignments.length > 0 && (
 <div className="pt-2 border-t border-slate-200 text-xs text-slate-600 font-medium">
 Teacher: <strong>{sub.teacherAssignments[0]?.teacher?.name}</strong>
 </div>
 )}
 </div>
 ))}
 </div>
 )}
 </GlassCard>
 )}

 {/* 3. CLASS TIMETABLE TAB */}
 {activeTab === 'timetable' && (
 !hasTimetableFeature ? (
 <LockedFeaturePage featureCode="TIMETABLE" featureName="Timetable Management" />
 ) : (
 <GlassCard padding="p-6 md:p-8" className="space-y-6">
 <div>
 <h3 className="text-base font-black text-slate-900">Class Timetable Matrix</h3>
 <p className="text-xs text-slate-400">Weekly schedule of lectures and periods for {currentClass?.name || 'your class'}.</p>
 </div>

 {/* Day Selector (7-col grid on mobile, flex-wrap on desktop) */}
 <div className="grid grid-cols-7 gap-1 sm:flex sm:flex-wrap sm:gap-2 pb-1">
 {DAYS_ORDER.map((day) => {
 const count = (sessionsByDay[day] || []).length;
 const isSelected = selectedDay === day;
 return (
 <button
 key={day}
 type="button"
 onClick={() => setSelectedDay(day)}
 className={`px-1 py-2 sm:px-3.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all duration-150 ease-out active:scale-[0.98] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 cursor-pointer ${
 isSelected
 ? 'bg-[#FFD978] text-slate-900 border border-amber-300'
 : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-transparent'
 }`}
 >
 <span>{day.slice(0, 3)}</span>
 <span className={`text-[10px] px-1.5 py-0.5 rounded-md leading-none ${isSelected ? 'bg-slate-900 text-[#FFD978]' : 'bg-white text-slate-600'}`}>
 {count}
 </span>
 </button>
 );
 })}
 </div>

 {/* Selected Day's Sessions */}
 {currentDaySessions.length === 0 ? (
 <EmptyState
 icon={Calendar}
 title={`No classes scheduled for ${selectedDay}`}
 description="No lectures or sessions are scheduled for this day."
 />
 ) : (
 <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
 {currentDaySessions.map((sess) => (
 <div key={sess.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors">
 <div className="flex items-center gap-3">
 <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-900 text-[#FFD978]">
 {sess.startTime} - {sess.endTime}
 </span>
 <div>
 <h4 className="font-bold text-slate-900 text-sm">{sess.subject?.name}</h4>
 <p className="text-xs text-slate-500">
 Teacher: {sess.teacher?.name || 'Class Instructor'} {sess.room ? `• Rm: ${sess.room}` : ''}
 </p>
 </div>
 </div>

 <div className="flex items-center gap-2">
 <StatusBadge status={sess.classType} />
 {(sess.classType === 'ONLINE' || sess.classType === 'HYBRID') && sess.meetingUrl && sess.meetingUrl.startsWith('https://') && (
 <button
 type="button"
 disabled={joiningSessionId === sess.id}
 onClick={() => handleJoinLiveClass(sess)}
 className="btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold active:scale-[0.98] disabled:opacity-60 cursor-pointer"
 >
 <Video className="w-3 h-3" />
 <span>{joiningSessionId === sess.id ? 'Joining...' : 'Join Live Class'}</span>
 </button>
 )}
 </div>
 </div>
 ))}
 </div>
 )}
 </GlassCard>
 )
 )}

 {/* 3. ATTENDANCE HISTORY TAB */}
 {activeTab === 'attendance' && (
 !hasAttendanceFeature ? (
 <LockedFeaturePage featureCode="ATTENDANCE" featureName="Attendance Management" />
 ) : (
 <div className="space-y-6">
 {/* Attendance Summary StatCards */}
 <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
 <StatCard
 title="Overall Attendance"
 mobileTitle="Attendance"
 mobileVariant="indigo"
 value={`${attendanceData?.attendanceRate || 0}%`}
 subtitle="Present + Late / Total"
 icon={UserCheck}
 />
 <StatCard
 title="Classes Held"
 mobileTitle="Held"
 mobileVariant="emerald"
 value={attendanceData?.totalClassesHeld || 0}
 subtitle="Recorded class sessions"
 icon={Calendar}
 />
 <StatCard
 title="Present / Late"
 mobileTitle="Present"
 mobileVariant="amber"
 value={(attendanceData?.counts?.present || 0) + (attendanceData?.counts?.late || 0)}
 subtitle={`${attendanceData?.counts?.present || 0} on-time, ${attendanceData?.counts?.late || 0} late`}
 icon={CheckCircle2}
 />
 <StatCard
 title="Absences"
 mobileTitle="Absent"
 mobileVariant="violet"
 value={attendanceData?.counts?.absent || 0}
 subtitle={`${attendanceData?.counts?.excused || 0} excused leaves`}
 icon={XCircle}
 />
 </div>

 {/* Detailed Logs Card */}
 <GlassCard padding="p-6" className="space-y-4">
 <div className="flex items-center justify-between">
 <div>
 <h3 className="text-base font-black text-slate-900">Attendance Log History</h3>
 <p className="text-xs text-slate-400">Chronological history of recorded class sessions.</p>
 </div>
 <button
 onClick={fetchStudentAttendance}
 className="p-2 text-slate-500 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
 title="Refresh Logs"
 >
 <RefreshCw className={`w-3.5 h-3.5 ${attLoading ? 'animate-spin' : ''}`} />
 </button>
 </div>

 {attLoading ? (
 <div className="py-12 text-center text-slate-400">
 <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
 <p className="text-xs font-bold uppercase">Loading Attendance History...</p>
 </div>
 ) : !attendanceData || attendanceData.records?.length === 0 ? (
 <EmptyState
 icon={Calendar}
 title="No Attendance Records"
 description="No attendance sessions have been marked for you yet."
 />
 ) : (
 <>
 {/* Desktop / Tablet Table */}
 <div className="hidden md:block border border-slate-100 rounded-xl overflow-hidden">
 <table className="w-full text-left border-collapse text-xs">
 <thead className="bg-slate-50 text-slate-400 font-bold uppercase">
 <tr>
 <th className="py-2.5 px-3">Date</th>
 <th className="py-2.5 px-3">Subject</th>
 <th className="py-2.5 px-3">Instructor</th>
 <th className="py-2.5 px-3 text-center">Status</th>
 <th className="py-2.5 px-3">Remark</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100">
 {attendanceData.records.map((rec) => {
 const isZoom =
 rec.markedVia === 'zoom_link' || rec.remark?.toLowerCase().includes('zoom');
 return (
 <tr key={rec.id} className="hover:bg-slate-50/50">
 <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
 {new Date(rec.date).toLocaleDateString('en-US', {
 weekday: 'short',
 month: 'short',
 day: 'numeric',
 year: 'numeric',
 })}
 </td>
 <td className="py-2.5 px-3 font-medium text-slate-700">
 {rec.subject || 'General Class'}
 </td>
 <td className="py-2.5 px-3 text-slate-500">{rec.teacher || 'Class Teacher'}</td>
 <td className="py-2.5 px-3 text-center">
 <span
 className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
 rec.status === 'PRESENT'
 ? 'bg-emerald-100 text-emerald-700'
 : rec.status === 'ABSENT'
 ? 'bg-rose-100 text-rose-700'
 : rec.status === 'LATE'
 ? 'bg-amber-100 text-amber-700'
 : 'bg-blue-100 text-blue-700'
 }`}
 >
 {rec.status}
 </span>
 </td>
 <td className="py-2.5 px-3 text-slate-500">
 <div className="flex items-center gap-1.5 flex-wrap">
 {isZoom && (
 <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
 Zoom
 </span>
 )}
 <span>{rec.remark || '—'}</span>
 </div>
 </td>
 </tr>
 );
 })}
 </tbody>
 </table>
 </div>

 {/* Mobile Stacked Cards */}
 <div className="md:hidden space-y-2.5">
 {attendanceData.records.map((rec) => {
 const isZoom =
 rec.markedVia === 'zoom_link' || rec.remark?.toLowerCase().includes('zoom');
 const dateStr = new Date(rec.date).toLocaleDateString('en-US', {
 weekday: 'short',
 month: 'short',
 day: 'numeric',
 year: 'numeric',
 });
 return (
 <div
 key={rec.id}
 className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5"
 >
 <div className="flex items-center justify-between gap-2">
 <span className="text-xs font-bold text-slate-900 whitespace-nowrap">
 {dateStr}
 </span>
 <span
 className={`shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
 rec.status === 'PRESENT'
 ? 'bg-emerald-100 text-emerald-700'
 : rec.status === 'ABSENT'
 ? 'bg-rose-100 text-rose-700'
 : rec.status === 'LATE'
 ? 'bg-amber-100 text-amber-700'
 : 'bg-blue-100 text-blue-700'
 }`}
 >
 {rec.status}
 </span>
 </div>
 <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-600">
 <span className="font-semibold text-slate-700">
 {rec.subject || 'General Class'}
 </span>
 <span className="text-slate-300">•</span>
 <span className="text-slate-500">{rec.teacher || 'Class Teacher'}</span>
 {isZoom && (
 <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
 Zoom
 </span>
 )}
 </div>
 {rec.remark && !isZoom && (
 <p className="text-[11px] text-slate-500 break-words">{rec.remark}</p>
 )}
 </div>
 );
 })}
 </div>
 </>
 )}
 </GlassCard>
 </div>
 ))}

 {/* 4. ONLINE EXAMS TAB */}
 {activeTab === 'exams' && (
 !hasExamsFeature ? (
 <LockedFeaturePage featureCode="ONLINE_EXAMS" featureName="Online Examinations" />
 ) : (
 <div className="space-y-6">
 {examsError && (
 <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold">
 <div className="flex items-center gap-2">
 <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
 <span>Unable to load online exams: {examsError}</span>
 </div>
 <button
 onClick={fetchStudentExams}
 className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition shrink-0 self-start sm:self-auto"
 >
 Retry
 </button>
 </div>
 )}

 {examsLoading ? (
 <div className="py-16 flex flex-col items-center justify-center gap-3">
 <RefreshCw className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin text-slate-900" />
 <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">
 Loading online exams...
 </p>
 </div>
 ) : (
 <>
 {/* Empty state across all categories */}
 {(examsData.available?.length || 0) === 0 &&
 (examsData.upcoming?.length || 0) === 0 &&
 (examsData.completed?.length || 0) === 0 ? (
 <GlassCard padding="p-8 md:p-12" className="text-center space-y-4">
 <EmptyState
 icon={Award}
 title="No online exams are available right now."
 description="Published exams for your enrolled class will appear here."
 />
 </GlassCard>
 ) : (
 <>
 {/* 1. Available Now / Live Exams Section */}
 <div>
 <div className="flex items-center gap-2 mb-3">
 <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
 <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
 Live Exams ({examsData.available?.length || 0})
 </h3>
 </div>

 {examsData.available?.length === 0 ? (
 <div className="p-6 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-400">
 No active examinations are currently open for your enrolled batch.
 </div>
 ) : (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 {examsData.available.map((exam) => (
 <GlassCard key={exam.id} padding="p-5" className="flex flex-col justify-between space-y-4">
 <div className="space-y-3">
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-2">
 <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 tracking-wider">
 LIVE NOW
 </span>
 <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
 {exam.examType || 'MCQ'}
 </span>
 </div>
 <span className="text-xs font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-lg">
 {exam.durationMinutes} Minutes
 </span>
 </div>

 <div>
 <h4 className="text-base font-black text-slate-900 line-clamp-1">{exam.title}</h4>
 <p className="text-xs text-slate-600 font-semibold mt-0.5">
 {exam.subject?.name} {exam.subject?.code ? `(${exam.subject.code})` : ''}
 </p>
 {exam.class && (
 <p className="text-[11px] text-slate-500 mt-0.5">
 Class: <strong>{exam.class.name}</strong> {exam.class.section ? `• Sec ${exam.class.section}` : ''}
 </p>
 )}
 </div>

 {/* Exam Details Grid */}
 <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-3 rounded-xl border border-slate-200">
 <div>
 <span className="text-slate-400 font-bold block text-[10px] uppercase">Total Marks</span>
 <span className="font-black text-slate-800">{exam.totalMarks} Marks</span>
 </div>
 <div>
 <span className="text-slate-400 font-bold block text-[10px] uppercase">Passing Mark</span>
 <span className="font-bold text-slate-800">
 {exam.passingMarks} ({exam.passMarkType === 'PERCENTAGE' ? '%' : 'Marks'})
 </span>
 </div>
 {exam.startDateTime && (
 <div className="col-span-2 pt-1 border-t border-slate-200/60 flex items-center justify-between text-slate-500">
 <span>Window:</span>
 <span className="font-mono text-slate-700">
 {new Date(exam.startDateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
 {exam.endDateTime ? ` - ${new Date(exam.endDateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
 </span>
 </div>
 )}
 </div>
 </div>

 <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
 <span className="text-[11px] text-slate-500 font-medium">
 Max Attempts: <strong>{exam.maxAttempts || 1}</strong>
 </span>
 <button
 onClick={() => navigate(`/student/exams/${exam.id}`)}
 className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-colors"
 >
 {exam.hasActiveAttempt ? (
 <>
 <RotateCcw className="w-3.5 h-3.5 text-[#FFD978]" />
 <span>Resume Exam</span>
 </>
 ) : (
 <>
 <Play className="w-3.5 h-3.5 text-[#FFD978]" />
 <span>Start Exam</span>
 </>
 )}
 </button>
 </div>
 </GlassCard>
 ))}
 </div>
 )}
 </div>

 {/* 2. Upcoming Exams Section */}
 <div>
 <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider mb-3">
 Upcoming Exams ({examsData.upcoming?.length || 0})
 </h3>

 {examsData.upcoming?.length === 0 ? (
 <div className="p-6 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-400">
 No upcoming online assessments scheduled at this time.
 </div>
 ) : (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 {examsData.upcoming.map((exam) => (
 <div key={exam.id} className="p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-2">
 <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
 SCHEDULED
 </span>
 <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
 {exam.examType || 'MCQ'}
 </span>
 </div>
 <span className="text-xs font-mono text-slate-500">
 {exam.durationMinutes} Mins
 </span>
 </div>

 <div>
 <h4 className="text-sm font-bold text-slate-900">{exam.title}</h4>
 <p className="text-xs text-slate-600 mt-0.5 font-medium">
 {exam.subject?.name} {exam.subject?.code ? `(${exam.subject.code})` : ''}
 </p>
 {exam.class && (
 <p className="text-[11px] text-slate-500 mt-0.5">
 Class: {exam.class.name} {exam.class.section ? `• Sec ${exam.class.section}` : ''}
 </p>
 )}
 </div>

 <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2.5 rounded-xl border border-slate-200">
 <div>
 <span className="text-slate-400 font-bold block text-[10px] uppercase">Total Marks</span>
 <span className="font-bold text-slate-800">{exam.totalMarks} Marks</span>
 </div>
 <div>
 <span className="text-slate-400 font-bold block text-[10px] uppercase">Passing Mark</span>
 <span className="font-bold text-slate-800">{exam.passingMarks}</span>
 </div>
 </div>

 <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
 <span className="text-slate-400 text-[11px]">Starts at:</span>
 <span className="font-semibold text-amber-900 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200/60">
 {exam.startDateTime ? new Date(exam.startDateTime).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'TBD'}
 </span>
 </div>
 </div>
 ))}
 </div>
 )}
 </div>

 {/* 3. Completed Assessments Section */}
 <div>
 <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider mb-3">
 Completed Assessments ({examsData.completed?.length || 0})
 </h3>

 {examsData.completed?.length === 0 ? (
 <div className="p-6 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-400">
 No completed exam records yet.
 </div>
 ) : (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 {examsData.completed.map((exam) => (
 <div key={exam.id} className="p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex flex-col justify-between space-y-3">
 <div className="space-y-2">
 <div className="flex items-center justify-between mb-1">
 <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
 COMPLETED
 </span>
 {exam.latestResult && (
 <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
 exam.latestResult.status === 'PASS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
 }`}>
 {exam.latestResult.status} ({exam.latestResult.marks}/{exam.totalMarks})
 </span>
 )}
 </div>
 <h4 className="text-sm font-bold text-slate-900">{exam.title}</h4>
 <p className="text-xs text-slate-500 mt-0.5">
 {exam.subject?.name} {exam.subject?.code ? `(${exam.subject.code})` : ''}
 </p>
 {exam.class && (
 <p className="text-[11px] text-slate-400">
 Class: {exam.class.name} {exam.class.section ? `• Sec ${exam.class.section}` : ''}
 </p>
 )}
 </div>

 <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
 <span className="text-slate-400">Attempts: {exam.attemptsCount}</span>
 {exam.publishResult && exam.latestResult ? (
 <button
 onClick={() => setSelectedResult({ exam, result: exam.latestResult })}
 className="text-xs font-bold text-slate-900 hover:text-amber-700 underline"
 >
 View Scorecard
 </button>
 ) : (
 <span className="text-[11px] text-amber-700 font-medium">Results Pending</span>
 )}
 </div>
 </div>
 ))}
 </div>
 )}
 </div>
 </>
 )}
 </>
 )}
 </div>
 )
 )}

 {/* TERM REPORT CARDS TAB */}
 {activeTab === 'term_reports' && (
 !hasExamsFeature ? (
 <LockedFeaturePage featureCode="ONLINE_EXAMS" featureName="Online Examinations" />
 ) : (
 <div className="space-y-6">
 {termReportsLoading ? (
 <div className="py-16 text-center text-slate-400">
 <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-[#FFD978]" />
 <p className="text-xs font-bold uppercase tracking-wider">Loading Official Term Report Cards...</p>
 </div>
 ) : termReports.length === 0 ? (
 <EmptyState
 icon={FileText}
 title="No Released Report Cards Yet"
 description="Your term report cards will appear here once finalized and officially released by the institute administration."
 />
 ) : (
 <div className="space-y-6">
 {termReports.map((report) => (
 <GlassCard key={report.examGroupId} padding="p-6 md:p-8" className="space-y-6">
 {/* Report Header */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
 <div>
 <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-slate-900 text-[#FFD978] tracking-wider">
 Official Term Assessment
 </span>
 <h3 className="text-lg font-black text-slate-900 mt-1">{report.examGroupName}</h3>
 <p className="text-xs text-slate-500">
 Academic Year: {report.academicYear} • Class: {report.className}
 </p>
 </div>

 <button
 disabled={downloadingTermPdf[report.examGroupId]}
 onClick={async () => {
 if (downloadingTermPdf[report.examGroupId]) return;
 setDownloadingTermPdf((prev) => ({ ...prev, [report.examGroupId]: true }));
 try {
 await downloadAuthenticatedFile(
 `/exam-groups/${report.examGroupId}/pdf/${report.studentReport.studentId}`,
 `ReportCard_${report.examGroupName?.replace(/[^a-zA-Z0-9]/g, '_') || report.examGroupId}.pdf`
 );
 } catch (err) {
 alert(err.message || 'Failed to download report card PDF.');
 } finally {
 setDownloadingTermPdf((prev) => ({ ...prev, [report.examGroupId]: false }));
 }
 }}
 className="px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-2 shadow-xs transition self-start md:self-auto disabled:opacity-50"
 >
 {downloadingTermPdf[report.examGroupId] ? (
 <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
 ) : (
 <Download className="w-4 h-4" />
 )}
 <span>
 {downloadingTermPdf[report.examGroupId] ? 'Downloading...' : 'Download Official PDF'}
 </span>
 </button>
 </div>

 {/* Subject Marks Table (Desktop / Tablet) */}
 <div className="hidden md:block border border-slate-200 rounded-2xl overflow-hidden">
 <table className="w-full text-left text-xs">
 <thead className="bg-slate-900 text-white">
 <tr>
 <th className="py-2.5 px-3 text-[#FFD978]">Subject</th>
 <th className="py-2.5 px-3 text-right">Marks</th>
 <th className="py-2.5 px-3 text-right">Total</th>
 <th className="py-2.5 px-3 text-right">Percentage</th>
 <th className="py-2.5 px-3 text-center">Grade</th>
 <th className="py-2.5 px-3 text-center">Status</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-slate-100">
 {report.studentReport.subjectResults.map((sub) => (
 <tr key={sub.examId} className="hover:bg-slate-50/60 transition-colors">
 <td className="py-2.5 px-3 font-bold text-slate-900">{sub.subjectName}</td>
 <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
 {sub.isCompleted ? sub.marksObtained : '—'}
 </td>
 <td className="py-2.5 px-3 text-right font-mono text-slate-500">{sub.totalMarks}</td>
 <td className="py-2.5 px-3 text-right font-bold text-slate-800">
 {sub.isCompleted ? `${sub.percentage}%` : '—'}
 </td>
 <td className="py-2.5 px-3 text-center font-bold">
 <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[10px]">
 {sub.grade}
 </span>
 </td>
 <td className="py-2.5 px-3 text-center">
 <span
 className={`px-2 py-0.5 rounded-full font-bold text-[9px] uppercase ${
 sub.passStatus === 'PASS'
 ? 'bg-emerald-100 text-emerald-800'
 : 'bg-rose-100 text-rose-800'
 }`}
 >
 {sub.passStatus}
 </span>
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>

 {/* Subject Marks Stacked Cards (Mobile) */}
 <div className="md:hidden space-y-2.5">
 {report.studentReport.subjectResults.map((sub) => (
 <div
 key={sub.examId}
 className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2"
 >
 <div className="flex items-center justify-between gap-2">
 <span className="text-xs font-bold text-slate-900 min-w-0 break-words">
 {sub.subjectName}
 </span>
 <div className="flex items-center gap-1.5 shrink-0">
 <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold">
 {sub.grade}
 </span>
 <span
 className={`whitespace-nowrap px-2 py-0.5 rounded-full font-bold text-[10px] uppercase ${
 sub.passStatus === 'PASS'
 ? 'bg-emerald-100 text-emerald-800'
 : 'bg-rose-100 text-rose-800'
 }`}
 >
 {sub.passStatus}
 </span>
 </div>
 </div>
 <div className="flex items-center justify-between text-xs text-slate-600 pt-1.5 border-t border-slate-100">
 <span>
 Marks:{' '}
 <strong className="font-mono text-slate-900">
 {sub.isCompleted ? sub.marksObtained : '—'}
 </strong>{' '}
 <span className="text-slate-400 font-mono">/ {sub.totalMarks}</span>
 </span>
 <span className="font-bold text-slate-900">
 {sub.isCompleted ? `${sub.percentage}%` : '—'}
 </span>
 </div>
 </div>
 ))}
 </div>

 {/* Overall Metrics Card */}
 <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 grid grid-cols-2 md:grid-cols-5 gap-3 text-center">
 <div>
 <span className="text-[10px] font-bold text-amber-900 uppercase block">Total Marks</span>
 <span className="text-sm font-black text-slate-900">
 {report.studentReport.totalObtainedMarks} / {report.studentReport.totalPossibleMarks}
 </span>
 </div>
 <div>
 <span className="text-[10px] font-bold text-amber-900 uppercase block">Overall Average</span>
 <span className="text-sm font-black text-slate-900">{report.studentReport.overallAverage}%</span>
 </div>
 <div>
 <span className="text-[10px] font-bold text-amber-900 uppercase block">Overall Grade</span>
 <span className="text-sm font-black text-amber-900">{report.studentReport.overallGrade}</span>
 </div>
 <div>
 <span className="text-[10px] font-bold text-amber-900 uppercase block">Pass / Fail</span>
 <span
 className={`text-xs font-black px-2 py-0.5 rounded-full inline-block ${
 report.studentReport.overallPassStatus === 'PASS'
 ? 'bg-emerald-100 text-emerald-800'
 : 'bg-rose-100 text-rose-800'
 }`}
 >
 {report.studentReport.overallPassStatus}
 </span>
 </div>
 <div>
 <span className="text-[10px] font-bold text-amber-900 uppercase block">Class Rank</span>
 <span className="text-sm font-black text-slate-900">
 {report.studentReport.rankDisplay ? `#${report.studentReport.rankDisplay}` : '—'}
 </span>
 </div>
 </div>

 {/* Teacher & Principal Remarks if available */}
 {(report.studentReport.teacherRemark || report.studentReport.principalRemark) && (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
 {report.studentReport.teacherRemark && (
 <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
 <span className="font-bold text-slate-700 block mb-0.5">Teacher Remark:</span>
 <p className="text-slate-600 italic">"{report.studentReport.teacherRemark}"</p>
 </div>
 )}
 {report.studentReport.principalRemark && (
 <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
 <span className="font-bold text-slate-700 block mb-0.5">Principal Remark:</span>
 <p className="text-slate-600 italic">"{report.studentReport.principalRemark}"</p>
 </div>
 )}
 </div>
 )}
 </GlassCard>
 ))}
 </div>
 )}
 </div>
 )
 )}

 {/* 5. STUDENT PROFILE TAB */}
 {activeTab === 'profile' && (
 <GlassCard padding="p-6 md:p-8" className="space-y-6">
 <div>
 <h3 className="text-base font-black text-slate-900">Student Academic Record</h3>
 <p className="text-xs text-slate-400">Enrollment and admission details on file at {institute?.name}.</p>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
 <p className="text-xs text-slate-400 font-bold uppercase">Student Full Name</p>
 <p className="text-sm font-bold text-slate-900 mt-1">{student?.name || 'N/A'}</p>
 </div>

 <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
 <p className="text-xs text-slate-400 font-bold uppercase">Admission Number</p>
 <p className="text-sm font-mono font-bold text-slate-900 mt-1">{student?.admissionNumber || 'N/A'}</p>
 </div>

 <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
 <p className="text-xs text-slate-400 font-bold uppercase">Current Class & Section</p>
 <p className="text-sm font-bold text-slate-900 mt-1">
 {currentClass ? `${currentClass.name} ${currentClass.section ? `(${currentClass.section})` : ''}` : 'Unassigned'}
 </p>
 </div>

 <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
 <p className="text-xs text-slate-400 font-bold uppercase">Roll Number</p>
 <p className="text-sm font-mono font-bold text-slate-900 mt-1">{student?.rollNo || 'N/A'}</p>
 </div>

 <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
 <p className="text-xs text-slate-400 font-bold uppercase">Enrollment Academic Year</p>
 <p className="text-sm font-bold text-slate-900 mt-1">{activeEnrollment?.academicYear?.name || 'Active'}</p>
 </div>

 <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200">
 <p className="text-xs text-slate-400 font-bold uppercase">Contact Email</p>
 <p className="text-sm font-bold text-slate-900 mt-1">{student?.email || user?.email || 'N/A'}</p>
 </div>
 </div>
 </GlassCard>
 )}

 {/* TAB: CAMPUS GALLERY */}
 {activeTab === 'gallery' && (
 hasFeature('GALLERY') ? (
 <InstituteGalleryViewer role="STUDENT" />
 ) : (
 <LockedFeaturePage featureCode="GALLERY" featureName="Campus Gallery" />
 )
 )}

 {/* TAB: STUDY NOTES & TUTES */}
 {(activeTab === 'study_materials' || activeTab === 'study-materials' || activeTab === 'notes') && (
 hasFeature('STUDY_MATERIALS') ? (
 <StudentStudyMaterialsTab student={student} institute={institute} />
 ) : (
 <LockedFeaturePage featureCode="STUDY_MATERIALS" featureName="Study Notes & Tutes" />
 )
 )}

 {/* TAB: POLLS & VOTING */}
 {activeTab === 'polls' && (
 hasFeature('POLLS') ? (
 <RecipientPollsTab portalName="Student" />
 ) : (
 <LockedFeaturePage featureCode="POLLS" featureName="Polls & Voting" />
 )
 )}

 {/* TAB: SECURE INTERNAL MESSAGING */}
 {activeTab === 'messages' && (
 hasFeature('INTERNAL_MESSAGES') ? (
 <MessagingWorkspace portalRole="STUDENT" />
 ) : (
 <LockedFeaturePage featureCode="INTERNAL_MESSAGES" featureName="Internal Messages" />
 )
 )}

 {/* TAB: COMMUNITY GROUPS & STORIES */}
 {activeTab === 'community' && (
 <CommunityWorkspace portalRole="STUDENT" />
 )}

 {/* TAB: ABOUT EDUNEXA (READ-ONLY PLATFORM CMS) */}
 {activeTab === 'about' && (
 <PlatformAboutViewer />
 )}
 </>
 )}

 {/* Student Result View Modal */}
 {selectedResult && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
 <div className="bg-white w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl p-6 sm:p-8 shadow-lg border border-slate-200 text-center">
 <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4 ${
 selectedResult.result?.status === 'PASS' ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' : 'bg-rose-50 text-rose-600 border border-rose-200'
 }`}>
 <Award className="w-7 h-7" />
 </div>

 <h3 className="text-lg font-bold text-slate-900 mb-1">
 {selectedResult.exam?.title}
 </h3>
 <p className="text-xs text-slate-500 mb-6">
 Official Examination Scorecard
 </p>

 <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3 mb-6">
 <div className="flex items-center justify-between text-xs">
 <span className="text-slate-500 font-semibold">Total Score</span>
 <span className="text-base font-black text-slate-900">
 {selectedResult.result?.marks} / {selectedResult.exam?.totalMarks}
 </span>
 </div>
 <div className="flex items-center justify-between text-xs">
 <span className="text-slate-500 font-semibold">Percentage</span>
 <span className="text-sm font-black text-slate-800">
 {selectedResult.result?.percentage}%
 </span>
 </div>
 {selectedResult.result?.grade && (
 <div className="flex items-center justify-between text-xs">
 <span className="text-slate-500 font-semibold">Grade Achieved</span>
 <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
 Grade {selectedResult.result.grade}
 </span>
 </div>
 )}
 <div className="flex items-center justify-between text-xs">
 <span className="text-slate-500 font-semibold">Passing Standard</span>
 <span className="font-bold text-slate-700">
 {selectedResult.exam?.passingMarks} ({selectedResult.exam?.passMarkType})
 </span>
 </div>
 <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200">
 <span className="text-slate-500 font-semibold">Result</span>
 <span className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
 selectedResult.result?.status === 'PASS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
 }`}>
 {selectedResult.result?.status}
 </span>
 </div>
 {selectedResult.result?.teacherFeedback && (
 <div className="pt-2 border-t border-slate-200 text-left">
 <span className="text-[11px] font-bold text-slate-700 block mb-1">Teacher Feedback:</span>
 <p className="text-xs text-slate-600 italic bg-white p-2.5 rounded-xl border border-slate-200">
 "{selectedResult.result.teacherFeedback}"
 </p>
 </div>
 )}
 </div>

 <div className="space-y-2">
 {selectedResult.result?.id && (
 <button
 disabled={downloadingScorecardPdf}
 onClick={async () => {
 if (downloadingScorecardPdf) return;
 setDownloadingScorecardPdf(true);
 try {
 await downloadAuthenticatedFile(
 `/exams/student/results/${selectedResult.result.id}/pdf`,
 `Result_${(selectedResult.exam?.title || selectedResult.result.id).toString().replace(/[^a-zA-Z0-9]/g, '_')}.pdf`
 );
 } catch (err) {
 alert(err.message || 'Failed to download result PDF.');
 } finally {
 setDownloadingScorecardPdf(false);
 }
 }}
 className="w-full py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-50"
 >
 {downloadingScorecardPdf ? (
 <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
 ) : (
 <Download className="w-4 h-4" />
 )}
 <span>
 {downloadingScorecardPdf ? 'Generating PDF...' : 'Download Official Institute PDF'}
 </span>
 </button>
 )}

 <button
 onClick={() => setSelectedResult(null)}
 className="w-full py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
 >
 Close Scorecard
 </button>
 </div>
 </div>
 </div>
 )}
 {/* FEES & BANK SLIPS TAB */}
 {activeTab === 'fees' && (
 hasFeature('INVOICES') ? (
 <PortalFeeSlipsTab />
 ) : (
 <LockedFeaturePage featureCode="INVOICES" featureName="Fees & Payment Slips" />
 )
 )}

 </main>

 {liveClassToast && (
 <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-lg flex items-center gap-2 border border-emerald-700">
 <CheckCircle2 className="w-4 h-4 shrink-0" />
 <span>{liveClassToast}</span>
 </div>
 )}

 <MobileBottomNav
 tabs={visibleStudentTabs}
 primaryKeys={['overview', 'exams', 'study_materials', 'attendance']}
 activeTab={activeTab}
 onSelectTab={handleTabChange}
 />
 </div>
 );
}
