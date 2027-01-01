import prisma from '../config/prisma.js';

const DAILY_LIMIT_KEY = 'DAILY_FREE_AI_LIMIT';
const FALLBACK_DAILY_LIMIT = Math.max(1, parseInt(process.env.DAILY_AI_LIMIT || '50', 10) || 50);

const DEFAULT_AI_CREDIT_PLANS = [
  {
    name: 'AI Starter',
    credits: 500,
    priceLkr: 1500,
    description: 'Ideal for small institutes handling occasional extra inquiries & SMS drafts.',
    isActive: true,
    sortOrder: 1,
  },
  {
    name: 'AI Growth',
    credits: 1500,
    priceLkr: 3500,
    description: 'Best value for busy tuition classes running Connect Auto-Pilot daily.',
    isActive: true,
    sortOrder: 2,
  },
  {
    name: 'AI Pro',
    credits: 5000,
    priceLkr: 8500,
    description: 'High-volume automation pack for multi-batch academies & peak admissions.',
    isActive: true,
    sortOrder: 3,
  },
];

function getColomboDateStr() {
  const colombo = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const yyyy = colombo.getUTCFullYear();
  const mm = String(colombo.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(colombo.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export async function getGlobalDailyAiLimit() {
  try {
    const setting = await prisma.aiSystemSetting.findUnique({
      where: { key: DAILY_LIMIT_KEY },
      select: { value: true },
    });
    const parsed = parseInt(setting?.value || '', 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 10000) {
      return parsed;
    }
  } catch {
    // fallback if setting table not yet seeded
  }
  return FALLBACK_DAILY_LIMIT;
}

export async function ensureDefaultAiCreditPlans() {
  const count = await prisma.aiCreditPlan.count();
  if (count === 0) {
    await prisma.aiCreditPlan.createMany({
      data: DEFAULT_AI_CREDIT_PLANS,
    });
  }
}

// =========================================================================
// INSTITUTE ADMIN ENDPOINTS (Strictly Tenant-Isolated by req.user.instituteId)
// =========================================================================

// GET /api/ai/admin/credits-overview
export const getInstituteAiCreditsOverview = async (req, res) => {
  try {
    const instituteId =
      req.user?.role === 'SUPER_ADMIN'
        ? req.instituteId || req.user?.instituteId
        : req.user?.instituteId;
    if (!instituteId) {
      return res.status(403).json({ success: false, message: 'Institute context is required.' });
    }

    await ensureDefaultAiCreditPlans();
    const dateStr = getColomboDateStr();

    const [dailyLimit, usageRow, institute, plans, requests, bankAccounts] = await Promise.all([
      getGlobalDailyAiLimit(),
      prisma.aiUsageLog.findUnique({
        where: { instituteId_date: { instituteId, date: dateStr } },
        select: { count: true },
      }),
      prisma.institute.findUnique({
        where: { id: instituteId },
        select: { id: true, name: true, aiBonusCredits: true },
      }),
      prisma.aiCreditPlan.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      }),
      prisma.aiCreditRequest.findMany({
        where: { instituteId },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          packName: true,
          credits: true,
          amountLkr: true,
          referenceNote: true,
          status: true,
          adminNote: true,
          createdAt: true,
          reviewedAt: true,
        },
      }),
      prisma.platformBankAccount
        .findMany({
          where: { isActive: true },
          orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            bankName: true,
            accountHolderName: true,
            accountNumber: true,
            branchName: true,
          },
        })
        .catch(() => []),
    ]);

    const normalizedBanks = (bankAccounts || []).map((b) => ({
      id: b.id,
      bankName: b.bankName,
      accountName: b.accountHolderName,
      accountNumber: b.accountNumber,
      branch: b.branchName || '',
    }));

    const used = usageRow?.count || 0;
    const freeRemaining = Math.max(0, dailyLimit - used);
    const bonusCredits = Math.max(0, Number(institute?.aiBonusCredits || 0));

    return res.json({
      success: true,
      data: {
        usage: {
          date: dateStr,
          used,
          limit: dailyLimit,
          remaining: freeRemaining,
          bonusCredits,
          totalAvailable: freeRemaining + bonusCredits,
        },
        plans,
        requests,
        bankAccounts: normalizedBanks,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/ai/admin/credit-requests
export const submitAiCreditRequest = async (req, res) => {
  try {
    const instituteId =
      req.user?.role === 'SUPER_ADMIN'
        ? req.instituteId || req.user?.instituteId
        : req.user?.instituteId;
    if (!instituteId) {
      return res.status(403).json({ success: false, message: 'Institute context is required.' });
    }

    const planId = parseInt(req.body?.planId, 10);
    const slipUrl = String(req.body?.slipUrl || '').trim();
    const referenceNote = String(req.body?.referenceNote || '').trim().slice(0, 250) || null;

    if (!planId || Number.isNaN(planId)) {
      return res.status(400).json({ success: false, message: 'Please select an AI credit pack.' });
    }
    if (!slipUrl || slipUrl.length < 20) {
      return res.status(400).json({ success: false, message: 'Please upload your bank transfer slip image.' });
    }
    if (slipUrl.length > 6_000_000) {
      return res.status(400).json({ success: false, message: 'Slip image is too large. Please upload an image under 4MB.' });
    }

    const plan = await prisma.aiCreditPlan.findFirst({
      where: { id: planId, isActive: true },
    });
    if (!plan) {
      return res.status(404).json({ success: false, message: 'Selected AI credit pack is no longer active.' });
    }

    const created = await prisma.aiCreditRequest.create({
      data: {
        instituteId,
        planId: plan.id,
        packName: plan.name,
        credits: plan.credits,
        amountLkr: plan.priceLkr,
        slipUrl,
        referenceNote,
        status: 'PENDING',
      },
      select: {
        id: true,
        packName: true,
        credits: true,
        amountLkr: true,
        referenceNote: true,
        status: true,
        createdAt: true,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'AI credit top-up request submitted! Super Admin will verify your slip shortly.',
      data: created,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// SUPER ADMIN ENDPOINTS (Approvals + Dynamic Plans & Global Daily Limit CRUD)
// =========================================================================

// GET /api/ai/super-admin/credit-requests?status=PENDING|APPROVED|REJECTED|ALL
export const listSuperAdminAiCreditRequests = async (req, res) => {
  try {
    const rawStatus = String(req.query?.status || 'PENDING').toUpperCase();
    const where = ['PENDING', 'APPROVED', 'REJECTED'].includes(rawStatus)
      ? { status: rawStatus }
      : {};

    const [requests, pendingCount, approvedCount, rejectedCount] = await Promise.all([
      prisma.aiCreditRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          institute: {
            select: { id: true, name: true, code: true, email: true, aiBonusCredits: true },
          },
        },
      }),
      prisma.aiCreditRequest.count({ where: { status: 'PENDING' } }),
      prisma.aiCreditRequest.count({ where: { status: 'APPROVED' } }),
      prisma.aiCreditRequest.count({ where: { status: 'REJECTED' } }),
    ]);

    return res.json({
      success: true,
      data: {
        requests,
        counts: {
          pending: pendingCount,
          approved: approvedCount,
          rejected: rejectedCount,
          all: pendingCount + approvedCount + rejectedCount,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// PATCH /api/ai/super-admin/credit-requests/:id/review
export const reviewSuperAdminAiCreditRequest = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || Number.isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid request ID.' });
    }

    const action = String(req.body?.action || '').toUpperCase();
    const adminNote = String(req.body?.adminNote || '').trim().slice(0, 250) || null;
    if (action !== 'APPROVE' && action !== 'REJECT') {
      return res.status(400).json({ success: false, message: 'Action must be APPROVE or REJECT.' });
    }

    const existing = await prisma.aiCreditRequest.findUnique({
      where: { id },
      include: { institute: { select: { id: true, name: true } } },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'AI credit request not found.' });
    }
    if (existing.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `This request has already been ${existing.status.toLowerCase()}.`,
      });
    }

    if (action === 'APPROVE') {
      const [updatedReq, updatedInst] = await prisma.$transaction([
        prisma.aiCreditRequest.update({
          where: { id },
          data: {
            status: 'APPROVED',
            adminNote,
            reviewedAt: new Date(),
          },
        }),
        prisma.institute.update({
          where: { id: existing.instituteId },
          data: {
            aiBonusCredits: { increment: existing.credits },
          },
          select: { id: true, name: true, aiBonusCredits: true },
        }),
      ]);

      return res.json({
        success: true,
        message: `Approved! Added ${existing.credits.toLocaleString()} AI credits to ${updatedInst.name}.`,
        data: { request: updatedReq, institute: updatedInst },
      });
    }

    const updatedReq = await prisma.aiCreditRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        adminNote,
        reviewedAt: new Date(),
      },
    });

    return res.json({
      success: true,
      message: 'AI credit request rejected.',
      data: { request: updatedReq },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/ai/super-admin/credit-plans
export const listSuperAdminAiCreditPlans = async (req, res) => {
  try {
    await ensureDefaultAiCreditPlans();
    const [plans, dailyFreeLimit] = await Promise.all([
      prisma.aiCreditPlan.findMany({
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      }),
      getGlobalDailyAiLimit(),
    ]);

    return res.json({
      success: true,
      data: { plans, dailyFreeLimit },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/ai/super-admin/credit-plans
export const createSuperAdminAiCreditPlan = async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 100);
    const credits = parseInt(req.body?.credits, 10);
    const priceLkr = parseInt(req.body?.priceLkr, 10);
    const description = String(req.body?.description || '').trim().slice(0, 250) || null;
    const isActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : true;
    const sortOrder = parseInt(req.body?.sortOrder ?? 10, 10) || 0;

    if (!name) return res.status(400).json({ success: false, message: 'Plan name is required.' });
    if (!Number.isFinite(credits) || credits < 1) {
      return res.status(400).json({ success: false, message: 'Credits must be a positive number.' });
    }
    if (!Number.isFinite(priceLkr) || priceLkr < 0) {
      return res.status(400).json({ success: false, message: 'Price (LKR) must be 0 or greater.' });
    }

    const plan = await prisma.aiCreditPlan.create({
      data: { name, credits, priceLkr, description, isActive, sortOrder },
    });

    return res.status(201).json({ success: true, data: plan });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// PATCH /api/ai/super-admin/credit-plans/:id
export const updateSuperAdminAiCreditPlan = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || Number.isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid plan ID.' });
    }

    const data = {};
    if (req.body?.name !== undefined) {
      const name = String(req.body.name).trim().slice(0, 100);
      if (!name) return res.status(400).json({ success: false, message: 'Plan name cannot be empty.' });
      data.name = name;
    }
    if (req.body?.credits !== undefined) {
      const credits = parseInt(req.body.credits, 10);
      if (!Number.isFinite(credits) || credits < 1) {
        return res.status(400).json({ success: false, message: 'Credits must be a positive number.' });
      }
      data.credits = credits;
    }
    if (req.body?.priceLkr !== undefined) {
      const priceLkr = parseInt(req.body.priceLkr, 10);
      if (!Number.isFinite(priceLkr) || priceLkr < 0) {
        return res.status(400).json({ success: false, message: 'Price (LKR) must be 0 or greater.' });
      }
      data.priceLkr = priceLkr;
    }
    if (req.body?.description !== undefined) {
      data.description = String(req.body.description || '').trim().slice(0, 250) || null;
    }
    if (req.body?.isActive !== undefined) {
      data.isActive = Boolean(req.body.isActive);
    }
    if (req.body?.sortOrder !== undefined) {
      data.sortOrder = parseInt(req.body.sortOrder, 10) || 0;
    }

    const updated = await prisma.aiCreditPlan.update({
      where: { id },
      data,
    });

    return res.json({ success: true, data: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// PUT /api/ai/super-admin/settings/daily-limit
export const updateSuperAdminDailyAiLimit = async (req, res) => {
  try {
    const dailyFreeLimit = parseInt(req.body?.dailyFreeLimit, 10);
    if (!Number.isFinite(dailyFreeLimit) || dailyFreeLimit < 1 || dailyFreeLimit > 10000) {
      return res.status(400).json({
        success: false,
        message: 'Daily free AI limit must be between 1 and 10,000.',
      });
    }

    await prisma.aiSystemSetting.upsert({
      where: { key: DAILY_LIMIT_KEY },
      create: { key: DAILY_LIMIT_KEY, value: String(dailyFreeLimit) },
      update: { value: String(dailyFreeLimit) },
    });

    return res.json({
      success: true,
      message: `Global daily free AI limit updated to ${dailyFreeLimit} messages/day.`,
      data: { dailyFreeLimit },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
