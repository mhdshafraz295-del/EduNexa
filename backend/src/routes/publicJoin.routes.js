import { Router } from 'express';
import {
  getPublicJoinLink,
  submitPublicJoinRegistration,
} from '../controllers/registrationLink.controller.js';

const router = Router();

// Public routes — no auth required; tenant is anchored strictly to DB token
router.get('/:token', getPublicJoinLink);
router.post('/:token', submitPublicJoinRegistration);

export default router;
