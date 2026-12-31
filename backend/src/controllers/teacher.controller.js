import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import { assertPlanLimitInTx, isPlanLimitError, sendPlanLimitError } from '../services/entitlement.service.js';

export const getTeachers = async (req, res) => {
  try {
    const status = String(req.query.status || 'active').toLowerCase();
    const where = { instituteId: req.instituteId };

    if (status === 'active') {
      where.user = { isActive: true };
    } else if (status === 'archived') {
      where.user = { isActive: false };
    }

    const teachers = await prisma.teacher.findMany({
      where,
      include: {
        user: { select: { id: true, email: true, username: true, isActive: true } },
        classes: true,
        subjects: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.status(200).json({ success: true, data: teachers });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createTeacher = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const { name, email, password, phone, designation, qualification, employeeId } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!name || !normalizedEmail) {
      return res.status(400).json({ success: false, message: 'Teacher name and email are required.' });
    }

    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'Email is already registered in the platform.' });
    }

    const passwordHash = await bcrypt.hash(password || 'Teacher123!', 10);
    const empId = employeeId || `EMP-${Date.now().toString().slice(-4)}`;

    const teacher = await prisma.$transaction(async (tx) => {
      if (req.user?.role !== 'SUPER_ADMIN') {
        await assertPlanLimitInTx(tx, instituteId, 'teachers', 1);
      }

      const user = await tx.user.create({
        data: {
          username: normalizedEmail.split('@')[0] + Math.floor(Math.random() * 1000),
          email: normalizedEmail,
          passwordHash,
          role: 'TEACHER',
          instituteId,
          isActive: true,
        },
      });

      return tx.teacher.create({
        data: {
          userId: user.id,
          instituteId,
          name,
          employeeId: empId,
          phone: phone || null,
          designation: designation || 'Teacher',
          qualification: qualification || null,
        },
        include: {
          user: { select: { id: true, email: true, username: true, isActive: true } },
        },
      });
    });

    return res.status(201).json({ success: true, message: 'Teacher created successfully.', data: teacher });
  } catch (error) {
    if (isPlanLimitError(error)) {
      return sendPlanLimitError(res, error);
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const archiveTeacher = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const id = parseInt(req.params.id, 10);
    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid teacher ID.' });
    }

    const existing = await prisma.teacher.findFirst({
      where: { id, instituteId },
      select: { id: true, name: true, userId: true },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Teacher not found in your institute.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: { isActive: false },
      });
      await tx.teacher.update({
        where: { id: existing.id },
        data: { archivedAt: new Date() },
      });
    });

    return res.status(200).json({
      success: true,
      message: `${existing.name || 'Teacher'} archived. Historical classes and records are preserved, and an active teacher slot has been freed.`,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const restoreTeacher = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const id = parseInt(req.params.id, 10);
    if (!instituteId || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid teacher ID.' });
    }

    const existing = await prisma.teacher.findFirst({
      where: { id, instituteId },
      include: { user: { select: { id: true, isActive: true } } },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Teacher not found in your institute.' });
    }

    if (existing.user?.isActive) {
      return res.status(200).json({ success: true, message: `${existing.name || 'Teacher'} is already active.` });
    }

    await prisma.$transaction(async (tx) => {
      if (req.user?.role !== 'SUPER_ADMIN') {
        await assertPlanLimitInTx(tx, instituteId, 'teachers', 1);
      }

      await tx.user.update({
        where: { id: existing.userId },
        data: { isActive: true },
      });
      await tx.teacher.update({
        where: { id: existing.id },
        data: { archivedAt: null },
      });
    });

    return res.status(200).json({
      success: true,
      message: `${existing.name || 'Teacher'} restored to active faculty.`,
    });
  } catch (error) {
    if (isPlanLimitError(error)) {
      return sendPlanLimitError(res, error);
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};
