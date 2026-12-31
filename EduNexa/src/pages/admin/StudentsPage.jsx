import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  apiRequest,
  downloadAuthenticatedFile,
  fetchProtectedAssetBlobUrl,
  revokeProtectedAssetBlobUrl,
} from '../../services/api';
import {
  GraduationCap,
  Plus,
  Search,
  UserPlus,
  X,
  Check,
  AlertCircle,
  Edit3,
  BookOpen,
  KeyRound,
  Upload,
  Download,
  Link2,
  Copy,
  QrCode,
  Trash2,
  Clock,
  CheckCircle2,
  XCircle,
  Hash,
  FileSpreadsheet,
  RefreshCw,
  Power,
  Sparkles,
  Receipt,
  ZoomIn,
  ZoomOut,
  ExternalLink,
  Archive,
  RotateCcw,
  MoreVertical,
  AlertTriangle,
} from 'lucide-react';
import PlanUsageBanner from '../../components/subscription/PlanUsageBanner';
import { useSubscription } from '../../context/SubscriptionContext';

function getReceiptExpiryInfo(student) {
  if (!student?.registrationReceiptPath) {
    return { hasReceipt: false, isExpired: false, label: '' };
  }
  if (student.registrationReceiptPath === '__EXPIRED__') {
    return { hasReceipt: true, isExpired: true, label: 'Expired (48h auto-cleanup)' };
  }
  if (!student.registrationReceiptExpiresAt) {
    return { hasReceipt: true, isExpired: false, label: 'Expires within 48h' };
  }
  const diffMs = new Date(student.registrationReceiptExpiresAt).getTime() - Date.now();
  if (diffMs <= 0) {
    return { hasReceipt: true, isExpired: true, label: 'Expired (48h auto-cleanup)' };
  }
  const hours = Math.ceil(diffMs / (60 * 60 * 1000));
  return {
    hasReceipt: true,
    isExpired: false,
    label: hours > 1 ? `Expires in ${hours}h` : 'Expires in < 1h',
  };
}

