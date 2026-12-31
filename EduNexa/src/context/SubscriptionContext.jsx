import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { apiRequest } from '../services/api';
import PlanUpgradeModal from '../components/subscription/PlanUpgradeModal';

const SubscriptionContext = createContext(null);

export function SubscriptionProvider({ children }) {
  const { user } = useAuth();
  const [entitlement, setEntitlement] = useState(null);
  const [usageStats, setUsageStats] = useState(null);
  const [smsCredits, setSmsCredits] = useState(0);
  const [loading, setLoading] = useState(true);
  const [upgradeModalPayload, setUpgradeModalPayload] = useState(null);

  const openUpgradeModal = useCallback((payload = {}) => {
    setUpgradeModalPayload(payload);
  }, []);

  const closeUpgradeModal = useCallback(() => {
    setUpgradeModalPayload(null);
  }, []);

  const fetchSubscriptionData = useCallback(async () => {
    if (!user) {
      setEntitlement(null);
      setUsageStats(null);
      setSmsCredits(0);
      setLoading(false);
      return;
    }

    if (user.role === 'SUPER_ADMIN') {
      setEntitlement({
        isValid: true,
        status: 'ACTIVE',
        planTier: 'PAID',
        isSuperAdmin: true,
        isFreePlan: false,
        isTrialActive: false,
        isTrialEndingSoon: false,
        trialDaysRemaining: 0,
        planName: 'Platform Super Admin',
        features: {},
        limits: {},
        remainingDays: 9999,
        isExpiringSoon: false,
      });
      setUsageStats(null);
      setSmsCredits(0);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const [entRes, useRes] = await Promise.all([
        apiRequest('/subscription/entitlement'),
        apiRequest('/subscription/usage'),
      ]);

      if (entRes.success) {
        setEntitlement(entRes.data);
        setSmsCredits(entRes.data?.smsCredits ?? 0);
      }
      if (useRes.success) {
        setUsageStats(useRes.data?.usage || null);
        if (typeof useRes.data?.smsCredits === 'number') {
          setSmsCredits(useRes.data.smsCredits);
        }
      }
    } catch (err) {
      console.error('Error fetching subscription entitlement:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchSubscriptionData();
  }, [fetchSubscriptionData]);

  // Listen for global 403 PLAN_LIMIT_REACHED / FEATURE_NOT_INCLUDED events from apiRequest
  useEffect(() => {
    const handlePlanLimitEvent = (event) => {
      if (!user || user.role === 'SUPER_ADMIN') return;
      if (event?.detail) {
        setUpgradeModalPayload(event.detail);
      }
    };
    window.addEventListener('edunexa:plan-limit', handlePlanLimitEvent);
    return () => window.removeEventListener('edunexa:plan-limit', handlePlanLimitEvent);
  }, [user]);

  // Helper: checks whether a feature code exists and is enabled in the current effective plan/trial
  const hasFeature = useCallback(
    (featureCode) => {
      if (!user) return false;
      if (user.role === 'SUPER_ADMIN') return true;
      if (!entitlement || !entitlement.isValid || !featureCode) return false;

      const code = String(featureCode).trim().toUpperCase();
      const features = entitlement.features;

      if (!features) return false;

      if (typeof features === 'object' && !Array.isArray(features)) {
        return Boolean(features[code] || features[featureCode]);
      }

      if (Array.isArray(features)) {
        return features.some((f) => {
          if (typeof f === 'string') return f.toUpperCase() === code;
          if (f && typeof f === 'object' && f.code) return String(f.code).toUpperCase() === code;
          return false;
        });
      }

      return false;
    },
    [user, entitlement]
  );

  const getLimit = useCallback(
    (limitKey) => {
      if (!entitlement || !entitlement.limits) return null;
      return entitlement.limits[limitKey] !== undefined ? entitlement.limits[limitKey] : null;
    },
    [entitlement]
  );

  const getUsage = useCallback(
    (limitKey) => {
      if (!usageStats || !usageStats[limitKey]) return null;
      return usageStats[limitKey];
    },
    [usageStats]
  );

  const isSubscriptionActive = useCallback(() => {
    if (user?.role === 'SUPER_ADMIN') return true;
    // Lifetime Free Plan & 7-Day Trial always keep entitlement.isValid === true
    return Boolean(entitlement?.isValid);
  }, [user, entitlement]);

  const isExpiringSoon = useCallback(() => {
    if (user?.role === 'SUPER_ADMIN') return false;
    return Boolean(entitlement?.isExpiringSoon);
  }, [user, entitlement]);

  const daysRemaining = useCallback(() => {
    if (user?.role === 'SUPER_ADMIN') return 9999;
    return entitlement?.remainingDays ?? null;
  }, [user, entitlement]);

  const value = {
    entitlement,
    usageStats,
    smsCredits,
    planTier: entitlement?.planTier || 'FREE',
    isFreePlan: Boolean(entitlement?.isFreePlan),
    isTrialActive: Boolean(entitlement?.isTrialActive),
    isTrialEndingSoon: Boolean(entitlement?.isTrialEndingSoon),
    trialDaysRemaining: entitlement?.trialDaysRemaining ?? 0,
    loading,
    hasFeature,
    getLimit,
    getUsage,
    isSubscriptionActive,
    isExpiringSoon,
    daysRemaining,
    openUpgradeModal,
    closeUpgradeModal,
    refreshSubscription: fetchSubscriptionData,
  };

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
      <PlanUpgradeModal
        isOpen={Boolean(upgradeModalPayload)}
        payload={upgradeModalPayload}
        onClose={closeUpgradeModal}
        onRequestSuccess={fetchSubscriptionData}
      />
    </SubscriptionContext.Provider>
  );
}

export function useSubscription() {
  const context = useContext(SubscriptionContext);
  if (!context) {
    throw new Error('useSubscription must be used within a SubscriptionProvider');
  }
  return context;
}
