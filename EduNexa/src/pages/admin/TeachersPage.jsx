import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../services/api';
import { useSubscription } from '../../context/SubscriptionContext';
import PlanUsageBanner from '../../components/subscription/PlanUsageBanner';
import { Users, Plus, X, UserPlus, AlertCircle, Archive, RotateCcw } from 'lucide-react';

export default function TeachersPage() {
  const { refreshSubscription } = useSubscription();
  const [teachers, setTeachers] = useState([]);
  const [statusTab, setStatusTab] = useState('active'); // 'active' | 'archived'
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    designation: 'Senior Instructor',
    qualification: '',
    phone: '',
    employeeId: '',
  });
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchTeachers = async (tab = statusTab) => {
    try {
      setLoading(true);
      const res = await apiRequest(`/teachers?status=${tab}`);
      if (res.success) setTeachers(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeachers(statusTab);
  }, [statusTab]);

  const handleArchive = async (teacher) => {
    if (!window.confirm(`Archive ${teacher.name}? Their classes & records stay preserved, and an active teacher slot will be freed.`)) return;
    try {
      setActionId(teacher.id);
      const res = await apiRequest(`/teachers/${teacher.id}/archive`, { method: 'PATCH' });
      if (res.success) {
        fetchTeachers(statusTab);
        refreshSubscription();
      }
    } catch (err) {
      alert(err.message || 'Failed to archive teacher.');
    } finally {
      setActionId(null);
    }
  };

  const handleRestore = async (teacher) => {
    try {
      setActionId(teacher.id);
      const res = await apiRequest(`/teachers/${teacher.id}/restore`, { method: 'PATCH' });
      if (res.success) {
        fetchTeachers(statusTab);
        refreshSubscription();
      }
    } catch (err) {
      if (err.code !== 'PLAN_LIMIT_REACHED') {
        alert(err.message || 'Failed to restore teacher.');
      }
    } finally {
      setActionId(null);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim()) {
      setFormError('Name and email are required.');
      return;
    }

    try {
      setFormLoading(true);
      setFormError('');
      const res = await apiRequest('/teachers', {
        method: 'POST',
        body: JSON.stringify(formData),
      });
      if (res.success) {
        setIsModalOpen(false);
        setFormData({
          name: '',
          email: '',
          password: '',
          designation: 'Senior Instructor',
          qualification: '',
          phone: '',
          employeeId: '',
        });
        fetchTeachers(statusTab);
        refreshSubscription();
      }
    } catch (err) {
      setFormError(err.message || 'Failed to add teacher.');
    } finally {
      setFormLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900">Faculty & Teachers</h2>
          <p className="text-sm text-slate-500">Manage instructional faculty members within your institute</p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-md transition-all active:scale-95"
        >
          <Plus className="w-4 h-4 text-[#FFD978]" />
          <span>Add Faculty Member</span>
        </button>
      </div>

      <PlanUsageBanner resource="teachers" />

      <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setStatusTab('active')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            statusTab === 'active' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          Active Faculty
        </button>
        <button
          type="button"
          onClick={() => setStatusTab('archived')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            statusTab === 'archived' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          Archived
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-12 flex justify-center">
            <div className="w-8 h-8 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
          </div>
        ) : teachers.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-sm">
            <Users className="w-12 h-12 mx-auto text-slate-300 mb-3" />
            <p className="font-bold text-slate-700">No teachers found</p>
            <p className="text-xs text-slate-400 mt-1">Add faculty members to assign classes and subjects.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {teachers.map((t) => (
              <div key={t.id} className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors">
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center font-bold text-emerald-800 text-sm shrink-0">
                    {t.name?.slice(0, 2).toUpperCase() || 'TR'}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-slate-900 text-base truncate">{t.name}</h4>
                    <p className="text-xs text-slate-400 truncate">
                      {t.designation || 'Instructor'} • {t.qualification || 'Educator'}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 mt-1">
                      <span className="truncate">{t.user?.email}</span>
                      {t.phone && <span>• {t.phone}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  {t.user?.isActive !== false ? (
                    <>
                      <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Active Faculty
                      </span>
                      <button
                        type="button"
                        disabled={actionId === t.id}
                        onClick={() => handleArchive(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 hover:text-amber-700 hover:bg-amber-50 border border-slate-200 transition-colors disabled:opacity-50"
                        title="Archive teacher (frees active slot, keeps history)"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                        Archived
                      </span>
                      <button
                        type="button"
                        disabled={actionId === t.id}
                        onClick={() => handleRestore(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 transition-colors disabled:opacity-50"
                        title="Restore teacher to active faculty"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-lg max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 tracking-tight">Add Faculty Member</h3>
                  <p className="text-xs text-slate-500">Scoped strictly to your institute</p>
                </div>
              </div>
              <button type="button" onClick={() => setIsModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="flex flex-col flex-1 min-h-0 overflow-hidden">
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
                  placeholder="e.g. Sarah Jenkins"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="sarah@faculty.edu"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    placeholder="Teacher123!"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    placeholder="e.g. Senior Lecturer"
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Qualification</label>
                  <input
                    type="text"
                    placeholder="e.g. M.Sc. Mathematics"
                    value={formData.qualification}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:bg-white"
                  />
                </div>
              </div>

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
                  {formLoading ? 'Adding...' : 'Add Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
