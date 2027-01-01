import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../../../services/api';
import AgentBhaiMascot from '../../../components/admin/AgentBhaiMascot';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  X,
  Plus,
  Save,
  Loader2,
  RefreshCw,
  Flame,
  Edit3,
  AlertCircle,
} from 'lucide-react';

export default function SuperAdminAiCreditsPage() {
  const [activeTab, setActiveTab] = useState('requests'); // 'requests' | 'plans'
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [requests, setRequests] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0, all: 0 });
  const [loadingReqs, setLoadingReqs] = useState(true);
  const [reviewingId, setReviewingId] = useState(null);
  const [rejectNoteId, setRejectNoteId] = useState(null);
  const [rejectNoteText, setRejectNoteText] = useState('');
  const [slipLightbox, setSlipLightbox] = useState('');

  // Plans & Global Limit state
  const [plans, setPlans] = useState([]);
  const [dailyLimit, setDailyLimit] = useState(50);
  const [savingLimit, setSavingLimit] = useState(false);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', credits: '', priceLkr: '', description: '' });
  const [newPlan, setNewPlan] = useState({ name: '', credits: '', priceLkr: '', description: '' });
  const [savingPlan, setSavingPlan] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const flash = (text, type = 'success') => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 3500);
  };

  const loadRequests = useCallback(async () => {
    setLoadingReqs(true);
    try {
      const res = await apiRequest(`/ai/super-admin/credit-requests?status=${statusFilter}`);
      if (res?.success && res.data) {
        setRequests(Array.isArray(res.data.requests) ? res.data.requests : []);
        if (res.data.counts) setCounts(res.data.counts);
      }
    } catch (err) {
      flash(err?.message || 'Failed to load AI credit requests.', 'error');
    } finally {
      setLoadingReqs(false);
    }
  }, [statusFilter]);

  const loadPlans = useCallback(async () => {
    setLoadingPlans(true);
    try {
      const res = await apiRequest('/ai/super-admin/credit-plans');
      if (res?.success && res.data) {
        setPlans(Array.isArray(res.data.plans) ? res.data.plans : []);
        if (res.data.dailyFreeLimit) setDailyLimit(res.data.dailyFreeLimit);
      }
    } catch (err) {
      flash(err?.message || 'Failed to load AI credit plans.', 'error');
    } finally {
      setLoadingPlans(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    if (activeTab === 'plans') loadPlans();
  }, [activeTab, loadPlans]);

  const handleReview = async (id, action, adminNote = '') => {
    setReviewingId(id);
    try {
      const res = await apiRequest(`/ai/super-admin/credit-requests/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ action, adminNote }),
      });
      if (res?.success) {
        flash(res.message || `Request ${action.toLowerCase()}d.`);
        setRejectNoteId(null);
        setRejectNoteText('');
        loadRequests();
      }
    } catch (err) {
      flash(err?.message || 'Could not review request.', 'error');
    } finally {
      setReviewingId(null);
    }
  };

  const handleSaveDailyLimit = async (e) => {
    e.preventDefault();
    setSavingLimit(true);
    try {
      const res = await apiRequest('/ai/super-admin/settings/daily-limit', {
        method: 'PUT',
        body: JSON.stringify({ dailyFreeLimit: Number(dailyLimit) }),
      });
      if (res?.success) {
        flash(res.message || 'Global daily free AI limit updated!');
      }
    } catch (err) {
      flash(err?.message || 'Failed to update daily limit.', 'error');
    } finally {
      setSavingLimit(false);
    }
  };

  const handleCreatePlan = async (e) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const res = await apiRequest('/ai/super-admin/credit-plans', {
        method: 'POST',
        body: JSON.stringify({
          name: newPlan.name.trim(),
          credits: Number(newPlan.credits),
          priceLkr: Number(newPlan.priceLkr),
          description: newPlan.description.trim(),
          sortOrder: plans.length + 1,
        }),
      });
      if (res?.success) {
        setNewPlan({ name: '', credits: '', priceLkr: '', description: '' });
        flash('New AI credit pack created!');
        loadPlans();
      }
    } catch (err) {
      flash(err?.message || 'Could not create plan.', 'error');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleSavePlanEdit = async (id) => {
    setSavingPlan(true);
    try {
      const res = await apiRequest(`/ai/super-admin/credit-plans/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editForm.name.trim(),
          credits: Number(editForm.credits),
          priceLkr: Number(editForm.priceLkr),
          description: editForm.description.trim(),
        }),
      });
      if (res?.success) {
        setEditingPlanId(null);
        flash('AI credit pack updated!');
        loadPlans();
      }
    } catch (err) {
      flash(err?.message || 'Could not update plan.', 'error');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleTogglePlanActive = async (plan) => {
    try {
      const res = await apiRequest(`/ai/super-admin/credit-plans/${plan.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !plan.isActive }),
      });
      if (res?.success) {
        flash(`${plan.name} is now ${!plan.isActive ? 'Active' : 'Inactive'}.`);
        loadPlans();
      }
    } catch (err) {
      flash(err?.message || 'Could not toggle plan status.', 'error');
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#0B132B] border border-[#A78BFA]/40 flex items-center justify-center shrink-0 overflow-hidden">
            <AgentBhaiMascot state="idle" size="sm" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Agent Bhai AI Credits &amp; Plans</h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Approve institute bank-slip top-ups, edit AI credit packs, and configure the global daily free AI limit.
            </p>
          </div>
        </div>

        {/* Main View Switcher */}
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-[#0B132B] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            AI Credit Requests {counts.pending > 0 ? `(${counts.pending})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('plans')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'plans'
                ? 'bg-[#0B132B] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Edit AI Credit Plans &amp; Limit
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback.text && (
        <div
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border ${
            feedback.type === 'error'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: AI CREDIT APPROVAL QUEUE */}
      {activeTab === 'requests' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'PENDING', label: `Pending (${counts.pending})` },
                { key: 'APPROVED', label: `Approved (${counts.approved})` },
                { key: 'REJECTED', label: `Rejected (${counts.rejected})` },
                { key: 'ALL', label: `All (${counts.all})` },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    statusFilter === pill.key
                      ? 'bg-[#0B132B] text-white border-[#0B132B]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={loadRequests}
              className="p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="Refresh requests"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingReqs ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {loadingReqs ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading AI credit requests...</div>
          ) : requests.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No {statusFilter === 'ALL' ? '' : statusFilter.toLowerCase()} AI credit requests found.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {requests.map((r) => (
                <div
                  key={r.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {r.slipUrl && (
                      <button
                        type="button"
                        onClick={() => setSlipLightbox(r.slipUrl)}
                        className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 group cursor-pointer"
                        title="Preview bank slip"
                      >
                        <img
                          src={r.slipUrl}
                          alt="Bank slip"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                          <Eye className="w-4 h-4" />
                        </span>
                      </button>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {r.institute?.name || `Institute #${r.instituteId}`}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-mono font-bold text-slate-700">
                          {r.institute?.code || 'EDU'}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            r.status === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : r.status === 'REJECTED'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {r.status === 'APPROVED' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : r.status === 'REJECTED' ? (
                            <XCircle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {r.status}
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-slate-700">
                        {r.packName} •{' '}
                        <span className="text-amber-700 font-bold">
                          +{Number(r.credits).toLocaleString()} credits
                        </span>{' '}
                        •{' '}
                        <span className="font-mono font-bold text-slate-900">
                          LKR {Number(r.amountLkr).toLocaleString()}
                        </span>
                      </p>

                      <p className="text-[11px] text-slate-500">
                        Submitted: {new Date(r.createdAt).toLocaleString()}
                        {r.referenceNote ? ` • Ref: ${r.referenceNote}` : ''}
                        {r.adminNote ? ` • Admin Note: ${r.adminNote}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                    {r.slipUrl && (
                      <button
                        type="button"
                        onClick={() => setSlipLightbox(r.slipUrl)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Slip
                      </button>
                    )}

                    {r.status === 'PENDING' && (
                      <>
                        <button
                          type="button"
                          disabled={reviewingId === r.id}
                          onClick={() => handleReview(r.id, 'APPROVE')}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          {reviewingId === r.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          Approve (+{Number(r.credits).toLocaleString()})
                        </button>

                        {rejectNoteId === r.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={rejectNoteText}
                              onChange={(e) => setRejectNoteText(e.target.value)}
                              placeholder="Optional reason..."
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs w-40"
                            />
                            <button
                              type="button"
                              disabled={reviewingId === r.id}
                              onClick={() => handleReview(r.id, 'REJECT', rejectNoteText)}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectNoteId(null);
                                setRejectNoteText('');
                              }}
                              className="p-1.5 rounded-lg bg-slate-100 text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setRejectNoteId(r.id);
                              setRejectNoteText('');
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EDIT AI CREDIT PLANS & GLOBAL DAILY LIMIT */}
      {activeTab === 'plans' && (
        <div className="space-y-5">
          {/* Global Daily Free AI Limit Setting */}
          <form
            onSubmit={handleSaveDailyLimit}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-wrap items-end justify-between gap-4"
          >
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-500" />
                Global Daily Free AI Limit
              </h2>
              <p className="text-xs text-slate-500">
                Free Agent Bhai messages every institute receives per day (resets midnight Sri Lanka time).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={10000}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
                className="w-28 px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 text-center"
              />
              <button
                type="submit"
                disabled={savingLimit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B132B] hover:bg-[#142042] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {savingLimit ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Update Limit
              </button>
            </div>
          </form>

          {/* Existing Plans List */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Edit AI Credit Plans</h2>
            {loadingPlans ? (
              <p className="text-xs text-slate-500">Loading plans...</p>
            ) : (
              <div className="space-y-3">
                {plans.map((plan) => {
                  const isEditing = editingPlanId === plan.id;
                  return (
                    <div
                      key={plan.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                    >
                      {isEditing ? (
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                          <input
                            type="text"
                            value={editForm.name}
                            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                            placeholder="Pack name"
                            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold"
                          />
                          <input
                            type="number"
                            min={1}
                            value={editForm.credits}
                            onChange={(e) => setEditForm({ ...editForm, credits: e.target.value })}
                            placeholder="Credits"
                            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold"
                          />
                          <input
                            type="number"
                            min={0}
                            value={editForm.priceLkr}
                            onChange={(e) => setEditForm({ ...editForm, priceLkr: e.target.value })}
                            placeholder="Price (LKR)"
                            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold"
                          />
                          <input
                            type="text"
                            value={editForm.description}
                            onChange={(e) =>
                              setEditForm({ ...editForm, description: e.target.value })
                            }
                            placeholder="Short description"
                            className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                          />
                          <div className="sm:col-span-4 flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={savingPlan}
                              onClick={() => handleSavePlanEdit(plan.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0B132B] text-white text-xs font-bold cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              Save Changes
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPlanId(null)}
                              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-900">{plan.name}</span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  plan.isActive
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-200 text-slate-600 border-slate-300'
                                }`}
                              >
                                {plan.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-700">
                              {Number(plan.credits).toLocaleString()} Credits • LKR{' '}
                              {Number(plan.priceLkr).toLocaleString()}
                            </p>
                            {plan.description && (
                              <p className="text-[11px] text-slate-500">{plan.description}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPlanId(plan.id);
                                setEditForm({
                                  name: plan.name,
                                  credits: String(plan.credits),
                                  priceLkr: String(plan.priceLkr),
                                  description: plan.description || '',
                                });
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTogglePlanActive(plan)}
                              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              {plan.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Create New AI Credit Pack */}
          <form
            onSubmit={handleCreatePlan}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3"
          >
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-amber-500" />
              Create New AI Credit Pack
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                required
                value={newPlan.name}
                onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })}
                placeholder="Pack name (e.g. AI Mega)"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
              />
              <input
                type="number"
                required
                min={1}
                value={newPlan.credits}
                onChange={(e) => setNewPlan({ ...newPlan, credits: e.target.value })}
                placeholder="Credits (e.g. 10000)"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
              />
              <input
                type="number"
                required
                min={0}
                value={newPlan.priceLkr}
                onChange={(e) => setNewPlan({ ...newPlan, priceLkr: e.target.value })}
                placeholder="Price LKR (e.g. 15000)"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
              />
              <input
                type="text"
                value={newPlan.description}
                onChange={(e) => setNewPlan({ ...newPlan, description: e.target.value })}
                placeholder="Optional description"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900"
              />
            </div>
            <button
              type="submit"
              disabled={savingPlan}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B132B] hover:bg-[#142042] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {savingPlan ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              Add Credit Pack
            </button>
          </form>
        </div>
      )}

      {/* Bank Slip Lightbox */}
      {slipLightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setSlipLightbox('')}
        >
          <button
            type="button"
            onClick={() => setSlipLightbox('')}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Close slip preview"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={slipLightbox}
            alt="Bank transfer slip"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] rounded-2xl object-contain border border-white/15"
          />
        </div>
      )}
    </div>
  );
}
