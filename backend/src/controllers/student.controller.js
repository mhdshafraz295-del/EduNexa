import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import { TEMP_RECEIPT_DIR } from '../middleware/upload.middleware.js';
import { EXPIRED_RECEIPT_MARKER, TEMP_RECEIPT_TTL_MS } from '../services/tempReceiptCleanup.service.js';
import {
  assertPlanLimitInTx,
  checkPlanLimit,
  isPlanLimitError,
  sendPlanLimitError,
} from '../services/entitlement.service.js';
import { triggerInstituteSmsAsync } from '../services/notify.service.js';

function parseCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export const getStudents = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const { classId, search, studentId, approvalStatus, status } = req.query;
    const requestedStatus = approvalStatus || status;
    const where = {
      instituteId,
      approvalStatus:
        requestedStatus && ['ACTIVE', 'PENDING_APPROVAL', 'REJECTED', 'ARCHIVED'].includes(requestedStatus)
          ? requestedStatus
          : 'ACTIVE',
    };

    if (classId) where.classId = parseInt(classId, 10);

    const andConditions = [];
    if (studentId && String(studentId).trim()) {
      const sid = String(studentId).trim();
      andConditions.push({
        OR: [
          { studentId: { contains: sid } },
          { admissionNumber: { contains: sid } },
          { rollNo: { contains: sid } },
        ],
      });
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      andConditions.push({
        OR: [
          { name: { contains: q } },
          { studentId: { contains: q } },
          { admissionNumber: { contains: q } },
          { rollNo: { contains: q } },
          { firstName: { contains: q } },
          { lastName: { contains: q } },
          { phone: { contains: q } },
        ],
      });
    }
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const students = await prisma.student.findMany({
      where,
      include: {
        user: { select: { id: true, email: true, username: true, isActive: true } },
        class: true,
        parents: { include: { parent: true } },
        studentSubjects: { include: { subject: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({ success: true, data: students });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getPendingStudents = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const { studentId, search } = req.query;

    const where = {
      instituteId,
      approvalStatus: 'PENDING_APPROVAL',
    };

    const andConditions = [];
    if (studentId && String(studentId).trim()) {
      const sid = String(studentId).trim();
      andConditions.push({
        OR: [
          { studentId: { contains: sid } },
          { admissionNumber: { contains: sid } },
          { rollNo: { contains: sid } },
        ],
      });
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      andConditions.push({
        OR: [
          { name: { contains: q } },
          { studentId: { contains: q } },
          { admissionNumber: { contains: q } },
          { phone: { contains: q } },
          { parentPhone: { contains: q } },
        ],
      });
    }
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const pending = await prisma.student.findMany({
      where,
      include: {
        user: { select: { id: true, email: true, username: true, isActive: true } },
        class: { select: { id: true, name: true, section: true } },
        registrationLink: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({ success: true, data: pending });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getStudentById = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    // Strict tenant check
    const student = await prisma.student.findFirst({
      where: {
        id,
        instituteId: req.instituteId,
      },
      include: {
        user: { select: { id: true, email: true, username: true, isActive: true } },
        class: true,
        parents: { include: { parent: true } },
        studentSubjects: { include: { subject: true } },
        attendances: { take: 10, orderBy: { date: 'desc' } },
        invoices: { take: 5, orderBy: { createdAt: 'desc' } },
      },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in your institute.',
      });
    }

    return res.status(200).json({ success: true, data: student });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createStudent = async (req, res) => {
  try {
    const {
      name,
      firstName,
      lastName,
      admissionNumber,
      rollNo,
      email,
      password,
      classId,
      phone,
      gender,
      address,
      subjectIds,
      sendLoginSms,
    } = req.body;

    const studentName = name || `${firstName || ''} ${lastName || ''}`.trim();
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!studentName || !normalizedEmail) {
      return res.status(400).json({ success: false, message: 'Student name and email are required.' });
    }

    // Check if email exists
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'Email is already registered in the platform.' });
    }

    const admNum = admissionNumber || rollNo || `ADM-${Date.now().toString().slice(-6)}`;

    // Check if admission number is already used in this institute
    const existingAdm = await prisma.student.findFirst({
      where: { instituteId: req.instituteId, admissionNumber: admNum },
    });
    if (existingAdm) {
      return res.status(409).json({ success: false, message: `Admission number '${admNum}' already exists in your institute.` });
    }

    const parsedClassId = classId ? parseInt(classId, 10) : null;

    // Validate class belongs to institute
    if (parsedClassId) {
      const cls = await prisma.class.findFirst({
        where: { id: parsedClassId, instituteId: req.instituteId },
      });
      if (!cls) {
        return res.status(404).json({ success: false, message: 'Selected class not found in your institute.' });
      }
    }

    // Server-side subject validation (Part 10)
    let numericSubjectIds = [];
    const isSubjectSelectionProvided = Array.isArray(subjectIds);
    if (isSubjectSelectionProvided) {
      numericSubjectIds = subjectIds.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id));

      if (numericSubjectIds.length > 0) {
        if (!parsedClassId) {
          return res.status(400).json({
            success: false,
            message: 'A class must be selected before assigning subjects to a student.',
          });
        }

        // Verify every subject belongs to institute AND is mapped to selected class in ClassSubject
        const validClassSubjects = await prisma.classSubject.findMany({
          where: {
            classId: parsedClassId,
            subjectId: { in: numericSubjectIds },
            instituteId: req.instituteId,
          },
        });

        if (validClassSubjects.length !== numericSubjectIds.length) {
          return res.status(400).json({
            success: false,
            message: 'One or more selected subjects are not assigned to the selected class.',
          });
        }
      }
    }

    const currentYear = parsedClassId
      ? await prisma.academicYear.findFirst({
          where: { instituteId: req.instituteId, isCurrent: true },
          select: { id: true },
        })
      : null;

    const rawPassword = password || 'Student123!';
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    const student = await prisma.$transaction(async (tx) => {
      if (req.user?.role !== 'SUPER_ADMIN') {
        await assertPlanLimitInTx(tx, req.instituteId, 'students', 1);
      }

      const user = await tx.user.create({
        data: {
          username: normalizedEmail.split('@')[0] + Math.floor(Math.random() * 1000),
          email: normalizedEmail,
          passwordHash,
          role: 'STUDENT',
          instituteId: req.instituteId,
          isActive: true,
        },
      });

      const created = await tx.student.create({
        data: {
          userId: user.id,
          instituteId: req.instituteId,
          name: studentName,
          firstName: firstName || studentName.split(' ')[0],
          lastName: lastName || studentName.split(' ').slice(1).join(' ') || '',
          studentId: admNum,
          admissionNumber: admNum,
          rollNo: rollNo || admNum,
          classId: parsedClassId,
          phone: phone || null,
          gender: gender || null,
          address: address || null,
          approvalStatus: 'ACTIVE',
          subjectsConfigured: isSubjectSelectionProvided,
        },
      });

      if (parsedClassId) {
        await tx.studentEnrollment.create({
          data: {
            instituteId: req.instituteId,
            studentId: created.id,
            classId: parsedClassId,
            academicYearId: currentYear?.id || null,
            rollNo: rollNo || admNum || null,
            status: 'ACTIVE',
          },
        });
      }

      if (isSubjectSelectionProvided && numericSubjectIds.length > 0) {
        await tx.studentSubject.createMany({
          data: numericSubjectIds.map((sid) => ({
            instituteId: req.instituteId,
            studentId: created.id,
            subjectId: sid,
          })),
        });
      }

      return created;
    });

    const createdStudent = await prisma.student.findUnique({
      where: { id: student.id },
      include: {
        class: true,
        user: { select: { id: true, email: true, username: true } },
        studentSubjects: { include: { subject: true } },
      },
    });

    if (sendLoginSms && createdStudent?.phone) {
      Promise.resolve()
        .then(async () => {
          const inst = await prisma.institute.findUnique({
            where: { id: req.instituteId },
            select: { name: true },
          });
          const instName = inst?.name || 'EduNexa';
          const portalUrl = process.env.FRONTEND_URL || 'https://edunexa.lk/login';
          triggerInstituteSmsAsync({
            instituteId: req.instituteId,
            instituteName: instName,
            phone: createdStudent.phone,
            recipientName: createdStudent.name,
            triggerType: 'NEW_STUDENT_WELCOME',
            body: `Welcome ${createdStudent.name}! Your student portal is ready.\nEmail: ${normalizedEmail}\nPassword: ${rawPassword}\nLogin: ${portalUrl}`,
          });
        })
        .catch(() => {});
    }

    return res.status(201).json({
      success: true,
      message: 'Student registered successfully.',
      data: createdStudent,
    });
  } catch (error) {
    if (isPlanLimitError(error)) {
      return sendPlanLimitError(res, error);
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateStudent = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);

    // Strict tenant check
    const existing = await prisma.student.findFirst({
      where: { id, instituteId: req.instituteId },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in your institute.',
      });
    }

    const {
      name,
      firstName,
      lastName,
      classId,
      phone,
      gender,
      address,
      subjectIds,
      sendLoginSms,
    } = req.body;

    const parsedClassId = classId !== undefined ? (classId ? parseInt(classId, 10) : null) : existing.classId;

    if (classId !== undefined && parsedClassId !== null) {
      const cls = await prisma.class.findFirst({
        where: { id: parsedClassId, instituteId: req.instituteId },
      });
      if (!cls) {
        return res.status(404).json({ success: false, message: 'Selected class not found in your institute.' });
      }
    }

    const isSubjectSelectionProvided = Array.isArray(subjectIds);
    let numericSubjectIds = [];

    if (isSubjectSelectionProvided) {
      numericSubjectIds = subjectIds.map((sid) => parseInt(sid, 10)).filter((sid) => !isNaN(sid));

      if (numericSubjectIds.length > 0) {
        if (!parsedClassId) {
          return res.status(400).json({
            success: false,
            message: 'A class must be assigned before selecting student subjects.',
          });
        }

        // Server-side subject validation (Part 10): Ensure all selected subjects are mapped to class in ClassSubject
        const validClassSubjects = await prisma.classSubject.findMany({
          where: {
            classId: parsedClassId,
            subjectId: { in: numericSubjectIds },
            instituteId: req.instituteId,
          },
        });

        if (validClassSubjects.length !== numericSubjectIds.length) {
          return res.status(400).json({
            success: false,
            message: 'One or more selected subjects are not assigned to the selected class.',
          });
        }
      }
    }

    // Update Student record (Edit Safety Part 11: preserve passwords, admission numbers, user status, parent links, etc.)
    const studentName = name || (firstName || lastName ? `${firstName || ''} ${lastName || ''}`.trim() : undefined);

    await prisma.student.update({
      where: { id },
      data: {
        ...(studentName !== undefined && { name: studentName }),
        ...(firstName !== undefined && { firstName }),
        ...(lastName !== undefined && { lastName }),
        ...(phone !== undefined && { phone }),
        ...(gender !== undefined && { gender }),
        ...(address !== undefined && { address }),
        ...(classId !== undefined && { classId: parsedClassId }),
        ...(isSubjectSelectionProvided && { subjectsConfigured: true }),
      },
    });

    // Keep StudentEnrollment synced with active academic year when classId is assigned/changed
    if (classId !== undefined && parsedClassId) {
      const currentYear = await prisma.academicYear.findFirst({
        where: { instituteId: req.instituteId, isCurrent: true },
        select: { id: true },
      });
      const existingEnroll = await prisma.studentEnrollment.findFirst({
        where: {
          instituteId: req.instituteId,
          studentId: id,
          classId: parsedClassId,
        },
        select: { id: true, academicYearId: true },
      });
      if (existingEnroll) {
        await prisma.studentEnrollment.update({
          where: { id: existingEnroll.id },
          data: {
            status: 'ACTIVE',
            ...(currentYear?.id && !existingEnroll.academicYearId
              ? { academicYearId: currentYear.id }
              : {}),
          },
        });
      } else {
        await prisma.studentEnrollment.create({
          data: {
            instituteId: req.instituteId,
            studentId: id,
            classId: parsedClassId,
            academicYearId: currentYear?.id || null,
            rollNo: existing.rollNo || existing.admissionNumber || existing.studentId || null,
            status: 'ACTIVE',
          },
        });
      }
    }

    // Synchronize StudentSubject relationships inside a Prisma $transaction (full sync: removes unticked, adds ticked)
    if (isSubjectSelectionProvided) {
      const uniqueSubjectIds = Array.from(new Set(numericSubjectIds));
      await prisma.$transaction(async (tx) => {
        await tx.studentSubject.deleteMany({
          where: {
            studentId: id,
            instituteId: req.instituteId,
            ...(uniqueSubjectIds.length > 0 ? { subjectId: { notIn: uniqueSubjectIds } } : {}),
          },
        });

        for (const sid of uniqueSubjectIds) {
          const exists = await tx.studentSubject.findFirst({
            where: { instituteId: req.instituteId, studentId: id, subjectId: sid },
            select: { id: true },
          });
          if (!exists) {
            await tx.studentSubject.create({
              data: {
                instituteId: req.instituteId,
                studentId: id,
                subjectId: sid,
              },
            });
          }
        }
      });
    }

    const updatedStudent = await prisma.student.findUnique({
      where: { id },
      include: {
        class: true,
        user: { select: { id: true, email: true, username: true, isActive: true } },
        parents: { include: { parent: true } },
        studentSubjects: { include: { subject: true } },
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Student record updated successfully.',
      data: updatedStudent,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// APPROVE / REJECT PENDING STUDENT (Strictly ADMIN + req.user.instituteId)
// =========================================================================

export const approvePendingStudent = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const id = parseInt(req.params.id, 10);
    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }

    const existing = await prisma.student.findFirst({
      where: { id, instituteId },
      include: { user: true },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in your institute.',
      });
    }

    const overrideClassId = req.body?.classId ? parseInt(req.body.classId, 10) : existing.classId;
    if (overrideClassId) {
      const cls = await prisma.class.findFirst({
        where: { id: overrideClassId, instituteId },
        select: { id: true },
      });
      if (!cls) {
        return res.status(404).json({
          success: false,
          message: 'Assigned class not found in your institute.',
        });
      }
    }

    const currentYear = await prisma.academicYear.findFirst({
      where: { instituteId, isCurrent: true },
      select: { id: true },
    });

    const updated = await prisma.$transaction(async (tx) => {
      if (req.user?.role !== 'SUPER_ADMIN' && existing.approvalStatus !== 'ACTIVE') {
        await assertPlanLimitInTx(tx, instituteId, 'students', 1);
      }

      await tx.user.update({
        where: { id: existing.userId },
        data: { isActive: true },
      });

      const approvedStudent = await tx.student.update({
        where: { id: existing.id },
        data: {
          approvalStatus: 'ACTIVE',
          classId: overrideClassId || null,
        },
        include: {
          user: { select: { id: true, email: true, username: true, isActive: true } },
          class: true,
        },
      });

      if (overrideClassId) {
        const existingEnroll = await tx.studentEnrollment.findFirst({
          where: {
            instituteId,
            studentId: existing.id,
            classId: overrideClassId,
          },
          select: { id: true },
        });

        if (existingEnroll) {
          await tx.studentEnrollment.update({
            where: { id: existingEnroll.id },
            data: {
              status: 'ACTIVE',
              ...(currentYear?.id ? { academicYearId: currentYear.id } : {}),
            },
          });
        } else {
          await tx.studentEnrollment.create({
            data: {
              instituteId,
              studentId: existing.id,
              classId: overrideClassId,
              academicYearId: currentYear?.id || null,
              rollNo: existing.studentId || existing.rollNo || existing.admissionNumber || null,
              status: 'ACTIVE',
            },
          });
        }
      }

      return approvedStudent;
    });

    return res.status(200).json({
      success: true,
      message: `${updated.name || 'Student'} approved and activated successfully.`,
      data: updated,
    });
  } catch (error) {
    if (isPlanLimitError(error)) {
      return sendPlanLimitError(res, error);
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const rejectPendingStudent = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const id = parseInt(req.params.id, 10);
    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }

    const existing = await prisma.student.findFirst({
      where: { id, instituteId },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in your institute.',
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: { isActive: false },
      });
      await tx.student.update({
        where: { id: existing.id },
        data: { approvalStatus: 'REJECTED' },
      });
    });

    return res.status(200).json({
      success: true,
      message: 'Student registration rejected.',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// ADMIN PASSWORD RESET (Strictly ADMIN + req.user.instituteId)
// =========================================================================

export const resetStudentPassword = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const id = parseInt(req.params.id, 10);
    const { password } = req.body || {};

    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }

    const cleanPassword = String(password || '');
    if (cleanPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long.',
      });
    }

    const student = await prisma.student.findFirst({
      where: { id, instituteId },
      select: { id: true, name: true, userId: true },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in your institute.',
      });
    }

    const passwordHash = await bcrypt.hash(cleanPassword, 10);
    await prisma.user.update({
      where: { id: student.userId },
      data: { passwordHash },
    });

    return res.status(200).json({
      success: true,
      message: `Password reset successfully for ${student.name || 'student'}.`,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 2-STEP BULK CSV IMPORT (Preserving Exact Existing Student IDs)
// =========================================================================

export const downloadStudentImportTemplate = async (req, res) => {
  const csv = [
    'studentId,fullName,email,phone,parentPhone,className',
    'STU-2026-001,Amina Rahman,amina.rahman@example.com,+94771234567,+94779876543,Grade 10',
    'STU-2026-002,Kasun Perera,kasun.perera@example.com,+94712345678,+94718765432,Grade 10',
  ].join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="student_import_template.csv"');
  return res.status(200).send('\uFEFF' + csv);
};

async function validateStudentImportRows(rawRows, instituteId) {
  const [instituteClasses, existingStudents, existingUsers] = await Promise.all([
    prisma.class.findMany({
      where: { instituteId },
      select: { id: true, name: true, section: true },
    }),
    prisma.student.findMany({
      where: { instituteId },
      select: { studentId: true, admissionNumber: true, rollNo: true },
    }),
    prisma.user.findMany({
      select: { email: true },
    }),
  ]);

  const classMap = new Map();
  for (const c of instituteClasses) {
    const baseName = c.name.trim().toLowerCase();
    classMap.set(baseName, c);
    if (c.section) {
      classMap.set(`${baseName} (${c.section.trim().toLowerCase()})`, c);
      classMap.set(`${baseName} ${c.section.trim().toLowerCase()}`, c);
      classMap.set(`${baseName}-${c.section.trim().toLowerCase()}`, c);
    }
  }

  const existingIdSet = new Set();
  for (const s of existingStudents) {
    if (s.studentId) existingIdSet.add(s.studentId.trim().toLowerCase());
    if (s.admissionNumber) existingIdSet.add(s.admissionNumber.trim().toLowerCase());
    if (s.rollNo) existingIdSet.add(s.rollNo.trim().toLowerCase());
  }

  const existingEmailSet = new Set(
    existingUsers.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean)
  );

  const seenIdsInFile = new Set();
  const seenEmailsInFile = new Set();

  return rawRows.map((row, idx) => {
    const studentId = String(row.studentId || '').trim();
    const fullName = String(row.fullName || '').trim();
    const email = String(row.email || '').trim().toLowerCase();
    const phone = String(row.phone || '').trim();
    const parentPhone = String(row.parentPhone || '').trim();
    const className = String(row.className || '').trim();
    const errors = [];

    if (!studentId) errors.push('Missing studentId');
    if (!fullName) errors.push('Missing fullName');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push('Invalid or missing email');
    }

    if (studentId) {
      const lowerId = studentId.toLowerCase();
      if (existingIdSet.has(lowerId)) {
        errors.push(`Duplicate studentId "${studentId}" already exists in institute`);
      } else if (seenIdsInFile.has(lowerId)) {
        errors.push(`Duplicate studentId "${studentId}" inside CSV file`);
      }
      seenIdsInFile.add(lowerId);
    }

    if (email) {
      if (existingEmailSet.has(email)) {
        errors.push(`Email "${email}" is already registered`);
      } else if (seenEmailsInFile.has(email)) {
        errors.push(`Duplicate email "${email}" inside CSV file`);
      }
      seenEmailsInFile.add(email);
    }

    let matchedClass = null;
    if (className) {
      matchedClass = classMap.get(className.toLowerCase()) || null;
      if (!matchedClass) {
        errors.push(`Class "${className}" not found in your institute`);
      }
    }

    return {
      rowNumber: idx + 2,
      studentId,
      fullName,
      email,
      phone,
      parentPhone,
      className,
      classId: matchedClass?.id || null,
      matchedClassLabel: matchedClass
        ? `${matchedClass.name}${matchedClass.section ? ` (${matchedClass.section})` : ''}`
        : null,
      isValid: errors.length === 0,
      errors,
    };
  });
}

