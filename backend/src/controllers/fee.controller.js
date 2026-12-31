import path from 'path';
import fs from 'fs';
import prisma from '../config/prisma.js';
import { TEMP_RECEIPT_DIR } from '../middleware/upload.middleware.js';
import { EXPIRED_RECEIPT_MARKER, TEMP_RECEIPT_TTL_MS } from '../services/tempReceiptCleanup.service.js';
import {
  getInvoiceAnalytics,
  recordInvoicePayment,
  updateTransactionStatus,
  getDateRange,
} from '../services/invoiceAnalytics.service.js';
import { streamUnpaidStudentsPdf } from '../services/unpaidReportPdf.service.js';
import { getStorageResource } from '../services/storage/storageResolver.js';
import { triggerInstituteSmsAsync } from '../services/notify.service.js';

/**
 * Safely load an institute logo (local file, R2 storage ref, or HTTPS URL) into a PNG/JPEG Buffer
 * for PDFKit. Returns null cleanly if missing, unsupported format, or unreachable.
 */
async function loadInstituteLogoBuffer(rawLogo) {
  if (!rawLogo || typeof rawLogo !== 'string') return null;
  const trimmed = rawLogo.trim();
  if (!trimmed) return null;

  const isSupportedImageBuffer = (buf) => {
    if (!buf || buf.length < 8) return false;
    // PNG magic bytes: 89 50 4E 47
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    // JPEG magic bytes: FF D8
    const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
    return isPng || isJpg;
  };

  try {
    // 1. Cloudflare R2 ref
    if (trimmed.startsWith('r2://')) {
      const res = await getStorageResource(trimmed);
      if (res?.stream) {
        const chunks = [];
        for await (const chunk of res.stream) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const buf = Buffer.concat(chunks);
        return isSupportedImageBuffer(buf) ? buf : null;
      }
      return null;
    }

    // 2. Remote HTTP(S) URL with short 3s timeout
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const resp = await fetch(trimmed, { signal: controller.signal });
        if (!resp.ok) return null;
        const buf = Buffer.from(await resp.arrayBuffer());
        return isSupportedImageBuffer(buf) ? buf : null;
      } finally {
        clearTimeout(timer);
      }
    }

    // 3. Local filesystem path
    const cleanedRel = trimmed.replace(/^\/+/, '');
    const candidates = [
      path.isAbsolute(trimmed) ? trimmed : null,
      path.resolve(process.cwd(), cleanedRel),
      path.resolve(process.cwd(), 'uploads', cleanedRel),
    ].filter(Boolean);

    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const buf = fs.readFileSync(candidate);
        if (isSupportedImageBuffer(buf)) return buf;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * List Invoices with Search, Status, Class, and Period Filters
 */
