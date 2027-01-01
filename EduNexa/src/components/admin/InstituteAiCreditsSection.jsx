import React, { useState, useEffect, useCallback, useRef } from 'react';
import { apiRequest } from '../../services/api';
import AgentBhaiMascot from './AgentBhaiMascot';
import {
  Flame,
  Sparkles,
  UploadCloud,
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  Building,
} from 'lucide-react';

function compressImageFile(file, maxWidth = 1200, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      if (!file.type.startsWith('image/')) {
        resolve(String(reader.result || ''));
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(String(reader.result || ''));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / (img.width || maxWidth));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export default function InstituteAiCreditsSection() {
  const sectionRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [usage, setUsage] = useState({
    used: 0,
    limit: 50,
    remaining: 50,
    bonusCredits: 0,
    totalAvailable: 50,
  });
  const [plans, setPlans] = useState([]);
  const [requests, setRequests] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);

  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [slipDataUrl, setSlipDataUrl] = useState('');
  const [slipName, setSlipName] = useState('');
  const [referenceNote, setReferenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedAcc, setCopiedAcc] = useState(null);

  const [loadError, setLoadError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiRequest('/ai/admin/credits-overview');
      if (res?.success && res.data) {
        if (res.data.usage) setUsage(res.data.usage);
        const activePlans = Array.isArray(res.data.plans) ? res.data.plans : [];
        setPlans(activePlans);
        setRequests(Array.isArray(res.data.requests) ? res.data.requests : []);
        setBankAccounts(Array.isArray(res.data.bankAccounts) ? res.data.bankAccounts : []);
        if (activePlans.length > 0) {
          setSelectedPlanId((prev) => prev || activePlans[0].id);
        }
      }
    } catch (err) {
      setLoadError(err?.message || 'Could not load AI credit packs and usage.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
    const onUsageUpdated = (e) => {
      if (e?.detail) {
        setUsage((prev) => ({ ...prev, ...e.detail }));
      } else {
        loadOverview();
      }
    };
    const onFocus = () => loadOverview();
    window.addEventListener('edunexa:ai-usage-updated', onUsageUpdated);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('edunexa:ai-usage-updated', onUsageUpdated);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadOverview]);

  useEffect(() => {
    if (window.location.hash === '#ai-credits' && sectionRef.current) {
      setTimeout(() => {
        sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 200);
    }
  }, []);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Please upload a JPG, PNG, or WebP bank slip image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Slip image must be smaller than 6MB.');
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      setSlipDataUrl(compressed);
      setSlipName(file.name);
    } catch {
      setError('Could not process the uploaded image.');
    }
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!selectedPlanId) {
      setError('Please select an AI credit pack.');
      return;
    }
    if (!slipDataUrl) {
      setError('Please upload your bank transfer slip image.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/ai/admin/credit-requests', {
        method: 'POST',
        body: JSON.stringify({
          planId: selectedPlanId,
          slipUrl: slipDataUrl,
          referenceNote: referenceNote.trim(),
        }),
      });
      if (res?.success) {
        setSlipDataUrl('');
        setSlipName('');
        setReferenceNote('');
        setSuccessMsg(res.message || 'AI credit request submitted! Waiting for Super Admin approval.');
        loadOverview();
      }
    } catch (err) {
      setError(err?.message || 'Failed to submit AI credit request.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || null;
  const freePct = usage.limit > 0 ? Math.min(100, Math.round((usage.remaining / usage.limit) * 100)) : 0;

  return (
    <section
      id="ai-credits"
      ref={sectionRef}
      className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden"
    >
      {/* Navy & Gold Header */}
      <div className="bg-[#0B132B] text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#A78BFA]/20 border border-[#A78BFA]/50 flex items-center justify-center shrink-0 overflow-hidden">
            <AgentBhaiMascot state="idle" size="sm" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                Agent Bhai AI Credits
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/20 border border-[#F59E0B]/50 text-[#FCD34D] text-[10px] font-bold uppercase tracking-wider">
                Add-On Packs
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Your daily free quota resets every midnight (Sri Lanka time). Purchased credits never expire and only deduct after your daily free limit is used.
            </p>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {loadError && (
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {loadError}
            </span>
            <button
              type="button"
              onClick={loadOverview}
              className="px-3 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Usage & Balance Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                Daily Free Quota
              </span>
              <span className="text-xs font-extrabold text-slate-900">
                {usage.remaining} / {usage.limit} left today
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0B132B] to-[#F59E0B] transition-all duration-300"
                style={{ width: `${freePct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Used today: <strong>{usage.used}</strong> messages • Free daily messages are always consumed first.
            </p>
          </div>

          <div className="rounded-2xl bg-amber-50/70 border border-amber-200/80 p-4 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-900/80 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Purchased Bonus AI Credits
              </span>
              <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {Number(usage.bonusCredits || 0).toLocaleString()}{' '}
                <span className="text-xs font-semibold text-slate-600">credits available</span>
              </p>
              <p className="text-[11px] text-amber-900/75">
                Automatically kicks in if you exceed {usage.limit} AI messages in a day.
              </p>
            </div>
          </div>
        </div>

        {/* Selectable Dynamic AI Credit Packs */}
        <div className="space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            1. Select an AI Credit Pack
          </h3>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-28 rounded-2xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : plans.length === 0 ? (
            <p className="text-xs text-slate-500">No AI credit packs are currently active.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {plans.map((plan) => {
                const isSelected = selectedPlanId === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`text-left rounded-2xl p-4 border-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#0B132B] bg-[#0B132B]/[0.03] shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-slate-900">{plan.name}</span>
                      {isSelected && (
                        <CheckCircle2 className="w-4 h-4 text-[#0B132B] shrink-0" />
                      )}
                    </div>
                    <p className="text-xl font-extrabold text-[#0B132B] mt-2 tabular-nums">
                      LKR {Number(plan.priceLkr || 0).toLocaleString()}
                    </p>
                    <p className="text-xs font-bold text-amber-700 mt-0.5">
                      {Number(plan.credits || 0).toLocaleString()} Bonus AI Credits
                    </p>
                    {plan.description && (
                      <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                        {plan.description}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Bank Transfer Details + Slip Upload Form */}
        {selectedPlan && (
          <form
            onSubmit={handleSubmitRequest}
            className="rounded-2xl bg-slate-50 border border-slate-200 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                2. Bank Transfer &amp; Upload Slip ({selectedPlan.name} — LKR{' '}
                {Number(selectedPlan.priceLkr).toLocaleString()})
              </h3>
            </div>

            {bankAccounts.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {bankAccounts.map((bank) => (
                  <div
                    key={bank.id}
                    className="rounded-xl bg-white border border-slate-200 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Building className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="truncate">{bank.bankName}</span>
                      </p>
                      <p className="text-[11px] font-mono font-bold text-slate-800 mt-0.5">
                        {bank.accountNumber}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {bank.accountName} {bank.branch ? `• ${bank.branch}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(bank.accountNumber).catch(() => {});
                        setCopiedAcc(bank.id);
                        setTimeout(() => setCopiedAcc(null), 1500);
                      }}
                      className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 cursor-pointer"
                      title="Copy account number"
                    >
                      {copiedAcc === bank.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Bank Transfer Slip Image *
                </label>
                <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white border border-dashed border-slate-300 hover:border-[#0B132B] text-xs font-semibold text-slate-700 cursor-pointer transition-colors">
                  <UploadCloud className="w-4 h-4 text-slate-500 shrink-0" />
                  <span className="truncate">
                    {slipName || 'Choose slip image (JPG / PNG)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Reference / Transfer Note (Optional)
                </label>
                <input
                  type="text"
                  value={referenceNote}
                  onChange={(e) => setReferenceNote(e.target.value)}
                  placeholder="e.g., Bank ref #88412 or depositor name"
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#0B132B]"
                />
              </div>
            </div>

            {slipDataUrl && (
              <div className="flex items-center gap-3 p-2 rounded-xl bg-white border border-slate-200">
                <img
                  src={slipDataUrl}
                  alt="Slip preview"
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                />
                <div className="text-xs text-slate-600 min-w-0 flex-1">
                  <p className="font-bold text-slate-900 truncate">{slipName}</p>
                  <p className="text-[11px] text-emerald-600 font-semibold">Ready to submit</p>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !slipDataUrl}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B132B] hover:bg-[#142042] text-white text-xs font-bold disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Submitting Request...
                </>
              ) : (
                <>
                  Submit Top-Up Request ({Number(selectedPlan.credits).toLocaleString()} Credits)
                </>
              )}
            </button>
          </form>
        )}

        {/* Mini My AI Credit Requests History */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            My AI Credit Requests
          </h3>
          {requests.length === 0 ? (
            <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
              No AI credit top-up requests yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
              {requests.map((reqItem) => {
                const badgeClass =
                  reqItem.status === 'APPROVED'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : reqItem.status === 'REJECTED'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200';
                const Icon =
                  reqItem.status === 'APPROVED'
                    ? CheckCircle2
                    : reqItem.status === 'REJECTED'
                    ? XCircle
                    : Clock;
                return (
                  <div
                    key={reqItem.id}
                    className="px-4 py-3 bg-white flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">
                        {reqItem.packName} •{' '}
                        <span className="text-amber-700">
                          +{Number(reqItem.credits).toLocaleString()} credits
                        </span>{' '}
                        <span className="text-slate-500 font-semibold">
                          (LKR {Number(reqItem.amountLkr).toLocaleString()})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {new Date(reqItem.createdAt).toLocaleDateString()}
                        {reqItem.referenceNote ? ` • Ref: ${reqItem.referenceNote}` : ''}
                        {reqItem.adminNote ? ` • Note: ${reqItem.adminNote}` : ''}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass}`}
                    >
                      <Icon className="w-3 h-3" />
                      {reqItem.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
