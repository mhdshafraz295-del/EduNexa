import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { tenantMiddleware } from '../middleware/tenant.middleware.js';
import { requireRoles } from '../middleware/role.middleware.js';
import {
  getAdminAiUsage,
  chatWithAdminAi,
  aiActionNotifyClass,
  aiActionAlertAbsent,
  aiActionInviteConnectStudent,
} from '../controllers/aiAdmin.controller.js';

const router = Router();

router.use(authenticate, tenantMiddleware, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/usage', getAdminAiUsage);
router.post('/chat', chatWithAdminAi);
router.post('/actions/notify-class', aiActionNotifyClass);
router.post('/actions/alert-absent', aiActionAlertAbsent);
router.post('/actions/invite-connect-student', aiActionInviteConnectStudent);

export default router;