export const previewStudentImportCsv = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ success: false, message: 'Please upload a CSV file.' });
    }

    const csvText = req.file.buffer.toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
    const lines = csvText.split('\n').filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'CSV file must contain a header row and at least one student row.',
      });
    }

    const headerCols = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, ''));
    const findCol = (...names) => headerCols.findIndex((h) => names.includes(h));

    const idxStudentId = findCol('studentid', 'admissionnumber', 'rollno', 'id');
    const idxFullName = findCol('fullname', 'name', 'studentname');
    const idxEmail = findCol('email', 'emailaddress');
    const idxPhone = findCol('phone', 'mobile', 'studentphone');
    const idxParentPhone = findCol('parentphone', 'guardianphone', 'parentmobile');
    const idxClassName = findCol('classname', 'class', 'batch');

    if (idxStudentId === -1 || idxFullName === -1 || idxEmail === -1) {
      return res.status(400).json({
        success: false,
        message: 'CSV header must include studentId, fullName, and email columns.',
      });
    }

    const rawRows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      if (cols.every((c) => !c)) continue;
      rawRows.push({
        studentId: cols[idxStudentId] || '',
        fullName: cols[idxFullName] || '',
        email: cols[idxEmail] || '',
        phone: idxPhone >= 0 ? cols[idxPhone] || '' : '',
        parentPhone: idxParentPhone >= 0 ? cols[idxParentPhone] || '' : '',
        className: idxClassName >= 0 ? cols[idxClassName] || '' : '',
      });
    }

    const validatedRows = await validateStudentImportRows(rawRows, instituteId);
    const validCount = validatedRows.filter((r) => r.isValid).length;
    const errorCount = validatedRows.length - validCount;
    const limitCheck =
      req.user?.role === 'SUPER_ADMIN'
        ? { allowed: true, isUnlimited: true }
        : await checkPlanLimit(instituteId, 'students', Math.max(1, validCount));

    return res.status(200).json({
      success: true,
      data: {
        totalRows: validatedRows.length,
        validCount,
        errorCount,
        limitCheck,
        rows: validatedRows,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const confirmStudentImportCsv = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const { rows } = req.body || {};

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No student rows provided for import.' });
    }

    // Re-validate strictly server-side against instituteId before writing
    const validatedRows = await validateStudentImportRows(rows, instituteId);
    const validRows = validatedRows.filter((r) => r.isValid);

    if (validRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid student rows to import. Please fix validation errors first.',
      });
    }

    const currentYear = await prisma.academicYear.findFirst({
      where: { instituteId, isCurrent: true },
      select: { id: true },
    });

    // Pre-hash initial passwords (= exact studentId) before entering DB transaction
    const prepared = await Promise.all(
      validRows.map(async (r) => {
        const passwordHash = await bcrypt.hash(r.studentId, 10);
        const nameParts = r.fullName.split(/\s+/);
        return {
          ...r,
          passwordHash,
          firstName: nameParts[0] || r.fullName,
          lastName: nameParts.slice(1).join(' ') || '',
          username: `${r.email.split('@')[0]}_${crypto.randomBytes(3).toString('hex')}`,
        };
      })
    );

    const imported = await prisma.$transaction(async (tx) => {
      if (req.user?.role !== 'SUPER_ADMIN') {
        await assertPlanLimitInTx(tx, instituteId, 'students', prepared.length);
      }

      const createdStudents = [];
      for (const item of prepared) {
        const user = await tx.user.create({
          data: {
            username: item.username,
            email: item.email,
            passwordHash: item.passwordHash,
            role: 'STUDENT',
            instituteId,
            isActive: true,
          },
        });

        const student = await tx.student.create({
          data: {
            userId: user.id,
            instituteId,
            classId: item.classId || null,
            studentId: item.studentId,
            admissionNumber: item.studentId,
            rollNo: item.studentId,
            name: item.fullName,
            firstName: item.firstName,
            lastName: item.lastName,
            phone: item.phone || null,
            parentPhone: item.parentPhone || null,
            approvalStatus: 'ACTIVE',
          },
        });

        if (item.classId) {
          await tx.studentEnrollment.create({
            data: {
              instituteId,
              studentId: student.id,
              classId: item.classId,
              academicYearId: currentYear?.id || null,
              rollNo: item.studentId,
              status: 'ACTIVE',
            },
          });
        }

        createdStudents.push(student);
      }
      return createdStudents;
    });

    return res.status(201).json({
      success: true,
      message: `Successfully imported ${imported.length} student${imported.length === 1 ? '' : 's'} with exact Student IDs preserved.`,
      data: {
        importedCount: imported.length,
        skippedCount: validatedRows.length - validRows.length,
      },
    });
  } catch (error) {
    if (isPlanLimitError(error)) {
      return sendPlanLimitError(res, error);
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// ADMIN GUARDED REGISTRATION RECEIPT PREVIEW (Strictly ADMIN + instituteId)
// =========================================================================

export const getStudentRegistrationReceipt = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const id = parseInt(req.params.id, 10);

    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }

    const student = await prisma.student.findFirst({
      where: { id, instituteId },
      select: {
        id: true,
        registrationReceiptPath: true,
        registrationReceiptUploadedAt: true,
        registrationReceiptExpiresAt: true,
      },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in your institute.',
      });
    }

    if (!student.registrationReceiptPath) {
      return res.status(404).json({
        success: false,
        message: 'No payment receipt was uploaded for this student.',
      });
    }

    if (
      student.registrationReceiptPath === EXPIRED_RECEIPT_MARKER ||
      (student.registrationReceiptExpiresAt && new Date(student.registrationReceiptExpiresAt) < new Date())
    ) {
      return res.status(410).json({
        success: false,
        expired: true,
        message: 'Receipt expired and was automatically deleted after 48 hours.',
      });
    }

    const safeName = path.basename(student.registrationReceiptPath);
    const filePath = path.join(TEMP_RECEIPT_DIR, safeName);

    if (!fs.existsSync(filePath)) {
      await prisma.student
        .update({
          where: { id: student.id },
          data: { registrationReceiptPath: EXPIRED_RECEIPT_MARKER },
        })
        .catch(() => {});
      return res.status(410).json({
        success: false,
        expired: true,
        message: 'Receipt expired and was automatically deleted after 48 hours.',
      });
    }

    const stat = fs.statSync(filePath);
    if (Date.now() - stat.mtimeMs > TEMP_RECEIPT_TTL_MS) {
      try {
        fs.unlinkSync(filePath);
      } catch {}
      await prisma.student
        .update({
          where: { id: student.id },
          data: { registrationReceiptPath: EXPIRED_RECEIPT_MARKER },
        })
        .catch(() => {});
      return res.status(410).json({
        success: false,
        expired: true,
        message: 'Receipt expired and was automatically deleted after 48 hours.',
      });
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

// =========================================================================
// YEAR-END LIFECYCLE: ARCHIVED LIST, ARCHIVE, RESTORE, BULK ARCHIVE & DELETE
// =========================================================================

export const getArchivedStudents = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const { studentId, search } = req.query;

    const where = {
      instituteId,
      approvalStatus: 'ARCHIVED',
    };

    const andConditions = [];
    if (studentId && String(studentId).trim()) {
      const sid = String(studentId).trim();
      andConditions.push({
        OR: [
          { studentId: { contains: sid } },
          { admissionNumber: { contains: sid } },
          { rollNo: { contains: sid } },
        ],
      });
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      andConditions.push({
        OR: [
          { name: { contains: q } },
          { studentId: { contains: q } },
          { admissionNumber: { contains: q } },
          { phone: { contains: q } },
          { parentPhone: { contains: q } },
        ],
      });
    }
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const archived = await prisma.student.findMany({
      where,
      include: {
        user: { select: { id: true, email: true, username: true, isActive: true } },
        class: { select: { id: true, name: true, section: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return res.status(200).json({ success: true, data: archived });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const archiveStudent = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const id = parseInt(req.params.id, 10);
    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }

    const existing = await prisma.student.findFirst({
      where: { id, instituteId },
      select: { id: true, name: true, userId: true },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in your institute.',
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: { isActive: false },
      });
      await tx.student.update({
        where: { id: existing.id },
        data: { approvalStatus: 'ARCHIVED' },
      });
    });

    return res.status(200).json({
      success: true,
      message: `${existing.name || 'Student'} archived. All fee, attendance, and exam records remain preserved.`,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const restoreStudent = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const id = parseInt(req.params.id, 10);
    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }

    const existing = await prisma.student.findFirst({
      where: { id, instituteId },
      select: { id: true, name: true, userId: true, approvalStatus: true },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in your institute.',
      });
    }

    await prisma.$transaction(async (tx) => {
      if (req.user?.role !== 'SUPER_ADMIN' && existing.approvalStatus !== 'ACTIVE') {
        await assertPlanLimitInTx(tx, instituteId, 'students', 1);
      }

      await tx.user.update({
        where: { id: existing.userId },
        data: { isActive: true },
      });
      await tx.student.update({
        where: { id: existing.id },
        data: { approvalStatus: 'ACTIVE' },
      });
    });

    return res.status(200).json({
      success: true,
      message: `${existing.name || 'Student'} restored to Active Directory.`,
    });
  } catch (error) {
    if (isPlanLimitError(error)) {
      return sendPlanLimitError(res, error);
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const bulkArchiveStudents = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const { classId, studentIds } = req.body || {};

    if (!instituteId) {
      return res.status(403).json({ success: false, message: 'Institute context required.' });
    }

    let targets = [];
    if (classId) {
      const parsedClassId = parseInt(classId, 10);
      if (isNaN(parsedClassId)) {
        return res.status(400).json({ success: false, message: 'Invalid class ID.' });
      }
      const cls = await prisma.class.findFirst({
        where: { id: parsedClassId, instituteId },
        select: { id: true, name: true },
      });
      if (!cls) {
        return res.status(404).json({
          success: false,
          message: 'Class not found in your institute.',
        });
      }
      targets = await prisma.student.findMany({
        where: {
          instituteId,
          classId: parsedClassId,
          approvalStatus: 'ACTIVE',
        },
        select: { id: true, userId: true },
      });
    } else if (Array.isArray(studentIds) && studentIds.length > 0) {
      const parsedIds = studentIds.map((v) => parseInt(v, 10)).filter((v) => !isNaN(v));
      if (parsedIds.length === 0) {
        return res.status(400).json({ success: false, message: 'Valid studentIds are required.' });
      }
      targets = await prisma.student.findMany({
        where: {
          instituteId,
          id: { in: parsedIds },
          approvalStatus: 'ACTIVE',
        },
        select: { id: true, userId: true },
      });
    } else {
      return res.status(400).json({
        success: false,
        message: 'Provide either classId or studentIds to bulk archive.',
      });
    }

    if (targets.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'No active students found to archive for the selection.',
        data: { archivedCount: 0 },
      });
    }

    const sIds = targets.map((t) => t.id);
    const uIds = targets.map((t) => t.userId);

    await prisma.$transaction(async (tx) => {
      await tx.student.updateMany({
        where: { id: { in: sIds }, instituteId },
        data: { approvalStatus: 'ARCHIVED' },
      });
      await tx.user.updateMany({
        where: { id: { in: uIds }, instituteId },
        data: { isActive: false },
      });
    });

    return res.status(200).json({
      success: true,
      message: `Archived ${targets.length} student${targets.length === 1 ? '' : 's'}. All academic and fee records remain intact.`,
      data: { archivedCount: targets.length },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteStudentPermanently = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const id = parseInt(req.params.id, 10);
    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }

    const existing = await prisma.student.findFirst({
      where: { id, instituteId },
      select: { id: true, name: true, userId: true, registrationReceiptPath: true },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in your institute.',
      });
    }

    // Delete temporary registration receipt file if present
    if (existing.registrationReceiptPath && existing.registrationReceiptPath.startsWith('temp-receipts/')) {
      const safeName = path.basename(existing.registrationReceiptPath);
      const filePath = path.join(TEMP_RECEIPT_DIR, safeName);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {}
      }
    }

    // Cascade delete via User (Student has onDelete: Cascade on userId)
    await prisma.$transaction(async (tx) => {
      await tx.student.delete({ where: { id: existing.id } });
      await tx.user.delete({ where: { id: existing.userId } });
    });

    return res.status(200).json({
      success: true,
      message: `Permanently deleted ${existing.name || 'student'} and associated records.`,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// INDIVIDUAL STUDENT SUBJECTS FULL-SYNC (Strictly ADMIN + instituteId)
// =========================================================================

export const syncStudentSubjects = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const studentId = parseInt(req.params.id, 10);
    const { subjectIds } = req.body || {};

    if (!instituteId || isNaN(studentId)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }
    if (!Array.isArray(subjectIds)) {
      return res.status(400).json({ success: false, message: 'subjectIds array is required.' });
    }

    const student = await prisma.student.findFirst({
      where: { id: studentId, instituteId },
      select: { id: true, name: true },
    });
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found in your institute.' });
    }

    const normalizedIds = Array.from(
      new Set(subjectIds.map((v) => parseInt(v, 10)).filter((v) => !isNaN(v)))
    );

    if (normalizedIds.length > 0) {
      const validSubjects = await prisma.subject.findMany({
        where: { id: { in: normalizedIds }, instituteId },
        select: { id: true },
      });
      if (validSubjects.length !== normalizedIds.length) {
        return res.status(404).json({
          success: false,
          message: 'One or more subjects do not belong to your institute.',
        });
      }
    }

    const synced = await prisma.$transaction(async (tx) => {
      await tx.studentSubject.deleteMany({
        where: {
          studentId,
          instituteId,
          ...(normalizedIds.length > 0 ? { subjectId: { notIn: normalizedIds } } : {}),
        },
      });

      for (const sid of normalizedIds) {
        const exists = await tx.studentSubject.findFirst({
          where: { instituteId, studentId, subjectId: sid },
          select: { id: true },
        });
        if (!exists) {
          await tx.studentSubject.create({
            data: { instituteId, studentId, subjectId: sid },
          });
        }
      }

      await tx.student.update({
        where: { id: studentId },
        data: { subjectsConfigured: true },
      });

      return tx.studentSubject.findMany({
        where: { studentId, instituteId },
        include: { subject: true },
      });
    });

    return res.status(200).json({
      success: true,
      message: `Updated individual subjects for ${student.name || 'student'}.`,
      data: synced,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
