import { Router } from 'express';
import {
  getInvoices,
  getInvoiceById,
  createInvoice,
  getAnalytics,
  recordPayment,
  verifyTransaction,
  rejectTransaction,
  getPaymentMethods,
  getMyInvoices,
  submitPaymentSlip,
  getPendingTransactions,
  getTransactionReceiptFile,
  getUnpaidStudentsReport,
  exportUnpaidStudentsPdf,
} from '../controllers/fee.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { tenantMiddleware } from '../middleware/tenant.middleware.js';
import { requireInstituteAdmin } from '../middleware/role.middleware.js';
import { requireFeature } from '../middleware/subscription.middleware.js';
import { uploadReceipt, uploadTempReceipt } from '../middleware/upload.middleware.js';

const router = Router();

// Base middleware for all invoice/fee routes: Auth + Tenant Isolation + Subscription Feature Guard
router.use(authenticate, tenantMiddleware, requireFeature('INVOICES'));

// Analytics & Unpaid Students Report
router.get('/analytics', requireInstituteAdmin, getAnalytics);
router.get('/invoices/analytics', requireInstituteAdmin, getAnalytics);
router.get('/unpaid-students', requireInstituteAdmin, getUnpaidStudentsReport);
router.get('/export-unpaid-pdf', requireInstituteAdmin, exportUnpaidStudentsPdf);

// Student / Parent Self-Service Invoices & Bank Slip Upload (temporary 48h storage)
router.get('/my-invoices', getMyInvoices);
router.post('/submit-slip', uploadTempReceipt.single('receipt'), submitPaymentSlip);
router.post('/invoices/:id/submit-slip', uploadTempReceipt.single('receipt'), submitPaymentSlip);

// Admin Pending Approvals Queue & Protected Slip Preview
router.get('/transactions/pending', requireInstituteAdmin, getPendingTransactions);
router.get('/transactions/:transactionId/receipt', getTransactionReceiptFile);

// Invoices CRUD & Details
router.get('/invoices', getInvoices);
router.get('/invoices/:id', getInvoiceById);
router.post('/invoices', requireInstituteAdmin, createInvoice);

// Payment Recording against Invoices
router.post('/invoices/:id/payments', requireInstituteAdmin, recordPayment);

// Transaction Verification & Rejection
router.patch('/transactions/:transactionId/verify', requireInstituteAdmin, verifyTransaction);
router.patch('/transactions/:transactionId/reject', requireInstituteAdmin, rejectTransaction);

// Payment Methods
router.get('/payment-methods', getPaymentMethods);

export default router;
