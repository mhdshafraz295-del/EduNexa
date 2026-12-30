import { Router } from 'express';
import {
  getRegistrationLinks,
  createRegistrationLink,
  updateRegistrationLink,
  deleteRegistrationLink,
} from '../controllers/registrationLink.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { tenantMiddleware } from '../middleware/tenant.middleware.js';
import { requireRoles } from '../middleware/role.middleware.js';

const router = Router();

router.use(authenticate, tenantMiddleware, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/', getRegistrationLinks);
router.post('/', createRegistrationLink);
router.patch('/:id', updateRegistrationLink);
router.delete('/:id', deleteRegistrationLink);

export default router;
