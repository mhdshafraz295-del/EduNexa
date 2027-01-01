import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { tenantMiddleware } from '../middleware/tenant.middleware.js';
import { requireRoles } from '../middleware/role.middleware.js';
import { getAdminAiUsage, chatWithAdminAi } from '../controllers/aiAdmin.controller.js';

const router = Router();

router.use(authenticate, tenantMiddleware, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/usage', getAdminAiUsage);
router.post('/chat', chatWithAdminAi);

export default router;
