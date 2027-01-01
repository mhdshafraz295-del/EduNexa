import prisma from '../config/prisma.js';
import { triggerInstituteSmsAsync } from '../services/notify.service.js';

// Valid attendance statuses
const VALID_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];

// Helper to normalize date to YYYY-MM-DDT00:00:00.000Z
const normalizeDate = (dateInput) => {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

// =========================================================================
// 1. GET ATTENDANCE SESSIONS (List with filters & calculated statistics)
// =========================================================================
export const getAttendanceSessions = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const {
      academicYearId,
      classId,
      subjectId,
      teacherId,
      startDate,
      endDate,
      timetableSessionId,
    } = req.query;

    const where = {
      instituteId,
      ...(academicYearId ? { academicYearId: parseInt(academicYearId, 10) } : {}),
      ...(classId ? { classId: parseInt(classId, 10) } : {}),
      ...(subjectId ? { subjectId: parseInt(subjectId, 10) } : {}),
      ...(timetableSessionId ? { timetableSessionId: parseInt(timetableSessionId, 10) } : {}),
    };

    // Date range filter
    if (startDate || endDate) {
      where.date = {};
      if (startDate) {
        const start = normalizeDate(startDate);
        if (start) where.date.gte = start;
      }
      if (endDate) {
        const end = normalizeDate(endDate);
        if (end) {
          end.setUTCHours(23, 59, 59, 999);
          where.date.lte = end;
        }
      }
    }

    // Role-specific filtering
    if (req.user.role === 'TEACHER') {
      const teacher = await prisma.teacher.findFirst({
        where: { userId: req.user.id, instituteId },
      });
      if (!teacher) {
        return res.status(403).json({ success: false, message: 'Teacher profile not found.' });
      }

      // Teacher can only see sessions where they are assigned or created
      const assignments = await prisma.teacherAssignment.findMany({
        where: { teacherId: teacher.id, instituteId },
        select: { classId: true, subjectId: true },
      });
      const classTeacherClasses = await prisma.class.findMany({
        where: { classTeacherId: teacher.id, instituteId },
        select: { id: true },
      });

      const allowedClassIds = [
        ...new Set([
          ...assignments.map((a) => a.classId),
          ...classTeacherClasses.map((c) => c.id),
        ]),
      ];

      where.OR = [
        { teacherId: teacher.id },
        { createdBy: req.user.id },
        { classId: { in: allowedClassIds } },
      ];
    } else if (teacherId) {
      where.teacherId = parseInt(teacherId, 10);
    }

    const sessions = await prisma.attendanceSession.findMany({
      where,
      include: {
        class: { select: { id: true, name: true, section: true } },
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, name: true, employeeId: true } },
        academicYear: { select: { id: true, name: true, isCurrent: true } },
        timetableSession: {
          select: { id: true, dayOfWeek: true, startTime: true, endTime: true, classType: true },
        },
        createdByUser: { select: { id: true, email: true, username: true, role: true } },
        records: {
          select: {
            id: true,
            status: true,
            remark: true,
            studentId: true,
            student: { select: { id: true, name: true, rollNo: true, admissionNumber: true } },
          },
        },
      },
      orderBy: { date: 'desc' },
    });

    // Compute summary stats for each session
    const formattedSessions = sessions.map((sess) => {
      const totalStudents = sess.records.length;
      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;
      let excusedCount = 0;

      for (const rec of sess.records) {
        if (rec.status === 'PRESENT') presentCount++;
        else if (rec.status === 'ABSENT') absentCount++;
        else if (rec.status === 'LATE') lateCount++;
        else if (rec.status === 'EXCUSED') excusedCount++;
      }

      const attendanceRate = totalStudents > 0
        ? Math.round(((presentCount + lateCount) / totalStudents) * 100)
        : 0;

      return {
        ...sess,
        stats: {
          totalStudents,
          presentCount,
          absentCount,
          lateCount,
          excusedCount,
          attendanceRate,
        },
      };
    });

    return res.status(200).json({ success: true, data: formattedSessions });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 2. GET ATTENDANCE SESSION BY ID
