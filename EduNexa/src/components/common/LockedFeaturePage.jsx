import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useSubscription } from '../../context/SubscriptionContext';
import { useAuth } from '../../context/AuthContext';
import { Lock, ArrowRight, Check } from 'lucide-react';

export default function LockedFeaturePage({ featureName, featureCode }) {
  const navigate = useNavigate();
  const { entitlement } = useSubscription();
  const { user } = useAuth();

  const formattedFeatureName = featureName || (featureCode ? featureCode.replace(/_/g, ' ') : 'This Module');
  const currentPlan = entitlement?.planName || 'Current Plan';
  const isAdmin = user?.role === 'ADMIN';

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <div className="bg-white max-w-lg w-full rounded-xl border border-slate-200 shadow-sm p-8 text-center space-y-6">
        <div className="w-12 h-12 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
            <span>Subscription Upgrade Required</span>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 tracking-tight capitalize">
            {formattedFeatureName}
          </h2>
          <p className="text-sm text-slate-600 max-w-sm mx-auto">
            This module is not included in your active <strong className="text-slate-900">{currentPlan}</strong> subscription tier.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-left space-y-2 text-xs">
          <span className="font-semibold uppercase text-[10px] tracking-wider text-slate-500">Upgrade Benefits</span>
          <div className="space-y-1.5 text-slate-700">
            <div className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Instant access to {formattedFeatureName}</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Higher student, teacher, and storage capacities</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Multi-branch management & advanced analytics</span>
            </div>
          </div>
        </div>

        {isAdmin ? (
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => navigate('/admin')}
              className="w-full sm:w-auto px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-all duration-150 ease-out cursor-pointer"
            >
              Back to Dashboard
            </button>
            <button
              onClick={() => navigate('/admin/subscription')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer"
            >
              <span>View Available Plans</span>
              <ArrowRight className="w-4 h-4 text-[#FFD978]" />
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Please contact your Institute Administrator to upgrade your subscription plan.
          </p>
        )}
      </div>
    </div>
  );
}
