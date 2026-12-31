import prisma from '../config/prisma.js';
import fs from 'fs';
import path from 'path';

export const FREE_PLAN_LIMITS = {
  students: 25,
  parents: 25,
  teachers: 2,
  admins: 2,
  classes: null,
  courses: null,
  storageGb: 1,
  branches: 1,
};

export const FREE_PLAN_FEATURES = {
  STUDENT_MANAGEMENT: true,
  TEACHER_MANAGEMENT: true,
  PARENT_PORTAL: true,
  ATTENDANCE: true,
  TIMETABLE: true,
  INVOICES: true,
  INTERNAL_MESSAGES: true,
  STUDY_MATERIALS: true,
  POLLS: true,
};

export const TRIAL_BONUS_FEATURES = {
  ONLINE_EXAMS: true,
  COMMUNITY: true,
  DAILY_QUIZ: true,
  SMS_NOTIFICATIONS: true,
  BULK_IMPORT: true,
  GALLERY: true,
  ADVANCED_REPORTS: true,
};

export const TRIAL_DURATION_DAYS = 7;
export const TRIAL_STARTER_SMS_CREDITS = 25;

export class PlanLimitError extends Error {
  constructor(payload) {
    super(payload.message || 'Plan limit reached.');
    this.name = 'PlanLimitError';
    this.statusCode = 403;
    this.code = payload.code || 'PLAN_LIMIT_REACHED';
    this.payload = payload;
  }
}

export const isPlanLimitError = (err) => err instanceof PlanLimitError || err?.code === 'PLAN_LIMIT_REACHED';

export const sendPlanLimitError = (res, err) => {
  const payload = err?.payload || {};
  return res.status(403).json({
    success: false,
    code: payload.code || 'PLAN_LIMIT_REACHED',
    limit: payload.limit || payload.resource,
    resource: payload.resource || payload.limit,
    current: payload.current ?? 0,
    maximum: payload.maximum ?? 0,
    remainingSlots: payload.remainingSlots ?? 0,
    requestedCount: payload.requestedCount ?? 1,
    planTier: payload.planTier || 'FREE',
    planName: payload.planName || 'Free Plan (Lifetime)',
    message: err.message || 'Plan limit reached. Please upgrade your plan or archive inactive accounts.',
  });
};

/**
 * Calculates remaining days until a future timestamp
 */
export const getRemainingDays = (endDate) => {
  if (!endDate) return null;
  const diff = new Date(endDate).getTime() - Date.now();
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
  return days > 0 ? days : 0;
};

/**
 * Retrieves the effective entitlement for an institute:
 * 1. Active Paid Subscription (if valid and not expired)
 * 2. 7-Day Reverse Pro Trial (if institute.trialEndsAt > now)
 * 3. Lifetime Free Plan Fallback (never locks out existing users)
 */
