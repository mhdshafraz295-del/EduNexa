import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useLocation } from 'react-router-dom';
import { apiRequest } from '../../../services/api';
import AcademicYearsTab from './AcademicYearsTab';
import AcademicLevelsTab from './AcademicLevelsTab';
import TeacherAssignmentsTab from './TeacherAssignmentsTab';
import StudentEnrollmentTab from './StudentEnrollmentTab';
import ClassSubjectsModal from './ClassSubjectsModal';
import {
 Calendar,
 Layers,
 School,
 BookOpen,
 Users,
 GraduationCap,
 Plus,
 Edit2,
 Trash2,
 AlertCircle,
 CheckCircle2,
 Search,
 Archive,
 RotateCcw,
 ArrowUpDown,
 X,
} from 'lucide-react';

export default function AcademicHubPage() {
 const location = useLocation();
 const [searchParams, setSearchParams] = useSearchParams();

 // Determine initial tab from search params or pathname
 let defaultTab = 'classes';
 if (location.pathname === '/admin/classes') defaultTab = 'classes';
 else if (location.pathname === '/admin/subjects') defaultTab = 'subjects';

 const activeTab = searchParams.get('tab') || defaultTab;

 const [years, setYears] = useState([]);
 const [levels, setLevels] = useState([]);
 const [classes, setClasses] = useState([]);
 const [subjects, setSubjects] = useState([]);
 const [loading, setLoading] = useState(true);

 // Class Modal State
 const [isClassModalOpen, setIsClassModalOpen] = useState(false);
 const [editingClass, setEditingClass] = useState(null);
 const [classFormData, setClassFormData] = useState({
 name: '',
 section: '',
 academicLevelId: '',
 academicYearId: '',
 medium: 'English',
 classType: 'PHYSICAL',
 capacity: 40,
 description: '',
 });

 // Subject Modal State
 const [isSubjectModalOpen, setIsSubjectModalOpen] = useState(false);
 const [editingSubject, setEditingSubject] = useState(null);
 const [subjectFormData, setSubjectFormData] = useState({
 name: '',
 code: '',
 description: '',
 });

 // Class Subjects Modal
 const [targetClassForSubjects, setTargetClassForSubjects] = useState(null);
 const [modalError, setModalError] = useState('');
 const [submitting, setSubmitting] = useState(false);

 // Classes Search, Filter & Sort State
 const [classSearch, setClassSearch] = useState('');
 const [classYearFilter, setClassYearFilter] = useState('ALL');
 const [classLevelFilter, setClassLevelFilter] = useState('ALL');
 const [classMediumFilter, setClassMediumFilter] = useState('ALL');
 const [classStatusFilter, setClassStatusFilter] = useState('ACTIVE');
 const [classSortBy, setClassSortBy] = useState('name_asc');
 const [archivingClassId, setArchivingClassId] = useState(null);

 const fetchAllAcademicData = async (showLoadingSpinner = true) => {
 try {
 if (showLoadingSpinner) setLoading(true);
 const [yearsRes, levelsRes, classesRes, subjectsRes] = await Promise.all([
 apiRequest('/academic/years'),
 apiRequest('/academic/levels'),
 apiRequest('/academic/classes'),
 apiRequest('/academic/subjects'),
 ]);

 if (yearsRes.success && Array.isArray(yearsRes.data)) setYears(yearsRes.data);
 if (levelsRes.success && Array.isArray(levelsRes.data)) setLevels(levelsRes.data);
 if (classesRes.success && Array.isArray(classesRes.data)) setClasses(classesRes.data);
 if (subjectsRes.success && Array.isArray(subjectsRes.data)) setSubjects(subjectsRes.data);
 } catch (err) {
 console.error('Failed to fetch academic data:', err);
 } finally {
 if (showLoadingSpinner) setLoading(false);
 }
 };

 useEffect(() => {
 fetchAllAcademicData(true);
 }, []);

 // Sync tab change
 const handleTabChange = (tabKey) => {
 setSearchParams({ tab: tabKey });
 };

 // --- Classes CRUD ---
 const openCreateClassModal = () => {
 setEditingClass(null);
 const currentYear = years.find((y) => y.isCurrent) || years[0];
 setClassFormData({
 name: '',
 section: 'A',
 academicLevelId: levels[0] ? levels[0].id : '',
 academicYearId: currentYear ? currentYear.id : '',
 medium: 'English',
 classType: 'PHYSICAL',
 capacity: 40,
 description: '',
 });
 setModalError('');
 setIsClassModalOpen(true);
 };

 const openEditClassModal = (cls) => {
 setEditingClass(cls);
 setClassFormData({
 name: cls.name,
 section: cls.section || '',
 academicLevelId: cls.academicLevelId || '',
 academicYearId: cls.academicYearId || '',
 medium: cls.medium || 'English',
 classType: cls.classType || 'PHYSICAL',
 capacity: cls.capacity || 40,
 description: cls.description || '',
 });
 setModalError('');
 setIsClassModalOpen(true);
 };

 const handleClassSubmit = async (e) => {
 e.preventDefault();
 setModalError('');
 try {
 setSubmitting(true);
 const url = editingClass ? `/academic/classes/${editingClass.id}` : '/academic/classes';
 const method = editingClass ? 'PUT' : 'POST';

 const res = await apiRequest(url, {
 method,
 body: JSON.stringify(classFormData),
 });

 if (res.success) {
 setIsClassModalOpen(false);
 // Immediate local state update for instant UI feedback
 if (editingClass) {
 setClasses((prev) => prev.map((c) => (c.id === res.data.id ? res.data : c)));
 } else {
 setClasses((prev) => [res.data, ...prev]);
 }
 // Background sync
 fetchAllAcademicData(false);
 }
 } catch (err) {
 setModalError(err.message || 'Failed to save Class.');
 } finally {
 setSubmitting(false);
 }
 };

 const handleDeleteClass = async (id) => {
 if (!window.confirm('Delete this class?')) return;
 try {
 setClasses((prev) => prev.filter((c) => c.id !== id));
 const res = await apiRequest(`/academic/classes/${id}`, { method: 'DELETE' });
 if (res.success) {
 fetchAllAcademicData(false);
 }
 } catch (err) {
 alert(err.message || 'Failed to delete class.');
 fetchAllAcademicData(false);
 }
 };

 const handleToggleClassArchive = async (cls) => {
 const nextIsActive = cls.isActive === false;
 const actionLabel = nextIsActive ? 'restore' : 'archive';
 if (!window.confirm(`Are you sure you want to ${actionLabel} "${cls.name}"?`)) return;
 try {
 setArchivingClassId(cls.id);
 setClasses((prev) =>
 prev.map((c) => (c.id === cls.id ? { ...c, isActive: nextIsActive } : c))
 );
 const res = await apiRequest(`/academic/classes/${cls.id}/status`, {
 method: 'PATCH',
 body: JSON.stringify({ isActive: nextIsActive }),
 });
 if (res.success) {
 fetchAllAcademicData(false);
 }
 } catch (err) {
 alert(err.message || `Failed to ${actionLabel} class.`);
 fetchAllAcademicData(false);
 } finally {
 setArchivingClassId(null);
 }
 };

 const activeClassCount = useMemo(
 () => classes.filter((c) => c.isActive !== false).length,
 [classes]
 );

 const archivedClassCount = useMemo(
 () => classes.filter((c) => c.isActive === false).length,
 [classes]
 );

 const filteredSortedClasses = useMemo(() => {
 const q = classSearch.trim().toLowerCase();
 const filtered = classes.filter((cls) => {
 const isClassActive = cls.isActive !== false;
 if (classStatusFilter === 'ACTIVE' && !isClassActive) return false;
 if (classStatusFilter === 'ARCHIVED' && isClassActive) return false;

 if (classYearFilter !== 'ALL' && String(cls.academicYearId || '') !== String(classYearFilter)) {
 return false;
 }
 if (classLevelFilter !== 'ALL' && String(cls.academicLevelId || '') !== String(classLevelFilter)) {
 return false;
 }
 if (
 classMediumFilter !== 'ALL' &&
 (cls.medium || 'English').toLowerCase() !== classMediumFilter.toLowerCase()
 ) {
 return false;
 }

 if (q) {
 const nameMatch = (cls.name || '').toLowerCase().includes(q);
 const sectionMatch = (cls.section || '').toLowerCase().includes(q);
 const levelMatch = (cls.academicLevel?.name || '').toLowerCase().includes(q);
 const subjectMatch = (cls.classSubjects || []).some(
 (cs) =>
 (cs.subject?.name || '').toLowerCase().includes(q) ||
 (cs.subject?.code || '').toLowerCase().includes(q)
 );
 if (!nameMatch && !sectionMatch && !levelMatch && !subjectMatch) return false;
 }

 return true;
 });

 const getEnrolledCount = (cls) =>
 cls._count?.studentEnrollments ?? cls._count?.students ?? 0;

 return [...filtered].sort((a, b) => {
 if (classSortBy === 'newest') {
 const timeA = new Date(a.createdAt || 0).getTime();
 const timeB = new Date(b.createdAt || 0).getTime();
 if (timeB !== timeA) return timeB - timeA;
 return Number(b.id) - Number(a.id);
 }
 if (classSortBy === 'most_enrolled') {
 const diff = getEnrolledCount(b) - getEnrolledCount(a);
 if (diff !== 0) return diff;
 return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true });
 }
 if (classSortBy === 'year') {
 const yearA = a.academicYear?.name || '';
 const yearB = b.academicYear?.name || '';
 const yearDiff = yearB.localeCompare(yearA, undefined, { numeric: true });
 if (yearDiff !== 0) return yearDiff;
 return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true });
 }
 const nameDiff = (a.name || '').localeCompare(b.name || '', undefined, {
 numeric: true,
 sensitivity: 'base',
 });
 if (nameDiff !== 0) return nameDiff;
 return (a.section || '').localeCompare(b.section || '', undefined, { numeric: true });
 });
 }, [
 classes,
 classSearch,
 classYearFilter,
 classLevelFilter,
 classMediumFilter,
 classStatusFilter,
 classSortBy,
 ]);

 const hasActiveClassFilters =
 classSearch.trim() !== '' ||
 classYearFilter !== 'ALL' ||
 classLevelFilter !== 'ALL' ||
 classMediumFilter !== 'ALL' ||
 classStatusFilter !== 'ACTIVE';

 const resetClassFilters = () => {
 setClassSearch('');
 setClassYearFilter('ALL');
 setClassLevelFilter('ALL');
 setClassMediumFilter('ALL');
 setClassStatusFilter('ACTIVE');
 };

 // --- Subjects CRUD ---
 const openCreateSubjectModal = () => {
 setEditingSubject(null);
 setSubjectFormData({ name: '', code: '', description: '' });
 setModalError('');
 setIsSubjectModalOpen(true);
 };

 const openEditSubjectModal = (sub) => {
 setEditingSubject(sub);
 setSubjectFormData({
 name: sub.name,
 code: sub.code,
 description: sub.description || '',
 });
 setModalError('');
 setIsSubjectModalOpen(true);
 };

 const handleSubjectSubmit = async (e) => {
 e.preventDefault();
 setModalError('');
 try {
 setSubmitting(true);
 const url = editingSubject ? `/academic/subjects/${editingSubject.id}` : '/academic/subjects';
 const method = editingSubject ? 'PUT' : 'POST';

 const res = await apiRequest(url, {
 method,
 body: JSON.stringify(subjectFormData),
 });

 if (res.success) {
 setIsSubjectModalOpen(false);
 // Immediate local state update
 if (editingSubject) {
 setSubjects((prev) => prev.map((s) => (s.id === res.data.id ? res.data : s)));
 } else {
 setSubjects((prev) => [res.data, ...prev]);
 }
 // Background sync
 fetchAllAcademicData(false);
 }
 } catch (err) {
 setModalError(err.message || 'Failed to save Subject.');
 } finally {
 setSubmitting(false);
 }
 };

 const handleDeleteSubject = async (id) => {
 if (!window.confirm('Delete this subject?')) return;
 try {
 setSubjects((prev) => prev.filter((s) => s.id !== id));
 const res = await apiRequest(`/academic/subjects/${id}`, { method: 'DELETE' });
 if (res.success) {
 fetchAllAcademicData(false);
 }
 } catch (err) {
 alert(err.message || 'Failed to delete subject.');
 fetchAllAcademicData(false);
 }
 };

 const tabs = [
 { key: 'classes', label: 'Classes & Batches', icon: School, count: classes.length },
 { key: 'subjects', label: 'Subjects & Curriculum', icon: BookOpen, count: subjects.length },
 { key: 'teachers', label: 'Teacher Assignments', icon: Users },
 { key: 'enrollments', label: 'Student Enrollments', icon: GraduationCap },
 { key: 'levels', label: 'Levels & Grades', icon: Layers, count: levels.length },
 { key: 'years', label: 'Academic Years', icon: Calendar, count: years.length },
 ];

 return (
 <div className="space-y-6 w-full max-w-7xl min-w-0 overflow-x-hidden">
 {/* Header */}
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
 <div className="min-w-0">
 <span className="inline-block px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-900">
 Academic Management Foundation
 </span>
 <h2 className="text-2xl font-black tracking-tight text-slate-900 mt-1">Academics Hub</h2>
 <p className="text-xs text-slate-500">
 Configure academic years, grades, classes, subjects, teacher assignments, and student enrollments.
 </p>
 </div>
 </div>

 {/* Tabs Navigation */}
 <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 border-b border-slate-200 pb-3">
 {tabs.map((tab) => {
 const Icon = tab.icon;
 const isActive = activeTab === tab.key;
 return (
 <button
 key={tab.key}
 onClick={() => handleTabChange(tab.key)}
 className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg font-bold text-xs whitespace-nowrap transition-all duration-150 ${
 isActive
 ? 'bg-slate-900 text-white shadow-xs'
 : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900'
 }`}
 >
 <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#FFD978]' : 'text-slate-400'}`} />
 <span>{tab.label}</span>
 {tab.count !== undefined && (
 <span
 className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
 isActive ? 'bg-white/15 text-[#FFD978]' : 'bg-slate-100 text-slate-600'
 }`}
 >
 {tab.count}
 </span>
 )}
 </button>
 );
 })}
 </div>

 {/* Tab Content */}
 {loading ? (
 <div className="py-16 flex justify-center">
 <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
 </div>
 ) : (
 <>
 {activeTab === 'classes' && (
 <div className="space-y-4 min-w-0">
 <div className="flex flex-wrap items-center justify-between gap-3">
 <div className="min-w-0">
 <h3 className="text-lg font-black text-slate-900">Classes & Sections</h3>
 <p className="text-xs text-slate-500">Manage academic cohorts, streams, and assign curriculum subjects.</p>
 </div>
 <button
 onClick={openCreateClassModal}
 className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-[#FFD978] font-bold text-xs hover:bg-slate-800 transition-all active:scale-[0.98] shrink-0"
 >
 <Plus className="w-4 h-4" />
 <span>Create Class</span>
 </button>
 </div>

 {/* Search, Filter & Sort Toolbar */}
 <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
 <div className="flex flex-col md:flex-row md:items-center gap-2.5">
 <div className="relative flex-1 min-w-0">
 <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
 <input
 type="text"
 value={classSearch}
 onChange={(e) => setClassSearch(e.target.value)}
 placeholder="Search by class name, section, or subject code..."
 className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
 />
 {classSearch && (
 <button
 type="button"
 onClick={() => setClassSearch('')}
 className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
 aria-label="Clear search"
 >
 <X className="w-3.5 h-3.5" />
 </button>
 )}
 </div>

 <div className="flex items-center gap-2 shrink-0">
 <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
 <select
 value={classSortBy}
 onChange={(e) => setClassSortBy(e.target.value)}
 aria-label="Sort classes"
 className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-slate-900"
 >
 <option value="name_asc">Sort: Name (A–Z)</option>
 <option value="newest">Sort: Newest First</option>
 <option value="most_enrolled">Sort: Most Enrolled</option>
 <option value="year">Sort: Academic Year</option>
 </select>
 </div>
 </div>

 <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
 <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5">
 {[
 { key: 'ACTIVE', label: `Active (${activeClassCount})` },
 { key: 'ARCHIVED', label: `Archived (${archivedClassCount})` },
 { key: 'ALL', label: `All (${classes.length})` },
 ].map((st) => (
 <button
 key={st.key}
 type="button"
 onClick={() => setClassStatusFilter(st.key)}
 className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
 classStatusFilter === st.key
 ? 'bg-white text-slate-900 shadow-xs'
 : 'text-slate-500 hover:text-slate-800'
 }`}
 >
 {st.label}
 </button>
 ))}
 </div>

 <select
 value={classYearFilter}
 onChange={(e) => setClassYearFilter(e.target.value)}
 aria-label="Filter by academic year"
 className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-slate-900"
 >
 <option value="ALL">All Years</option>
 {years.map((y) => (
 <option key={y.id} value={y.id}>
 {y.name} {y.isCurrent ? '(Current)' : ''}
 </option>
 ))}
 </select>

 <select
 value={classLevelFilter}
 onChange={(e) => setClassLevelFilter(e.target.value)}
 aria-label="Filter by level"
 className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-slate-900"
 >
 <option value="ALL">All Levels</option>
 {levels.map((lvl) => (
 <option key={lvl.id} value={lvl.id}>
 {lvl.name}
 </option>
 ))}
 </select>

 <select
 value={classMediumFilter}
 onChange={(e) => setClassMediumFilter(e.target.value)}
 aria-label="Filter by medium"
 className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-slate-900"
 >
 <option value="ALL">All Mediums</option>
 <option value="Tamil">Tamil</option>
 <option value="Sinhala">Sinhala</option>
 <option value="English">English</option>
 </select>

 {hasActiveClassFilters && (
 <button
 type="button"
 onClick={resetClassFilters}
 className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
 >
 <X className="w-3.5 h-3.5" />
 Reset
 </button>
 )}

 <span className="ml-auto text-[11px] font-medium text-slate-400">
 Showing <strong className="text-slate-700">{filteredSortedClasses.length}</strong> of {classes.length}
 </span>
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
 {filteredSortedClasses.length === 0 ? (
 <div className="col-span-full p-8 text-center bg-white rounded-xl border border-slate-200">
 <School className="w-10 h-10 mx-auto text-slate-300 mb-2" />
 <p className="text-sm font-bold text-slate-700">
 {classes.length === 0 ? 'No Classes Created' : 'No Matching Classes'}
 </p>
 <p className="text-xs text-slate-400 mt-1">
 {classes.length === 0
 ? 'Create your first class to start assigning subjects and students.'
 : 'Try adjusting your search or filter criteria.'}
 </p>
 {hasActiveClassFilters && classes.length > 0 && (
 <button
 type="button"
 onClick={resetClassFilters}
 className="mt-3 px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
 >
 Reset Filters
 </button>
 )}
 </div>
 ) : (
 filteredSortedClasses.map((cls) => {
 const isArchived = cls.isActive === false;
 return (
 <div
 key={cls.id}
 className={`min-w-0 p-5 rounded-xl bg-white border transition-all space-y-4 flex flex-col justify-between ${
 isArchived
 ? 'border-slate-200/80 opacity-80 bg-slate-50/40'
 : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
 }`}
 >
 <div className="space-y-4 min-w-0">
 <div className="flex items-start justify-between gap-2 min-w-0">
 <div className="min-w-0 flex-1">
 <div className="flex flex-wrap items-center gap-1.5">
 <h4 className="text-base font-bold tracking-tight text-slate-900 break-words">
 {cls.name} {cls.section ? `(${cls.section})` : ''}
 </h4>
 <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 shrink-0">
 {cls.medium || 'English'}
 </span>
 {isArchived && (
 <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 shrink-0">
 Archived
 </span>
 )}
 </div>
 <p className="text-xs text-slate-500 mt-1 truncate">
 Level: {cls.academicLevel?.name || 'Unassigned'} • Year: {cls.academicYear?.name || 'Current'}
 </p>
 </div>

 <div className="flex items-center gap-0.5 shrink-0">
 <button
 onClick={() => openEditClassModal(cls)}
 title="Edit Class"
 className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
 >
 <Edit2 className="w-4 h-4" />
 </button>
 <button
 onClick={() => handleToggleClassArchive(cls)}
 disabled={archivingClassId === cls.id}
 title={isArchived ? 'Restore Class' : 'Archive / Hide Class'}
 className={`p-1.5 rounded-lg transition-colors ${
 isArchived
 ? 'text-emerald-600 hover:bg-emerald-50'
 : 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
 }`}
 >
 {isArchived ? (
 <RotateCcw className="w-4 h-4" />
 ) : (
 <Archive className="w-4 h-4" />
 )}
 </button>
 <button
 onClick={() => handleDeleteClass(cls.id)}
 title="Delete Class"
 className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
 >
 <Trash2 className="w-4 h-4" />
 </button>
 </div>
 </div>

 <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-xs">
 <div className="min-w-0">
 <span className="text-[10px] font-bold uppercase text-slate-400">Class Type</span>
 <p className="font-bold text-slate-800 truncate">{cls.classType || 'PHYSICAL'}</p>
 </div>
 <div className="text-right shrink-0">
 <span className="text-[10px] font-bold uppercase text-slate-400">Enrolled Students</span>
 <p className="font-bold text-slate-800">
 {cls._count?.studentEnrollments || cls._count?.students || 0} / {cls.capacity || '∞'}
 </p>
 </div>
 </div>
 </div>

 {/* Assigned Subjects Summary */}
 <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
 <div className="text-xs text-slate-500 min-w-0 truncate">
 <strong className="text-slate-900">{cls.classSubjects?.length || 0}</strong> Subjects Assigned
 </div>
 <button
 onClick={() => setTargetClassForSubjects(cls)}
 className="text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 px-3 py-1.5 rounded-lg transition-colors shrink-0"
 >
 Manage Subjects
 </button>
 </div>
 </div>
 );
 })
 )}
 </div>
 </div>
 )}

 {activeTab === 'subjects' && (
 <div className="space-y-6">
 <div className="flex items-center justify-between">
 <div>
 <h3 className="text-lg font-black text-slate-900">Subjects & Curriculum</h3>
 <p className="text-xs text-slate-500">Create subject catalog with codes (e.g. MATH, SCI, ENG, ICT).</p>
 </div>
 <button
 onClick={openCreateSubjectModal}
 className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-[#FFD978] font-bold text-xs hover:bg-slate-800 transition-colors shadow-xs"
 >
 <Plus className="w-4 h-4" />
 <span>Create Subject</span>
 </button>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
 {subjects.length === 0 ? (
 <div className="col-span-full p-8 text-center bg-white rounded-xl border border-slate-200">
 <BookOpen className="w-10 h-10 mx-auto text-slate-300 mb-2" />
 <p className="text-sm font-bold text-slate-700">No Subjects Created</p>
 <p className="text-xs text-slate-400 mt-1">Add curriculum subjects to assign to classes and faculty.</p>
 </div>
 ) : (
 subjects.map((sub) => (
 <div
 key={sub.id}
 className="p-6 rounded-xl bg-white border border-slate-200 shadow-xs hover:shadow-sm transition-all space-y-3"
 >
 <div className="flex items-start justify-between">
 <div>
 <div className="flex items-center gap-2">
 <h4 className="text-lg font-black text-slate-900">{sub.name}</h4>
 <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700">
 {sub.code}
 </span>
 </div>
 {sub.description && <p className="text-xs text-slate-500 mt-1">{sub.description}</p>}
 </div>

 <div className="flex items-center gap-1">
 <button
 onClick={() => openEditSubjectModal(sub)}
 className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
 >
 <Edit2 className="w-4 h-4" />
 </button>
 <button
 onClick={() => handleDeleteSubject(sub.id)}
 className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
 >
 <Trash2 className="w-4 h-4" />
 </button>
 </div>
 </div>

 <div className="pt-3 border-t border-slate-100 text-xs text-slate-400 flex items-center justify-between">
 <span>{sub._count?.classSubjects || sub.classSubjects?.length || 0} Classes Teaching</span>
 <span>{sub._count?.teacherAssignments || 0} Teachers Assigned</span>
 </div>
 </div>
 ))
 )}
 </div>
 </div>
 )}

 {activeTab === 'teachers' && (
 <TeacherAssignmentsTab
 years={years}
 classes={classes}
 subjects={subjects}
 onRefresh={() => fetchAllAcademicData(false)}
 />
 )}

 {activeTab === 'enrollments' && (
 <StudentEnrollmentTab
 years={years}
 classes={classes}
 subjects={subjects}
 />
 )}

 {activeTab === 'levels' && (
 <AcademicLevelsTab
 levels={levels}
 onRefresh={() => fetchAllAcademicData(false)}
 />
 )}

 {activeTab === 'years' && (
 <AcademicYearsTab
 years={years}
 onRefresh={() => fetchAllAcademicData(false)}
 />
 )}
 </>
 )}

 {/* Class Create/Edit Modal */}
 {isClassModalOpen && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden animate-in fade-in duration-200">
 <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-xl border border-slate-200 p-6 shadow-lg space-y-5">
 <div className="flex items-center justify-between">
 <h3 className="text-lg font-black text-slate-900">{editingClass ? 'Edit Class' : 'Create Class'}</h3>
 <button onClick={() => setIsClassModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">
 ✕
 </button>
 </div>

 {modalError && (
 <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center gap-2">
 <AlertCircle className="w-4 h-4 shrink-0" />
 <span>{modalError}</span>
 </div>
 )}

 <form onSubmit={handleClassSubmit} className="space-y-4">
 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Class Name</label>
 <input
 type="text"
 required
 placeholder="e.g. Grade 10"
 value={classFormData.name}
 onChange={(e) => setClassFormData({ ...classFormData, name: e.target.value })}
 className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
 />
 </div>
 <div>
 <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Section / Batch</label>
 <input
 type="text"
 placeholder="e.g. A, B, Weekend"
 value={classFormData.section}
 onChange={(e) => setClassFormData({ ...classFormData, section: e.target.value })}
 className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
 />
 </div>
 </div>

 <div className="grid grid-cols-2 gap-3">
 <div>
 <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Academic Level</label>
 <select
 value={classFormData.academicLevelId}
 onChange={(e) => setClassFormData({ ...classFormData, academicLevelId: e.target.value })}
 className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white"
 >
 <option value="">None / Custom</option>
 {levels.map((lvl) => (
 <option key={lvl.id} value={lvl.id}>
 {lvl.name} ({lvl.code})
 </option>
 ))}
 </select>
 </div>
 <div>
 <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Academic Year</label>
 <select
 value={classFormData.academicYearId}
 onChange={(e) => setClassFormData({ ...classFormData, academicYearId: e.target.value })}
 className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white"
 >
 <option value="">Current Year</option>
 {years.map((y) => (
 <option key={y.id} value={y.id}>
 {y.name} {y.isCurrent ? '(Current)' : ''}
 </option>
 ))}
 </select>
 </div>
 </div>

 <div className="grid grid-cols-3 gap-3">
 <div>
 <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Medium</label>
 <select
 value={classFormData.medium}
 onChange={(e) => setClassFormData({ ...classFormData, medium: e.target.value })}
 className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white"
 >
 <option value="English">English</option>
 <option value="Sinhala">Sinhala</option>
 <option value="Tamil">Tamil</option>
 <option value="Other">Other</option>
 </select>
 </div>
 <div>
 <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Class Type</label>
 <select
 value={classFormData.classType}
 onChange={(e) => setClassFormData({ ...classFormData, classType: e.target.value })}
 className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white"
 >
 <option value="PHYSICAL">PHYSICAL</option>
 <option value="ONLINE">ONLINE</option>
 <option value="HYBRID">HYBRID</option>
 </select>
 </div>
 <div>
 <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Capacity</label>
 <input
 type="number"
 value={classFormData.capacity}
 onChange={(e) => setClassFormData({ ...classFormData, capacity: e.target.value })}
 className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900"
 />
 </div>
 </div>

 <div className="flex items-center justify-end gap-3 pt-3">
 <button
 type="button"
 onClick={() => setIsClassModalOpen(false)}
 className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-700"
 >
 Cancel
 </button>
 <button
 type="submit"
 disabled={submitting}
 className="px-5 py-2.5 rounded-xl bg-slate-900 text-[#FFD978] font-bold text-xs hover:bg-slate-800 transition-colors shadow-xs"
 >
 {submitting ? 'Saving...' : editingClass ? 'Update Class' : 'Create Class'}
 </button>
 </div>
 </form>
 </div>
 </div>
 )}

 {/* Subject Create/Edit Modal */}
 {isSubjectModalOpen && (
 <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden animate-in fade-in duration-200">
 <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-xl border border-slate-200 p-6 shadow-lg space-y-5">
 <div className="flex items-center justify-between">
 <h3 className="text-lg font-black text-slate-900">{editingSubject ? 'Edit Subject' : 'New Subject'}</h3>
 <button onClick={() => setIsSubjectModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">
 ✕
 </button>
 </div>

 {modalError && (
 <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center gap-2">
 <AlertCircle className="w-4 h-4 shrink-0" />
 <span>{modalError}</span>
 </div>
 )}

 <form onSubmit={handleSubjectSubmit} className="space-y-4">
 <div>
 <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Subject Name</label>
 <input
 type="text"
 required
 placeholder="e.g. Mathematics, Science, ICT"
 value={subjectFormData.name}
 onChange={(e) => setSubjectFormData({ ...subjectFormData, name: e.target.value })}
 className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:border-slate-900"
 />
 </div>

 <div>
 <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Subject Code</label>
 <input
 type="text"
 required
 placeholder="e.g. MATH, SCI, ICT10"
 value={subjectFormData.code}
 onChange={(e) => setSubjectFormData({ ...subjectFormData, code: e.target.value.toUpperCase() })}
 className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 uppercase focus:outline-none focus:border-slate-900"
 />
 </div>

 <div>
 <label className="block text-xs font-bold uppercase text-slate-400 mb-1">Description (Optional)</label>
 <textarea
 rows={2}
 placeholder="Brief curriculum overview"
 value={subjectFormData.description}
 onChange={(e) => setSubjectFormData({ ...subjectFormData, description: e.target.value })}
 className="w-full px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 resize-none focus:outline-none focus:border-slate-900"
 />
 </div>

 <div className="flex items-center justify-end gap-3 pt-3">
 <button
 type="button"
 onClick={() => setIsSubjectModalOpen(false)}
 className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-700"
 >
 Cancel
 </button>
 <button
 type="submit"
 disabled={submitting}
 className="px-5 py-2.5 rounded-xl bg-slate-900 text-[#FFD978] font-bold text-xs hover:bg-slate-800 transition-colors shadow-xs"
 >
 {submitting ? 'Saving...' : editingSubject ? 'Update Subject' : 'Create Subject'}
 </button>
 </div>
 </form>
 </div>
 </div>
 )}

 {/* Class Subjects Assignment Modal */}
 <ClassSubjectsModal
 isOpen={Boolean(targetClassForSubjects)}
 onClose={() => setTargetClassForSubjects(null)}
 targetClass={targetClassForSubjects}
 allSubjects={subjects}
 onSaved={() => fetchAllAcademicData(false)}
 />
 </div>
 );
}
