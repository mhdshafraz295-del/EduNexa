import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import {
  formatInstituteSms,
  normalizeSriLankaPhone,
  renderSmsVariables,
  sendAndLogInstituteSms,
} from '../services/notify.service.js';

const PORTAL_BASE_URL = (process.env.FRONTEND_URL || 'https://edunexa.lk').replace(/\/+$/, '');
const BATCH_SIZE = 10;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getInstituteName(instituteId) {
  if (!instituteId) return 'EduNexa';
  const inst = await prisma.institute.findUnique({
    where: { id: instituteId },
    select: { name: true },
  });
  return inst?.name || 'EduNexa';
}

async function sendInBatches(items, handler) {
  const summary = { total: items.length, sent: 0, failed: 0, skipped: 0 };
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const chunk = items.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(chunk.map((item) => handler(item)));
    for (const r of results) {
      if (r.status === 'SENT') summary.sent += 1;
      else if (r.status === 'SKIPPED') summary.skipped += 1;
      else summary.failed += 1;
    }
    if (i + BATCH_SIZE < items.length) {
      await sleep(1000);
    }
  }
  return summary;
}

async function resolveRecipients({ instituteId, audience, courseId, batchId, manualNumbers }) {
  const mode = String(audience || 'ALL_ACTIVE').toUpperCase();

  if (mode === 'MANUAL') {
    const rawItems = Array.isArray(manualNumbers)
      ? manualNumbers.flatMap((item) => String(item || '').split(/[\n\r,;\t]+/))
      : String(manualNumbers || '').split(/[\n\r,;\t]+/);

    // Also split space-separated phone lists while preserving formatted single numbers like "+94 77 123 4567"
    const expandedTokens = [];
    for (const chunk of rawItems) {
      const trimmed = chunk.trim();
      if (!trimmed) continue;
      if (normalizeSriLankaPhone(trimmed)) {
        expandedTokens.push(trimmed);
      } else {
        for (const sub of trimmed.split(/\s+/)) {
          if (sub.trim()) expandedTokens.push(sub.trim());
        }
      }
    }

    const seen = new Set();
    const validPhones = [];
    for (const token of expandedTokens) {
      const normalized = normalizeSriLankaPhone(token);
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        validPhones.push(normalized);
      }
    }

    return validPhones.map((phone) => ({
      phone,
      name: 'Student',
      email: '',
      course: '',
      fee: '',
    }));
  }

  if (mode === 'COURSE' && courseId) {
    const cid = parseInt(courseId, 10);
    if (isNaN(cid)) return [];
    const enrollments = await prisma.courseEnrollment.findMany({
      where: {
        courseId: cid,
        course: { instituteId },
        student: { instituteId, approvalStatus: 'ACTIVE', user: { isActive: true } },
      },
      include: {
        course: { select: { title: true } },
        student: {
          select: {
            id: true,
            name: true,
            phone: true,
            user: { select: { email: true } },
          },
        },
      },
    });
    return enrollments
      .filter((e) => e.student?.phone)
      .map((e) => ({
        studentId: e.student.id,
        phone: e.student.phone,
        name: e.student.name || 'Student',
        email: e.student.user?.email || '',
        course: e.course?.title || '',
        fee: '',
      }));
  }

  if (mode === 'UNPAID_FEES') {
    const unpaidInvoices = await prisma.invoice.findMany({
      where: {
        instituteId,
        status: { in: ['UNPAID', 'PARTIALLY_PAID', 'OVERDUE'] },
        ...(batchId ? { classId: parseInt(batchId, 10) } : {}),
        student: { instituteId, approvalStatus: 'ACTIVE', user: { isActive: true } },
      },
      include: {
        class: { select: { name: true } },
        student: {
          select: {
            id: true,
            name: true,
            phone: true,
            user: { select: { email: true } },
          },
        },
      },
    });

    // Aggregate total due per student
    const byStudent = new Map();
    for (const inv of unpaidInvoices) {
      if (!inv.student?.phone) continue;
      const due = Math.max(0, Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0));
      if (due <= 0) continue;
      const prev = byStudent.get(inv.student.id);
      if (prev) {
        prev.due += due;
      } else {
        byStudent.set(inv.student.id, {
          studentId: inv.student.id,
          phone: inv.student.phone,
          name: inv.student.name || 'Student',
          email: inv.student.user?.email || '',
          course: inv.class?.name || inv.title || '',
          due,
        });
      }
    }
    return Array.from(byStudent.values()).map((r) => ({
      ...r,
      fee: `LKR ${Math.round(r.due).toLocaleString()}`,
    }));
  }

  if (mode === 'NEW_STUDENTS') {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const welcomedLogs = await prisma.smsLog.findMany({
      where: {
        instituteId,
        triggerType: 'NEW_STUDENT_WELCOME',
        status: 'SENT',
      },
      select: { recipientPhone: true },
    });
    const welcomedPhones = new Set(welcomedLogs.map((l) => l.recipientPhone));

    const students = await prisma.student.findMany({
      where: {
        instituteId,
        approvalStatus: 'ACTIVE',
        user: { isActive: true },
        createdAt: { gte: sevenDaysAgo },
        ...(batchId ? { classId: parseInt(batchId, 10) } : {}),
      },
      select: {
        id: true,
        name: true,
        phone: true,
        class: { select: { name: true } },
        user: { select: { id: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return students
      .filter((s) => s.phone && !welcomedPhones.has(s.phone))
      .map((s) => ({
        studentId: s.id,
        userId: s.user?.id,
        phone: s.phone,
        name: s.name || 'Student',
        email: s.user?.email || '',
        course: s.class?.name || '',
        fee: '',
      }));
  }

  // ALL_ACTIVE or BATCH
  const where = {
    instituteId,
    approvalStatus: 'ACTIVE',
    user: { isActive: true },
  };
  if (mode === 'BATCH' && batchId) {
    const bid = parseInt(batchId, 10);
    if (!isNaN(bid)) where.classId = bid;
  }

  const students = await prisma.student.findMany({
    where,
    select: {
      id: true,
      name: true,
      phone: true,
      class: { select: { name: true } },
      user: { select: { id: true, email: true } },
    },
    take: 1000,
  });

  return students
    .filter((s) => s.phone)
    .map((s) => ({
      studentId: s.id,
      userId: s.user?.id,
      phone: s.phone,
      name: s.name || 'Student',
      email: s.user?.email || '',
      course: s.class?.name || '',
      fee: '',
    }));
}

// GET /api/sms/meta
export const getSmsMeta = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const [instituteName, classes, courses, activeStudents, newStudents, unpaidStudents] = await Promise.all([
      getInstituteName(instituteId),
      prisma.class.findMany({
        where: { instituteId, isActive: true },
        select: { id: true, name: true, section: true },
        orderBy: { name: 'asc' },
      }),
      prisma.course.findMany({
        where: { instituteId },
        select: { id: true, title: true },
        orderBy: { title: 'asc' },
      }),
      prisma.student.count({
        where: {
          instituteId,
          approvalStatus: 'ACTIVE',
          phone: { not: null },
          user: { isActive: true },
        },
      }),
      resolveRecipients({ instituteId, audience: 'NEW_STUDENTS' }),
      resolveRecipients({ instituteId, audience: 'UNPAID_FEES' }),
    ]);

    const notifyConfigured = Boolean(
      String(process.env.NOTIFY_USER_ID || '').trim() &&
        String(process.env.NOTIFY_API_KEY || '').trim() &&
        String(process.env.NOTIFY_SENDER_ID || '').trim()
    );

    return res.json({
      success: true,
      data: {
        instituteName,
        notifyConfigured,
        portalUrl: `${PORTAL_BASE_URL}/login`,
        classes,
        courses,
        activeStudentsWithPhone: activeStudents,
        counts: {
          activeStudents,
          unwelcomedStudents: newStudents.length,
          unpaidStudents: unpaidStudents.length,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/sms/audience-count
export const getSmsAudienceCount = async (req, res) => {
  try {
    const recipients = await resolveRecipients({
      instituteId: req.instituteId,
      audience: req.query.audience || req.query.audienceType,
      courseId: req.query.courseId || req.query.subjectId,
      batchId: req.query.batchId || req.query.classId,
    });
    return res.json({ success: true, data: { count: recipients.length } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/sms/bulk
export const sendBulkSms = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const body = req.body || {};
    const vars = body.variables || {};
    const audience = body.audience || body.audienceType || 'ALL_ACTIVE';
    const courseId = body.courseId || body.subjectId;
    const batchId = body.batchId || body.classId;
    const manualNumbers = body.manualNumbers || body.manualPhones;
    const message = body.message;
    const triggerType = body.triggerType || 'BULK';
    const link = body.link || vars.link || `${PORTAL_BASE_URL}/login`;
    const date = body.date || vars.date || new Date().toLocaleDateString();
    const nextDate = body.nextDate || vars.nextDate || '';
    const fee = body.fee || vars.fee || '';

    if (!String(message || '').trim()) {
      return res.status(400).json({ success: false, message: 'Message body is required.' });
    }

    const [instituteName, recipients] = await Promise.all([
      getInstituteName(instituteId),
      resolveRecipients({ instituteId, audience, courseId, batchId, manualNumbers }),
    ]);

    if (recipients.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid student phone numbers found for the selected audience.',
      });
    }

    const summary = await sendInBatches(recipients, (r) => {
      const rendered = renderSmsVariables(message, {
        name: r.name,
        email: r.email,
        password: '',
        course: r.course,
        link,
        date,
        nextDate,
        fee: r.fee || fee,
      });
      return sendAndLogInstituteSms({
        instituteId,
        instituteName,
        phone: r.phone,
        recipientName: r.name,
        triggerType,
        body: rendered,
      });
    });

    return res.json({ success: true, data: summary });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/sms/send (Quick Manual SMS)
export const sendQuickManualSms = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const { phone, recipientName, message, triggerType = 'MANUAL' } = req.body || {};
    if (!phone || !String(message || '').trim()) {
      return res.status(400).json({ success: false, message: 'Phone number and message are required.' });
    }

    const instituteName = await getInstituteName(instituteId);
    const out = await sendAndLogInstituteSms({
      instituteId,
      instituteName,
      phone,
      recipientName: recipientName || null,
      triggerType,
      body: String(message).trim(),
    });

    return res.json({
      success: true,
      data: { status: out.status, reason: out.result?.reason || null },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/sms/welcome-students (1-Click New Student Welcome Credentials)
export const sendWelcomeStudentsSms = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const { batchId, studentIds, resetPassword = false, customMessage } = req.body || {};
    const instituteName = await getInstituteName(instituteId);
    const portalLink = `${PORTAL_BASE_URL}/login`;

    let targets = [];
    if (Array.isArray(studentIds) && studentIds.length > 0) {
      const ids = studentIds.map((x) => parseInt(x, 10)).filter((x) => !isNaN(x));
      const rows = await prisma.student.findMany({
        where: { instituteId, id: { in: ids }, approvalStatus: 'ACTIVE' },
        select: {
          id: true,
          name: true,
          phone: true,
          class: { select: { name: true } },
          user: { select: { id: true, email: true } },
        },
      });
      targets = rows
        .filter((s) => s.phone)
        .map((s) => ({
          studentId: s.id,
          userId: s.user?.id,
          phone: s.phone,
          name: s.name || 'Student',
          email: s.user?.email || '',
          course: s.class?.name || '',
        }));
    } else {
      targets = await resolveRecipients({
        instituteId,
        audience: 'NEW_STUDENTS',
        batchId,
      });
    }

    if (targets.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No unwelcomed new students with phone numbers found.',
      });
    }

    const template =
      String(customMessage || '').trim() ||
      'Welcome {name}! Your student portal is ready.\nEmail: {email}\nPassword: {password}\nLogin: {link}';

    const summary = await sendInBatches(targets, async (t) => {
      let pwdText = 'Your registered password';
      if (resetPassword && t.userId) {
        const tempPwd = `Edu${Math.floor(1000 + Math.random() * 9000)}!`;
        const hash = await bcrypt.hash(tempPwd, 10);
        await prisma.user.update({
          where: { id: t.userId },
          data: { passwordHash: hash },
        });
        pwdText = tempPwd;
      }

      const rendered = renderSmsVariables(template, {
        name: t.name,
        email: t.email,
        password: pwdText,
        course: t.course,
        link: portalLink,
      });

      return sendAndLogInstituteSms({
        instituteId,
        instituteName,
        phone: t.phone,
        recipientName: t.name,
        triggerType: 'NEW_STUDENT_WELCOME',
        body: rendered,
      });
    });

    return res.json({ success: true, data: summary });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/sms/fee-reminders (1-Click Month-End Unpaid Fee Reminder)
export const sendFeeRemindersSms = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const { batchId, customMessage, paymentLink } = req.body || {};
    const [instituteName, recipients] = await Promise.all([
      getInstituteName(instituteId),
      resolveRecipients({ instituteId, audience: 'UNPAID_FEES', batchId }),
    ]);

    if (recipients.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No students with unpaid invoices found.',
      });
    }

    const template =
      String(customMessage || '').trim() ||
      'Hi {name}, your pending fee balance is {fee}. Please settle via portal: {link}';
    const link = String(paymentLink || '').trim() || `${PORTAL_BASE_URL}/student`;

    const summary = await sendInBatches(recipients, (r) => {
      const rendered = renderSmsVariables(template, {
        name: r.name,
        course: r.course,
        fee: r.fee,
        link,
        date: new Date().toLocaleDateString(),
      });
      return sendAndLogInstituteSms({
        instituteId,
        instituteName,
        phone: r.phone,
        recipientName: r.name,
        triggerType: 'FEE_REMINDER',
        body: rendered,
      });
    });

    return res.json({ success: true, data: summary });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/sms/class-cancelled (1-Click No Class Today Broadcast)
export const sendClassCancelledSms = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const { batchId: rawBatchId, classId, courseId, date, nextDate, customMessage } = req.body || {};
    const batchId = rawBatchId || classId;
    const audience = courseId ? 'COURSE' : batchId ? 'BATCH' : 'ALL_ACTIVE';

    const [instituteName, recipients] = await Promise.all([
      getInstituteName(instituteId),
      resolveRecipients({ instituteId, audience, courseId, batchId }),
    ]);

    if (recipients.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No active students with phone numbers found for this class/course.',
      });
    }

    const dateStr = String(date || '').trim() || new Date().toLocaleDateString();
    const nextDateStr = String(nextDate || '').trim() || 'TBA';
    const template =
      String(customMessage || '').trim() ||
      'Notice: {course} class on {date} is cancelled. Next class: {nextDate}.';

    const summary = await sendInBatches(recipients, (r) => {
      const rendered = renderSmsVariables(template, {
        name: r.name,
        course: r.course || 'Today',
        date: dateStr,
        nextDate: nextDateStr,
        link: `${PORTAL_BASE_URL}/login`,
      });
      return sendAndLogInstituteSms({
        instituteId,
        instituteName,
        phone: r.phone,
        recipientName: r.name,
        triggerType: 'CLASS_CANCELLED',
        body: rendered,
      });
    });

    return res.json({ success: true, data: summary });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Templates CRUD
export const listSmsTemplates = async (req, res) => {
  try {
    const templates = await prisma.smsTemplate.findMany({
      where: { instituteId: req.instituteId },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ success: true, data: templates });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createSmsTemplate = async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim().slice(0, 100);
    const body = String(req.body?.body || '').trim().slice(0, 500);
    if (!title || !body) {
      return res.status(400).json({ success: false, message: 'Template title and body are required.' });
    }
    const created = await prisma.smsTemplate.create({
      data: { instituteId: req.instituteId, title, body },
    });
    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteSmsTemplate = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ success: false, message: 'Invalid template ID.' });
    const existing = await prisma.smsTemplate.findFirst({
      where: { id, instituteId: req.instituteId },
    });
    if (!existing) return res.status(404).json({ success: false, message: 'Template not found.' });
    await prisma.smsTemplate.delete({ where: { id } });
    return res.json({ success: true, message: 'Template deleted.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/sms/logs
export const listSmsLogs = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(10, parseInt(req.query.limit, 10) || 25));
    const status = String(req.query.status || '').toUpperCase();
    const triggerType = String(req.query.triggerType || '').toUpperCase();

    const where = { instituteId: req.instituteId };
    if (['SENT', 'FAILED', 'SKIPPED'].includes(status)) where.status = status;
    if (triggerType && triggerType !== 'ALL') where.triggerType = triggerType;

    const [total, logs, failedCount] = await Promise.all([
      prisma.smsLog.count({ where }),
      prisma.smsLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.smsLog.count({ where: { instituteId: req.instituteId, status: 'FAILED' } }),
    ]);

    return res.json({
      success: true,
      data: { logs, total, page, limit, failedCount },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/sms/retry
export const retryFailedSms = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const rawIds = Array.isArray(req.body?.logIds)
      ? req.body.logIds.map((x) => parseInt(x, 10)).filter((x) => !isNaN(x))
      : [];

    const failedLogs = await prisma.smsLog.findMany({
      where: {
        instituteId,
        status: 'FAILED',
        ...(rawIds.length > 0 ? { id: { in: rawIds } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    if (failedLogs.length === 0) {
      return res.status(400).json({ success: false, message: 'No failed SMS logs to retry.' });
    }

    const instituteName = await getInstituteName(instituteId);
    const summary = await sendInBatches(failedLogs, (log) =>
      sendAndLogInstituteSms({
        instituteId,
        instituteName,
        phone: log.recipientPhone,
        recipientName: log.recipientName,
        triggerType: log.triggerType,
        body: log.message,
        alreadyFormatted: true,
      })
    );

    return res.json({ success: true, data: summary });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