// =========================================================================
export const getAttendanceSessionById = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const sessionId = parseInt(req.params.id, 10);

    const session = await prisma.attendanceSession.findFirst({
      where: { id: sessionId, instituteId },
      include: {
        class: { select: { id: true, name: true, section: true } },
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, name: true, employeeId: true } },
        academicYear: { select: { id: true, name: true, isCurrent: true } },
        timetableSession: {
          select: { id: true, dayOfWeek: true, startTime: true, endTime: true, classType: true },
        },
        createdByUser: { select: { id: true, email: true, username: true, role: true } },
        records: {
          include: {
            student: {
              select: {
                id: true,
                name: true,
                firstName: true,
                lastName: true,
                rollNo: true,
                admissionNumber: true,
                profilePic: true,
              },
            },
          },
          orderBy: { student: { name: 'asc' } },
        },
      },
    });

    if (!session) {
      return res.status(404).json({ success: false, message: 'Attendance session not found.' });
    }

    // Role check for teacher
    if (req.user.role === 'TEACHER') {
      const teacher = await prisma.teacher.findFirst({
        where: { userId: req.user.id, instituteId },
      });
      if (!teacher) {
        return res.status(403).json({ success: false, message: 'Unauthorized teacher access.' });
      }

      const assignments = await prisma.teacherAssignment.findMany({
        where: { teacherId: teacher.id, instituteId },
        select: { classId: true, subjectId: true },
      });
      const isClassTeacher = await prisma.class.findFirst({
        where: { id: session.classId, classTeacherId: teacher.id, instituteId },
      });

      const hasClassAccess = isClassTeacher || assignments.some((a) => a.classId === session.classId);
      if (session.teacherId !== teacher.id && session.createdBy !== req.user.id && !hasClassAccess) {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to view this attendance session.',
        });
      }
    }

    const totalStudents = session.records.length;
    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;
    let excusedCount = 0;

    for (const rec of session.records) {
      if (rec.status === 'PRESENT') presentCount++;
      else if (rec.status === 'ABSENT') absentCount++;
      else if (rec.status === 'LATE') lateCount++;
      else if (rec.status === 'EXCUSED') excusedCount++;
    }

    const attendanceRate = totalStudents > 0
      ? Math.round(((presentCount + lateCount) / totalStudents) * 100)
      : 0;

    return res.status(200).json({
      success: true,
      data: {
        ...session,
        stats: {
          totalStudents,
          presentCount,
          absentCount,
          lateCount,
          excusedCount,
          attendanceRate,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 3. GET STUDENTS FOR MARKING (Enrolled students list + existing session if any)
// =========================================================================
export const getStudentsForMarking = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const { classId, academicYearId, subjectId, date, timetableSessionId } = req.query;

    if (!classId) {
      return res.status(400).json({ success: false, message: 'Class ID is required.' });
    }

    const parsedClassId = parseInt(classId, 10);
    const parsedYearId = academicYearId ? parseInt(academicYearId, 10) : null;
    const parsedSubjectId = subjectId ? parseInt(subjectId, 10) : null;
    const parsedTtId = timetableSessionId ? parseInt(timetableSessionId, 10) : null;

    // Verify class belongs to institute
    const targetClass = await prisma.class.findFirst({
      where: { id: parsedClassId, instituteId },
      include: { academicYear: true },
    });

    if (!targetClass) {
      return res.status(404).json({ success: false, message: 'Class not found in this institute.' });
    }

    // Role check for teacher
    if (req.user.role === 'TEACHER') {
      const teacher = await prisma.teacher.findFirst({
        where: { userId: req.user.id, instituteId },
      });
      if (!teacher) {
        return res.status(403).json({ success: false, message: 'Teacher profile not found.' });
      }

      const isClassTeacher = targetClass.classTeacherId === teacher.id;
      const isAssigned = await prisma.teacherAssignment.findFirst({
        where: {
          instituteId,
          classId: parsedClassId,
          teacherId: teacher.id,
          ...(parsedSubjectId ? { subjectId: parsedSubjectId } : {}),
        },
      });

      if (!isClassTeacher && !isAssigned) {
        return res.status(403).json({
          success: false,
          message: 'You are not assigned to mark attendance for this class or subject.',
        });
      }
    }

    // 1. Fetch Enrolled Active Students + Direct Class Active Students (merge & deduplicate, exclude ARCHIVED / deactivated)
    const enrollmentsWhere = {
      instituteId,
      classId: parsedClassId,
      status: 'ACTIVE',
      student: {
        approvalStatus: 'ACTIVE',
        user: { isActive: true },
      },
    };
    if (parsedYearId) {
      enrollmentsWhere.academicYearId = parsedYearId;
    }

    const [yearEnrollments, directStudents] = await Promise.all([
      prisma.studentEnrollment.findMany({
        where: enrollmentsWhere,
        include: {
          student: {
            select: {
              id: true,
              name: true,
              firstName: true,
              lastName: true,
              rollNo: true,
              admissionNumber: true,
              profilePic: true,
              phone: true,
            },
          },
        },
        orderBy: { student: { name: 'asc' } },
      }),
      prisma.student.findMany({
        where: {
          classId: parsedClassId,
          instituteId,
          approvalStatus: 'ACTIVE',
          user: { isActive: true },
        },
        select: {
          id: true,
          name: true,
          firstName: true,
          lastName: true,
          rollNo: true,
          admissionNumber: true,
          profilePic: true,
          phone: true,
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    const mergedByStudentId = new Map();
    for (const enr of yearEnrollments) {
      if (enr.student?.id) {
        mergedByStudentId.set(enr.student.id, enr);
      }
    }
    for (const st of directStudents) {
      if (!mergedByStudentId.has(st.id)) {
        mergedByStudentId.set(st.id, {
          id: null,
          studentId: st.id,
          rollNo: st.rollNo || st.admissionNumber,
          student: st,
        });
      }
    }

    const enrollments = Array.from(mergedByStudentId.values()).sort((a, b) =>
      String(a.student?.name || '').localeCompare(String(b.student?.name || ''))
    );

    // 2. Check if an Attendance Session already exists on the specified date
    let existingSession = null;
    if (date) {
      const targetDate = normalizeDate(date);
      if (targetDate) {
        const nextDay = new Date(targetDate);
        nextDay.setDate(nextDay.getDate() + 1);

        existingSession = await prisma.attendanceSession.findFirst({
          where: {
            instituteId,
            classId: parsedClassId,
            ...(parsedSubjectId ? { subjectId: parsedSubjectId } : {}),
            ...(parsedTtId ? { timetableSessionId: parsedTtId } : {}),
            date: {
              gte: targetDate,
              lt: nextDay,
            },
          },
          include: {
            records: true,
            teacher: { select: { id: true, name: true } },
            subject: { select: { id: true, name: true } },
          },
        });
      }
    }

    // 2b. Compute historical attendance insights per student (low attendance < 75% or 3+ consecutive absences)
    const studentIds = enrollments.map((enr) => enr.student.id);
    const historyByStudent = new Map();

    if (studentIds.length > 0) {
      const historicalRecords = await prisma.attendanceRecord.findMany({
        where: {
          studentId: { in: studentIds },
          attendanceSession: {
            instituteId,
            classId: parsedClassId,
          },
        },
        select: {
          studentId: true,
          status: true,
          remark: true,
          markedAt: true,
          attendanceSession: {
            select: { date: true },
          },
        },
        orderBy: {
          attendanceSession: { date: 'desc' },
        },
      });

      for (const rec of historicalRecords) {
        if (!historyByStudent.has(rec.studentId)) {
          historyByStudent.set(rec.studentId, []);
        }
        historyByStudent.get(rec.studentId).push(rec);
      }
    }

    // Map student records with either existing status or default PRESENT + insights
    const studentRecords = enrollments.map((enr) => {
      const st = enr.student;
      const existingRec = existingSession?.records?.find((r) => r.studentId === st.id);
      const hist = historyByStudent.get(st.id) || [];

      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;
      let excusedCount = 0;
      let consecutiveAbsences = 0;
      let streakBroken = false;

      for (const h of hist) {
        if (h.status === 'PRESENT') presentCount++;
        else if (h.status === 'ABSENT') absentCount++;
        else if (h.status === 'LATE') lateCount++;
        else if (h.status === 'EXCUSED') excusedCount++;

        if (!streakBroken) {
          if (h.status === 'ABSENT') consecutiveAbsences++;
          else streakBroken = true;
        }
      }

      const totalSessions = hist.length;
      const attendanceRate =
        totalSessions > 0 ? Math.round(((presentCount + lateCount) / totalSessions) * 100) : null;
      const isLowAttendance =
        (totalSessions >= 1 && attendanceRate !== null && attendanceRate < 75) ||
        consecutiveAbsences >= 3;

      const markedVia = existingRec
        ? existingRec.remark?.toLowerCase().includes('zoom')
          ? 'zoom_link'
          : 'manual'
        : null;

      return {
        studentId: st.id,
        name: st.name || `${st.firstName || ''} ${st.lastName || ''}`.trim() || 'Student',
        rollNo: enr.rollNo || st.rollNo || st.admissionNumber || 'N/A',
        admissionNumber: st.admissionNumber || st.rollNo || 'N/A',
        profilePic: st.profilePic || null,
        phone: st.phone || null,
        status: existingRec ? existingRec.status : 'PRESENT',
        remark: existingRec ? existingRec.remark || '' : '',
        markedVia,
        joinedAt: existingRec?.markedAt || null,
        insights: {
          totalSessions,
          presentCount,
          absentCount,
          lateCount,
          excusedCount,
          attendanceRate,
          consecutiveAbsences,
          isLowAttendance,
        },
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        class: targetClass,
        isExistingSession: Boolean(existingSession),
        existingSessionId: existingSession?.id || null,
        existingNotes: existingSession?.notes || '',
        students: studentRecords,
        totalStudents: studentRecords.length,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 4. SAVE / CREATE ATTENDANCE SESSION (Batch creation with records)
// =========================================================================
export const saveAttendanceSession = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const userId = req.user.id;
    const {
      classId,
      subjectId,
      teacherId,
      academicYearId,
      date,
      timetableSessionId,
      notes,
      records,
    } = req.body;

    if (!classId || !date || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Class ID, Date, and student records are required.',
      });
    }

    const parsedClassId = parseInt(classId, 10);
    const sessionDate = normalizeDate(date);
    if (!sessionDate) {
      return res.status(400).json({ success: false, message: 'Invalid attendance date.' });
    }

    // Verify class belongs to institute
    const targetClass = await prisma.class.findFirst({
      where: { id: parsedClassId, instituteId },
    });
    if (!targetClass) {
      return res.status(404).json({ success: false, message: 'Class not found in this institute.' });
    }

    // Determine teacherId and enforce role guard
    let effectiveTeacherId = teacherId ? parseInt(teacherId, 10) : null;

    if (req.user.role === 'TEACHER') {
      const teacher = await prisma.teacher.findFirst({
        where: { userId, instituteId },
      });
      if (!teacher) {
        return res.status(403).json({ success: false, message: 'Teacher profile not found.' });
      }

      effectiveTeacherId = teacher.id;

      // Verify assignment
      const isClassTeacher = targetClass.classTeacherId === teacher.id;
      const isAssigned = await prisma.teacherAssignment.findFirst({
        where: {
          instituteId,
          classId: parsedClassId,
          teacherId: teacher.id,
          ...(subjectId ? { subjectId: parseInt(subjectId, 10) } : {}),
        },
      });

      if (!isClassTeacher && !isAssigned) {
        return res.status(403).json({
          success: false,
          message: 'You are not assigned to mark attendance for this class.',
        });
      }
    }

    // Determine academicYearId
    let effectiveYearId = academicYearId ? parseInt(academicYearId, 10) : targetClass.academicYearId;
    if (!effectiveYearId) {
      const currentYear = await prisma.academicYear.findFirst({
        where: { instituteId, isCurrent: true },
      });
      effectiveYearId = currentYear?.id || null;
    }

    const parsedSubjectId = subjectId ? parseInt(subjectId, 10) : null;
    const parsedTtId = timetableSessionId ? parseInt(timetableSessionId, 10) : null;

    // Validate records status
    for (const r of records) {
      if (!r.studentId || !VALID_STATUSES.includes(r.status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid student record or status '${r.status}'. Allowed: ${VALID_STATUSES.join(', ')}`,
        });
      }
    }

    // Perform Upsert of AttendanceSession and AttendanceRecords in a Transaction
    const result = await prisma.$transaction(async (tx) => {
      // Check for existing session on same class, subject, date, timetable slot
      const nextDay = new Date(sessionDate);
      nextDay.setDate(nextDay.getDate() + 1);

      let session = await tx.attendanceSession.findFirst({
        where: {
          instituteId,
          classId: parsedClassId,
          subjectId: parsedSubjectId,
          timetableSessionId: parsedTtId,
          date: {
            gte: sessionDate,
            lt: nextDay,
          },
        },
      });

      if (session) {
        // Update existing session
        session = await tx.attendanceSession.update({
          where: { id: session.id },
          data: {
            teacherId: effectiveTeacherId,
            academicYearId: effectiveYearId,
            notes: notes || session.notes,
            updatedAt: new Date(),
          },
        });
      } else {
        // Create new session
        session = await tx.attendanceSession.create({
          data: {
            instituteId,
            classId: parsedClassId,
            subjectId: parsedSubjectId,
            teacherId: effectiveTeacherId,
            academicYearId: effectiveYearId,
            timetableSessionId: parsedTtId,
            date: sessionDate,
            notes: notes || null,
            createdBy: userId,
          },
        });
      }

      // Upsert student attendance records
      for (const rec of records) {
        await tx.attendanceRecord.upsert({
          where: {
            attendanceSessionId_studentId: {
              attendanceSessionId: session.id,
              studentId: parseInt(rec.studentId, 10),
            },
          },
          update: {
            status: rec.status,
            remark: rec.remark || null,
            updatedAt: new Date(),
          },
          create: {
            attendanceSessionId: session.id,
            studentId: parseInt(rec.studentId, 10),
            status: rec.status,
            remark: rec.remark || null,
          },
        });
      }

      return session;
    });

    // Non-blocking auto ABSENT SMS alerts
    const absentStudentIds = records
      .filter((r) => String(r.status || '').toUpperCase() === 'ABSENT')
      .map((r) => parseInt(r.studentId, 10))
      .filter((id) => !isNaN(id));

    if (absentStudentIds.length > 0) {
      Promise.resolve()
        .then(async () => {
          const [inst, cls, absentStudents] = await Promise.all([
            prisma.institute.findUnique({ where: { id: instituteId }, select: { name: true } }),
            prisma.class.findFirst({ where: { id: parsedClassId, instituteId }, select: { name: true } }),
            prisma.student.findMany({
              where: { id: { in: absentStudentIds }, instituteId },
              select: { name: true, phone: true, parentPhone: true },
            }),
          ]);
          const instName = inst?.name || 'EduNexa';
          const dateLabel = new Date(sessionDate).toISOString().slice(0, 10);
          const clsLabel = cls?.name ? ` (${cls.name})` : '';
          for (const st of absentStudents) {
            const targetPhone = st.parentPhone || st.phone;
            if (!targetPhone) continue;
            triggerInstituteSmsAsync({
              instituteId,
              instituteName: instName,
              phone: targetPhone,
              recipientName: st.name,
              triggerType: 'ABSENT',
              body: `Attendance Alert: ${st.name} was marked ABSENT today (${dateLabel})${clsLabel}. Please contact the institute if needed.`,
            });
          }
        })
        .catch(() => {});
    }

    return res.status(200).json({
      success: true,
      message: `Attendance saved successfully for ${records.length} students.`,
      data: result,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 5. UPDATE ATTENDANCE SESSION
// =========================================================================
export const updateAttendanceSession = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const sessionId = parseInt(req.params.id, 10);
    const { notes, records } = req.body;

    const existingSession = await prisma.attendanceSession.findFirst({
      where: { id: sessionId, instituteId },
    });

    if (!existingSession) {
      return res.status(404).json({ success: false, message: 'Attendance session not found.' });
    }

    // Role check for teacher
    if (req.user.role === 'TEACHER') {
      const teacher = await prisma.teacher.findFirst({
        where: { userId: req.user.id, instituteId },
      });
      if (existingSession.teacherId !== teacher?.id && existingSession.createdBy !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'You can only edit attendance sessions you conducted.',
        });
      }
    }

    await prisma.$transaction(async (tx) => {
      if (notes !== undefined) {
        await tx.attendanceSession.update({
          where: { id: sessionId },
          data: { notes, updatedAt: new Date() },
        });
      }

      if (Array.isArray(records)) {
        for (const rec of records) {
          if (rec.studentId && VALID_STATUSES.includes(rec.status)) {
            await tx.attendanceRecord.upsert({
              where: {
                attendanceSessionId_studentId: {
                  attendanceSessionId: sessionId,
                  studentId: parseInt(rec.studentId, 10),
                },
              },
              update: {
                status: rec.status,
                remark: rec.remark || null,
                updatedAt: new Date(),
              },
              create: {
                attendanceSessionId: sessionId,
                studentId: parseInt(rec.studentId, 10),
                status: rec.status,
                remark: rec.remark || null,
              },
            });
          }
        }
      }
    });

    return res.status(200).json({
      success: true,
      message: 'Attendance session updated successfully.',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 6. DELETE ATTENDANCE SESSION
// =========================================================================
export const deleteAttendanceSession = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const sessionId = parseInt(req.params.id, 10);

    const session = await prisma.attendanceSession.findFirst({
      where: { id: sessionId, instituteId },
    });

    if (!session) {
      return res.status(404).json({ success: false, message: 'Attendance session not found.' });
    }

    // Role check: Only Admin or the creator teacher can delete
    if (req.user.role === 'TEACHER' && session.createdBy !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'You can only delete attendance sessions you created.',
      });
    }

    await prisma.attendanceSession.delete({
      where: { id: sessionId },
    });

    return res.status(200).json({
      success: true,
      message: 'Attendance session deleted successfully.',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 7. GET ATTENDANCE REAL ANALYTICS
// =========================================================================
export const getAttendanceAnalytics = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const { classId, academicYearId } = req.query;

    const sessionWhere = {
      instituteId,
      ...(academicYearId ? { academicYearId: parseInt(academicYearId, 10) } : {}),
      ...(classId ? { classId: parseInt(classId, 10) } : {}),
    };

    // Role check for teacher
    if (req.user.role === 'TEACHER') {
      const teacher = await prisma.teacher.findFirst({
        where: { userId: req.user.id, instituteId },
      });
      if (teacher) {
        const assignments = await prisma.teacherAssignment.findMany({
          where: { teacherId: teacher.id, instituteId },
          select: { classId: true },
        });
        const classIds = assignments.map((a) => a.classId);
        sessionWhere.OR = [
          { teacherId: teacher.id },
          { classId: { in: classIds } },
        ];
      }
    }

    const [totalSessions, allRecords, classesList] = await Promise.all([
      prisma.attendanceSession.count({ where: sessionWhere }),
      prisma.attendanceRecord.findMany({
        where: {
          attendanceSession: sessionWhere,
        },
        select: {
          status: true,
          attendanceSession: {
            select: { date: true, classId: true, class: { select: { name: true, section: true } } },
          },
        },
      }),
      prisma.class.findMany({
        where: { instituteId },
        select: { id: true, name: true, section: true },
      }),
    ]);

    // Calculate Status Breakdown
    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;

    // Monthly Trend map (e.g. "Jan", "Feb", etc.)
    const monthlyMap = {};
    const classRateMap = {};

    for (const rec of allRecords) {
      if (rec.status === 'PRESENT') present++;
      else if (rec.status === 'ABSENT') absent++;
      else if (rec.status === 'LATE') late++;
      else if (rec.status === 'EXCUSED') excused++;

      const dateObj = new Date(rec.attendanceSession.date);
      const monthKey = dateObj.toLocaleString('en-US', { month: 'short' });
      if (!monthlyMap[monthKey]) {
        monthlyMap[monthKey] = { month: monthKey, total: 0, attended: 0 };
      }
      monthlyMap[monthKey].total++;
      if (rec.status === 'PRESENT' || rec.status === 'LATE') {
        monthlyMap[monthKey].attended++;
      }

      // Class rate map
      const cId = rec.attendanceSession.classId;
      const cName = rec.attendanceSession.class
        ? `${rec.attendanceSession.class.name} ${rec.attendanceSession.class.section ? `(${rec.attendanceSession.class.section})` : ''}`.trim()
        : `Class ${cId}`;

      if (!classRateMap[cId]) {
        classRateMap[cId] = { className: cName, total: 0, attended: 0 };
      }
      classRateMap[cId].total++;
      if (rec.status === 'PRESENT' || rec.status === 'LATE') {
        classRateMap[cId].attended++;
      }
    }

    const totalRecords = allRecords.length;
    const overallRate = totalRecords > 0
      ? Math.round(((present + late) / totalRecords) * 100)
      : 0;

    const statusDistribution = [
      { name: 'Present', value: present, fill: '#10B981' },
      { name: 'Late', value: late, fill: '#FFD978' },
      { name: 'Excused', value: excused, fill: '#3B82F6' },
      { name: 'Absent', value: absent, fill: '#EF4444' },
    ].filter((item) => item.value > 0);

    const monthlyTrends = Object.values(monthlyMap).map((m) => ({
      month: m.month,
      rate: m.total > 0 ? Math.round((m.attended / m.total) * 100) : 0,
      totalMarked: m.total,
    }));

    const classAttendanceRates = Object.values(classRateMap).map((c) => ({
      className: c.className,
      rate: c.total > 0 ? Math.round((c.attended / c.total) * 100) : 0,
      totalMarked: c.total,
    }));

    return res.status(200).json({
      success: true,
      data: {
        totalSessions,
        totalRecords,
        overallRate,
        counts: {
          present,
          absent,
          late,
          excused,
        },
        statusDistribution,
        monthlyTrends,
        classAttendanceRates,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 8. GET STUDENT PORTAL ATTENDANCE (For logged-in Student)
// =========================================================================
export const getStudentAttendanceHistory = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const userId = req.user.id;

    const student = await prisma.student.findFirst({
      where: { userId, instituteId },
    });

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student profile not found.' });
    }

    const records = await prisma.attendanceRecord.findMany({
      where: {
        studentId: student.id,
        attendanceSession: { instituteId },
      },
      include: {
        attendanceSession: {
          include: {
            class: { select: { name: true, section: true } },
            subject: { select: { name: true, code: true } },
            teacher: { select: { name: true } },
          },
        },
      },
      orderBy: { attendanceSession: { date: 'desc' } },
    });

    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;

    const formattedRecords = records.map((r) => {
      if (r.status === 'PRESENT') present++;
      else if (r.status === 'ABSENT') absent++;
      else if (r.status === 'LATE') late++;
      else if (r.status === 'EXCUSED') excused++;

      return {
        id: r.id,
        date: r.attendanceSession.date,
        status: r.status,
        remark: r.remark,
        subject: r.attendanceSession.subject?.name || 'General Class',
        teacher: r.attendanceSession.teacher?.name || 'Class Teacher',
        className: r.attendanceSession.class?.name || '',
      };
    });

    const total = records.length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

    return res.status(200).json({
      success: true,
      data: {
        student: { id: student.id, name: student.name },
        totalClassesHeld: total,
        attendanceRate: rate,
        counts: { present, absent, late, excused },
        records: formattedRecords,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 9. GET PARENT PORTAL CHILD ATTENDANCE (For logged-in Parent)
// =========================================================================
export const getParentChildAttendance = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const userId = req.user.id;
    const { studentId } = req.query;

    const parent = await prisma.parent.findFirst({
      where: { userId, instituteId },
      include: { students: { include: { student: true } } },
    });

    if (!parent || parent.students.length === 0) {
      return res.status(404).json({ success: false, message: 'No linked children found.' });
    }

    // Determine target child
    let targetChild = parent.students[0].student;
    if (studentId) {
      const sid = parseInt(studentId, 10);
      const isLinked = parent.students.some((ps) => ps.studentId === sid);
      if (!isLinked) {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: You can only view attendance for your linked children.',
        });
      }
      targetChild = parent.students.find((ps) => ps.studentId === sid).student;
    }

    const records = await prisma.attendanceRecord.findMany({
      where: {
        studentId: targetChild.id,
        attendanceSession: { instituteId },
      },
      include: {
        attendanceSession: {
          include: {
            class: { select: { name: true, section: true } },
            subject: { select: { name: true, code: true } },
            teacher: { select: { name: true } },
          },
        },
      },
      orderBy: { attendanceSession: { date: 'desc' } },
    });

    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;

    const formattedRecords = records.map((r) => {
      if (r.status === 'PRESENT') present++;
      else if (r.status === 'ABSENT') absent++;
      else if (r.status === 'LATE') late++;
      else if (r.status === 'EXCUSED') excused++;

      return {
        id: r.id,
        date: r.attendanceSession.date,
        status: r.status,
        remark: r.remark,
        subject: r.attendanceSession.subject?.name || 'General Class',
        teacher: r.attendanceSession.teacher?.name || 'Class Teacher',
        className: r.attendanceSession.class?.name || '',
      };
    });

    const total = records.length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

    return res.status(200).json({
      success: true,
      data: {
        child: { id: targetChild.id, name: targetChild.name },
        totalClassesHeld: total,
        attendanceRate: rate,
        counts: { present, absent, late, excused },
        records: formattedRecords,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 10. ZOOM / LIVE CLASS AUTO-ATTENDANCE (POST /api/attendance/join-live-class)
// =========================================================================
export const joinLiveClassAttendance = async (req, res) => {
  try {
    const instituteId = req.user?.instituteId;
    const userId = req.user?.id;

    if (req.user?.role !== 'STUDENT' || !instituteId || !userId) {
      return res.status(403).json({
        success: false,
        message: 'Only authenticated institute students can auto-mark live class attendance.',
      });
    }

    const student = await prisma.student.findFirst({
      where: { userId, instituteId },
    });

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student profile not found.' });
    }

    const rawClassId = req.body.classId ?? req.body.class_id;
    const rawSubjectId = req.body.subjectId ?? req.body.subject_id;
    const rawSessionId = req.body.timetableSessionId ?? req.body.session_id;
    const rawMeetingUrl = req.body.meetingUrl ?? req.body.meeting_url;

    let timetableSession = null;
    if (rawSessionId) {
      const parsedTtId = parseInt(rawSessionId, 10);
      if (!isNaN(parsedTtId)) {
        timetableSession = await prisma.timetableSession.findFirst({
          where: { id: parsedTtId, instituteId },
        });
      }
    }

    const resolvedClassId =
      timetableSession?.classId ||
      (rawClassId ? parseInt(rawClassId, 10) : null) ||
      student.classId;
    let resolvedSubjectId =
      timetableSession?.subjectId ||
      (rawSubjectId ? parseInt(rawSubjectId, 10) : null) ||
      null;
    const resolvedTeacherId = timetableSession?.teacherId || null;

    if (!resolvedClassId || isNaN(resolvedClassId)) {
      return res.status(400).json({
        success: false,
        message: 'Class ID is required to mark live class attendance.',
      });
    }

    // Tenant & enrollment verification: class must belong to student's institute AND student must be enrolled in it
    const targetClass = await prisma.class.findFirst({
      where: { id: resolvedClassId, instituteId },
      select: { id: true },
    });
    if (!targetClass) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: Class does not belong to your institute.',
      });
    }

    if (student.classId !== resolvedClassId) {
      const activeEnrollment = await prisma.studentEnrollment.findFirst({
        where: {
          instituteId,
          studentId: student.id,
          classId: resolvedClassId,
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      if (!activeEnrollment) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: You are not enrolled in this class.',
        });
      }
    }

    // Verify subject belongs to this institute if provided
    if (resolvedSubjectId && !isNaN(resolvedSubjectId)) {
      const validSubject = await prisma.subject.findFirst({
        where: { id: resolvedSubjectId, instituteId },
        select: { id: true },
      });
      if (!validSubject) {
        resolvedSubjectId = null;
      }
    } else {
      resolvedSubjectId = null;
    }

    // Verify meeting URL (prefer DB timetableSession URL if available)
    const verifiedMeetingUrl = (timetableSession?.meetingUrl || rawMeetingUrl || '').trim();
    if (!verifiedMeetingUrl || !verifiedMeetingUrl.startsWith('https://')) {
      return res.status(400).json({
        success: false,
        message: 'A valid HTTPS live class meeting link is required.',
      });
    }

    // Determine Present vs Late (15-minute grace period after scheduled startTime)
    const now = new Date();
    let computedStatus = 'PRESENT';
    if (timetableSession?.startTime) {
      const parts = String(timetableSession.startTime).split(':');
      const startHour = parseInt(parts[0], 10);
      const startMin = parseInt(parts[1] || '0', 10);
      if (!isNaN(startHour) && !isNaN(startMin)) {
        const scheduledStart = new Date(now);
        scheduledStart.setHours(startHour, startMin, 0, 0);
        const graceCutoff = new Date(scheduledStart.getTime() + 15 * 60 * 1000);
        if (now > graceCutoff) {
          computedStatus = 'LATE';
        }
      }
    }

    // Normalize today's date
    const today = normalizeDate(now);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Find or create today's AttendanceSession for this class / subject / timetable session
    let attendanceSession = await prisma.attendanceSession.findFirst({
      where: {
        instituteId,
        classId: resolvedClassId,
        ...(timetableSession?.id
          ? { timetableSessionId: timetableSession.id }
          : resolvedSubjectId
          ? { subjectId: resolvedSubjectId }
          : {}),
        date: {
          gte: today,
          lt: tomorrow,
        },
      },
    });

    if (!attendanceSession) {
      const currentYear = await prisma.academicYear.findFirst({
        where: { instituteId, isCurrent: true },
        select: { id: true },
      });

      attendanceSession = await prisma.attendanceSession.create({
        data: {
          instituteId,
          academicYearId: currentYear?.id || null,
          classId: resolvedClassId,
          subjectId: resolvedSubjectId,
          teacherId: resolvedTeacherId,
          timetableSessionId: timetableSession?.id || null,
          date: today,
          notes: 'Auto-created from Zoom Live Class join',
          createdBy: userId,
        },
      });
    }

    // Prevent duplicates: preserve earliest joinedAt (markedAt) if student clicks again
    const existingRecord = await prisma.attendanceRecord.findUnique({
      where: {
        attendanceSessionId_studentId: {
          attendanceSessionId: attendanceSession.id,
          studentId: student.id,
        },
      },
    });

    if (existingRecord) {
      return res.status(200).json({
        success: true,
        message: 'Attendance already marked for this live session.',
        data: {
          attendanceSessionId: attendanceSession.id,
          status: existingRecord.status,
          markedVia: existingRecord.remark?.toLowerCase().includes('zoom') ? 'zoom_link' : 'manual',
          joinedAt: existingRecord.markedAt,
          alreadyMarked: true,
          meetingUrl: verifiedMeetingUrl,
        },
      });
    }

    const timeLabel = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const createdRecord = await prisma.attendanceRecord.create({
      data: {
        attendanceSessionId: attendanceSession.id,
        studentId: student.id,
        status: computedStatus,
        remark: `Joined via Zoom Live Class at ${timeLabel}`,
        markedAt: now,
      },
    });

    return res.status(200).json({
      success: true,
      message:
        computedStatus === 'LATE'
          ? 'Attendance marked as Late (Zoom Live Class).'
          : 'Attendance marked as Present (Zoom Live Class).',
      data: {
        attendanceSessionId: attendanceSession.id,
        status: createdRecord.status,
        markedVia: 'zoom_link',
        joinedAt: createdRecord.markedAt,
        alreadyMarked: false,
        meetingUrl: verifiedMeetingUrl,
      },
    });
  } catch (error) {
    console.error('Error in joinLiveClassAttendance:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 11. EXPORT ATTENDANCE REGISTER (GET /api/attendance/export-register)
// =========================================================================
export const exportAttendanceRegister = async (req, res) => {
  try {
    const instituteId = req.instituteId;
    const { classId, subjectId, academicYearId, scope = 'monthly', date, month } = req.query;

    if (!classId) {
      return res.status(400).json({ success: false, message: 'Class ID is required for export.' });
    }

    const parsedClassId = parseInt(classId, 10);
    const parsedSubjectId = subjectId ? parseInt(subjectId, 10) : null;
    const parsedAcademicYearId = academicYearId ? parseInt(academicYearId, 10) : null;

    const [targetClass, institute] = await Promise.all([
      prisma.class.findFirst({
        where: { id: parsedClassId, instituteId },
        select: {
          id: true,
          name: true,
          section: true,
          academicYearId: true,
          academicYear: { select: { id: true, name: true } },
        },
      }),
      prisma.institute.findUnique({
        where: { id: instituteId },
        select: {
          id: true,
          name: true,
          logo: true,
          address: true,
          phone: true,
          email: true,
          updatedAt: true,
        },
      }),
    ]);

    if (!targetClass) {
      return res.status(404).json({ success: false, message: 'Class not found.' });
    }

    let academicYearName = targetClass.academicYear?.name || null;
    if (parsedAcademicYearId) {
      const selectedYear = await prisma.academicYear.findFirst({
        where: { id: parsedAcademicYearId, instituteId },
        select: { name: true },
      });
      if (selectedYear?.name) academicYearName = selectedYear.name;
    } else if (!academicYearName) {
      const currentYear = await prisma.academicYear.findFirst({
        where: { instituteId, isCurrent: true },
        select: { name: true },
      });
      academicYearName = currentYear?.name || null;
    }

    // Determine date range
    let startDate;
    let endDate;
    let periodLabel = '';

    if (scope === 'daily') {
      const target = normalizeDate(date || new Date());
      startDate = target;
      endDate = new Date(target);
      endDate.setUTCHours(23, 59, 59, 999);
      periodLabel = target.toISOString().split('T')[0];
    } else {
      // Monthly scope (YYYY-MM)
      const now = new Date();
      const [yStr, mStr] = (month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`).split('-');
      const year = parseInt(yStr, 10) || now.getFullYear();
      const mon = (parseInt(mStr, 10) || now.getMonth() + 1) - 1;
      startDate = new Date(Date.UTC(year, mon, 1, 0, 0, 0, 0));
      endDate = new Date(Date.UTC(year, mon + 1, 0, 23, 59, 59, 999));
      periodLabel = `${year}-${String(mon + 1).padStart(2, '0')}`;
    }

    // Enrolled students
    let enrollments = await prisma.studentEnrollment.findMany({
      where: { instituteId, classId: parsedClassId, status: 'ACTIVE' },
      include: {
        student: {
          select: { id: true, name: true, firstName: true, lastName: true, rollNo: true, admissionNumber: true },
        },
      },
      orderBy: { student: { name: 'asc' } },
    });

    if (enrollments.length === 0) {
      const directStudents = await prisma.student.findMany({
        where: { instituteId, classId: parsedClassId },
        select: { id: true, name: true, firstName: true, lastName: true, rollNo: true, admissionNumber: true },
        orderBy: { name: 'asc' },
      });
      enrollments = directStudents.map((st) => ({
        studentId: st.id,
        rollNo: st.rollNo || st.admissionNumber,
        student: st,
      }));
    }

    // Fetch sessions & records in range
    const sessions = await prisma.attendanceSession.findMany({
      where: {
        instituteId,
        classId: parsedClassId,
        ...(parsedSubjectId ? { subjectId: parsedSubjectId } : {}),
        date: { gte: startDate, lte: endDate },
      },
      include: {
        records: true,
      },
      orderBy: { date: 'desc' },
    });

    const rows = enrollments.map((enr) => {
      const st = enr.student;
      let present = 0;
      let absent = 0;
      let late = 0;
      let excused = 0;
      let zoomCount = 0;
      let manualCount = 0;
      let consecutiveAbsences = 0;
      let streakBroken = false;

      for (const sess of sessions) {
        const rec = sess.records.find((r) => r.studentId === st.id);
        if (!rec) continue;

        if (rec.status === 'PRESENT') present++;
        else if (rec.status === 'ABSENT') absent++;
        else if (rec.status === 'LATE') late++;
        else if (rec.status === 'EXCUSED') excused++;

        if (rec.remark?.toLowerCase().includes('zoom')) zoomCount++;
        else manualCount++;

        if (!streakBroken) {
          if (rec.status === 'ABSENT') consecutiveAbsences++;
          else streakBroken = true;
        }
      }

      const totalRecorded = present + absent + late + excused;
      const attendanceRate =
        totalRecorded > 0 ? Math.round(((present + late) / totalRecorded) * 100) : 0;
      const joinedVia =
        zoomCount > 0 && manualCount > 0
          ? 'Manual / Zoom'
          : zoomCount > 0
          ? 'Zoom'
          : manualCount > 0
          ? 'Manual'
          : 'N/A';

      return {
        studentId: st.id,
        rollNo: enr.rollNo || st.rollNo || st.admissionNumber || 'N/A',
        name: st.name || `${st.firstName || ''} ${st.lastName || ''}`.trim() || 'Student',
        presentCount: present,
        absentCount: absent,
        lateCount: late,
        excusedCount: excused,
        totalSessions: totalRecorded,
        attendanceRate,
        consecutiveAbsences,
        isLowAttendance: (totalRecorded > 0 && attendanceRate < 75) || consecutiveAbsences >= 3,
        joinedVia,
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        institute: institute || null,
        academicYearName: academicYearName || null,
        className: `${targetClass.name}${targetClass.section ? ` (${targetClass.section})` : ''}`,
        scope,
        periodLabel,
        totalClassSessions: sessions.length,
        rows,
      },
    });
  } catch (error) {
    console.error('Error in exportAttendanceRegister:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
