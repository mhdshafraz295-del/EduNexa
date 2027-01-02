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
  aiActionSendFeeReminders,
  aiActionFollowUpLead,
  getConnectLinkStatus,
  linkConnectAccount,
  toggleConnectAutoPilot,
  unlinkConnectAccount,
  getConnectAiActivity,
} from '../controllers/aiAdmin.controller.js';
import {
  getInstituteAiCreditsOverview,
  submitAiCreditRequest,
} from '../controllers/aiCredits.controller.js';
import { speakAdminAiText, speakAdminAiTextFola } from '../controllers/aiSpeech.controller.js';

const router = Router();

router.use(authenticate, tenantMiddleware, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/usage', getAdminAiUsage);
router.post('/chat', chatWithAdminAi);
router.post('/speak', speakAdminAiText);
router.post('/speak-fola', speakAdminAiTextFola);
router.post('/actions/notify-class', aiActionNotifyClass);
router.post('/actions/alert-absent', aiActionAlertAbsent);
router.post('/actions/invite-connect-student', aiActionInviteConnectStudent);
router.post('/connect-invite', aiActionInviteConnectStudent);
router.post('/actions/send-fee-reminders', aiActionSendFeeReminders);
router.post('/actions/followup-lead', aiActionFollowUpLead);

router.get('/connect-link', getConnectLinkStatus);
router.post('/connect-link', linkConnectAccount);
router.patch('/connect-link/autopilot', toggleConnectAutoPilot);
router.delete('/connect-link', unlinkConnectAccount);
router.get('/connect-activity', getConnectAiActivity);
router.get('/credits-overview', getInstituteAiCreditsOverview);
router.post('/credit-requests', submitAiCreditRequest);

export default router;