export const getInvoices = async (req, res) => {
  try {
    const { search, status, classId, period, startDate, endDate, from, to } = req.query;
    const effectiveStart = startDate || from;
    const effectiveEnd = endDate || to;

    const where = {
      instituteId: req.instituteId,
    };

    // Class filter
    if (classId) {
      where.classId = parseInt(classId, 10);
    }

    // Date range filter
    if (period && period !== 'all_time') {
      const { startDate: rStart, endDate: rEnd } = getDateRange(period, effectiveStart, effectiveEnd);
      const dateFilter = {};
      if (rStart) dateFilter.gte = rStart;
      if (rEnd) dateFilter.lte = rEnd;
      if (Object.keys(dateFilter).length > 0) {
        where.createdAt = dateFilter;
      }
    }

    // Search by student name, admission number, or invoice number
    if (search && search.trim() !== '') {
      const q = search.trim();
      where.OR = [
        { invoiceNumber: { contains: q } },
        { title: { contains: q } },
        {
          student: {
            OR: [
              { name: { contains: q } },
              { admissionNumber: { contains: q } },
              { rollNo: { contains: q } },
            ],
          },
        },
      ];
    }

    const invoices = await prisma.invoice.findMany({
      where,
      include: {
        student: true,
        class: true,
        items: true,
        transactions: {
          include: {
            paymentMethod: true,
          },
          orderBy: { paymentDate: 'desc' },
        },
        institute: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();

    // Dynamically calculate balances and enforce overdue if past due date
    const enhancedInvoices = invoices.map((inv) => {
      const verifiedPaid = inv.transactions
        .filter((t) => t.status === 'VERIFIED')
        .reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);

      const total = parseFloat(inv.totalAmount) || 0;
      const balance = Math.max(total - verifiedPaid, 0);
      const isPastDue = new Date(inv.dueDate) < now;

      let effectiveStatus = inv.status;
      if (balance <= 0) {
        effectiveStatus = 'PAID';
      } else if (isPastDue) {
        effectiveStatus = 'OVERDUE';
      } else if (verifiedPaid > 0) {
        effectiveStatus = 'PARTIALLY_PAID';
      } else {
        effectiveStatus = 'UNPAID';
      }

      const pendingTxs = inv.transactions.filter((t) => t.status === 'PENDING');
      const rejectedTxs = inv.transactions.filter((t) => t.status === 'REJECTED');

      return {
        ...inv,
        paidAmount: verifiedPaid,
        balance,
        computedStatus: effectiveStatus,
        pendingSlipCount: pendingTxs.length,
        hasPendingSlip: pendingTxs.length > 0,
        pendingTransaction: pendingTxs[0] || null,
        latestRejectedTransaction: rejectedTxs[0] || null,
      };
    });

    // Optional status filter
    let filteredInvoices = enhancedInvoices;
    if (status && status !== 'ALL') {
      if (status === 'PENDING_APPROVAL') {
        filteredInvoices = enhancedInvoices.filter((inv) => inv.hasPendingSlip);
      } else if (status === 'NOT_UPLOADED_UNPAID') {
        filteredInvoices = enhancedInvoices.filter(
          (inv) => inv.balance > 0 && !inv.hasPendingSlip
        );
      } else {
        filteredInvoices = enhancedInvoices.filter(
          (inv) => inv.computedStatus === status || inv.status === status
        );
      }
    }

    return res.status(200).json({ success: true, data: filteredInvoices });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get Single Invoice Detail
 */
export const getInvoiceById = async (req, res) => {
  try {
    const { id } = req.params;
    const invoice = await prisma.invoice.findFirst({
      where: {
        id: parseInt(id, 10),
        instituteId: req.instituteId,
      },
      include: {
        student: true,
        class: true,
        items: true,
        transactions: {
          include: {
            paymentMethod: true,
            verifiedBy: { select: { id: true, name: true, email: true } },
          },
          orderBy: { paymentDate: 'desc' },
        },
        institute: true,
      },
    });

    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found.' });
    }

    const verifiedPaid = invoice.transactions
      .filter((t) => t.status === 'VERIFIED')
      .reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);

    const total = parseFloat(invoice.totalAmount) || 0;
    const balance = Math.max(total - verifiedPaid, 0);

    return res.status(200).json({
      success: true,
      data: {
        ...invoice,
        paidAmount: verifiedPaid,
        balance,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Create Fee Invoice
 */
export const createInvoice = async (req, res) => {
  try {
    const { studentId, title, totalAmount, dueDate, items } = req.body;
    if (!studentId || !title || !totalAmount) {
      return res.status(400).json({ success: false, message: 'Student ID, title, and total amount are required.' });
    }

    const student = await prisma.student.findFirst({
      where: { id: parseInt(studentId, 10), instituteId: req.instituteId },
    });

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found in your institute.' });
    }

    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;

    const newInvoice = await prisma.invoice.create({
      data: {
        instituteId: req.instituteId,
        invoiceNumber,
        studentId: student.id,
        classId: student.classId,
        title,
        totalAmount: parseFloat(totalAmount),
        dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        status: 'UNPAID',
        items: items && items.length > 0 ? {
          create: items.map(item => ({
            description: item.description,
            amount: parseFloat(item.amount),
          })),
        } : undefined,
      },
      include: {
        student: true,
        items: true,
        institute: true,
      },
    });

    return res.status(201).json({ success: true, message: 'Invoice generated successfully.', data: newInvoice });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Get Real MySQL Financial Analytics for Invoices & Collections
 */
export const getAnalytics = async (req, res) => {
  try {
    const { period, startDate, endDate, from, to, classId } = req.query;

    const analytics = await getInvoiceAnalytics({
      instituteId: req.instituteId,
      period,
      startDate: startDate || from,
      endDate: endDate || to,
      classId,
    });

    return res.status(200).json({
      success: true,
      data: analytics,
    });
  } catch (error) {
    const status = error.statusCode || (error.message?.includes('Start date') ? 400 : 500);
    return res.status(status).json({ success: false, message: error.message });
  }
};

/**
 * Record a Payment against an Invoice
 */
export const recordPayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { amount, paymentMethodId, paymentMethodName, paymentDate, receiptFile, remarks } = req.body;

    if (!amount || parseFloat(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Valid payment amount is required.' });
    }

    const result = await recordInvoicePayment({
      instituteId: req.instituteId,
      invoiceId: id,
      amount,
      paymentMethodId,
      paymentMethodName,
      paymentDate,
      receiptFile,
      remarks,
      verifiedById: req.user?.id,
    });

    // Non-blocking auto FEE_PAID receipt SMS
    Promise.resolve()
      .then(async () => {
        const inv = await prisma.invoice.findFirst({
          where: { id: parseInt(id, 10), instituteId: req.instituteId },
          include: {
            student: { select: { name: true, phone: true, parentPhone: true } },
            institute: { select: { name: true } },
          },
        });
        const recipientPhone = inv?.student?.phone || inv?.student?.parentPhone;
        if (inv && recipientPhone) {
          const paidAmt = Number(amount).toLocaleString();
          triggerInstituteSmsAsync({
            instituteId: req.instituteId,
            instituteName: inv.institute?.name || 'EduNexa',
            phone: recipientPhone,
            recipientName: inv.student.name,
            triggerType: 'FEE_PAID',
            body: `Hi ${inv.student.name}, payment of LKR ${paidAmt} for ${inv.title || inv.invoiceNumber} has been received. Thank you!`,
          });
        }
      })
      .catch(() => {});

    return res.status(201).json({
      success: true,
      message: 'Payment recorded and invoice balance updated successfully.',
      data: result,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

/**
 * Verify a Pending Transaction (supports optional confirmed/adjusted verifiedAmount)
 */
export const verifyTransaction = async (req, res) => {
  try {
    const { transactionId } = req.params;
    const { remarks, verifiedAmount, amount } = req.body || {};

    const updated = await updateTransactionStatus({
      instituteId: req.instituteId,
      transactionId,
      status: 'VERIFIED',
      verifiedById: req.user?.id,
      remarks,
      verifiedAmount: verifiedAmount ?? amount ?? null,
    });

    // Non-blocking auto FEE_PAID receipt SMS after slip verification
    Promise.resolve()
      .then(async () => {
        const txRecord = await prisma.paymentTransaction.findFirst({
          where: { id: parseInt(transactionId, 10), instituteId: req.instituteId },
          include: {
            invoice: {
              include: {
                student: { select: { name: true, phone: true, parentPhone: true } },
                institute: { select: { name: true } },
              },
            },
          },
        });
        const inv = txRecord?.invoice;
        const recipientPhone = inv?.student?.phone || inv?.student?.parentPhone;
        if (inv && recipientPhone) {
          const paidAmt = Number(txRecord.amount || 0).toLocaleString();
          triggerInstituteSmsAsync({
            instituteId: req.instituteId,
            instituteName: inv.institute?.name || 'EduNexa',
            phone: recipientPhone,
            recipientName: inv.student.name,
            triggerType: 'FEE_PAID',
            body: `Hi ${inv.student.name}, your payment slip of LKR ${paidAmt} for ${inv.title || inv.invoiceNumber} has been verified. Thank you!`,
          });
        }
      })
      .catch(() => {});

    return res.status(200).json({
      success: true,
      message: 'Payment slip approved and invoice updated.',
      data: updated,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

/**
 * Reject a Pending Transaction
 */
export const rejectTransaction = async (req, res) => {
  try {
    const { transactionId } = req.params;
    const { remarks } = req.body;

    const updated = await updateTransactionStatus({
      instituteId: req.instituteId,
      transactionId,
      status: 'REJECTED',
      verifiedById: req.user?.id,
      remarks,
    });

    return res.status(200).json({
      success: true,
      message: 'Transaction rejected.',
      data: updated,
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

/**
 * List Payment Methods for Institute
 */
export const getPaymentMethods = async (req, res) => {
  try {
    const methods = await prisma.paymentMethod.findMany({
      where: {
        instituteId: req.instituteId,
        isActive: true,
      },
      orderBy: { name: 'asc' },
    });
    return res.status(200).json({ success: true, data: methods });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Helper: resolve student IDs accessible to the current STUDENT or PARENT user
 */
async function resolveAccessibleStudentIds(req) {
  const role = req.user?.role;
  const instituteId = req.instituteId;

  if (role === 'STUDENT') {
    const student = await prisma.student.findFirst({
      where: { userId: req.user.id, instituteId },
      select: { id: true },
    });
    return student ? [student.id] : [];
  }

  if (role === 'PARENT') {
    const parent = await prisma.parent.findFirst({
      where: { userId: req.user.id, instituteId },
      include: {
        students: { select: { studentId: true } },
      },
    });
    return (parent?.students || []).map((ps) => ps.studentId);
  }

  return [];
}

/**
 * Student / Parent: Fetch Own (or Child's) Invoices with Transaction & Slip Statuses
 */
export const getMyInvoices = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const requestedStudentId = req.query.studentId ? parseInt(req.query.studentId, 10) : null;

    let studentIds = await resolveAccessibleStudentIds(req);
    if (requestedStudentId && studentIds.includes(requestedStudentId)) {
      studentIds = [requestedStudentId];
    }

    if (studentIds.length === 0) {
      return res.status(200).json({ success: true, data: [] });
    }

    const [invoices, instituteSetting] = await Promise.all([
      prisma.invoice.findMany({
        where: {
          instituteId,
          studentId: { in: studentIds },
        },
        include: {
          student: { select: { id: true, name: true, admissionNumber: true, rollNo: true } },
          class: { select: { id: true, name: true, section: true } },
          items: true,
          institute: { select: { id: true, name: true, logo: true, address: true, phone: true, email: true, updatedAt: true } },
          transactions: {
            include: { paymentMethod: true },
            orderBy: { paymentDate: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.setting.findFirst({
        where: { instituteId },
        select: { currencySymbol: true },
      }).catch(() => null),
    ]);

    const now = new Date();
    const currencySymbol = instituteSetting?.currencySymbol || 'LKR';

    const enhanced = invoices.map((inv) => {
      const verifiedPaid = inv.transactions
        .filter((t) => t.status === 'VERIFIED')
        .reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
      const total = parseFloat(inv.totalAmount) || 0;
      const balance = Math.max(total - verifiedPaid, 0);
      const isPastDue = new Date(inv.dueDate) < now;

      let computedStatus = inv.status;
      if (balance <= 0) computedStatus = 'PAID';
      else if (isPastDue) computedStatus = 'OVERDUE';
      else if (verifiedPaid > 0) computedStatus = 'PARTIALLY_PAID';
      else computedStatus = 'UNPAID';

      const pendingTxs = inv.transactions.filter((t) => t.status === 'PENDING');
      const rejectedTxs = inv.transactions.filter((t) => t.status === 'REJECTED');

      return {
        ...inv,
        currencySymbol,
        paidAmount: verifiedPaid,
        balance,
        computedStatus,
        hasPendingSlip: pendingTxs.length > 0,
        pendingTransaction: pendingTxs[0] || null,
        latestRejectedTransaction: pendingTxs.length === 0 ? rejectedTxs[0] || null : null,
      };
    });

    return res.status(200).json({ success: true, data: enhanced });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Student / Parent: Submit Bank Slip / Payment Receipt (supports BOTH existing invoice OR direct monthly slip with no pre-created invoice)
 */
export const submitPaymentSlip = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const rawInvoiceId = req.params.id || req.body?.invoiceId || null;
    const invoiceId = rawInvoiceId ? parseInt(rawInvoiceId, 10) : null;
    const {
      amount,
      paymentDate,
      paymentMethodName = 'Bank Transfer',
      referenceNo,
      note,
      billingMonth,
      studentId: requestedStudentId,
    } = req.body || {};

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please attach a bank slip image (JPG, PNG, WebP) or PDF receipt.',
      });
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid paid amount greater than 0.',
      });
    }

    // Resolve accessible student IDs for STUDENT / PARENT roles
    let allowedStudentIds = [];
    if (req.user?.role === 'STUDENT' || req.user?.role === 'PARENT') {
      allowedStudentIds = await resolveAccessibleStudentIds(req);
      if (allowedStudentIds.length === 0) {
        return res.status(403).json({
          success: false,
          message: 'No student profile linked to your account in this institute.',
        });
      }
    }

    // Resolve or create PaymentMethod (Bank Transfer / Online)
    const cleanMethodName = String(paymentMethodName || 'Bank Transfer').trim();
    let method = await prisma.paymentMethod.findFirst({
      where: { instituteId, name: cleanMethodName },
    });
    if (!method) {
      method = await prisma.paymentMethod.create({
        data: { instituteId, name: cleanMethodName, isActive: true },
      });
    }

    // Determine billing month label & end-of-month due date
    const now = new Date();
    const safeBillingMonth =
      billingMonth && /^\d{4}-\d{2}$/.test(String(billingMonth).trim())
        ? String(billingMonth).trim()
        : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [bmYear, bmMon] = safeBillingMonth.split('-').map((n) => parseInt(n, 10));
    const billingDateObj = new Date(bmYear, (bmMon || 1) - 1, 1);
    const billingMonthLabel = billingDateObj.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
    const endOfBillingMonth = new Date(bmYear, bmMon || 1, 0, 23, 59, 59, 999);

    const remarkParts = [];
    if (safeBillingMonth) {
      remarkParts.push(`Month: ${billingMonthLabel}`);
    }
    if (referenceNo && String(referenceNo).trim()) {
      remarkParts.push(`Ref: ${String(referenceNo).trim()}`);
    }
    if (note && String(note).trim()) {
      remarkParts.push(String(note).trim());
    }

    const tempReceiptPath = `temp-receipts/${req.file.filename}`;
    const transactionNumber = `SLP-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    const createdTx = await prisma.$transaction(async (tx) => {
      let targetInvoice = null;

      if (invoiceId) {
        targetInvoice = await tx.invoice.findFirst({
          where: { id: invoiceId, instituteId },
        });
        if (!targetInvoice) {
          throw new Error('Selected invoice not found in this institute.');
        }
        if (
          (req.user?.role === 'STUDENT' || req.user?.role === 'PARENT') &&
          !allowedStudentIds.includes(targetInvoice.studentId)
        ) {
          throw new Error('You are not authorized to submit a payment slip for this invoice.');
        }
      } else {
        // Direct monthly slip submission (no pre-created invoice): resolve target student
        let targetStudentId = null;
        if (req.user?.role === 'STUDENT' || req.user?.role === 'PARENT') {
          const parsedReqId = requestedStudentId ? parseInt(requestedStudentId, 10) : null;
          targetStudentId =
            parsedReqId && allowedStudentIds.includes(parsedReqId)
              ? parsedReqId
              : allowedStudentIds[0];
        } else if (requestedStudentId) {
          targetStudentId = parseInt(requestedStudentId, 10);
        }

        if (!targetStudentId) {
          throw new Error('Student ID is required to submit a payment slip.');
        }

        const student = await tx.student.findFirst({
          where: { id: targetStudentId, instituteId },
          select: { id: true, classId: true, name: true },
        });

        if (!student) {
          throw new Error('Student not found in this institute.');
        }

        // Create an UNPAID monthly invoice (paidAmount stays 0 until Admin approves the slip)
        const autoInvNumber = `SLP-INV-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`;
        targetInvoice = await tx.invoice.create({
          data: {
            instituteId,
            invoiceNumber: autoInvNumber,
            studentId: student.id,
            classId: student.classId,
            title: `Monthly Fee — ${billingMonthLabel}`,
            totalAmount: parsedAmount,
            paidAmount: 0,
            dueDate: endOfBillingMonth,
            status: 'UNPAID',
            createdAt: billingDateObj > now ? now : billingDateObj,
            items: {
              create: [
                {
                  description: `Monthly Tuition Fee (${billingMonthLabel})`,
                  amount: parsedAmount,
                },
              ],
            },
          },
        });
      }

      return tx.transaction.create({
        data: {
          instituteId,
          transactionNumber,
          invoiceId: targetInvoice.id,
          studentId: targetInvoice.studentId,
          paymentMethodId: method.id,
          amount: parsedAmount,
          paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
          receiptFile: tempReceiptPath,
          status: 'PENDING',
          remarks: remarkParts.length > 0 ? remarkParts.join(' | ') : null,
        },
        include: {
          paymentMethod: true,
          invoice: true,
          student: true,
        },
      });
    });

    return res.status(201).json({
      success: true,
      message: 'Payment slip submitted and is pending admin verification.',
      data: createdTx,
    });
  } catch (error) {
    const statusCode = error.message?.includes('authorized') ? 403 : 400;
    return res.status(statusCode).json({ success: false, message: error.message });
  }
};

/**
 * Admin: Pending Payment Slips Approval Queue
 */
export const getPendingTransactions = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const { classId } = req.query;

    const pending = await prisma.transaction.findMany({
      where: {
        instituteId,
        status: 'PENDING',
        ...(classId ? { invoice: { classId: parseInt(classId, 10) } } : {}),
      },
      include: {
        student: {
          select: {
            id: true,
            name: true,
            admissionNumber: true,
            rollNo: true,
            phone: true,
          },
        },
        invoice: {
          include: {
            class: { select: { id: true, name: true, section: true } },
            transactions: {
              where: { status: 'VERIFIED' },
              select: { amount: true },
            },
          },
        },
        paymentMethod: true,
      },
      orderBy: { id: 'desc' },
    });

    const formatted = pending.map((tx) => {
      const verifiedPaid = (tx.invoice?.transactions || []).reduce(
        (sum, t) => sum + (parseFloat(t.amount) || 0),
        0
      );
      const totalAmount = parseFloat(tx.invoice?.totalAmount) || 0;
      const remainingBalance = Math.max(totalAmount - verifiedPaid, 0);
      const refMatch = tx.remarks?.match(/Ref:\s*([^|]+)/i);

      return {
        id: tx.id,
        transactionNumber: tx.transactionNumber,
        amount: tx.amount,
        paymentDate: tx.paymentDate,
        receiptFile: tx.receiptFile,
        isReceiptExpired: tx.receiptFile === EXPIRED_RECEIPT_MARKER,
        status: tx.status,
        remarks: tx.remarks,
        referenceNo: refMatch ? refMatch[1].trim() : null,
        paymentMethod: tx.paymentMethod?.name || 'Bank Transfer',
        student: tx.student,
        invoice: {
          id: tx.invoice?.id,
          invoiceNumber: tx.invoice?.invoiceNumber,
          title: tx.invoice?.title,
          totalAmount,
          paidAmount: verifiedPaid,
          remainingBalance,
          dueDate: tx.invoice?.dueDate,
          className: tx.invoice?.class
            ? `${tx.invoice.class.name}${tx.invoice.class.section ? ` (${tx.invoice.class.section})` : ''}`
            : 'Unassigned',
        },
      };
    });

    return res.status(200).json({ success: true, data: formatted });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Authenticated Protected Receipt File Stream (Admin or owning Student/Parent)
 */
export const getTransactionReceiptFile = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const transactionId = parseInt(req.params.transactionId, 10);

    const tx = await prisma.transaction.findFirst({
      where: { id: transactionId, instituteId },
    });

    if (!tx || !tx.receiptFile) {
      return res.status(404).json({ success: false, message: 'Receipt file not found.' });
    }

    if (tx.receiptFile === EXPIRED_RECEIPT_MARKER) {
      return res.status(410).json({
        success: false,
        expired: true,
        message: 'Slip expired & auto-deleted after 48h.',
      });
    }

    const role = req.user?.role;
    if (role === 'STUDENT' || role === 'PARENT') {
      const allowedIds = await resolveAccessibleStudentIds(req);
      if (!allowedIds.includes(tx.studentId)) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
    } else if (!['ADMIN', 'SUPER_ADMIN', 'INSTITUTE_ADMIN'].includes(role)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const safeName = path.basename(tx.receiptFile);
    const isTemp = tx.receiptFile.startsWith('temp-receipts/');
    const primaryPath = isTemp
      ? path.join(TEMP_RECEIPT_DIR, safeName)
      : path.join(process.cwd(), 'uploads', 'receipts', safeName);
    const fallbackPath = isTemp
      ? path.join(process.cwd(), 'uploads', 'receipts', safeName)
      : path.join(TEMP_RECEIPT_DIR, safeName);

    const filePath = fs.existsSync(primaryPath)
      ? primaryPath
      : fs.existsSync(fallbackPath)
      ? fallbackPath
      : null;

    if (!filePath) {
      if (isTemp) {
        await prisma.transaction
          .update({ where: { id: tx.id }, data: { receiptFile: EXPIRED_RECEIPT_MARKER } })
          .catch(() => {});
        return res.status(410).json({
          success: false,
          expired: true,
          message: 'Slip expired & auto-deleted after 48h.',
        });
      }
      return res.status(404).json({ success: false, message: 'Receipt file is missing on server.' });
    }

    // Check 48h TTL for temporary receipts on read
    if (isTemp) {
      const stat = fs.statSync(filePath);
      if (Date.now() - stat.mtimeMs > TEMP_RECEIPT_TTL_MS) {
        try {
          fs.unlinkSync(filePath);
        } catch {}
        await prisma.transaction
          .update({ where: { id: tx.id }, data: { receiptFile: EXPIRED_RECEIPT_MARKER } })
          .catch(() => {});
        return res.status(410).json({
          success: false,
          expired: true,
          message: 'Slip expired & auto-deleted after 48h.',
        });
      }
    }

    const ext = path.extname(safeName).toLowerCase();
    const mimeMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf',
    };
    res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    return res.sendFile(filePath);
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Admin: Not Uploaded / Unpaid Students Report (with Class & Billing Period/Month filters)
 */
export const getUnpaidStudentsReport = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const { classId, period = 'this_month', month, startDate, endDate, search } = req.query;

    let rangeStart = null;
    let rangeEnd = null;
    let periodLabel = 'All Time';

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const [yStr, mStr] = month.split('-');
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10) - 1;
      rangeStart = new Date(y, m, 1, 0, 0, 0, 0);
      rangeEnd = new Date(y, m + 1, 0, 23, 59, 59, 999);
      periodLabel = new Date(y, m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    } else if (period && period !== 'all_time') {
      const range = getDateRange(period, startDate, endDate);
      rangeStart = range.startDate;
      rangeEnd = range.endDate;
      periodLabel = period.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    }

    const parsedClassId = classId ? parseInt(classId, 10) : null;

    const [institute, instituteSetting, targetClass, activeStudents] = await Promise.all([
      prisma.institute.findUnique({
        where: { id: instituteId },
        select: { id: true, name: true, logo: true, updatedAt: true },
      }),
      prisma.setting.findFirst({
        where: { instituteId },
        select: { currencySymbol: true },
      }).catch(() => null),
      parsedClassId
        ? prisma.class.findFirst({
            where: { id: parsedClassId, instituteId },
            select: { id: true, name: true, section: true },
          })
        : Promise.resolve(null),
      prisma.student.findMany({
        where: {
          instituteId,
          ...(parsedClassId ? { classId: parsedClassId } : {}),
        },
        include: {
          class: { select: { id: true, name: true, section: true } },
          parents: {
            include: {
              parent: { select: { name: true, phone: true } },
            },
          },
          invoices: {
            where: {
              instituteId,
              ...(rangeStart || rangeEnd
                ? {
                    createdAt: {
                      ...(rangeStart ? { gte: rangeStart } : {}),
                      ...(rangeEnd ? { lte: rangeEnd } : {}),
                    },
                  }
                : {}),
            },
            include: {
              transactions: {
                select: { id: true, amount: true, status: true },
              },
            },
            orderBy: { dueDate: 'asc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    const now = new Date();
    const q = (search || '').trim().toLowerCase();
    const rows = [];

    for (const st of activeStudents) {
      const parentPhone =
        st.parents?.map((p) => p.parent?.phone).find(Boolean) || st.guardianPhone || null;
      const clsName = st.class
        ? `${st.class.name}${st.class.section ? ` (${st.class.section})` : ''}`
        : 'Unassigned';
      const rollNo = st.rollNo || st.admissionNumber || 'N/A';

      if (q) {
        const hay = `${st.name || ''} ${rollNo} ${clsName} ${st.phone || ''} ${parentPhone || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      if (!st.invoices || st.invoices.length === 0) {
        // Enrolled student with no invoice / no slip uploaded for this period
        rows.push({
          rowKey: `no-inv-${st.id}`,
          studentId: st.id,
          studentName: st.name || 'Student',
          rollNo,
          className: clsName,
          phone: st.phone || null,
          parentPhone,
          invoiceId: null,
          invoiceNumber: '—',
          invoiceTitle: 'No Invoice / Slip Uploaded',
          amountDue: 0,
          dueDate: null,
          statusLabel: 'Not Uploaded',
        });
        continue;
      }

      for (const inv of st.invoices) {
        const verifiedPaid = (inv.transactions || [])
          .filter((t) => t.status === 'VERIFIED')
          .reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
        const hasPendingSlip = (inv.transactions || []).some((t) => t.status === 'PENDING');
        const total = parseFloat(inv.totalAmount) || 0;
        const balance = Math.max(total - verifiedPaid, 0);

        // Exclude fully paid invoices or invoices that already have a pending slip awaiting approval
        if (balance <= 0 || hasPendingSlip) continue;

        const isPastDue = new Date(inv.dueDate) < now;
        const statusLabel = isPastDue
          ? 'Overdue'
          : verifiedPaid > 0
          ? 'Partial'
          : 'Not Uploaded';

        rows.push({
          rowKey: `inv-${inv.id}`,
          studentId: st.id,
          studentName: st.name || 'Student',
          rollNo,
          className: clsName,
          phone: st.phone || null,
          parentPhone,
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          invoiceTitle: inv.title,
          amountDue: balance,
          dueDate: inv.dueDate,
          statusLabel,
        });
      }
    }

    const totalOutstandingAmount = rows.reduce((sum, r) => sum + (parseFloat(r.amountDue) || 0), 0);
    const uniqueStudentCount = new Set(rows.map((r) => r.studentId)).size;

    return res.status(200).json({
      success: true,
      data: {
        institute: institute || null,
        currencySymbol: instituteSetting?.currencySymbol || 'LKR',
        className: targetClass
          ? `${targetClass.name}${targetClass.section ? ` (${targetClass.section})` : ''}`
          : 'All Classes',
        periodLabel,
        totalPendingStudents: uniqueStudentCount,
        totalRecords: rows.length,
        totalOutstandingAmount,
        rows,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/invoices/export-unpaid-pdf (and /api/fees/export-unpaid-pdf)
 * Single-query (1,000+ rows safe) auto-paginated PDF report for unpaid / missing-slip students.
 * Strictly scoped to req.user.instituteId / req.instituteId.
 */
export const exportUnpaidStudentsPdf = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    if (!instituteId) {
      return res.status(403).json({ success: false, message: 'Institute context required.' });
    }

    const {
      period = 'this_month',
      startDate,
      endDate,
      classId,
      filter = 'all_unpaid',
      defaultFee,
    } = req.query;

    const parsedDefaultFee =
      defaultFee !== undefined && defaultFee !== '' && Number.isFinite(Number(defaultFee)) && Number(defaultFee) > 0
        ? Math.round(Number(defaultFee) * 100) / 100
        : null;

    let rangeStart = null;
    let rangeEnd = null;
    let periodLabel = 'All Time';

    if (/^\d{4}-\d{2}$/.test(String(period))) {
      const [yStr, mStr] = String(period).split('-');
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10) - 1;
      rangeStart = new Date(y, m, 1, 0, 0, 0, 0);
      rangeEnd = new Date(y, m + 1, 0, 23, 59, 59, 999);
      periodLabel = new Date(y, m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    } else if (period && period !== 'all' && period !== 'all_time') {
      const range = getDateRange(String(period), startDate, endDate);
      rangeStart = range.startDate;
      rangeEnd = range.endDate;
      periodLabel = String(period)
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
    }

    const parsedClassId =
      classId && classId !== 'all' && !isNaN(parseInt(classId, 10))
        ? parseInt(classId, 10)
        : null;

    const filterKey = ['all_unpaid', 'missing_slip', 'overdue', 'pending_approval'].includes(filter)
      ? filter
      : 'all_unpaid';

    const FILTER_LABELS = {
      all_unpaid: 'All Unpaid',
      missing_slip: 'Slip Missing Only',
      overdue: 'Overdue Only',
      pending_approval: 'Pending Approval',
    };

    // Single optimized Prisma query (no N+1 loops) scoped strictly to instituteId
    const [institute, targetClass, activeStudents] = await Promise.all([
      prisma.institute.findUnique({
        where: { id: instituteId },
        select: { id: true, name: true, logo: true },
      }),
      parsedClassId
        ? prisma.class.findFirst({
            where: { id: parsedClassId, instituteId },
            select: { id: true, name: true, section: true },
          })
        : Promise.resolve(null),
      prisma.student.findMany({
        where: {
          instituteId,
          approvalStatus: 'ACTIVE',
          ...(parsedClassId ? { classId: parsedClassId } : {}),
        },
        select: {
          id: true,
          studentId: true,
          rollNo: true,
          admissionNumber: true,
          name: true,
          firstName: true,
          lastName: true,
          phone: true,
          parentPhone: true,
          class: { select: { id: true, name: true, section: true } },
          parents: {
            select: { parent: { select: { phone: true } } },
          },
          invoices: {
            where: {
              instituteId,
              ...(rangeStart || rangeEnd
                ? {
                    createdAt: {
                      ...(rangeStart ? { gte: rangeStart } : {}),
                      ...(rangeEnd ? { lte: rangeEnd } : {}),
                    },
                  }
                : {}),
            },
            select: {
              id: true,
              totalAmount: true,
              dueDate: true,
              status: true,
              transactions: {
                select: { id: true, amount: true, status: true },
              },
            },
            orderBy: { dueDate: 'asc' },
          },
        },
        orderBy: [{ name: 'asc' }],
      }),
    ]);

    const now = new Date();
    const rows = [];

    // Fallback fee map per class inferred from existing invoices if defaultFee query param is omitted
    const classFallbackFeeMap = new Map();
    if (!parsedDefaultFee) {
      for (const st of activeStudents) {
        if (st.classId && st.invoices?.length > 0 && !classFallbackFeeMap.has(st.classId)) {
          const sampleAmt = parseFloat(st.invoices[0].totalAmount) || 0;
          if (sampleAmt > 0) classFallbackFeeMap.set(st.classId, sampleAmt);
        }
      }
    }

    for (const st of activeStudents) {
      const studentCode = st.studentId || st.admissionNumber || st.rollNo || `STU-${st.id}`;
      const fullName =
        st.name || [st.firstName, st.lastName].filter(Boolean).join(' ') || 'Student';
      const className = st.class
        ? `${st.class.name}${st.class.section ? ` (${st.class.section})` : ''}`
        : 'Unassigned';
      const phone =
        st.phone ||
        st.parentPhone ||
        st.parents?.map((p) => p.parent?.phone).find(Boolean) ||
        '—';

      if (!st.invoices || st.invoices.length === 0) {
        const fallbackDue =
          parsedDefaultFee !== null
            ? parsedDefaultFee
            : classFallbackFeeMap.get(st.classId) || 0;
        rows.push({
          studentId: st.id,
          studentCode,
          fullName,
          className,
          phone,
          invoiceAmount: fallbackDue,
          paidAmount: 0,
          balanceAmount: fallbackDue,
          slipStatus: 'Missing Slip',
        });
        continue;
      }

      for (const inv of st.invoices) {
        const txs = inv.transactions || [];
        const verifiedPaid = txs
          .filter((t) => t.status === 'VERIFIED')
          .reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
        const hasPendingSlip = txs.some((t) => t.status === 'PENDING');
        const rawTotal = parseFloat(inv.totalAmount) || 0;
        const total = rawTotal > 0 ? rawTotal : parsedDefaultFee || 0;
        const balance = Math.max(total - verifiedPaid, 0);

        if (balance <= 0) continue;

        const isPastDue = inv.dueDate && new Date(inv.dueDate) < now;
        let slipStatus = 'Missing Slip';
        if (hasPendingSlip) {
          slipStatus = 'Pending Approval';
        } else if (isPastDue) {
          slipStatus = 'Overdue';
        } else if (verifiedPaid > 0) {
          slipStatus = 'Partially Paid';
        }

        rows.push({
          studentId: st.id,
          studentCode,
          fullName,
          className,
          phone,
          invoiceAmount: total,
          paidAmount: verifiedPaid,
          balanceAmount: balance,
          slipStatus,
        });
      }
    }

    const filteredRows = rows.filter((r) => {
      if (filterKey === 'missing_slip') return r.slipStatus === 'Missing Slip';
      if (filterKey === 'overdue') return r.slipStatus === 'Overdue';
      if (filterKey === 'pending_approval') return r.slipStatus === 'Pending Approval';
      return true;
    });

    if (filteredRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No unpaid or missing-slip student records matched the selected filters.',
      });
    }

    const logoBuffer = await loadInstituteLogoBuffer(institute?.logo);
    const safePeriodSlug = String(period || 'report').replace(/[^a-zA-Z0-9_-]/g, '_');
    return streamUnpaidStudentsPdf(res, {
      instituteName: institute?.name || 'Institute',
      logoBuffer,
      periodLabel,
      classLabel: targetClass
        ? `${targetClass.name}${targetClass.section ? ` (${targetClass.section})` : ''}`
        : 'All Classes',
      filterLabel: FILTER_LABELS[filterKey],
      filename: `Unpaid_Students_${safePeriodSlug}.pdf`,
      rows: filteredRows,
    });
  } catch (error) {
    console.error('Error exporting unpaid students PDF:', error?.message, error?.stack);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: error?.message || 'Failed to export unpaid students PDF.',
      });
    }
  }
};
