import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/role.middleware.js';
import {
  listSuperAdminAiCreditRequests,
  reviewSuperAdminAiCreditRequest,
  listSuperAdminAiCreditPlans,
  createSuperAdminAiCreditPlan,
  updateSuperAdminAiCreditPlan,
  updateSuperAdminDailyAiLimit,
} from '../controllers/aiCredits.controller.js';

const router = Router();

router.use(authenticate, requireRoles('SUPER_ADMIN'));

router.get('/credit-requests', listSuperAdminAiCreditRequests);
router.patch('/credit-requests/:id/review', reviewSuperAdminAiCreditRequest);
router.get('/credit-plans', listSuperAdminAiCreditPlans);
router.post('/credit-plans', createSuperAdminAiCreditPlan);
router.patch('/credit-plans/:id', updateSuperAdminAiCreditPlan);
router.put('/settings/daily-limit', updateSuperAdminDailyAiLimit);

export default router;