export const getInstituteEntitlement = async (instituteId) => {
  if (!instituteId) {
    return {
      isValid: false,
      status: 'NO_INSTITUTE',
      planTier: 'FREE',
      isFreePlan: true,
      isLifetime: false,
      isTrialActive: false,
      isTrialEndingSoon: false,
      trialEndsAt: null,
      trialDaysRemaining: 0,
      smsCredits: 0,
      planName: null,
      features: {},
      limits: {},
      remainingDays: 0,
      isExpiringSoon: false,
    };
  }

  const now = new Date();

  const [institute, activeSub] = await Promise.all([
    prisma.institute.findUnique({
      where: { id: instituteId },
      select: { id: true, planTier: true, trialEndsAt: true, smsCredits: true },
    }),
    prisma.instituteSubscription.findFirst({
      where: {
        instituteId,
        status: 'ACTIVE',
        OR: [{ startDate: null }, { startDate: { lte: now } }],
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  let subscription = activeSub;

  // Check if active paid subscription has expired (endDate === null means lifetime)
  if (subscription && subscription.endDate && new Date(subscription.endDate) <= now) {
    try {
      await prisma.instituteSubscription.update({
        where: { id: subscription.id },
        data: { status: 'EXPIRED' },
      });
    } catch (e) {
      // ignore concurrent update error
    }
    subscription = null;
  }

  // 1. Active Paid Subscription
  if (subscription && subscription.status === 'ACTIVE') {
    const featureMap = {
      ...FREE_PLAN_FEATURES,
      COMMUNITY: true,
      DAILY_QUIZ: true,
      SMS_NOTIFICATIONS: true,
      BULK_IMPORT: true,
    };

    if (Array.isArray(subscription.featuresSnapshot)) {
      for (const f of subscription.featuresSnapshot) {
        if (f?.code) featureMap[f.code] = true;
      }
    } else if (typeof subscription.featuresSnapshot === 'object' && subscription.featuresSnapshot !== null) {
      Object.assign(featureMap, subscription.featuresSnapshot);
    }

    if (subscription.planId) {
      try {
        const planFeatures = await prisma.planFeature.findMany({
          where: { planId: subscription.planId },
          include: { feature: true },
        });
        for (const pf of planFeatures) {
          if (pf.feature?.code) {
            featureMap[pf.feature.code] = Boolean(pf.isEnabled);
          }
        }
      } catch (err) {
        console.warn('Warning fetching plan features for entitlement:', err.message);
      }
    }

    // Sync Institute.planTier cache if needed
    if (institute && institute.planTier !== 'PAID') {
      prisma.institute.update({ where: { id: instituteId }, data: { planTier: 'PAID' } }).catch(() => {});
    }

    const isLifetime = !subscription.endDate;
    const remaining = isLifetime ? null : getRemainingDays(subscription.endDate);
    const isExpiringSoon = !isLifetime && remaining !== null && remaining <= 7;
    const rawLimits = subscription.limitsSnapshot || {};

    return {
      isValid: true,
      status: isExpiringSoon ? 'EXPIRING_SOON' : 'ACTIVE',
      rawStatus: subscription.status,
      planTier: 'PAID',
      isFreePlan: false,
      isLifetime,
      isTrialActive: false,
      isTrialEndingSoon: false,
      trialEndsAt: institute?.trialEndsAt || null,
      trialDaysRemaining: 0,
      smsCredits: institute?.smsCredits ?? 0,
      subscriptionId: subscription.id,
      planId: subscription.planId || null,
      planName: subscription.planNameSnapshot,
      price: parseFloat(subscription.priceSnapshot),
      currency: subscription.currencySnapshot,
      startDate: subscription.startDate,
      endDate: subscription.endDate,
      features: featureMap,
      limits: {
        students: rawLimits.students !== undefined ? rawLimits.students : null,
        parents: rawLimits.parents !== undefined ? rawLimits.parents : null,
        teachers: rawLimits.teachers !== undefined ? rawLimits.teachers : null,
        admins: rawLimits.admins !== undefined ? rawLimits.admins : null,
        classes: rawLimits.classes !== undefined ? rawLimits.classes : null,
        courses: rawLimits.courses !== undefined ? rawLimits.courses : null,
        storageGb: rawLimits.storageGb !== undefined ? rawLimits.storageGb : null,
        branches: rawLimits.branches !== undefined ? rawLimits.branches : null,
      },
      remainingDays: remaining,
      isExpiringSoon,
    };
  }

  // Sync Institute.planTier back to FREE if it was previously PAID
  if (institute && institute.planTier !== 'FREE') {
    prisma.institute.update({ where: { id: instituteId }, data: { planTier: 'FREE' } }).catch(() => {});
  }

  // Check if there was a previous subscription (for informational UI badges only)
  const latestSub = await prisma.instituteSubscription.findFirst({
    where: { instituteId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true, planNameSnapshot: true, endDate: true },
  });

  // 2. 7-Day Reverse Pro Trial (Active)
  const trialEndsAt = institute?.trialEndsAt ? new Date(institute.trialEndsAt) : null;
  if (trialEndsAt && trialEndsAt > now) {
    const trialDaysRemaining = Math.max(1, Math.ceil((trialEndsAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
    const isTrialEndingSoon = trialDaysRemaining <= 3; // Day 5-7 of 7-day trial

    return {
      isValid: true,
      status: 'TRIAL',
      rawStatus: 'TRIAL',
      planTier: 'FREE',
      isFreePlan: true,
      isLifetime: false,
      isTrialActive: true,
      isTrialEndingSoon,
      trialEndsAt,
      trialDaysRemaining,
      smsCredits: institute?.smsCredits ?? 0,
      subscriptionId: latestSub?.id || null,
      planName: '7-Day Pro Trial',
      price: 0,
      currency: 'LKR',
      startDate: null,
      endDate: trialEndsAt,
      features: {
        ...FREE_PLAN_FEATURES,
        ...TRIAL_BONUS_FEATURES,
      },
      limits: { ...FREE_PLAN_LIMITS },
      remainingDays: trialDaysRemaining,
      isExpiringSoon: isTrialEndingSoon,
      pendingSubscriptionStatus: latestSub?.status || null,
    };
  }

  // 3. Lifetime Free Plan Fallback (never blocks existing users)
  const hasExpiredPaidSubscription = Boolean(
    latestSub && (latestSub.status === 'EXPIRED' || (latestSub.endDate && new Date(latestSub.endDate) <= now))
  );

  return {
    isValid: true,
    status: 'FREE_ACTIVE',
    rawStatus: 'FREE_ACTIVE',
    planTier: 'FREE',
    isFreePlan: true,
    isLifetime: true,
    isTrialActive: false,
    isTrialEndingSoon: false,
    trialEndsAt,
    trialDaysRemaining: 0,
    smsCredits: institute?.smsCredits ?? 0,
    subscriptionId: latestSub?.id || null,
    planName: 'Free Plan (Lifetime)',
    price: 0,
    currency: 'LKR',
    startDate: null,
    endDate: null,
    features: { ...FREE_PLAN_FEATURES },
    limits: { ...FREE_PLAN_LIMITS },
    remainingDays: null,
    isExpiringSoon: false,
    hasExpiredPaidSubscription,
    pendingSubscriptionStatus: latestSub?.status || null,
  };
};

/**
 * Calculates current institute disk storage usage in GB
 */
export const calculateInstituteStorageUsage = async (instituteId) => {
  let totalBytes = 0;
  const receiptsDir = path.join(process.cwd(), 'uploads', 'receipts');

  if (fs.existsSync(receiptsDir)) {
    const payments = await prisma.subscriptionPayment.findMany({
      where: { instituteId },
      select: { receiptFile: true },
    });

    for (const p of payments) {
      if (p.receiptFile) {
        const filePath = path.join(receiptsDir, p.receiptFile);
        if (fs.existsSync(filePath)) {
          try {
            const stat = fs.statSync(filePath);
            totalBytes += stat.size;
          } catch (e) {}
        }
      }
    }
  }

  const usedGb = totalBytes / (1024 * 1024 * 1024);
  return {
    usedBytes: totalBytes,
    usedGb: parseFloat(usedGb.toFixed(4)),
  };
};

const formatUsageMetric = (current, limit, archivedCount = 0) => {
  const isUnlimited = limit === null || limit === undefined;
  const remaining = isUnlimited ? null : Math.max(0, limit - current);
  const percentage = isUnlimited || limit === 0 ? 0 : Math.min(100, Math.round((current / limit) * 100));
  return {
    current,
    archivedCount,
    limit: isUnlimited ? null : limit,
    remaining,
    isUnlimited,
    percentage,
    isLimitReached: !isUnlimited && current >= limit,
    isApproachingLimit: !isUnlimited && limit > 0 && current / limit >= 0.8,
  };
};

/**
 * Counts active entities strictly scoped to instituteId inside a Prisma client or transaction
 */
const countActiveResource = async (db, instituteId, limitType) => {
  switch (limitType) {
    case 'students':
      return db.student.count({
        where: {
          instituteId,
          approvalStatus: 'ACTIVE',
          user: { isActive: true },
        },
      });
    case 'parents':
      return db.parent.count({
        where: {
          instituteId,
          user: { isActive: true },
        },
      });
    case 'teachers':
      return db.teacher.count({
        where: {
          instituteId,
          user: { isActive: true },
        },
      });
    case 'admins':
      return db.user.count({
        where: {
          instituteId,
          role: 'ADMIN',
          isActive: true,
        },
      });
    case 'classes':
      return db.class.count({ where: { instituteId, isActive: true } });
    case 'courses':
      return db.course ? db.course.count({ where: { instituteId } }).catch(() => 0) : 0;
    default:
      return 0;
  }
};

/**
 * Retrieves full active-only usage stats vs effective plan limits for an institute
 */
export const getInstituteUsageStats = async (instituteId) => {
  const entitlement = await getInstituteEntitlement(instituteId);
  const limits = entitlement.limits || {};

  const [
    activeStudents,
    archivedStudents,
    activeParents,
    archivedParents,
    activeTeachers,
    archivedTeachers,
    adminCount,
    classCount,
    courseCount,
    storageInfo,
  ] = await Promise.all([
    countActiveResource(prisma, instituteId, 'students'),
    prisma.student.count({ where: { instituteId, approvalStatus: 'ARCHIVED' } }),
    countActiveResource(prisma, instituteId, 'parents'),
    prisma.parent.count({ where: { instituteId, user: { isActive: false } } }),
    countActiveResource(prisma, instituteId, 'teachers'),
    prisma.teacher.count({ where: { instituteId, user: { isActive: false } } }),
    countActiveResource(prisma, instituteId, 'admins'),
    countActiveResource(prisma, instituteId, 'classes'),
    countActiveResource(prisma, instituteId, 'courses'),
    calculateInstituteStorageUsage(instituteId),
  ]);

  const storageLimitGb = limits.storageGb !== undefined ? limits.storageGb : null;
  const storageIsUnlimited = storageLimitGb === null || storageLimitGb === undefined;

  return {
    entitlement,
    smsCredits: entitlement.smsCredits ?? 0,
    usage: {
      students: formatUsageMetric(activeStudents, limits.students, archivedStudents),
      parents: formatUsageMetric(activeParents, limits.parents, archivedParents),
      teachers: formatUsageMetric(activeTeachers, limits.teachers, archivedTeachers),
      admins: formatUsageMetric(adminCount, limits.admins, 0),
      classes: formatUsageMetric(classCount, limits.classes, 0),
      courses: formatUsageMetric(courseCount, limits.courses, 0),
      storage: {
        currentGb: storageInfo.usedGb,
        currentBytes: storageInfo.usedBytes,
        limitGb: storageIsUnlimited ? null : storageLimitGb,
        isUnlimited: storageIsUnlimited,
        percentage: storageIsUnlimited || !storageLimitGb ? 0 : Math.min(100, Math.round((storageInfo.usedGb / storageLimitGb) * 100)),
        isLimitReached: !storageIsUnlimited && storageInfo.usedGb >= storageLimitGb,
        isApproachingLimit: !storageIsUnlimited && storageLimitGb > 0 && storageInfo.usedGb / storageLimitGb >= 0.8,
      },
      branches: formatUsageMetric(1, limits.branches, 0),
    },
  };
};

/**
 * Non-transactional fast check (used in middleware or preview endpoints)
 */
export const checkPlanLimit = async (instituteId, limitType, increment = 1) => {
  const stats = await getInstituteUsageStats(instituteId);
  const metric = stats.usage[limitType];

  if (!metric || metric.isUnlimited) {
    return { allowed: true, isUnlimited: true, current: metric?.current ?? 0, maximum: null };
  }

  if (metric.current + increment > metric.limit) {
    const remainingSlots = Math.max(0, metric.limit - metric.current);
    return {
      allowed: false,
      code: 'PLAN_LIMIT_REACHED',
      limit: limitType,
      resource: limitType,
      current: metric.current,
      maximum: metric.limit,
      remainingSlots,
      requestedCount: increment,
      planTier: stats.entitlement.planTier,
      planName: stats.entitlement.planName,
      message:
        increment > 1
          ? `Your ${stats.entitlement.planName} allows up to ${metric.limit} active ${limitType} (${remainingSlots} slot${remainingSlots === 1 ? '' : 's'} remaining, tried to add ${increment}). Upgrade your plan or archive inactive accounts.`
          : `Your ${stats.entitlement.planName} supports up to ${metric.limit} active ${limitType}. Upgrade your plan or archive inactive accounts to free a slot.`,
    };
  }

  return {
    allowed: true,
    isUnlimited: false,
    current: metric.current,
    maximum: metric.limit,
    remainingSlots: Math.max(0, metric.limit - metric.current),
  };
};

/**
 * Concurrency-safe atomic limit check INSIDE prisma.$transaction.
 * Acquires a MySQL row-level lock on the tenant's Institute row (`FOR UPDATE`)
 * so concurrent creations/restores/imports cannot race past the active cap.
 */
export const assertPlanLimitInTx = async (tx, instituteId, limitType, increment = 1) => {
  if (!instituteId) return { allowed: true };

  // Lock the tenant's Institute row for the duration of this transaction
  await tx.$executeRaw`SELECT id FROM institute WHERE id = ${instituteId} FOR UPDATE`;

  const entitlement = await getInstituteEntitlement(instituteId);
  const limit = entitlement.limits?.[limitType];

  if (limit === null || limit === undefined) {
    return { allowed: true, isUnlimited: true };
  }

  const current = await countActiveResource(tx, instituteId, limitType);
  if (current + increment > limit) {
    const remainingSlots = Math.max(0, limit - current);
    throw new PlanLimitError({
      code: 'PLAN_LIMIT_REACHED',
      limit: limitType,
      resource: limitType,
      current,
      maximum: limit,
      remainingSlots,
      requestedCount: increment,
      planTier: entitlement.planTier,
      planName: entitlement.planName,
      message:
        increment > 1
          ? `Your ${entitlement.planName} allows up to ${limit} active ${limitType} (${remainingSlots} slot${remainingSlots === 1 ? '' : 's'} remaining, tried to add ${increment}). Upgrade your plan or archive inactive accounts.`
          : `Your ${entitlement.planName} supports up to ${limit} active ${limitType}. Upgrade your plan or archive inactive accounts to free a slot.`,
    });
  }

  return { allowed: true, current, maximum: limit, remainingSlots: Math.max(0, limit - current) };
};
