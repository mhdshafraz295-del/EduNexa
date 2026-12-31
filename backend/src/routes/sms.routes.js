import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { tenantMiddleware } from '../middleware/tenant.middleware.js';
import { requireRoles } from '../middleware/role.middleware.js';
import {
  getSmsMeta,
  getSmsAudienceCount,
  sendBulkSms,
  sendQuickManualSms,
  sendWelcomeStudentsSms,
  sendFeeRemindersSms,
  sendClassCancelledSms,
  listSmsTemplates,
  createSmsTemplate,
  deleteSmsTemplate,
  listSmsLogs,
  retryFailedSms,
} from '../controllers/sms.controller.js';

const router = Router();

// Strictly tenant-isolated SaaS Admin SMS endpoints
router.use(authenticate, tenantMiddleware, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/meta', getSmsMeta);
router.get('/audience-count', getSmsAudienceCount);

router.post('/bulk', sendBulkSms);
router.post('/send', sendQuickManualSms);
router.post('/welcome-students', sendWelcomeStudentsSms);
router.post('/fee-reminders', sendFeeRemindersSms);
router.post('/class-cancelled', sendClassCancelledSms);

router.get('/templates', listSmsTemplates);
router.post('/templates', createSmsTemplate);
router.delete('/templates/:id', deleteSmsTemplate);

router.get('/logs', listSmsLogs);
router.post('/retry', retryFailedSms);

export default router;
