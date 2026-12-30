import { Router } from 'express';
import {
  getPublicJoinLink,
  submitPublicJoinRegistration,
} from '../controllers/registrationLink.controller.js';
import { uploadRegistrationReceipt } from '../middleware/upload.middleware.js';

const router = Router();

// Public routes — no auth required; tenant is anchored strictly to DB token
router.get('/:token', getPublicJoinLink);
router.post('/:token', uploadRegistrationReceipt.single('receipt'), submitPublicJoinRegistration);

export default router;
