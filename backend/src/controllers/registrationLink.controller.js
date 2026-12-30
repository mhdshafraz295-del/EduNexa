import crypto from 'crypto';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import { TEMP_RECEIPT_TTL_MS } from '../services/tempReceiptCleanup.service.js';

function slugifyTitle(title = '') {
  const base = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `intake-${Date.now().toString(36)}`;
}

// =========================================================================
// 1. ADMIN CRUD: REGISTRATION LINKS (Strictly req.user.instituteId scoped)
// =========================================================================

export const getRegistrationLinks = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    if (!instituteId) {
      return res.status(403).json({ success: false, message: 'Institute context is required.' });
    }

    const links = await prisma.registrationLink.findMany({
      where: { instituteId },
      include: {
        class: { select: { id: true, name: true, section: true } },
        _count: { select: { students: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({ success: true, data: links });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createRegistrationLink = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    if (!instituteId) {
      return res.status(403).json({ success: false, message: 'Institute context is required.' });
    }

    const { title, slug, classId, isActive = true, expiresAt } = req.body || {};
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ success: false, message: 'Link title is required.' });
    }

    let parsedClassId = null;
    if (classId !== undefined && classId !== null && String(classId).trim() !== '') {
      parsedClassId = parseInt(classId, 10);
      if (isNaN(parsedClassId)) {
        return res.status(400).json({ success: false, message: 'Invalid class ID.' });
      }
      const cls = await prisma.class.findFirst({
        where: { id: parsedClassId, instituteId },
        select: { id: true },
      });
      if (!cls) {
        return res.status(404).json({
          success: false,
          message: 'Selected class does not belong to your institute.',
        });
      }
    }

    const baseSlug = slugifyTitle(slug || cleanTitle);
    let finalSlug = baseSlug;
    const existingSlug = await prisma.registrationLink.findFirst({
      where: { instituteId, slug: finalSlug },
      select: { id: true },
    });
    if (existingSlug) {
      finalSlug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }

    const token = crypto.randomBytes(12).toString('hex');
    const parsedExpiresAt = expiresAt ? new Date(expiresAt) : null;
    if (parsedExpiresAt && isNaN(parsedExpiresAt.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid expiration date.' });
    }

    const created = await prisma.registrationLink.create({
      data: {
        instituteId,
        title: cleanTitle,
        slug: finalSlug,
        token,
        classId: parsedClassId,
        isActive: Boolean(isActive),
        expiresAt: parsedExpiresAt,
      },
      include: {
        class: { select: { id: true, name: true, section: true } },
        _count: { select: { students: true } },
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Branded registration link created successfully.',
      data: created,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateRegistrationLink = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const id = parseInt(req.params.id, 10);
    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid link ID.' });
    }

    const existing = await prisma.registrationLink.findFirst({
      where: { id, instituteId },
    });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Registration link not found in your institute.',
      });
    }

    const { title, classId, isActive, expiresAt } = req.body || {};
    const updateData = {};

    if (title !== undefined) {
      const cleanTitle = String(title || '').trim();
      if (!cleanTitle) {
        return res.status(400).json({ success: false, message: 'Link title cannot be empty.' });
      }
      updateData.title = cleanTitle;
    }

    if (classId !== undefined) {
      if (classId === null || String(classId).trim() === '') {
        updateData.classId = null;
      } else {
        const parsedClassId = parseInt(classId, 10);
        if (isNaN(parsedClassId)) {
          return res.status(400).json({ success: false, message: 'Invalid class ID.' });
        }
        const cls = await prisma.class.findFirst({
          where: { id: parsedClassId, instituteId },
          select: { id: true },
        });
        if (!cls) {
          return res.status(404).json({
            success: false,
            message: 'Selected class does not belong to your institute.',
          });
        }
        updateData.classId = parsedClassId;
      }
    }

    if (isActive !== undefined) {
      updateData.isActive = Boolean(isActive);
    }

    if (expiresAt !== undefined) {
      if (!expiresAt) {
        updateData.expiresAt = null;
      } else {
        const parsed = new Date(expiresAt);
        if (isNaN(parsed.getTime())) {
          return res.status(400).json({ success: false, message: 'Invalid expiration date.' });
        }
        updateData.expiresAt = parsed;
      }
    }

    const updated = await prisma.registrationLink.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        class: { select: { id: true, name: true, section: true } },
        _count: { select: { students: true } },
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Registration link updated successfully.',
      data: updated,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteRegistrationLink = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId || req.instituteId;
    const id = parseInt(req.params.id, 10);
    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid link ID.' });
    }

    const existing = await prisma.registrationLink.findFirst({
      where: { id, instituteId },
      select: { id: true },
    });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Registration link not found in your institute.',
      });
    }

    await prisma.registrationLink.delete({
      where: { id: existing.id },
    });

    return res.status(200).json({
      success: true,
      message: 'Registration link deleted successfully.',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 2. PUBLIC BRANDED JOIN (No Auth — Anchored Strictly to DB Link Token)
// =========================================================================

export const getPublicJoinLink = async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!token) {
      return res.status(404).json({ success: false, message: 'Registration link not found.' });
    }

    const link = await prisma.registrationLink.findUnique({
      where: { token },
      include: {
        institute: {
          select: {
            id: true,
            name: true,
            code: true,
            logo: true,
            email: true,
            phone: true,
            address: true,
            isActive: true,
            updatedAt: true,
          },
        },
        class: {
          select: { id: true, name: true, section: true },
        },
      },
    });

    if (!link || !link.institute || !link.institute.isActive) {
      return res.status(404).json({
        success: false,
        message: 'This registration link is invalid or no longer available.',
      });
    }

    if (!link.isActive) {
      return res.status(410).json({
        success: false,
        code: 'LINK_PAUSED',
        message: 'This registration link is currently paused by the institute.',
      });
    }

    if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
      return res.status(410).json({
        success: false,
        code: 'LINK_EXPIRED',
        message: 'This registration link has expired.',
      });
    }

    const setting = await prisma.setting.findFirst({
      where: { instituteId: link.instituteId },
      select: { themeColor: true, contactEmail: true, contactPhone: true },
    }).catch(() => null);

    return res.status(200).json({
      success: true,
      data: {
        title: link.title,
        token: link.token,
        expiresAt: link.expiresAt,
        class: link.class
          ? {
              id: link.class.id,
              name: link.class.name,
              section: link.class.section,
            }
          : null,
        institute: {
          id: link.institute.id,
          name: link.institute.name,
          logo: link.institute.logo,
          email: link.institute.email || setting?.contactEmail || null,
          phone: link.institute.phone || setting?.contactPhone || null,
          address: link.institute.address || null,
          themeColor: setting?.themeColor || '#0f172a',
          updatedAt: link.institute.updatedAt,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const submitPublicJoinRegistration = async (req, res) => {
  const cleanupUploadedFile = () => {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch {}
    }
  };

  try {
    const token = String(req.params.token || '').trim();
    if (!token) {
      cleanupUploadedFile();
      return res.status(404).json({ success: false, message: 'Registration link not found.' });
    }

    const link = await prisma.registrationLink.findUnique({
      where: { token },
      include: {
        institute: { select: { id: true, name: true, isActive: true } },
      },
    });

    if (!link || !link.institute || !link.institute.isActive) {
      cleanupUploadedFile();
      return res.status(404).json({
        success: false,
        message: 'This registration link is invalid or no longer available.',
      });
    }

    if (!link.isActive) {
      cleanupUploadedFile();
      return res.status(410).json({
        success: false,
        message: 'This registration link is currently paused.',
      });
    }

    if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
      cleanupUploadedFile();
      return res.status(410).json({
        success: false,
        message: 'This registration link has expired.',
      });
    }

    // Strictly anchor instituteId from DB link record (never trust req.body.instituteId)
    const instituteId = link.instituteId;

    const { studentId, fullName, email, password, phone, parentPhone } = req.body || {};
    const cleanStudentId = String(studentId || '').trim();
    const cleanFullName = String(fullName || '').trim();
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');
    const cleanPhone = String(phone || '').trim();
    const cleanParentPhone = String(parentPhone || '').trim();

    if (!cleanStudentId) {
      cleanupUploadedFile();
      return res.status(400).json({ success: false, message: 'Existing Student ID is required.' });
    }
    if (!cleanFullName) {
      cleanupUploadedFile();
      return res.status(400).json({ success: false, message: 'Full name is required.' });
    }
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      cleanupUploadedFile();
      return res.status(400).json({ success: false, message: 'A valid email address is required.' });
    }
    if (cleanPassword.length < 6) {
      cleanupUploadedFile();
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    // Check duplicate Student ID within this institute
    const existingStudentId = await prisma.student.findFirst({
      where: {
        instituteId,
        OR: [
          { studentId: cleanStudentId },
          { admissionNumber: cleanStudentId },
          { rollNo: cleanStudentId },
        ],
      },
      select: { id: true },
    });
    if (existingStudentId) {
      cleanupUploadedFile();
      return res.status(409).json({
        success: false,
        message: `Student ID "${cleanStudentId}" is already registered in ${link.institute.name}.`,
      });
    }

    // Check global User.email uniqueness
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existingUser) {
      cleanupUploadedFile();
      return res.status(409).json({
        success: false,
        message: 'This email address is already registered. Please use another email or log in.',
      });
    }

    const passwordHash = await bcrypt.hash(cleanPassword, 10);
    const nameParts = cleanFullName.split(/\s+/);
    const firstName = nameParts[0] || cleanFullName;
    const lastName = nameParts.slice(1).join(' ') || '';
    const uniqueUsername = `${normalizedEmail.split('@')[0]}_${crypto.randomBytes(3).toString('hex')}`;

    const uploadedAt = req.file ? new Date() : null;
    const expiresAt = uploadedAt ? new Date(uploadedAt.getTime() + TEMP_RECEIPT_TTL_MS) : null;
    const receiptPath = req.file ? `temp-receipts/${req.file.filename}` : null;

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: uniqueUsername,
          email: normalizedEmail,
          passwordHash,
          role: 'STUDENT',
          instituteId,
          isActive: false, // Blocked until Admin approves
        },
      });

      const student = await tx.student.create({
        data: {
          userId: user.id,
          instituteId,
          classId: link.classId || null,
          registrationLinkId: link.id,
          studentId: cleanStudentId,
          admissionNumber: cleanStudentId,
          rollNo: cleanStudentId,
          name: cleanFullName,
          firstName,
          lastName,
          phone: cleanPhone || null,
          parentPhone: cleanParentPhone || null,
          approvalStatus: 'PENDING_APPROVAL',
          registrationReceiptPath: receiptPath,
          registrationReceiptUploadedAt: uploadedAt,
          registrationReceiptExpiresAt: expiresAt,
        },
      });

      return student;
    });

    return res.status(201).json({
      success: true,
      message: 'Registration submitted — waiting for Admin approval.',
      data: {
        id: created.id,
        studentId: created.studentId,
        fullName: created.name,
        approvalStatus: created.approvalStatus,
        hasReceipt: Boolean(receiptPath),
        instituteName: link.institute.name,
      },
    });
  } catch (error) {
    cleanupUploadedFile();
    if (error.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'A student with this Student ID or Email already exists.',
      });
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};
