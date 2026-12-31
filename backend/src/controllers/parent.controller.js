import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import { assertPlanLimitInTx, isPlanLimitError, sendPlanLimitError } from '../services/entitlement.service.js';

// 1. GET ALL PARENTS (Scoped to Institute Tenant)
export const getParents = async (req, res) => {
  try {
    const { search, status } = req.query;
    const where = { instituteId: req.instituteId };

    if (status === 'active') {
      where.user = { isActive: true };
    } else if (status === 'archived') {
      where.user = { isActive: false };
    }

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q } },
        { firstName: { contains: q } },
        { lastName: { contains: q } },
        { phone: { contains: q } },
        { user: { email: { contains: q } } },
        {
          students: {
            some: {
              student: {
                OR: [
                  { name: { contains: q } },
                  { admissionNumber: { contains: q } },
                ],
              },
            },
          },
        },
      ];
    }

    const parents = await prisma.parent.findMany({
      where,
      include: {
        user: { select: { id: true, email: true, username: true, isActive: true } },
        students: {
          include: {
            student: {
              select: {
                id: true,
                name: true,
                firstName: true,
                lastName: true,
                admissionNumber: true,
                rollNo: true,
                class: { select: { id: true, name: true, section: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({ success: true, data: parents });
  } catch (error) {
    console.error('Error fetching parents:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// 2. GET SINGLE PARENT BY ID
export const getParentById = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const parent = await prisma.parent.findFirst({
      where: {
        id,
        instituteId: req.instituteId,
      },
      include: {
        user: { select: { id: true, email: true, username: true, isActive: true } },
        students: {
          include: {
            student: {
              select: {
                id: true,
                name: true,
                firstName: true,
                lastName: true,
                admissionNumber: true,
                rollNo: true,
                class: { select: { id: true, name: true, section: true } },
              },
            },
          },
        },
      },
    });

    if (!parent) {
      return res.status(404).json({ success: false, message: 'Parent guardian record not found in your institute.' });
    }

    return res.status(200).json({ success: true, data: parent });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// 3. CREATE PARENT ACCOUNT (Scoped to Institute Tenant)
export const createParent = async (req, res) => {
  try {
    const {
      name,
      firstName,
      lastName,
      email,
      password,
      phone,
      occupation,
      address,
      studentId,
      relationship,
    } = req.body;

    const parentName = name || `${firstName || ''} ${lastName || ''}`.trim();
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!parentName || !normalizedEmail) {
      return res.status(400).json({ success: false, message: 'Parent name and email address are required.' });
    }

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'Email address is already registered in the system.' });
    }

    // If studentId provided, verify student belongs to this institute
    if (studentId) {
      const sId = parseInt(studentId, 10);
      const student = await prisma.student.findFirst({
        where: { id: sId, instituteId: req.instituteId },
      });
      if (!student) {
        return res.status(404).json({ success: false, message: 'Selected student does not exist in your institute.' });
      }
    }

    const passwordHash = await bcrypt.hash(password || 'Parent123!', 10);

    const parent = await prisma.$transaction(async (tx) => {
      if (req.user?.role !== 'SUPER_ADMIN') {
        await assertPlanLimitInTx(tx, req.instituteId, 'parents', 1);
      }

      const user = await tx.user.create({
        data: {
          username: normalizedEmail.split('@')[0] + Math.floor(Math.random() * 1000),
          email: normalizedEmail,
          passwordHash,
          role: 'PARENT',
          instituteId: req.instituteId,
          isActive: true,
        },
      });

      const created = await tx.parent.create({
        data: {
          userId: user.id,
          instituteId: req.instituteId,
          name: parentName,
          firstName: firstName || parentName.split(' ')[0],
          lastName: lastName || parentName.split(' ').slice(1).join(' ') || '',
          phone: phone || null,
          occupation: occupation || null,
          address: address || null,
        },
      });

      if (studentId) {
        const sId = parseInt(studentId, 10);
        await tx.parentStudent.create({
          data: {
            parentId: created.id,
            studentId: sId,
            relationship: relationship || 'Parent',
          },
        });
      }

      return created;
    });

    // Fetch full created parent with links
    const createdParent = await prisma.parent.findUnique({
      where: { id: parent.id },
      include: {
        user: { select: { id: true, email: true, username: true, isActive: true } },
        students: {
          include: {
            student: {
              select: {
                id: true,
                name: true,
                admissionNumber: true,
                class: true,
              },
            },
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Parent guardian account created successfully.',
      data: createdParent,
    });
  } catch (error) {
    if (isPlanLimitError(error)) {
      return sendPlanLimitError(res, error);
    }
    console.error('Error creating parent:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// 4. UPDATE PARENT & STATUS
export const updateParent = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { name, phone, occupation, address, isActive } = req.body;

    const parent = await prisma.parent.findFirst({
      where: { id, instituteId: req.instituteId },
      include: { user: { select: { id: true, isActive: true } } },
    });

    if (!parent) {
      return res.status(404).json({ success: false, message: 'Parent record not found in your institute.' });
    }

    const isReactivating = isActive === true && parent.user?.isActive === false;
    const isDeactivating = isActive === false && parent.user?.isActive !== false;

    await prisma.$transaction(async (tx) => {
      if (isReactivating && req.user?.role !== 'SUPER_ADMIN') {
        await assertPlanLimitInTx(tx, req.instituteId, 'parents', 1);
      }

      await tx.parent.update({
        where: { id },
        data: {
          name: name !== undefined ? name : parent.name,
          phone: phone !== undefined ? phone : parent.phone,
          occupation: occupation !== undefined ? occupation : parent.occupation,
          address: address !== undefined ? address : parent.address,
          ...(isReactivating ? { archivedAt: null } : {}),
          ...(isDeactivating ? { archivedAt: new Date() } : {}),
        },
      });

      if (typeof isActive === 'boolean') {
        await tx.user.update({
          where: { id: parent.userId },
          data: { isActive },
        });
      }
    });

    const updated = await prisma.parent.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, username: true, isActive: true } },
        students: {
          include: {
            student: {
              select: {
                id: true,
                name: true,
                admissionNumber: true,
                class: true,
              },
            },
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Parent record updated successfully.',
      data: updated,
    });
  } catch (error) {
    if (isPlanLimitError(error)) {
      return sendPlanLimitError(res, error);
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

// 5. LINK PARENT TO STUDENT (Tenant Scoped)
export const linkStudent = async (req, res) => {
  try {
    const parentId = parseInt(req.params.id, 10);
    const { studentId, relationship } = req.body;

    if (!studentId) {
      return res.status(400).json({ success: false, message: 'Student ID is required for linking.' });
    }

    const sId = parseInt(studentId, 10);

    // Verify parent belongs to current institute
    const parent = await prisma.parent.findFirst({
      where: { id: parentId, instituteId: req.instituteId },
    });
    if (!parent) {
      return res.status(404).json({ success: false, message: 'Parent record not found in your institute.' });
    }

    // Verify student belongs to current institute
    const student = await prisma.student.findFirst({
      where: { id: sId, instituteId: req.instituteId },
    });
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student record not found in your institute.' });
    }

    const link = await prisma.parentStudent.upsert({
      where: {
        parentId_studentId: { parentId, studentId: sId },
      },
      update: {
        relationship: relationship || 'Parent',
      },
      create: {
        parentId,
        studentId: sId,
        relationship: relationship || 'Parent',
      },
    });

    return res.status(200).json({
      success: true,
      message: `Parent successfully linked to student ${student.name}.`,
      data: link,
    });
  } catch (error) {
    console.error('Error linking parent to student:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// 6. UNLINK PARENT FROM STUDENT (Tenant Scoped)
export const unlinkStudent = async (req, res) => {
  try {
    const parentId = parseInt(req.params.id, 10);
    const studentId = parseInt(req.params.studentId, 10);

    // Verify parent belongs to current institute
    const parent = await prisma.parent.findFirst({
      where: { id: parentId, instituteId: req.instituteId },
    });
    if (!parent) {
      return res.status(404).json({ success: false, message: 'Parent record not found in your institute.' });
    }

    const link = await prisma.parentStudent.findFirst({
      where: { parentId, studentId },
    });

    if (!link) {
      return res.status(404).json({ success: false, message: 'Relationship link not found.' });
    }

    await prisma.parentStudent.delete({
      where: { id: link.id },
    });

    return res.status(200).json({
      success: true,
      message: 'Student successfully unlinked from parent profile.',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// 7. ARCHIVE PARENT (Frees active parent slot while preserving history)
export const archiveParent = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid parent ID.' });
    }

    const parent = await prisma.parent.findFirst({
      where: { id, instituteId: req.instituteId },
      select: { id: true, name: true, userId: true },
    });

    if (!parent) {
      return res.status(404).json({ success: false, message: 'Parent record not found in your institute.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: parent.userId },
        data: { isActive: false },
      });
      await tx.parent.update({
        where: { id: parent.id },
        data: { archivedAt: new Date() },
      });
    });

    return res.status(200).json({
      success: true,
      message: `${parent.name || 'Parent'} archived. Historical links are preserved and an active parent slot has been freed.`,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// 8. RESTORE / REACTIVATE PARENT (Re-checks active parent limit)
export const restoreParent = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid parent ID.' });
    }

    const parent = await prisma.parent.findFirst({
      where: { id, instituteId: req.instituteId },
      include: { user: { select: { id: true, isActive: true } } },
    });

    if (!parent) {
      return res.status(404).json({ success: false, message: 'Parent record not found in your institute.' });
    }

    if (parent.user?.isActive) {
      return res.status(200).json({ success: true, message: `${parent.name || 'Parent'} is already active.` });
    }

    await prisma.$transaction(async (tx) => {
      if (req.user?.role !== 'SUPER_ADMIN') {
        await assertPlanLimitInTx(tx, req.instituteId, 'parents', 1);
      }

      await tx.user.update({
        where: { id: parent.userId },
        data: { isActive: true },
      });
      await tx.parent.update({
        where: { id: parent.id },
        data: { archivedAt: null },
      });
    });

    return res.status(200).json({
      success: true,
      message: `${parent.name || 'Parent'} restored to active guardians.`,
    });
  } catch (error) {
    if (isPlanLimitError(error)) {
      return sendPlanLimitError(res, error);
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};