function generateStrongPassword(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

export default function StudentsPage() {
  const { refreshSubscription } = useSubscription();
  const [activeTab, setActiveTab] = useState('directory'); // 'directory' | 'pending' | 'links'

  const [students, setStudents] = useState([]);
  const [pendingStudents, setPendingStudents] = useState([]);
  const [archivedStudents, setArchivedStudents] = useState([]);
  const [regLinks, setRegLinks] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [archivedLoading, setArchivedLoading] = useState(false);
  const [linksLoading, setLinksLoading] = useState(false);

  // Lifecycle Action States
  const [openRowMenuId, setOpenRowMenuId] = useState(null);
  const [deleteConfirmStudent, setDeleteConfirmStudent] = useState(null);
  const [lifecycleLoadingId, setLifecycleLoadingId] = useState(null);
  const [bulkArchiveModalOpen, setBulkArchiveModalOpen] = useState(false);
  const [bulkArchiveClassId, setBulkArchiveClassId] = useState('');
  const [bulkArchiveLoading, setBulkArchiveLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [studentIdFilter, setStudentIdFilter] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);

  // Password Reset Modal State
  const [resetPwdStudent, setResetPwdStudent] = useState(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [resetPwdLoading, setResetPwdLoading] = useState(false);
  const [resetPwdError, setResetPwdError] = useState('');
  const [copiedPwd, setCopiedPwd] = useState(false);

  // Bulk CSV Import Modal State
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvPreviewData, setCsvPreviewData] = useState(null);
  const [csvUploading, setCsvUploading] = useState(false);
  const [csvConfirming, setCsvConfirming] = useState(false);
  const [csvError, setCsvError] = useState('');
  const csvInputRef = useRef(null);

  // Registration Link CRUD & QR Modal State
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState(null);
  const [linkForm, setLinkForm] = useState({
    title: '',
    classId: '',
    isActive: true,
    expiresAt: '',
  });
  const [linkSaving, setLinkSaving] = useState(false);
  const [linkFormError, setLinkFormError] = useState('');
  const [qrModalLink, setQrModalLink] = useState(null);
  const [copiedLinkId, setCopiedLinkId] = useState(null);

  // Pending approval action loading
  const [approvalActionId, setApprovalActionId] = useState(null);

  // Registration Receipt Preview Modal State
  const [receiptModalStudent, setReceiptModalStudent] = useState(null);
  const [receiptBlobUrl, setReceiptBlobUrl] = useState(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptExpiredState, setReceiptExpiredState] = useState(false);
  const [receiptZoomed, setReceiptZoomed] = useState(false);

  useEffect(() => {
    return () => {
      if (receiptBlobUrl) revokeProtectedAssetBlobUrl(receiptBlobUrl);
    };
  }, [receiptBlobUrl]);

  const openReceiptPreviewModal = async (student) => {
    if (receiptBlobUrl) {
      revokeProtectedAssetBlobUrl(receiptBlobUrl);
      setReceiptBlobUrl(null);
    }
    setReceiptModalStudent(student);
    setReceiptZoomed(false);
    const info = getReceiptExpiryInfo(student);
    setReceiptExpiredState(info.isExpired);

    if (!student.registrationReceiptPath || info.isExpired) {
      return;
    }

    try {
      setReceiptLoading(true);
      const blobUrl = await fetchProtectedAssetBlobUrl(`/students/${student.id}/registration-receipt`);
      setReceiptBlobUrl(blobUrl);
    } catch (err) {
      console.error('Registration receipt preview error:', err);
      setReceiptExpiredState(true);
    } finally {
      setReceiptLoading(false);
    }
  };

  const closeReceiptPreviewModal = () => {
    if (receiptBlobUrl) {
      revokeProtectedAssetBlobUrl(receiptBlobUrl);
      setReceiptBlobUrl(null);
    }
    setReceiptModalStudent(null);
    setReceiptZoomed(false);
  };

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4500);
  };

  // Registration Form State
  const [formData, setFormData] = useState({
    name: '',
    admissionNumber: '',
    email: '',
    password: '',
    classId: '',
    phone: '',
    gender: 'Male',
    address: '',
    sendLoginSms: false,
  });
  const [registerClassSubjects, setRegisterClassSubjects] = useState([]);
  const [registerSelectedSubjectIds, setRegisterSelectedSubjectIds] = useState([]);
  const [loadingRegisterClassSubjects, setLoadingRegisterClassSubjects] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  // Edit Form State
  const [editFormData, setEditFormData] = useState({
    name: '',
    phone: '',
    gender: 'Male',
    address: '',
    classId: '',
  });
  const [editClassSubjects, setEditClassSubjects] = useState([]);
  const [editSelectedSubjectIds, setEditSelectedSubjectIds] = useState([]);
  const [loadingEditClassSubjects, setLoadingEditClassSubjects] = useState(false);
  const [editFormLoading, setEditFormLoading] = useState(false);
  const [editFormError, setEditFormError] = useState('');

  const fetchStudents = useCallback(async (overrideSearch = search, overrideStudentId = studentIdFilter) => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (overrideSearch?.trim()) params.set('search', overrideSearch.trim());
      if (overrideStudentId?.trim()) params.set('studentId', overrideStudentId.trim());
      const res = await apiRequest(`/students?${params.toString()}`);
      if (res.success) setStudents(res.data || []);
    } catch (err) {
      console.error('Fetch students error:', err);
    } finally {
      setLoading(false);
    }
  }, [search, studentIdFilter]);

  const fetchPendingStudents = useCallback(async (overrideStudentId = studentIdFilter) => {
    try {
      setPendingLoading(true);
      const params = new URLSearchParams();
      if (overrideStudentId?.trim()) params.set('studentId', overrideStudentId.trim());
      const res = await apiRequest(`/students/pending?${params.toString()}`);
      if (res.success) setPendingStudents(res.data || []);
    } catch (err) {
      console.error('Fetch pending students error:', err);
    } finally {
      setPendingLoading(false);
    }
  }, [studentIdFilter]);

  const fetchArchivedStudents = useCallback(async (overrideStudentId = studentIdFilter) => {
    try {
      setArchivedLoading(true);
      const params = new URLSearchParams();
      if (overrideStudentId?.trim()) params.set('studentId', overrideStudentId.trim());
      const res = await apiRequest(`/students/archived?${params.toString()}`);
      if (res.success) setArchivedStudents(res.data || []);
    } catch (err) {
      console.error('Fetch archived students error:', err);
    } finally {
      setArchivedLoading(false);
    }
  }, [studentIdFilter]);

  const fetchRegistrationLinks = useCallback(async () => {
    try {
      setLinksLoading(true);
      const res = await apiRequest('/registration-links');
      if (res.success) setRegLinks(res.data || []);
    } catch (err) {
      console.error('Fetch registration links error:', err);
    } finally {
      setLinksLoading(false);
    }
  }, []);

  const fetchClasses = useCallback(async () => {
    try {
      const res = await apiRequest('/academic/classes');
      if (res.success) setClasses(res.data || []);
    } catch (err) {
      console.error('Fetch classes error:', err);
    }
  }, []);

  useEffect(() => {
    fetchStudents('', '');
    fetchPendingStudents('');
    fetchArchivedStudents('');
    fetchRegistrationLinks();
    fetchClasses();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (activeTab === 'directory') {
        fetchStudents(search, studentIdFilter);
      } else if (activeTab === 'pending') {
        fetchPendingStudents(studentIdFilter);
      } else if (activeTab === 'archived') {
        fetchArchivedStudents(studentIdFilter);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [search, studentIdFilter, activeTab]);

  // Close row action menu when clicking outside
  useEffect(() => {
    if (openRowMenuId === null) return;
    const handleOutsideClick = () => setOpenRowMenuId(null);
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, [openRowMenuId]);

  // Year-End Lifecycle Handlers (Archive, Restore, Bulk Archive, Safe Permanent Delete)
  const handleArchiveStudent = async (st) => {
    setOpenRowMenuId(null);
    try {
      setLifecycleLoadingId(st.id);
      const res = await apiRequest(`/students/${st.id}/archive`, { method: 'PATCH' });
      if (res.success) {
        showToast(res.message || `${st.name} archived.`);
        fetchStudents(search, studentIdFilter);
        fetchArchivedStudents(studentIdFilter);
        refreshSubscription();
      }
    } catch (err) {
      alert(err.message || 'Failed to archive student.');
    } finally {
      setLifecycleLoadingId(null);
    }
  };

  const handleRestoreStudent = async (st) => {
    try {
      setLifecycleLoadingId(st.id);
      const res = await apiRequest(`/students/${st.id}/restore`, { method: 'PATCH' });
      if (res.success) {
        showToast(res.message || `${st.name} restored to Directory.`);
        fetchArchivedStudents(studentIdFilter);
        fetchStudents(search, studentIdFilter);
        refreshSubscription();
      }
    } catch (err) {
      if (err.code !== 'PLAN_LIMIT_REACHED') {
        alert(err.message || 'Failed to restore student.');
      }
    } finally {
      setLifecycleLoadingId(null);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!deleteConfirmStudent) return;
    try {
      setLifecycleLoadingId(deleteConfirmStudent.id);
      const res = await apiRequest(`/students/${deleteConfirmStudent.id}`, { method: 'DELETE' });
      if (res.success) {
        showToast(res.message || 'Student permanently deleted.');
        setDeleteConfirmStudent(null);
        fetchStudents(search, studentIdFilter);
        fetchArchivedStudents(studentIdFilter);
        refreshSubscription();
      }
    } catch (err) {
      alert(err.message || 'Failed to delete student.');
    } finally {
      setLifecycleLoadingId(null);
    }
  };

  const handleBulkArchiveClassSubmit = async (e) => {
    e.preventDefault();
    if (!bulkArchiveClassId) return;
    try {
      setBulkArchiveLoading(true);
      const res = await apiRequest('/students/bulk-archive', {
        method: 'POST',
        body: JSON.stringify({ classId: bulkArchiveClassId }),
      });
      if (res.success) {
        setBulkArchiveModalOpen(false);
        setBulkArchiveClassId('');
        showToast(res.message || 'Batch archived successfully.');
        fetchStudents(search, studentIdFilter);
        fetchArchivedStudents(studentIdFilter);
        refreshSubscription();
      }
    } catch (err) {
      alert(err.message || 'Failed to bulk archive class.');
    } finally {
      setBulkArchiveLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (activeTab === 'pending') fetchPendingStudents(studentIdFilter);
    else fetchStudents(search, studentIdFilter);
  };

  // Approval Queue Handlers
  const handleApproveStudent = async (st) => {
    try {
      setApprovalActionId(st.id);
      const res = await apiRequest(`/students/${st.id}/approve`, { method: 'PATCH' });
      if (res.success) {
        showToast(`${st.name || 'Student'} approved and enrolled!`);
        fetchPendingStudents(studentIdFilter);
        fetchStudents(search, studentIdFilter);
        refreshSubscription();
      }
    } catch (err) {
      if (err.code !== 'PLAN_LIMIT_REACHED') {
        alert(err.message || 'Failed to approve student.');
      }
    } finally {
      setApprovalActionId(null);
    }
  };

  const handleRejectStudent = async (st) => {
    if (!window.confirm(`Reject registration for ${st.name} (${st.studentId || st.admissionNumber})?`)) return;
    try {
      setApprovalActionId(st.id);
      const res = await apiRequest(`/students/${st.id}/reject`, { method: 'PATCH' });
      if (res.success) {
        showToast(`Registration rejected for ${st.name || 'student'}.`);
        fetchPendingStudents(studentIdFilter);
      }
    } catch (err) {
      alert(err.message || 'Failed to reject student.');
    } finally {
      setApprovalActionId(null);
    }
  };

  // Reset Password Handler
  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!resetPwdStudent) return;
    if (newPasswordInput.length < 6) {
      setResetPwdError('Password must be at least 6 characters.');
      return;
    }
    try {
      setResetPwdLoading(true);
      setResetPwdError('');
      const res = await apiRequest(`/students/${resetPwdStudent.id}/reset-password`, {
        method: 'PATCH',
        body: JSON.stringify({ password: newPasswordInput }),
      });
      if (res.success) {
        showToast(res.message || 'Student password updated.');
        setResetPwdStudent(null);
        setNewPasswordInput('');
      }
    } catch (err) {
      setResetPwdError(err.message || 'Failed to reset password.');
    } finally {
      setResetPwdLoading(false);
    }
  };

  // Bulk CSV Import Handlers
  const handleDownloadCsvTemplate = async () => {
    try {
      await downloadAuthenticatedFile('/students/import/template', 'student_import_template.csv');
    } catch (err) {
      setCsvError(err.message || 'Failed to download CSV template.');
    }
  };

  const handleCsvFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError('');
    setCsvPreviewData(null);
    try {
      setCsvUploading(true);
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiRequest('/students/import/preview', {
        method: 'POST',
        body: fd,
      });
      if (res.success) {
        setCsvPreviewData(res.data);
      }
    } catch (err) {
      setCsvError(err.message || 'Failed to parse CSV file.');
    } finally {
      setCsvUploading(false);
      e.target.value = '';
    }
  };

  const handleConfirmCsvImport = async () => {
    const validRows = (csvPreviewData?.rows || []).filter((r) => r.isValid);
    if (validRows.length === 0) return;
    try {
      setCsvConfirming(true);
      setCsvError('');
      const res = await apiRequest('/students/import/confirm', {
        method: 'POST',
        body: JSON.stringify({ rows: validRows }),
      });
      if (res.success) {
        setCsvModalOpen(false);
        setCsvPreviewData(null);
        showToast(res.message || `Imported ${res.data?.importedCount || validRows.length} students!`);
        fetchStudents(search, studentIdFilter);
        refreshSubscription();
      }
    } catch (err) {
      setCsvError(err.message || 'Failed to confirm CSV import.');
    } finally {
      setCsvConfirming(false);
    }
  };

  // Registration Link CRUD Handlers
  const openCreateLinkModal = () => {
    setEditingLink(null);
    setLinkForm({ title: '', classId: '', isActive: true, expiresAt: '' });
    setLinkFormError('');
    setLinkModalOpen(true);
  };

  const openEditLinkModal = (lnk) => {
    setEditingLink(lnk);
    setLinkForm({
      title: lnk.title || '',
      classId: lnk.classId ? String(lnk.classId) : '',
      isActive: lnk.isActive ?? true,
      expiresAt: lnk.expiresAt ? new Date(lnk.expiresAt).toISOString().slice(0, 16) : '',
    });
    setLinkFormError('');
    setLinkModalOpen(true);
  };

  const handleSaveLink = async (e) => {
    e.preventDefault();
    if (!linkForm.title.trim()) {
      setLinkFormError('Link title is required.');
      return;
    }
    try {
      setLinkSaving(true);
      setLinkFormError('');
      const payload = {
        title: linkForm.title.trim(),
        classId: linkForm.classId || null,
        isActive: linkForm.isActive,
        expiresAt: linkForm.expiresAt ? new Date(linkForm.expiresAt).toISOString() : null,
      };
      const res = editingLink
        ? await apiRequest(`/registration-links/${editingLink.id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiRequest('/registration-links', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      if (res.success) {
        setLinkModalOpen(false);
        showToast(editingLink ? 'Registration link updated.' : 'Branded registration link created!');
        fetchRegistrationLinks();
      }
    } catch (err) {
      setLinkFormError(err.message || 'Failed to save registration link.');
    } finally {
      setLinkSaving(false);
    }
  };

  const handleToggleLinkActive = async (lnk) => {
    try {
      const res = await apiRequest(`/registration-links/${lnk.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !lnk.isActive }),
      });
      if (res.success) {
        showToast(lnk.isActive ? 'Registration link paused.' : 'Registration link activated.');
        fetchRegistrationLinks();
      }
    } catch (err) {
      alert(err.message || 'Failed to toggle link status.');
    }
  };

  const handleDeleteLink = async (lnk) => {
    if (!window.confirm(`Delete registration link "${lnk.title}"?`)) return;
    try {
      const res = await apiRequest(`/registration-links/${lnk.id}`, { method: 'DELETE' });
      if (res.success) {
        showToast('Registration link deleted.');
        fetchRegistrationLinks();
      }
    } catch (err) {
      alert(err.message || 'Failed to delete registration link.');
    }
  };

  const getPublicJoinUrl = (token) => `${window.location.origin}/join/${token}`;

  const handleCopyJoinUrl = (lnk) => {
    const url = getPublicJoinUrl(lnk.token);
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLinkId(lnk.id);
    showToast('Public registration link copied to clipboard!');
    setTimeout(() => setCopiedLinkId(null), 2000);
  };

  // Cascading class selection for Registration Modal
  const handleRegisterClassChange = async (selectedClassId) => {
    setFormData((prev) => ({ ...prev, classId: selectedClassId }));
    setRegisterSelectedSubjectIds([]);

    if (!selectedClassId) {
      setRegisterClassSubjects([]);
      return;
    }

    try {
      setLoadingRegisterClassSubjects(true);
      const res = await apiRequest(`/academic/classes/${selectedClassId}/subjects`);
      if (res.success && Array.isArray(res.data)) {
        const subjects = res.data.map((item) => item.subject).filter(Boolean);
        setRegisterClassSubjects(subjects);
        // Pre-select all subjects by default for convenience
        setRegisterSelectedSubjectIds(subjects.map((s) => s.id));
      } else {
        setRegisterClassSubjects([]);
      }
    } catch (err) {
      console.error('Error fetching class subjects:', err);
      setRegisterClassSubjects([]);
    } finally {
      setLoadingRegisterClassSubjects(false);
    }
  };

  const toggleRegisterSubject = (subjectId) => {
    if (registerSelectedSubjectIds.includes(subjectId)) {
      setRegisterSelectedSubjectIds(registerSelectedSubjectIds.filter((id) => id !== subjectId));
    } else {
      setRegisterSelectedSubjectIds([...registerSelectedSubjectIds, subjectId]);
    }
  };

  const handleCreateStudent = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim()) {
      setFormError('Student name and email are required.');
      return;
    }

    try {
      setFormLoading(true);
      setFormError('');
      const payload = {
        ...formData,
        subjectIds: registerSelectedSubjectIds,
      };

      const res = await apiRequest('/students', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.success) {
        setIsModalOpen(false);
        setFormData({
          name: '',
          admissionNumber: '',
          email: '',
          password: '',
          classId: '',
          phone: '',
          gender: 'Male',
          address: '',
          sendLoginSms: false,
        });
        setRegisterClassSubjects([]);
        setRegisterSelectedSubjectIds([]);
        fetchStudents();
        refreshSubscription();
      }
    } catch (err) {
      setFormError(err.message || 'Failed to register student.');
    } finally {
      setFormLoading(false);
    }
  };

  // Open Edit Modal and pre-fill details
  const openEditModal = async (student) => {
    setEditingStudent(student);
    const initialClassId = student.classId ? student.classId.toString() : '';

    setEditFormData({
      name: student.name || `${student.firstName || ''} ${student.lastName || ''}`.trim(),
      phone: student.phone || '',
      gender: student.gender || 'Male',
      address: student.address || '',
      classId: initialClassId,
    });

    setEditFormError('');
    setIsEditModalOpen(true);

    if (initialClassId) {
      await fetchEditClassSubjects(initialClassId, student);
    } else {
      setEditClassSubjects([]);
      setEditSelectedSubjectIds([]);
    }
  };

  const fetchEditClassSubjects = async (targetClassId, studentObj = editingStudent) => {
    if (!targetClassId) {
      setEditClassSubjects([]);
      setEditSelectedSubjectIds([]);
      return;
    }

    try {
      setLoadingEditClassSubjects(true);
      const res = await apiRequest(`/academic/classes/${targetClassId}/subjects`);
      if (res.success && Array.isArray(res.data)) {
        const subjects = res.data.map((item) => item.subject).filter(Boolean);
        setEditClassSubjects(subjects);

        // Check if student was explicitly subject-configured
        if (studentObj && studentObj.subjectsConfigured) {
          const currentlyEnrolledIds = (studentObj.studentSubjects || []).map((ss) => ss.subjectId);
          setEditSelectedSubjectIds(currentlyEnrolledIds);
        } else {
          // Legacy unconfigured student: pre-select all class subjects as initial draft
          setEditSelectedSubjectIds(subjects.map((s) => s.id));
        }
      } else {
        setEditClassSubjects([]);
        setEditSelectedSubjectIds([]);
      }
    } catch (err) {
      console.error('Error loading edit class subjects:', err);
      setEditClassSubjects([]);
      setEditSelectedSubjectIds([]);
    } finally {
      setLoadingEditClassSubjects(false);
    }
  };

  const handleEditClassChange = async (newClassId) => {
    setEditFormData((prev) => ({ ...prev, classId: newClassId }));
    setEditSelectedSubjectIds([]);
    await fetchEditClassSubjects(newClassId, null);
  };

  const toggleEditSubject = (subjectId) => {
    if (editSelectedSubjectIds.includes(subjectId)) {
      setEditSelectedSubjectIds(editSelectedSubjectIds.filter((id) => id !== subjectId));
    } else {
      setEditSelectedSubjectIds([...editSelectedSubjectIds, subjectId]);
    }
  };

  const handleUpdateStudent = async (e) => {
    e.preventDefault();
    if (!editingStudent) return;

    try {
      setEditFormLoading(true);
      setEditFormError('');

      const payload = {
        name: editFormData.name,
        phone: editFormData.phone,
        gender: editFormData.gender,
        address: editFormData.address,
        classId: editFormData.classId || null,
        subjectIds: editSelectedSubjectIds,
      };

      const res = await apiRequest(`/students/${editingStudent.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      if (res.success) {
        setIsEditModalOpen(false);
        setEditingStudent(null);
        fetchStudents();
      }
    } catch (err) {
      setEditFormError(err.message || 'Failed to update student.');
    } finally {
      setEditFormLoading(false);
    }
  };

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      <PlanUsageBanner resource="students" />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Student Onboarding &amp; Directory</h2>
          <p className="text-sm text-slate-500">Manage enrolled students, self-registration approvals, branded join links &amp; bulk CSV imports</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCsvPreviewData(null);
              setCsvError('');
              setCsvModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs transition-all cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-indigo-600" />
            <span>Bulk Import CSV</span>
          </button>
          <button
            type="button"
            onClick={openCreateLinkModal}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-semibold text-xs transition-all cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-amber-700" />
            <span>New Join Link</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFormData({
                name: '',
                admissionNumber: '',
                email: '',
                password: '',
                classId: '',
                phone: '',
                gender: 'Male',
                address: '',
              });
              setRegisterClassSubjects([]);
              setRegisterSelectedSubjectIds([]);
              setFormError('');
              setIsModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs shadow-xs transition-all active:scale-[0.98] cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#FFD978]" />
            <span>Register Student</span>
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button onClick={() => setToastMsg('')} className="text-emerald-700 hover:text-emerald-900">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3 Main Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('directory')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-2 cursor-pointer ${
            activeTab === 'directory'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5" />
          <span>Directory ({students.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('pending');
            fetchPendingStudents(studentIdFilter);
          }}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-2 cursor-pointer ${
            activeTab === 'pending'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Pending Approvals</span>
          {pendingStudents.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-none">
              {pendingStudents.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('links');
            fetchRegistrationLinks();
          }}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-2 cursor-pointer ${
            activeTab === 'links'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>Registration Links ({regLinks.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('archived');
            fetchArchivedStudents(studentIdFilter);
          }}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-2 cursor-pointer ${
            activeTab === 'archived'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Archive className="w-3.5 h-3.5" />
          <span>Archived</span>
          {archivedStudents.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-black leading-none">
              {archivedStudents.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: DIRECTORY */}
      {activeTab === 'directory' && (
        <>
          {/* Filter Bar: Prominent Search by Student ID + General Search */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[190px] max-w-xs">
                <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-600 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search by Student ID..."
                  value={studentIdFilter}
                  onChange={(e) => setStudentIdFilter(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-amber-50/40 border border-amber-200 rounded-lg text-xs font-mono font-semibold text-slate-900 placeholder-slate-500 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                />
                {studentIdFilter && (
                  <button
                    type="button"
                    onClick={() => setStudentIdFilter('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search by name, phone, or email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </form>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setBulkArchiveClassId('');
                  setBulkArchiveModalOpen(true);
                }}
                className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 text-slate-600" />
                <span>Bulk Archive Class</span>
              </button>
              <span className="text-xs text-slate-500 font-semibold">
                Showing {students.length} active
              </span>
            </div>
          </div>

          {/* Directory Table (Desktop) + Stacked Cards (Mobile) */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            {loading ? (
              <div className="py-12 flex justify-center">
                <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
              </div>
            ) : students.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-sm px-4">
                <GraduationCap className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                <p className="font-bold text-slate-700">No students found</p>
                <p className="text-xs text-slate-400 mt-1">Register a student, import via CSV, or share a branded registration link.</p>
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/75 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        <th className="py-3 px-4 whitespace-nowrap">Student</th>
                        <th className="py-3 px-4 whitespace-nowrap">Student ID</th>
                        <th className="py-3 px-4 whitespace-nowrap">Class / Division</th>
                        <th className="py-3 px-4 whitespace-nowrap">Subjects</th>
                        <th className="py-3 px-4 whitespace-nowrap">Contact</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {students.map((st) => {
                        const hasExplicitSubjects = st.subjectsConfigured;
                        const enrolledCount = (st.studentSubjects || []).length;
                        const displayStudentId = st.studentId || st.admissionNumber || st.rollNo || '—';

                        return (
                          <tr key={st.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3.5 px-4 align-middle">
                              <div className="flex items-center gap-3 min-w-[180px]">
                                <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs shrink-0">
                                  {st.name?.slice(0, 2).toUpperCase() || 'ST'}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate">{st.name || `${st.firstName || ''} ${st.lastName || ''}`}</p>
                                  <p className="text-xs text-slate-400 truncate">{st.user?.email}</p>
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                              <span className="inline-block whitespace-nowrap font-mono text-xs font-bold text-slate-800 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md">
                                {displayStudentId}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                              {st.class ? (
                                <span className="inline-block whitespace-nowrap text-xs font-semibold px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200">
                                  {st.class.name} {st.class.section ? `(${st.class.section})` : ''}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400 italic whitespace-nowrap">Unassigned</span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                              {hasExplicitSubjects ? (
                                enrolledCount > 0 ? (
                                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg">
                                    <BookOpen className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                    <span>{enrolledCount} {enrolledCount === 1 ? 'Subject' : 'Subjects'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-block whitespace-nowrap text-xs font-semibold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-100">
                                    0 Subjects
                                  </span>
                                )
                              ) : (
                                <span className="text-xs text-slate-400 italic whitespace-nowrap">All Class Subjects</span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 align-middle text-xs text-slate-600 whitespace-nowrap">
                              <p className="font-medium text-slate-700 whitespace-nowrap">{st.phone || '—'}</p>
                              {st.parentPhone && (
                                <p className="text-[11px] text-slate-400 whitespace-nowrap">Parent: {st.parentPhone}</p>
                              )}
                            </td>

                            <td className="py-3.5 px-4 align-middle text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5 relative">
                                {(() => {
                                  const rInfo = getReceiptExpiryInfo(st);
                                  if (rInfo.hasReceipt && !rInfo.isExpired) {
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => openReceiptPreviewModal(st)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 font-bold text-xs text-indigo-800 transition-all cursor-pointer whitespace-nowrap"
                                        title="View Registration Payment Receipt"
                                      >
                                        <Receipt className="w-3.5 h-3.5" />
                                        <span>Receipt</span>
                                      </button>
                                    );
                                  }
                                  return null;
                                })()}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetPwdStudent(st);
                                    setNewPasswordInput('');
                                    setResetPwdError('');
                                    setCopiedPwd(false);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 font-bold text-xs text-amber-900 transition-all cursor-pointer whitespace-nowrap"
                                  title="Reset Student Password"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>Reset Password</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(st)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-900 hover:text-white font-bold text-xs text-slate-700 transition-all cursor-pointer whitespace-nowrap"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>

                                {/* More (⋮) Menu: Archive / Delete */}
                                <div className="relative">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenRowMenuId((prev) => (prev === st.id ? null : st.id));
                                    }}
                                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                                    title="More Actions"
                                  >
                                    <MoreVertical className="w-4 h-4" />
                                  </button>
                                  {openRowMenuId === st.id && (
                                    <div
                                      onClick={(e) => e.stopPropagation()}
                                      className="absolute right-0 mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-md py-1.5 z-40 text-left"
                                    >
                                      <button
                                        type="button"
                                        disabled={lifecycleLoadingId === st.id}
                                        onClick={() => handleArchiveStudent(st)}
                                        className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-amber-50 hover:text-amber-900 flex items-center gap-2 cursor-pointer"
                                      >
                                        <Archive className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                        <span>Archive (Keep History)</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenRowMenuId(null);
                                          setDeleteConfirmStudent(st);
                                        }}
                                        className="w-full px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                        <span>Delete Permanently</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="md:hidden p-3 space-y-2.5">
                  {students.map((st) => {
                    const displayStudentId = st.studentId || st.admissionNumber || st.rollNo || '—';
                    return (
                      <div key={st.id} className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{st.name}</p>
                            <p className="text-[11px] text-slate-500 truncate">{st.user?.email}</p>
                          </div>
                          <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-bold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                            {displayStudentId}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 pt-1.5 border-t border-slate-100">
                          <span>{st.class ? `${st.class.name}${st.class.section ? ` (${st.class.section})` : ''}` : 'Unassigned'}</span>
                          <span>{st.phone || st.parentPhone || 'No phone'}</span>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                          {(() => {
                            const rInfo = getReceiptExpiryInfo(st);
                            if (rInfo.hasReceipt && !rInfo.isExpired) {
                              return (
                                <button
                                  type="button"
                                  onClick={() => openReceiptPreviewModal(st)}
                                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <Receipt className="w-3 h-3" /> Receipt
                                </button>
                              );
                            }
                            return null;
                          })()}
                          <button
                            type="button"
                            onClick={() => {
                              setResetPwdStudent(st);
                              setNewPasswordInput('');
                              setResetPwdError('');
                              setCopiedPwd(false);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <KeyRound className="w-3 h-3" /> Reset
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            disabled={lifecycleLoadingId === st.id}
                            onClick={() => handleArchiveStudent(st)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Archive className="w-3 h-3" /> Archive
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmStudent(st)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* TAB 2: PENDING APPROVALS QUEUE */}
      {activeTab === 'pending' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-600 pointer-events-none" />
              <input
                type="text"
                placeholder="Filter pending by Student ID..."
                value={studentIdFilter}
                onChange={(e) => setStudentIdFilter(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-amber-50/40 border border-amber-200 rounded-lg text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
              />
            </div>
            <button
              type="button"
              onClick={() => fetchPendingStudents(studentIdFilter)}
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${pendingLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            {pendingLoading ? (
              <div className="py-12 flex justify-center">
                <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
              </div>
            ) : pendingStudents.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-sm px-4">
                <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-300 mb-3" />
                <p className="font-bold text-slate-700">No pending student approvals</p>
                <p className="text-xs text-slate-400 mt-1">Students who self-register via your branded join links will appear here.</p>
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Student ID</th>
                        <th className="py-3 px-4">Student &amp; Email</th>
                        <th className="py-3 px-4">Phone / Parent Phone</th>
                        <th className="py-3 px-4">Target Class &amp; Link</th>
                        <th className="py-3 px-4">Receipt</th>
                        <th className="py-3 px-4 text-right">1-Click Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingStudents.map((st) => {
                        const rInfo = getReceiptExpiryInfo(st);
                        return (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-slate-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                              {st.studentId || st.admissionNumber || '—'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-900">{st.name}</p>
                            <p className="text-[11px] text-slate-500">{st.user?.email}</p>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            <p>{st.phone || '—'}</p>
                            {st.parentPhone && (
                              <p className="text-[10px] text-slate-400">Parent: {st.parentPhone}</p>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-800">
                              {st.class ? `${st.class.name}${st.class.section ? ` (${st.class.section})` : ''}` : 'Unassigned'}
                            </p>
                            {st.registrationLink?.title && (
                              <p className="text-[10px] text-slate-400">Via: {st.registrationLink.title}</p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {rInfo.hasReceipt ? (
                              <button
                                type="button"
                                onClick={() => openReceiptPreviewModal(st)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                                  rInfo.isExpired
                                    ? 'bg-slate-100 text-slate-500 border-slate-200'
                                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                                }`}
                              >
                                <Receipt className="w-3.5 h-3.5" />
                                <span>{rInfo.isExpired ? 'Expired' : 'View Receipt'}</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">None</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              disabled={approvalActionId === st.id}
                              onClick={() => handleApproveStudent(st)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={approvalActionId === st.id}
                              onClick={() => handleRejectStudent(st)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </td>
                        </tr>
                      );})}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="md:hidden p-3 space-y-2.5">
                  {pendingStudents.map((st) => {
                    const rInfo = getReceiptExpiryInfo(st);
                    return (
                    <div key={st.id} className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{st.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{st.user?.email}</p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                          {st.studentId || st.admissionNumber || '—'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 space-y-0.5">
                        <p>Class: <strong>{st.class ? `${st.class.name}${st.class.section ? ` (${st.class.section})` : ''}` : 'Unassigned'}</strong></p>
                        <p>Phone: {st.phone || '—'} {st.parentPhone ? `• Parent: ${st.parentPhone}` : ''}</p>
                      </div>
                      {rInfo.hasReceipt && (
                        <button
                          type="button"
                          onClick={() => openReceiptPreviewModal(st)}
                          className={`w-full py-1.5 rounded-lg text-xs font-bold border flex items-center justify-center gap-1.5 ${
                            rInfo.isExpired
                              ? 'bg-slate-100 text-slate-500 border-slate-200'
                              : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                          }`}
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>{rInfo.isExpired ? 'Receipt Expired (48h)' : `View Receipt (${rInfo.label})`}</span>
                        </button>
                      )}
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={approvalActionId === st.id}
                          onClick={() => handleApproveStudent(st)}
                          className="py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          disabled={approvalActionId === st.id}
                          onClick={() => handleRejectStudent(st)}
                          className="py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  );})}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: BRANDED REGISTRATION LINKS */}
      {activeTab === 'links' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Share branded self-registration links or QR codes with students. Each link automatically binds to your institute.
            </p>
            <button
              type="button"
              onClick={openCreateLinkModal}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD978]" />
              <span>Create Registration Link</span>
            </button>
          </div>

          {linksLoading ? (
            <div className="py-12 flex justify-center bg-white rounded-xl border border-slate-200">
              <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
            </div>
          ) : regLinks.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-xl border border-slate-200 px-4">
              <Link2 className="w-12 h-12 mx-auto text-slate-300 mb-3" />
              <p className="font-bold text-slate-700 text-sm">No registration links yet</p>
              <p className="text-xs text-slate-400 mt-1 mb-4">
                Create a branded join link so students can register with their existing Student ID.
              </p>
              <button
                type="button"
                onClick={openCreateLinkModal}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold"
              >
                + Create First Link
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {regLinks.map((lnk) => {
                const isExpired = lnk.expiresAt && new Date(lnk.expiresAt) < new Date();
                const joinUrl = getPublicJoinUrl(lnk.token);
                return (
                  <div
                    key={lnk.id}
                    className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-slate-900 truncate">{lnk.title}</h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Class:{' '}
                            <strong className="text-slate-700">
                              {lnk.class ? `${lnk.class.name}${lnk.class.section ? ` (${lnk.class.section})` : ''}` : 'Any / Unassigned'}
                            </strong>
                          </p>
                        </div>
                        <span
                          className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            isExpired
                              ? 'bg-rose-100 text-rose-700'
                              : lnk.isActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isExpired ? 'Expired' : lnk.isActive ? 'Active' : 'Paused'}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                        <code className="text-[11px] text-slate-700 truncate">{joinUrl}</code>
                        <button
                          type="button"
                          onClick={() => handleCopyJoinUrl(lnk)}
                          className="shrink-0 px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-slate-800 inline-flex items-center gap-1"
                        >
                          {copiedLinkId === lnk.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedLinkId === lnk.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>Submissions: <strong className="text-slate-800">{lnk._count?.students || 0}</strong></span>
                        <span>
                          {lnk.expiresAt
                            ? `Expires ${new Date(lnk.expiresAt).toLocaleDateString()}`
                            : 'No expiry'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQrModalLink(lnk)}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>QR Code</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleLinkActive(lnk)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{lnk.isActive ? 'Pause' : 'Activate'}</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditLinkModal(lnk)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                          title="Edit Link"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLink(lnk)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600"
                          title="Delete Link"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ARCHIVED / GRADUATED STUDENTS */}
      {activeTab === 'archived' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
              <input
                type="text"
                placeholder="Filter archived by Student ID..."
                value={studentIdFilter}
                onChange={(e) => setStudentIdFilter(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
              />
            </div>
            <p className="text-xs text-slate-500">
              Archived students cannot log in, while all fee, attendance &amp; exam records stay safely preserved.
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            {archivedLoading ? (
              <div className="py-12 flex justify-center">
                <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
              </div>
            ) : archivedStudents.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-sm px-4">
                <Archive className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                <p className="font-bold text-slate-700">No archived or graduated students</p>
                <p className="text-xs text-slate-400 mt-1">
                  Use Archive or Bulk Archive Class at year-end to graduate students without losing financial or attendance history.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4 whitespace-nowrap">Student</th>
                        <th className="py-3 px-4 whitespace-nowrap">Student ID</th>
                        <th className="py-3 px-4 whitespace-nowrap">Last Class</th>
                        <th className="py-3 px-4 whitespace-nowrap">Contact</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {archivedStudents.map((st) => (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4 align-middle">
                            <p className="font-bold text-slate-900">{st.name}</p>
                            <p className="text-[11px] text-slate-500">{st.user?.email}</p>
                          </td>
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            <span className="inline-block whitespace-nowrap font-mono font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md">
                              {st.studentId || st.admissionNumber || st.rollNo || '—'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            <span className="inline-block whitespace-nowrap text-xs font-semibold text-slate-700">
                              {st.class ? `${st.class.name}${st.class.section ? ` (${st.class.section})` : ''}` : 'Unassigned'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap text-slate-600">
                            <p className="whitespace-nowrap">{st.phone || '—'}</p>
                            {st.parentPhone && (
                              <p className="text-[11px] text-slate-400 whitespace-nowrap">Parent: {st.parentPhone}</p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 align-middle text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              disabled={lifecycleLoadingId === st.id}
                              onClick={() => handleRestoreStudent(st)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs disabled:opacity-50 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restore</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmStudent(st)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="md:hidden p-3 space-y-2.5">
                  {archivedStudents.map((st) => (
                    <div key={st.id} className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{st.name}</p>
                          <p className="text-[11px] text-slate-500 truncate">{st.user?.email}</p>
                        </div>
                        <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                          {st.studentId || st.admissionNumber || '—'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {st.class ? `${st.class.name}${st.class.section ? ` (${st.class.section})` : ''}` : 'Unassigned'}
                      </p>
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={lifecycleLoadingId === st.id}
                          onClick={() => handleRestoreStudent(st)}
                          className="py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmStudent(st)}
                          className="py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* PERMANENT DELETE CONFIRMATION MODAL */}
      {deleteConfirmStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900">Permanently Delete Student?</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  You are about to permanently delete <strong>{deleteConfirmStudent.name}</strong>{' '}
                  (<span className="font-mono">{deleteConfirmStudent.studentId || deleteConfirmStudent.admissionNumber}</span>).
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
              <p className="font-bold">Warning: Permanent deletion removes all fee invoices, payments, attendance logs, and exam history.</p>
              <p className="text-rose-700">
                For finished-year or graduated students, use <strong>Archive</strong> instead to preserve all records. Only use Delete for dummy or test accounts.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteConfirmStudent(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              {deleteConfirmStudent.approvalStatus !== 'ARCHIVED' && (
                <button
                  type="button"
                  disabled={lifecycleLoadingId === deleteConfirmStudent.id}
                  onClick={async () => {
                    const target = deleteConfirmStudent;
                    setDeleteConfirmStudent(null);
                    await handleArchiveStudent(target);
                  }}
                  className="px-4 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Archive className="w-3.5 h-3.5" /> Archive Instead
                </button>
              )}
              <button
                type="button"
                disabled={lifecycleLoadingId === deleteConfirmStudent.id}
                onClick={handleConfirmPermanentDelete}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {lifecycleLoadingId === deleteConfirmStudent.id ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BULK ARCHIVE CLASS MODAL */}
      {bulkArchiveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                  <Archive className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Bulk Archive Class / Batch</h3>
                  <p className="text-[11px] text-slate-500">Graduate an entire finished batch in 1 click</p>
                </div>
              </div>
              <button onClick={() => setBulkArchiveModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBulkArchiveClassSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Class / Batch to Archive *
                </label>
                <select
                  required
                  value={bulkArchiveClassId}
                  onChange={(e) => setBulkArchiveClassId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                >
                  <option value="">Choose a class...</option>
                  {classes.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} {c.section ? `(${c.section})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
                All active students in the selected class will be moved to the <strong>Archived</strong> tab and prevented from logging in. Their fee, attendance, and exam records remain 100% preserved and can be restored anytime.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBulkArchiveModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkArchiveLoading || !bulkArchiveClassId}
                  className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Archive className="w-3.5 h-3.5 text-[#FFD978]" />
                  <span>{bulkArchiveLoading ? 'Archiving...' : 'Archive Entire Class'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {resetPwdStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">Reset Student Password</h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {resetPwdStudent.name} ({resetPwdStudent.studentId || resetPwdStudent.admissionNumber})
                  </p>
                </div>
              </div>
              <button onClick={() => setResetPwdStudent(null)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="p-5 space-y-4">
              {resetPwdError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {resetPwdError}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">New Password (Min 6 chars) *</label>
                  <button
                    type="button"
                    onClick={() => {
                      setNewPasswordInput(generateStrongPassword(10));
                      setCopiedPwd(false);
                    }}
                    className="text-[11px] font-bold text-indigo-700 hover:underline inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" /> Generate Strong Password
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    minLength={6}
                    placeholder="Enter or generate password..."
                    value={newPasswordInput}
                    onChange={(e) => setNewPasswordInput(e.target.value)}
                    className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                  {newPasswordInput && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(newPasswordInput).catch(() => {});
                        setCopiedPwd(true);
                        setTimeout(() => setCopiedPwd(false), 2000);
                      }}
                      className="px-2.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
                    >
                      {copiedPwd ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResetPwdStudent(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetPwdLoading}
                  className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
                >
                  {resetPwdLoading ? 'Saving...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BULK CSV IMPORT MODAL (2-Step Preview & Confirm) */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">Bulk Import Students (CSV)</h3>
                  <p className="text-[11px] text-slate-500">
                    Preserves exact existing Student IDs • Initial password defaults to each student's Student ID
                  </p>
                </div>
              </div>
              <button onClick={() => setCsvModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
              {csvError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {csvError}
                </div>
              )}

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600">
                  <p className="font-bold text-slate-900">Step 1: Prepare &amp; Upload CSV</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Columns: <code>studentId, fullName, email, phone, parentPhone, className</code>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Template
                  </button>
                  <button
                    type="button"
                    disabled={csvUploading}
                    onClick={() => csvInputRef.current?.click()}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#FFD978]" />
                    <span>{csvUploading ? 'Validating...' : 'Upload CSV'}</span>
                  </button>
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvFileUpload}
                    className="hidden"
                  />
                </div>
              </div>

              {csvPreviewData && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                      Total Rows: {csvPreviewData.totalRows}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold">
                      Valid: {csvPreviewData.validCount}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 font-bold">
                      Errors: {csvPreviewData.errorCount}
                    </span>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-80">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                          <th className="py-2 px-3">Row</th>
                          <th className="py-2 px-3">Student ID</th>
                          <th className="py-2 px-3">Full Name</th>
                          <th className="py-2 px-3">Email</th>
                          <th className="py-2 px-3">Class</th>
                          <th className="py-2 px-3">Validation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(csvPreviewData.rows || []).map((r) => (
                          <tr
                            key={r.rowNumber}
                            className={r.isValid ? 'bg-emerald-50/30' : 'bg-rose-50/50'}
                          >
                            <td className="py-2 px-3 font-mono text-slate-500">#{r.rowNumber}</td>
                            <td className="py-2 px-3 font-mono font-bold text-slate-900">{r.studentId || '—'}</td>
                            <td className="py-2 px-3 font-semibold text-slate-800">{r.fullName || '—'}</td>
                            <td className="py-2 px-3 text-slate-600">{r.email || '—'}</td>
                            <td className="py-2 px-3 text-slate-600">{r.matchedClassLabel || r.className || '—'}</td>
                            <td className="py-2 px-3">
                              {r.isValid ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                                </span>
                              ) : (
                                <span className="text-rose-700 font-semibold">{r.errors.join('; ')}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={csvConfirming || !csvPreviewData?.validCount}
                onClick={handleConfirmCsvImport}
                className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-40"
              >
                {csvConfirming
                  ? 'Importing Students...'
                  : `Confirm Import (${csvPreviewData?.validCount || 0} Valid)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT REGISTRATION LINK MODAL */}
      {linkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingLink ? 'Edit Registration Link' : 'Create Branded Registration Link'}
              </h3>
              <button onClick={() => setLinkModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLink} className="p-5 space-y-4">
              {linkFormError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {linkFormError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Link Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 2026 Grade 10 Science Batch Intake"
                  value={linkForm.title}
                  onChange={(e) => setLinkForm({ ...linkForm, title: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pre-selected Class / Batch (Optional)</label>
                <select
                  value={linkForm.classId}
                  onChange={(e) => setLinkForm({ ...linkForm, classId: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                >
                  <option value="">No specific class (assign on approval)</option>
                  {classes.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} {c.section ? `(${c.section})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Expiration Date &amp; Time (Optional)</label>
                <input
                  type="datetime-local"
                  value={linkForm.expiresAt}
                  onChange={(e) => setLinkForm({ ...linkForm, expiresAt: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-900 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <span className="text-xs font-semibold text-slate-700">Link Active (Accepting Registrations)</span>
                <input
                  type="checkbox"
                  checked={linkForm.isActive}
                  onChange={(e) => setLinkForm({ ...linkForm, isActive: e.target.checked })}
                  className="w-4 h-4 rounded text-slate-900"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={linkSaving}
                  className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
                >
                  {linkSaving ? 'Saving...' : editingLink ? 'Save Changes' : 'Create Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REGISTRATION RECEIPT PREVIEW MODAL (Admin Review + 48h Countdown + Approve/Reject) */}
      {receiptModalStudent && (() => {
        const rInfo = getReceiptExpiryInfo(receiptModalStudent);
        const isPdf = receiptModalStudent.registrationReceiptPath?.toLowerCase().endsWith('.pdf');
        const isPending = receiptModalStudent.approvalStatus === 'PENDING_APPROVAL';
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
            <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
              <div className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-white">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                      Registration Payment Receipt — {receiptModalStudent.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">
                      Student ID: <span className="font-mono font-bold text-slate-700">{receiptModalStudent.studentId || receiptModalStudent.admissionNumber}</span>
                      {receiptModalStudent.registrationReceiptUploadedAt && (
                        <> • Uploaded {new Date(receiptModalStudent.registrationReceiptUploadedAt).toLocaleString()}</>
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeReceiptPreviewModal}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
                {/* 48h TTL Banner */}
                <div
                  className={`px-3.5 py-2.5 rounded-lg border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
                    receiptExpiredState || rInfo.isExpired
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{receiptExpiredState || rInfo.isExpired ? '48-Hour Auto-Cleanup Complete' : rInfo.label}</span>
                  </span>
                  {receiptBlobUrl && !isPdf && (
                    <button
                      type="button"
                      onClick={() => setReceiptZoomed((z) => !z)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                    >
                      {receiptZoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                      <span>{receiptZoomed ? 'Fit to Screen' : 'Zoom In'}</span>
                    </button>
                  )}
                </div>

                {/* Preview Canvas */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 min-h-[240px] flex items-center justify-center overflow-auto">
                  {receiptLoading ? (
                    <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
                  ) : receiptExpiredState || rInfo.isExpired ? (
                    <div className="text-center py-8 px-4 space-y-1.5">
                      <Clock className="w-8 h-8 text-amber-500 mx-auto" />
                      <p className="text-sm font-bold text-slate-800">
                        Receipt expired and was automatically deleted after 48 hours.
                      </p>
                      <p className="text-xs text-slate-500">
                        Verify via bank statement or ask the student to re-upload a fresh slip.
                      </p>
                    </div>
                  ) : receiptBlobUrl ? (
                    isPdf ? (
                      <div className="w-full space-y-2">
                        <iframe
                          src={receiptBlobUrl}
                          title="Student Registration Receipt PDF"
                          className="w-full h-80 sm:h-96 rounded-lg border border-slate-200 bg-white"
                        />
                        <a
                          href={receiptBlobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Open PDF in New Tab
                        </a>
                      </div>
                    ) : (
                      <img
                        src={receiptBlobUrl}
                        alt="Student Registration Payment Receipt"
                        onClick={() => setReceiptZoomed((z) => !z)}
                        className={`rounded-lg cursor-pointer transition-all ${
                          receiptZoomed
                            ? 'max-w-none w-auto max-h-none'
                            : 'max-h-[55vh] w-auto object-contain'
                        }`}
                      />
                    )
                  ) : (
                    <p className="text-xs text-slate-400">Receipt preview unavailable.</p>
                  )}
                </div>
              </div>

              <div className="shrink-0 px-5 py-3.5 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeReceiptPreviewModal}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                >
                  Close
                </button>
                {isPending && (
                  <>
                    <button
                      type="button"
                      disabled={approvalActionId === receiptModalStudent.id}
                      onClick={async () => {
                        await handleRejectStudent(receiptModalStudent);
                        closeReceiptPreviewModal();
                      }}
                      className="px-4 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      disabled={approvalActionId === receiptModalStudent.id}
                      onClick={async () => {
                        await handleApproveStudent(receiptModalStudent);
                        closeReceiptPreviewModal();
                      }}
                      className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve Student</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* QR CODE PREVIEW MODAL */}
      {qrModalLink && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-sm bg-white border border-slate-200 rounded-xl shadow-lg p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 truncate">{qrModalLink.title}</h3>
              <button onClick={() => setQrModalLink(null)} className="p-1 text-slate-400 hover:text-slate-900">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-white border border-slate-200 rounded-xl inline-block mx-auto">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
                  getPublicJoinUrl(qrModalLink.token)
                )}`}
                alt="Registration QR Code"
                className="w-52 h-52 object-contain"
              />
            </div>
            <p className="text-[11px] font-mono text-slate-500 break-all">
              {getPublicJoinUrl(qrModalLink.token)}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyJoinUrl(qrModalLink)}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5 text-[#FFD978]" /> Copy Link
              </button>
              <button
                type="button"
                onClick={() => setQrModalLink(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Register Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 tracking-tight">Register Student</h3>
                  <p className="text-xs text-slate-500">Scoped strictly to your institute</p>
                </div>
              </div>
              <button type="button" onClick={() => setIsModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStudent} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Alex Morgan"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Admission Number</label>
                  <input
                    type="text"
                    placeholder="Auto-generated if empty"
                    value={formData.admissionNumber}
                    onChange={(e) => setFormData({ ...formData, admissionNumber: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Class</label>
                  <select
                    value={formData.classId}
                    onChange={(e) => handleRegisterClassChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  >
                    <option value="">Select Class...</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.section ? `(${c.section})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Per-Student Subject Selection */}
              {formData.classId && (
                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Select Subjects ({registerSelectedSubjectIds.length} Selected)
                    </label>
                  </div>

                  {loadingRegisterClassSubjects ? (
                    <div className="py-4 text-center text-xs text-slate-400">
                      Loading class subjects...
                    </div>
                  ) : registerClassSubjects.length === 0 ? (
                    <p className="text-xs text-slate-400 italic p-3 border border-dashed border-slate-200 rounded-xl bg-slate-50 text-center">
                      No subjects are assigned to this class yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 border border-slate-200 rounded-2xl bg-slate-50">
                      {registerClassSubjects.map((sub) => {
                        const isChecked = registerSelectedSubjectIds.includes(sub.id);
                        return (
                          <label
                            key={sub.id}
                            className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                              isChecked
                                ? 'bg-white border-slate-900 text-slate-900 shadow-xs'
                                : 'bg-transparent border-slate-200 text-slate-600 hover:bg-white'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleRegisterSubject(sub.id)}
                              className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                            />
                            <span className="truncate">
                              {sub.name} <span className="text-[10px] text-slate-400">({sub.code})</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Student Email *</label>
                  <input
                    type="email"
                    required
                    placeholder="alex@student.edu"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Password</label>
                  <input
                    type="password"
                    placeholder="Student123!"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  placeholder="+94 77 123 4567"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.sendLoginSms)}
                  onChange={(e) => setFormData({ ...formData, sendLoginSms: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span className="text-xs text-slate-700 font-medium">
                  Send welcome SMS with login credentials (if phone number provided)
                </span>
              </label>

              </div>

              <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer"
                >
                  {formLoading ? 'Registering...' : 'Register Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {isEditModalOpen && editingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 tracking-tight">Edit Student Profile</h3>
                  <p className="text-xs text-slate-500">
                    Admission: {editingStudent.admissionNumber || editingStudent.rollNo}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingStudent(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateStudent} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
              {editFormError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editFormError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editFormData.name}
                  onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Student Email</label>
                  <input
                    type="text"
                    disabled
                    value={editingStudent.user?.email || ''}
                    className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-mono text-slate-500 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Class</label>
                  <select
                    value={editFormData.classId}
                    onChange={(e) => handleEditClassChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  >
                    <option value="">Select Class...</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.section ? `(${c.section})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Per-Student Subject Selection for Edit */}
              {editFormData.classId && (
                <div className="space-y-2 pt-1 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Selected Subjects ({editSelectedSubjectIds.length} Selected)
                    </label>
                  </div>

                  {loadingEditClassSubjects ? (
                    <div className="py-4 text-center text-xs text-slate-400">
                      Loading class subjects...
                    </div>
                  ) : editClassSubjects.length === 0 ? (
                    <p className="text-xs text-slate-400 italic p-3 border border-dashed border-slate-200 rounded-xl bg-slate-50 text-center">
                      No subjects are assigned to this class yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 border border-slate-200 rounded-2xl bg-slate-50">
                      {editClassSubjects.map((sub) => {
                        const isChecked = editSelectedSubjectIds.includes(sub.id);
                        return (
                          <label
                            key={sub.id}
                            className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                              isChecked
                                ? 'bg-white border-slate-900 text-slate-900 shadow-xs'
                                : 'bg-transparent border-slate-200 text-slate-600 hover:bg-white'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleEditSubject(sub.id)}
                              className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                            />
                            <span className="truncate">
                              {sub.name} <span className="text-[10px] text-slate-400">({sub.code})</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  placeholder="+94 77 123 4567"
                  value={editFormData.phone}
                  onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                />
              </div>

              </div>

              <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setEditingStudent(null);
                  }}
                  className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editFormLoading}
                  className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer"
                >
                  {editFormLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
