import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../../../services/api';
import SuperAdminBannersSection from '../../../components/super-admin/SuperAdminBannersSection';
import {
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  Star,
  Image as ImageIcon,
  X,
  RefreshCw,
  FileText,
  CalendarCheck,
  MapPin,
} from 'lucide-react';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function SuperAdminConnectPage() {
  const [stats, setStats] = useState({
    pendingTeachers: 0,
    approvedTeachers: 0,
    rejectedTeachers: 0,
    totalStudents: 0,
    totalPosts: 0,
    totalBookings: 0,
    pendingBoostRequests: 0,
  });
  const [tab, setTab] = useState('PENDING'); // 'PENDING' | 'APPROVED' | 'REJECTED' | 'STUDENTS' | 'BOOSTS'
  const [boostFilter, setBoostFilter] = useState('PENDING'); // 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [boostRequests, setBoostRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionId, setActionId] = useState(null);
  const [posterPreview, setPosterPreview] = useState(null);

  const fetchStats = useCallback(async () => {
    try {
      const res = await apiRequest('/connect/super-admin/stats');
      if (res.success && res.data) setStats(res.data);
    } catch (err) {
      console.error('Failed to load Connect stats:', err);
    }
  }, []);

  const fetchTabData = useCallback(async (activeTab = tab, activeBoostFilter = boostFilter) => {
    if (activeTab === 'BANNERS') {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setErrorMsg('');
      if (activeTab === 'STUDENTS') {
        const res = await apiRequest('/connect/super-admin/students');
        if (res.success) setStudents(res.data || []);
      } else if (activeTab === 'BOOSTS') {
        const res = await apiRequest(`/connect/super-admin/featured-requests?status=${activeBoostFilter}`);
        if (res.success) setBoostRequests(res.data || []);
      } else {
        const res = await apiRequest(`/connect/super-admin/teachers?status=${activeTab}`);
        if (res.success) setTeachers(res.data || []);
      }
    } catch (err) {
      console.error('Failed to load Connect data:', err);
      setErrorMsg(err.message || 'Failed to load EduNexa Connect records. Please check backend & database sync.');
    } finally {
      setLoading(false);
    }
  }, [tab, boostFilter]);

  const handleReviewBoost = async (reqItem, nextStatus) => {
    try {
      setActionId(reqItem.id);
      const res = await apiRequest(`/connect/super-admin/featured-requests/${reqItem.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.success) {
        await Promise.all([fetchStats(), fetchTabData('BOOSTS', boostFilter)]);
      }
    } catch (err) {
      alert(err.message || 'Failed to review boost request.');
    } finally {
      setActionId(null);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    fetchTabData(tab, boostFilter);
  }, [tab, boostFilter, fetchTabData]);

  const handleUpdateStatus = async (teacher, nextStatus) => {
    try {
      setActionId(teacher.id);
      const res = await apiRequest(`/connect/super-admin/teachers/${teacher.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.success) {
        await Promise.all([fetchStats(), fetchTabData(tab)]);
      }
    } catch (err) {
      alert(err.message || 'Failed to update teacher status.');
    } finally {
      setActionId(null);
    }
  };

  const handleToggleFeatured = async (teacher) => {
    const nextFeatured = !teacher.isFeaturedActive;
    try {
      setActionId(teacher.id);
      const res = await apiRequest(`/connect/super-admin/teachers/${teacher.id}/featured`, {
        method: 'PATCH',
        body: JSON.stringify({ isFeatured: nextFeatured }),
      });
      if (res.success) {
        await fetchTabData(tab);
      }
    } catch (err) {
      alert(err.message || 'Failed to update Featured status.');
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-black text-slate-900">EduNexa Connect</h2>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-900 bg-[#FFD978] px-2.5 py-0.5 rounded-full">
              Public Marketplace
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Review teacher applications, inspect uploaded class posters, and manage Featured placement
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            fetchStats();
            fetchTabData(tab);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-slate-300 text-xs font-bold text-slate-700 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Top 5-Card Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div
          onClick={() => setTab('PENDING')}
          className="cursor-pointer rounded-xl bg-white border border-slate-200 hover:border-amber-400 p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-bold text-amber-700">
            <span>Pending Teachers</span>
            <Clock className="w-4 h-4" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.pendingTeachers}</p>
        </div>

        <div
          onClick={() => setTab('APPROVED')}
          className="cursor-pointer rounded-xl bg-white border border-slate-200 hover:border-emerald-400 p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>Approved Teachers</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.approvedTeachers}</p>
        </div>

        <div
          onClick={() => setTab('STUDENTS')}
          className="cursor-pointer rounded-xl bg-white border border-slate-200 hover:border-slate-400 p-4 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>Students</span>
            <Users className="w-4 h-4" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.totalStudents}</p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>Posts</span>
            <FileText className="w-4 h-4" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.totalPosts}</p>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>Bookings</span>
            <CalendarCheck className="w-4 h-4" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.totalBookings}</p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
        {[
          { id: 'PENDING', label: `Pending (${stats.pendingTeachers})` },
          { id: 'APPROVED', label: `Approved (${stats.approvedTeachers})` },
          { id: 'REJECTED', label: `Rejected (${stats.rejectedTeachers})` },
          { id: 'BOOSTS', label: `Boost Requests (${stats.pendingBoostRequests || 0})` },
          { id: 'STUDENTS', label: `Students (${stats.totalStudents})` },
          { id: 'BANNERS', label: 'Banners & Announcements' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Visible API Error Banner */}
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-800 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => fetchTabData(tab, boostFilter)}
            className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Table / Queue Container */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {tab === 'BANNERS' ? (
          <SuperAdminBannersSection />
        ) : (
        <>
        {tab === 'BOOSTS' && (
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-600">Filter Boost Requests:</span>
            <div className="flex items-center gap-1.5">
              {['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setBoostFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                    boostFilter === st
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        )}
        {loading ? (
          <div className="py-14 flex justify-center">
            <div className="w-7 h-7 border-4 border-slate-900 border-t-[#FFD978] rounded-full animate-spin" />
          </div>
        ) : tab === 'BOOSTS' ? (
          boostRequests.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              <Star className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="font-bold text-slate-700">No Featured Boost requests yet</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {boostRequests.map((reqItem) => (
                <div
                  key={reqItem.id}
                  className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {reqItem.teacher?.avatarUrl ? (
                      <img
                        src={reqItem.teacher.avatarUrl}
                        alt={reqItem.teacher.name}
                        className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 text-slate-900 flex items-center justify-center font-bold text-xs shrink-0">
                        {getInitials(reqItem.teacher?.name)}
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-slate-900 text-sm">
                          {reqItem.teacher?.name || 'Teacher'}
                        </h3>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            reqItem.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700'
                              : reqItem.status === 'REJECTED'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {reqItem.status}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-700">
                        LKR {Number(reqItem.amountLkr || 0).toLocaleString()} • {reqItem.planDays} Days Featured
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                        <span>{reqItem.teacher?.district} ({reqItem.teacher?.medium})</span>
                        <span>• {reqItem.teacher?.email}</span>
                        <span>• {new Date(reqItem.createdAt).toLocaleDateString()}</span>
                        {reqItem.note && <span>• Note: {reqItem.note}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {reqItem.slipUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPosterPreview({
                            name: `${reqItem.teacher?.name || 'Teacher'} — Payment Slip`,
                            url: reqItem.slipUrl,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>View Slip</span>
                      </button>
                    )}

                    {reqItem.status === 'PENDING' && (
                      <>
                        <button
                          type="button"
                          disabled={actionId === reqItem.id}
                          onClick={() => handleReviewBoost(reqItem, 'APPROVED')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-[#FFD978] text-xs font-bold disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve &amp; Feature ({reqItem.planDays} Days)</span>
                        </button>
                        <button
                          type="button"
                          disabled={actionId === reqItem.id}
                          onClick={() => handleReviewBoost(reqItem, 'REJECTED')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : tab === 'STUDENTS' ? (
          students.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-sm">
              <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="font-bold text-slate-700">No Connect students registered yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-5">Student</th>
                    <th className="py-3 px-5">Contact</th>
                    <th className="py-3 px-5">District / Medium</th>
                    <th className="py-3 px-5">Bookings</th>
                    <th className="py-3 px-5">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((st) => (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5 font-bold text-slate-900">{st.name}</td>
                      <td className="py-3.5 px-5 text-xs text-slate-600">
                        <div>{st.email}</div>
                        {st.phone && <div className="text-slate-400">{st.phone}</div>}
                      </td>
                      <td className="py-3.5 px-5 text-xs font-semibold text-slate-700">
                        {st.district} • {st.medium}
                      </td>
                      <td className="py-3.5 px-5 text-xs font-bold text-slate-700">
                        {st.bookingsCount || 0}
                      </td>
                      <td className="py-3.5 px-5 text-xs text-slate-500">
                        {new Date(st.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : teachers.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-sm">
            <CheckCircle2 className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="font-bold text-slate-700">No {tab.toLowerCase()} teachers found</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {teachers.map((t) => (
              <div
                key={t.id}
                className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  {t.avatarUrl ? (
                    <img
                      src={t.avatarUrl}
                      alt={t.name}
                      className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-slate-100 border border-slate-200 text-slate-900 flex items-center justify-center font-bold text-sm shrink-0">
                      {getInitials(t.name)}
                    </div>
                  )}

                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-slate-900 text-sm">{t.name}</h3>
                      {t.isFeaturedActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-extrabold">
                          <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                          Featured
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-semibold text-slate-700">
                      {t.subjects || 'No subjects listed'}
                      {t.qualification ? ` • ${t.qualification}` : ''}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {t.district} ({t.medium})
                      </span>
                      <span>• {t.email}</span>
                      {t.phone && <span>• {t.phone}</span>}
                      {t.hourlyRate && (
                        <span className="font-bold text-slate-800">
                          • LKR {Number(t.hourlyRate).toLocaleString()}/hr
                        </span>
                      )}
                      <span>• {t.followersCount || 0} followers</span>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {t.posterUrl && (
                    <button
                      type="button"
                      onClick={() => setPosterPreview({ name: t.name, url: t.posterUrl })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>View Poster</span>
                    </button>
                  )}

                  {t.status !== 'APPROVED' && (
                    <button
                      type="button"
                      disabled={actionId === t.id}
                      onClick={() => handleUpdateStatus(t, 'APPROVED')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-[#FFD978] text-xs font-bold disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                  )}

                  {t.status !== 'REJECTED' && (
                    <button
                      type="button"
                      disabled={actionId === t.id}
                      onClick={() => handleUpdateStatus(t, 'REJECTED')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  )}

                  {t.status === 'APPROVED' && (
                    <button
                      type="button"
                      disabled={actionId === t.id}
                      onClick={() => handleToggleFeatured(t)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors disabled:opacity-50 ${
                        t.isFeaturedActive
                          ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          t.isFeaturedActive ? 'fill-amber-500 text-amber-500' : 'text-slate-400'
                        }`}
                      />
                      <span>{t.isFeaturedActive ? 'Unfeature' : 'Make Featured'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        </>
        )}
      </div>

      {/* Class Poster Preview Modal */}
      {posterPreview && (
        <div
          onClick={() => setPosterPreview(null)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Class Poster — {posterPreview.name}
              </h3>
              <button
                type="button"
                onClick={() => setPosterPreview(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex justify-center">
              <img
                src={posterPreview.url}
                alt={`${posterPreview.name} Class Poster`}
                className="max-h-[75vh] w-auto object-contain rounded-xl border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
