import React from 'react';
import { Link } from 'react-router-dom';
import { useSubscription } from '../../context/SubscriptionContext';
import {
  Crown,
  Sparkles,
  AlertTriangle,
  Users,
  GraduationCap,
  UserCheck,
  MessageSquare,
  Clock,
  ArrowUpRight,
} from 'lucide-react';

function UsageMiniBar({ icon: Icon, label, metric }) {
  if (!metric) return null;
  const isUnlimited = metric.isUnlimited || metric.limit === null || metric.limit === undefined;
  const pct = isUnlimited ? 0 : Math.min(100, metric.percentage || 0);
  const barColor = metric.isLimitReached
    ? 'bg-rose-500'
    : metric.isApproachingLimit
    ? 'bg-amber-500'
    : 'bg-emerald-500';

  return (
    <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
          <Icon className="w-3.5 h-3.5 text-slate-500" />
          {label}
        </span>
        <span
          className={`font-extrabold ${
            metric.isLimitReached
              ? 'text-rose-600'
              : metric.isApproachingLimit
              ? 'text-amber-600'
              : 'text-slate-900'
          }`}
        >
          {metric.current} / {isUnlimited ? '∞' : metric.limit}
        </span>
      </div>
      {!isUnlimited && (
        <div className="mt-2 h-1.5 rounded-full bg-slate-200/90 overflow-hidden">
          <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      {isUnlimited && <p className="mt-1.5 text-[11px] font-medium text-emerald-700">Unlimited active slots</p>}
    </div>
  );
}

/**
 * Displays:
 * 1. Day 5-7 Reverse Pro Trial countdown banner (mode="dashboard")
 * 2. Compact Plan & Usage Overview Card (mode="dashboard")
 * 3. Contextual >=80% warning bar on Students / Parents / Teachers pages (resource="students"|"parents"|"teachers")
 */
export default function PlanUsageBanner({ mode = 'resource', resource = null }) {
  const { entitlement, usageStats, smsCredits, openUpgradeModal } = useSubscription();

  if (!entitlement || entitlement.isSuperAdmin) return null;

  // Contextual single-resource warning banner (shown at >= 80% or 100%)
  if (mode === 'resource' && resource) {
    const metric = usageStats?.[resource];
    if (!metric || metric.isUnlimited || (!metric.isApproachingLimit && !metric.isLimitReached)) {
      return null;
    }

    const isFull = metric.isLimitReached;
    const label = resource.charAt(0).toUpperCase() + resource.slice(1);

    return (
      <div
        className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isFull
            ? 'bg-rose-50 border-rose-200 text-rose-950'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-start sm:items-center gap-2.5">
          <AlertTriangle
            className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${isFull ? 'text-rose-600' : 'text-amber-600'}`}
          />
          <div className="text-xs sm:text-sm">
            <span className="font-extrabold">
              {metric.current} / {metric.limit} Active {label}
            </span>{' '}
            <span className="font-medium opacity-90">
              {isFull
                ? `— Free Plan limit reached. Existing accounts continue working normally. Archive inactive ${resource} or upgrade to add more.`
                : `— Only ${metric.remaining} active slot${metric.remaining === 1 ? '' : 's'} remaining on ${entitlement.planName}.`}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            openUpgradeModal({
              code: 'PLAN_LIMIT_REACHED',
              resource,
              current: metric.current,
              maximum: metric.limit,
              remainingSlots: metric.remaining,
              planTier: entitlement.planTier,
              planName: entitlement.planName,
              message: `You are currently using ${metric.current} of ${metric.limit} active ${resource} on ${entitlement.planName}.`,
            })
          }
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0B1120] hover:bg-slate-800 text-[#FFD978] font-bold text-xs shrink-0 transition-colors"
        >
          <Crown className="w-3.5 h-3.5" />
          <span>Upgrade Plan</span>
        </button>
      </div>
    );
  }

  // Dashboard mode: Trial countdown (Day 5-7) + Plan Usage Summary strip
  const showTrialCountdown = entitlement.isTrialActive && entitlement.isTrialEndingSoon;

  return (
    <div className="space-y-3">
      {showTrialCountdown && (
        <div className="rounded-xl bg-[#0B1120] text-white px-4 py-3 border border-[#F5B841]/40 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F5B841]/20 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-[#FFD978]" />
            </div>
            <p className="text-xs sm:text-sm font-medium text-slate-100">
              <span className="font-extrabold text-[#FFD978]">
                Your 7-day Pro Trial ends in {entitlement.trialDaysRemaining} day
                {entitlement.trialDaysRemaining === 1 ? '' : 's'}
              </span>{' '}
              — Upgrade to keep Community &amp; Live Exams active. Your Free Plan data stays safe forever.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              openUpgradeModal({
                code: 'FEATURE_NOT_INCLUDED',
                feature: 'COMMUNITY & LIVE EXAMS',
                planTier: 'FREE',
                message: `Your 7-day Pro Trial ends in ${entitlement.trialDaysRemaining} day(s). Upgrade now to keep Community Chat, Daily Quiz, Stories, and Live MCQ Exams active without interruption.`,
              })
            }
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#F5B841] hover:bg-[#e5a832] text-[#0B1120] font-extrabold text-xs shrink-0 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Upgrade Now</span>
          </button>
        </div>
      )}

      {usageStats && (
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold ${
                  entitlement.planTier === 'PAID'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : entitlement.isTrialActive
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-slate-100 text-slate-800 border border-slate-200'
                }`}
              >
                <Crown className="w-3.5 h-3.5" />
                {entitlement.planName || 'Free Plan (Lifetime)'}
              </span>
              {entitlement.isTrialActive && !showTrialCountdown && (
                <span className="text-xs font-semibold text-slate-500">
                  {entitlement.trialDaysRemaining} days left in Pro Trial
                </span>
              )}
              {entitlement.hasExpiredPaidSubscription && (
                <span className="text-xs font-semibold text-amber-700">
                  Paid subscription ended — running on Free Plan (existing accounts preserved)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Link
                to="/admin/subscription"
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                <span>Manage Plan</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
              {entitlement.planTier !== 'PAID' && (
                <button
                  type="button"
                  onClick={() =>
                    openUpgradeModal({
                      code: 'PLAN_LIMIT_REACHED',
                      resource: 'students',
                      current: usageStats.students?.current,
                      maximum: usageStats.students?.limit,
                      planTier: entitlement.planTier,
                      planName: entitlement.planName,
                      message: 'Upgrade to an EduNexa Paid Plan for expanded or unlimited students, parents, teachers, Live MCQ Exams, and Community.',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1120] hover:bg-slate-800 text-[#FFD978] font-bold text-xs transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Upgrade</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <UsageMiniBar icon={GraduationCap} label="Active Students" metric={usageStats.students} />
            <UsageMiniBar icon={UserCheck} label="Active Parents" metric={usageStats.parents} />
            <UsageMiniBar icon={Users} label="Active Teachers" metric={usageStats.teachers} />
            <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
                  <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
                  SMS Credits
                </span>
                <span className="font-extrabold text-slate-900">{smsCredits ?? 0}</span>
              </div>
              <p className="mt-1.5 text-[11px] font-medium text-slate-500">Prepaid add-on wallet</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
