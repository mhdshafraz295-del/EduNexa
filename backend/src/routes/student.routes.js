import { Router } from 'express';
import {
  getStudents,
  getPendingStudents,
  getArchivedStudents,
  getStudentById,
  createStudent,
  updateStudent,
  approvePendingStudent,
  rejectPendingStudent,
  archiveStudent,
  restoreStudent,
  bulkArchiveStudents,
  deleteStudentPermanently,
  resetStudentPassword,
  syncStudentSubjects,
  downloadStudentImportTemplate,
  previewStudentImportCsv,
  confirmStudentImportCsv,
  getStudentRegistrationReceipt,
} from '../controllers/student.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { tenantMiddleware } from '../middleware/tenant.middleware.js';
import { requireRoles } from '../middleware/role.middleware.js';
import { requireFeature, checkLimit } from '../middleware/subscription.middleware.js';
import { uploadCsv } from '../middleware/upload.middleware.js';

const router = Router();

router.use(authenticate, tenantMiddleware, requireFeature('STUDENT_MANAGEMENT'));

// Static sub-routes MUST precede /:id
router.get('/pending', requireRoles('ADMIN', 'SUPER_ADMIN'), getPendingStudents);
router.get('/archived', requireRoles('ADMIN', 'SUPER_ADMIN'), getArchivedStudents);
router.post('/bulk-archive', requireRoles('ADMIN', 'SUPER_ADMIN'), bulkArchiveStudents);
router.get('/import/template', requireRoles('ADMIN', 'SUPER_ADMIN'), downloadStudentImportTemplate);
router.post('/import/preview', requireRoles('ADMIN', 'SUPER_ADMIN'), uploadCsv.single('file'), previewStudentImportCsv);
router.post('/import/confirm', requireRoles('ADMIN', 'SUPER_ADMIN'), confirmStudentImportCsv);

router.get('/', getStudents);
router.get('/:id', getStudentById);
router.post('/', requireRoles('ADMIN', 'SUPER_ADMIN'), checkLimit('students'), createStudent);
router.put('/:id', requireRoles('ADMIN', 'SUPER_ADMIN'), updateStudent);
router.delete('/:id', requireRoles('ADMIN', 'SUPER_ADMIN'), deleteStudentPermanently);

// Admin Approval Queue, Year-End Lifecycle, Registration Receipt Preview & Password Reset
router.get('/:id/registration-receipt', requireRoles('ADMIN', 'SUPER_ADMIN'), getStudentRegistrationReceipt);
router.patch('/:id/approve', requireRoles('ADMIN', 'SUPER_ADMIN'), checkLimit('students'), approvePendingStudent);
router.patch('/:id/reject', requireRoles('ADMIN', 'SUPER_ADMIN'), rejectPendingStudent);
router.patch('/:id/archive', requireRoles('ADMIN', 'SUPER_ADMIN'), archiveStudent);
router.patch('/:id/restore', requireRoles('ADMIN', 'SUPER_ADMIN'), checkLimit('students'), restoreStudent);
router.patch('/:id/reset-password', requireRoles('ADMIN', 'SUPER_ADMIN'), resetStudentPassword);
router.put('/:id/subjects', requireRoles('ADMIN', 'SUPER_ADMIN'), syncStudentSubjects);

export default router;
