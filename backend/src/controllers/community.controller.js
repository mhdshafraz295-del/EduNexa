import fs from 'fs';
import path from 'path';
import mime from 'mime-types';
import prisma from '../config/prisma.js';
import {
  COMMUNITY_MEDIA_TTL_MS,
  GROUP_CHAT_MEDIA_TTL_MS,
  COMMUNITY_UPLOADS_ROOT,
  AVATARS_UPLOADS_ROOT,
  buildCommunityR2Key,
  safeUnlinkCommunityMedia,
} from '../services/communityMediaCleanup.service.js';
import {
  isR2Configured,
  uploadToR2,
  getObjectFromR2,
} from '../services/storage/r2Storage.service.js';
import {
  touchUserPresence,
  setGroupTyping,
  getGroupTypingUsers,
} from '../services/chatPresence.service.js';
import {
  getDailyQuizScoreMap,
  getDailyChallengeForUser,
  recordDailyChallengeAttempt,
  addDailyChallengeQuestion,
  bulkSetDailyChallengeQuestions,
  deleteDailyChallengeQuestion,
} from '../services/dailyChallenge.service.js';

function serializeGroupPoll(poll, currentUserId = null) {
  if (!poll) return null;
  const votes = Array.isArray(poll.votes) ? poll.votes : [];
  const voterSet = new Set(votes.map((v) => v.userId));
  const selectedOptionIds = [];

  const options = (poll.options || [])
    .slice()
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((opt) => {
      const optVotes = votes.filter((v) => v.optionId === opt.id);
      const hasVoted = Boolean(currentUserId && optVotes.some((v) => v.userId === currentUserId));
      if (hasVoted) selectedOptionIds.push(opt.id);
      return {
        id: opt.id,
        text: opt.text,
        order: opt.order,
        voteCount: optVotes.length,
        hasVoted,
      };
    });

  return {
    id: poll.id,
    question: poll.question,
    allowMultiple: Boolean(poll.allowMultiple),
    expiresAt: poll.expiresAt || null,
    createdAt: poll.createdAt,
    totalVotes: votes.length,
    totalVoters: voterSet.size,
    selectedOptionIds,
    options,
  };
}

function getStrictInstituteId(req) {
  const id = Number(req.user?.instituteId || req.instituteId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function isInstituteAdminOrTeacher(user) {
  const role = String(user?.role || '').toUpperCase();
  return role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'TEACHER';
}

function isInstituteAdmin(user) {
  const role = String(user?.role || '').toUpperCase();
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

const USER_PROFILE_SELECT = {
  id: true,
  username: true,
  role: true,
  avatarUrl: true,
  student: { select: { name: true, firstName: true, lastName: true, studentId: true } },
  teacher: { select: { name: true } },
  parent: { select: { name: true } },
};

function formatSender(u) {
  if (!u) return { id: null, name: 'Member', role: 'MEMBER', avatarUrl: null };
  const name =
    u.student?.name ||
    [u.student?.firstName, u.student?.lastName].filter(Boolean).join(' ') ||
    u.teacher?.name ||
    u.parent?.name ||
    u.username ||
    'Member';
  return {
    id: u.id,
    name,
    role: u.role,
    avatarUrl: u.avatarUrl || null,
    studentId: u.student?.studentId || null,
  };
}

function computeHoursLeft(expiresAt, maxHours = 168) {
  if (!expiresAt) return null;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 0;
  return Math.min(maxHours, Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000))));
}

function classifyMediaType(mimetype, originalName) {
  const cleanMime = String(mimetype || '').split(';')[0].trim().toLowerCase();
  const name = (originalName || '').toLowerCase();
  if (cleanMime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/.test(name)) return 'IMAGE';
  if (
    cleanMime.startsWith('audio/') ||
    cleanMime === 'video/webm' ||
    /\.(webm|ogg|mp3|m4a|wav|aac|mp4)$/.test(name)
  ) {
    return 'AUDIO';
  }
  if (cleanMime === 'application/pdf' || name.endsWith('.pdf')) return 'PDF';
  return 'FILE';
}

async function persistCommunityFileToR2(category, instituteId, localFilePath, mimeType) {
  if (!isR2Configured() || !localFilePath || !fs.existsSync(localFilePath)) return;
  try {
    const buffer = fs.readFileSync(localFilePath);
    const key = buildCommunityR2Key(category, instituteId, path.basename(localFilePath));
    const cleanContentType = String(mimeType || '').split(';')[0].trim() || mime.lookup(localFilePath) || 'application/octet-stream';
    await uploadToR2({ buffer, key, contentType: cleanContentType });
  } catch (err) {
    console.warn(`[Community] R2 mirror upload failed (${category}):`, err.message);
  }
}

function summarizeReactions(reactions = [], currentUserId = null) {
  const map = new Map();
  for (const r of reactions) {
    if (!r?.emoji) continue;
    if (!map.has(r.emoji)) {
      map.set(r.emoji, { emoji: r.emoji, count: 0, reactedByMe: false });
    }
    const entry = map.get(r.emoji);
    entry.count += 1;
    if (currentUserId && r.userId === currentUserId) {
      entry.reactedByMe = true;
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

// =========================================================================
// 1. GROUPS CRUD & GROUP AVATAR (STRICTLY TENANT-SCOPED + LIVE ENROLLMENT)
// =========================================================================

/**
 * Compute live active classIds & subjectIds for a Student, Teacher, or Parent strictly within instituteId.
 * Never trusts stale GroupMember rows alone when a group is tied to a subjectId or classId.
 */
async function getUserActiveScope(instituteId, user) {
  const classIds = new Set();
  const subjectIds = new Set();
  const role = String(user?.role || '').toUpperCase();

  if (role === 'STUDENT') {
    const st = await prisma.student.findFirst({
      where: { userId: user.id, instituteId, approvalStatus: 'ACTIVE' },
      select: {
        classId: true,
        studentEnrollments: {
          where: { instituteId, status: 'ACTIVE' },
          select: { classId: true },
        },
        studentSubjects: {
          where: { instituteId },
          select: { subjectId: true },
        },
      },
    });
    if (st) {
      if (st.classId) classIds.add(st.classId);
      for (const e of st.studentEnrollments || []) {
        if (e.classId) classIds.add(e.classId);
      }
      for (const s of st.studentSubjects || []) {
        if (s.subjectId) subjectIds.add(s.subjectId);
      }
    }
  } else if (role === 'TEACHER') {
    const teacher = await prisma.teacher.findFirst({
      where: { userId: user.id, instituteId },
      select: {
        id: true,
        classes: { where: { instituteId }, select: { id: true } },
        teacherAssignments: {
          where: { instituteId },
          select: { classId: true, subjectId: true },
        },
      },
    });
    if (teacher) {
      for (const c of teacher.classes || []) {
        if (c.id) classIds.add(c.id);
      }
      for (const ta of teacher.teacherAssignments || []) {
        if (ta.classId) classIds.add(ta.classId);
        if (ta.subjectId) subjectIds.add(ta.subjectId);
      }
    }
  } else if (role === 'PARENT') {
    const parent = await prisma.parent.findFirst({
      where: { userId: user.id, instituteId },
      select: {
        students: {
          select: {
            student: {
              select: {
                instituteId: true,
                approvalStatus: true,
                classId: true,
                studentEnrollments: {
                  where: { instituteId, status: 'ACTIVE' },
                  select: { classId: true },
                },
                studentSubjects: {
                  where: { instituteId },
                  select: { subjectId: true },
                },
              },
            },
          },
        },
      },
    });
    for (const link of parent?.students || []) {
      const child = link.student;
      if (!child || child.instituteId !== instituteId || child.approvalStatus !== 'ACTIVE') continue;
      if (child.classId) classIds.add(child.classId);
      for (const e of child.studentEnrollments || []) {
        if (e.classId) classIds.add(e.classId);
      }
      for (const s of child.studentSubjects || []) {
        if (s.subjectId) subjectIds.add(s.subjectId);
      }
    }
  }

  return { classIds, subjectIds };
}

function isUserEligibleForGroup(instituteId, group, user, scope, hasExplicitMembership) {
  if (!group || group.instituteId !== instituteId) return false;
  if (isInstituteAdmin(user)) return true;

  // Group creator (e.g., Teacher who created the group) retains access within same institute
  if (group.createdById === user.id) return true;

  // Strict Subject enrollment check (if group has subjectId, user MUST be actively enrolled/assigned to that subjectId)
  if (group.subjectId) {
    if (!scope.subjectIds.has(group.subjectId)) return false;
    if (group.classId && !scope.classIds.has(group.classId)) return false;
    return true;
  }

  // Strict Class/Batch enrollment check (if group has classId and no subjectId)
  if (group.classId) {
    return scope.classIds.has(group.classId);
  }

  // Unscoped/manual group (e.g., Noticeboard or Alumni): require explicit GroupMember row in same institute
  return Boolean(hasExplicitMembership);
}

/**
 * Strict multi-tenant + live Subject/Class enrollment guard for every group endpoint.
 * Never trusts stale GroupMember rows if the user is no longer enrolled in the group's subjectId/classId.
 */
async function assertGroupAccess(instituteId, groupId, user) {
  const group = await prisma.group.findFirst({ where: { id: groupId, instituteId } });
  if (!group) {
    return { errorStatus: 404, errorMessage: 'Group not found in your institute.', group: null };
  }
  if (isInstituteAdmin(user)) {
    return { errorStatus: null, errorMessage: null, group };
  }

  const [scope, membership] = await Promise.all([
    getUserActiveScope(instituteId, user),
    prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: user.id } },
      select: { id: true, instituteId: true },
    }),
  ]);

  const hasExplicitMembership = Boolean(membership && membership.instituteId === instituteId);
  const eligible = isUserEligibleForGroup(instituteId, group, user, scope, hasExplicitMembership);

  if (!eligible) {
    return {
      errorStatus: 403,
      errorMessage: 'Access denied. You are not actively enrolled in this subject/class group.',
      group: null,
    };
  }

  return { errorStatus: null, errorMessage: null, group };
}

export async function listGroups(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    const userId = req.user.id;
    const adminUser = isInstituteAdmin(req.user);

    const [scope, allInstituteGroups] = await Promise.all([
      adminUser ? Promise.resolve(null) : getUserActiveScope(instituteId, req.user),
      prisma.group.findMany({
        where: { instituteId },
        include: {
          class: { select: { id: true, name: true, section: true } },
          subject: { select: { id: true, name: true, code: true } },
          _count: { select: { members: true } },
          members: {
            where: { userId, instituteId },
            select: { id: true, role: true, lastReadAt: true },
          },
          messages: {
            where: { instituteId, status: { in: ['APPROVED', 'PENDING'] } },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { sender: { select: USER_PROFILE_SELECT } },
          },
        },
        orderBy: [{ type: 'asc' }, { updatedAt: 'desc' }],
      }),
    ]);

    // Strictly filter groups by LIVE subjectId/classId enrollment (or explicit membership for unscoped groups)
    const groups = adminUser
      ? allInstituteGroups
      : allInstituteGroups.filter((g) =>
          isUserEligibleForGroup(instituteId, g, req.user, scope, Boolean(g.members?.length))
        );

    // Compute unread counts efficiently
    const enriched = await Promise.all(
      groups.map(async (g) => {
        const myMembership = g.members?.[0] || null;
        const lastReadAt = myMembership?.lastReadAt || null;
        const unreadCount = await prisma.groupMessage.count({
          where: {
            instituteId,
            groupId: g.id,
            status: { in: ['APPROVED', 'PENDING'] },
            senderId: { not: userId },
            ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
          },
        });
        const lastMsg = g.messages?.[0] || null;
        return {
          id: g.id,
          name: g.name,
          type: g.type,
          description: g.description,
          avatarUrl: g.avatarUrl,
          classId: g.classId || null,
          className: g.class ? `${g.class.name}${g.class.section ? ` (${g.class.section})` : ''}` : null,
          subjectId: g.subjectId || null,
          subjectName: g.subject ? `${g.subject.name}${g.subject.code ? ` (${g.subject.code})` : ''}` : null,
          requireApproval: g.requireApproval,
          allowReplies: g.allowReplies,
          isAdminOnly: Boolean(g.isAdminOnly),
          slowModeSeconds: g.slowModeSeconds || 0,
          memberCount: g._count?.members || 0,
          unreadCount,
          lastMessage: lastMsg
            ? {
                id: lastMsg.id,
                content: lastMsg.content,
                mediaType: lastMsg.mediaType,
                mediaExpired: lastMsg.mediaExpired,
                createdAt: lastMsg.createdAt,
                senderName: formatSender(lastMsg.sender).name,
              }
            : null,
          updatedAt: g.updatedAt,
        };
      })
    );

    const totalUnread = enriched.reduce((sum, g) => sum + (g.unreadCount || 0), 0);
    res.json({ success: true, data: enriched, totalUnread });
  } catch (error) {
    console.error('[Community] listGroups error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to load community groups.' });
  }
}

/**
 * Bulk auto-enroll ONLY actively enrolled students & assigned teachers matching instituteId + classId/subjectId,
 * AND prune stale GroupMember rows for users who are no longer enrolled in that subject/class.
 */
async function syncGroupMembersForScope(instituteId, group) {
  const { id: groupId, classId, subjectId, createdById } = group;
  if (!classId && !subjectId) {
    const totalMembers = await prisma.groupMember.count({ where: { groupId, instituteId } });
    return { addedCount: 0, removedCount: 0, totalMembers };
  }

  const studentWhere = {
    instituteId,
    approvalStatus: 'ACTIVE',
    AND: [],
  };

  if (classId) {
    studentWhere.AND.push({
      OR: [
        { classId },
        { studentEnrollments: { some: { classId, instituteId, status: 'ACTIVE' } } },
      ],
    });
  }

  // STRICT subject enrollment check: ONLY students explicitly enrolled in this exact subjectId
  if (subjectId) {
    studentWhere.AND.push({
      studentSubjects: { some: { subjectId, instituteId } },
    });
  }

  const [matchingStudents, matchingTeacherAssignments] = await Promise.all([
    prisma.student.findMany({
      where: studentWhere,
      select: { userId: true },
    }),
    prisma.teacherAssignment.findMany({
      where: {
        instituteId,
        ...(classId ? { classId } : {}),
        ...(subjectId ? { subjectId } : {}),
      },
      select: { teacher: { select: { userId: true } } },
    }),
  ]);

  const memberRows = [];
  const eligibleUserIds = new Set();
  if (createdById) eligibleUserIds.add(createdById);

  for (const ta of matchingTeacherAssignments) {
    const uid = ta.teacher?.userId;
    if (uid && !eligibleUserIds.has(uid)) {
      eligibleUserIds.add(uid);
      memberRows.push({ instituteId, groupId, userId: uid, role: 'MODERATOR' });
    }
  }

  for (const st of matchingStudents) {
    if (st.userId && !eligibleUserIds.has(st.userId)) {
      eligibleUserIds.add(st.userId);
      memberRows.push({ instituteId, groupId, userId: st.userId, role: 'MEMBER' });
    }
  }

  // Prune stale GroupMember rows (keep ADMIN members & newly verified eligible users)
  const pruned = await prisma.groupMember.deleteMany({
    where: {
      instituteId,
      groupId,
      role: { not: 'ADMIN' },
      userId: { notIn: Array.from(eligibleUserIds) },
    },
  });

  let addedCount = 0;
  if (memberRows.length > 0) {
    const result = await prisma.groupMember.createMany({
      data: memberRows,
      skipDuplicates: true,
    });
    addedCount = result.count || 0;
  }

  const totalMembers = await prisma.groupMember.count({ where: { groupId, instituteId } });
  return { addedCount, removedCount: pruned.count || 0, totalMembers };
}

export async function createGroup(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!isInstituteAdminOrTeacher(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Institute Admins or Teachers can create groups.' });
    }

    const { name, type = 'BATCH', description = '', classId, subjectId, requireApproval, allowReplies = true } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Group name is required.' });
    }

    const validType = ['NOTICEBOARD', 'BATCH', 'ALUMNI'].includes(String(type).toUpperCase())
      ? String(type).toUpperCase()
      : 'BATCH';

    const parsedClassId = classId && !isNaN(parseInt(classId, 10)) ? parseInt(classId, 10) : null;
    const parsedSubjectId = subjectId && !isNaN(parseInt(subjectId, 10)) ? parseInt(subjectId, 10) : null;

    // Verify class & subject belong strictly to instituteId
    if (parsedClassId) {
      const cls = await prisma.class.findFirst({ where: { id: parsedClassId, instituteId }, select: { id: true } });
      if (!cls) return res.status(404).json({ success: false, message: 'Selected class/batch not found in your institute.' });
    }
    if (parsedSubjectId) {
      const sub = await prisma.subject.findFirst({ where: { id: parsedSubjectId, instituteId }, select: { id: true } });
      if (!sub) return res.status(404).json({ success: false, message: 'Selected subject not found in your institute.' });
    }

    // Default requireApproval: false so group members can chat immediately (Admin can enable moderation per group)
    const finalRequireApproval =
      requireApproval === true || requireApproval === 'true';

    const group = await prisma.group.create({
      data: {
        instituteId,
        name: String(name).trim(),
        type: validType,
        description: description ? String(description).trim() : null,
        classId: parsedClassId,
        subjectId: parsedSubjectId,
        requireApproval: finalRequireApproval,
        allowReplies: allowReplies !== false && allowReplies !== 'false',
        createdById: req.user.id,
        members: {
          create: {
            instituteId,
            userId: req.user.id,
            role: 'ADMIN',
            lastReadAt: new Date(),
          },
        },
      },
    });

    // Bulk auto-enroll matching students & teachers immediately
    const syncResult = await syncGroupMembersForScope(instituteId, group);

    res.status(201).json({
      success: true,
      data: { ...group, memberCount: syncResult.totalMembers },
      message:
        syncResult.addedCount > 0
          ? `Group created & ${syncResult.addedCount} enrolled members added automatically!`
          : 'Group created successfully.',
    });
  } catch (error) {
    console.error('[Community] createGroup error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to create group.' });
  }
}

export async function updateGroup(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!isInstituteAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Institute Admins can edit groups.' });
    }

    const groupId = parseInt(req.params.id, 10);
    const existing = await prisma.group.findFirst({ where: { id: groupId, instituteId } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Group not found in your institute.' });
    }

    const { name, type, description, classId, subjectId, requireApproval, allowReplies } = req.body;
    const data = {};
    if (name && String(name).trim()) data.name = String(name).trim();
    if (type && ['NOTICEBOARD', 'BATCH', 'ALUMNI'].includes(String(type).toUpperCase())) {
      data.type = String(type).toUpperCase();
    }
    if (description !== undefined) data.description = description ? String(description).trim() : null;
    if (classId !== undefined) {
      const parsedClassId = classId && !isNaN(parseInt(classId, 10)) ? parseInt(classId, 10) : null;
      if (parsedClassId) {
        const cls = await prisma.class.findFirst({ where: { id: parsedClassId, instituteId }, select: { id: true } });
        if (!cls) return res.status(404).json({ success: false, message: 'Selected class/batch not found.' });
      }
      data.classId = parsedClassId;
    }
    if (subjectId !== undefined) {
      const parsedSubjectId = subjectId && !isNaN(parseInt(subjectId, 10)) ? parseInt(subjectId, 10) : null;
      if (parsedSubjectId) {
        const sub = await prisma.subject.findFirst({ where: { id: parsedSubjectId, instituteId }, select: { id: true } });
        if (!sub) return res.status(404).json({ success: false, message: 'Selected subject not found.' });
      }
      data.subjectId = parsedSubjectId;
    }
    if (requireApproval !== undefined) {
      data.requireApproval = requireApproval !== false && requireApproval !== 'false';
    }
    if (allowReplies !== undefined) {
      data.allowReplies = allowReplies !== false && allowReplies !== 'false';
    }

    const updated = await prisma.group.update({
      where: { id: existing.id },
      data,
    });

    const syncResult = await syncGroupMembersForScope(instituteId, updated);

    res.json({
      success: true,
      data: { ...updated, memberCount: syncResult.totalMembers },
      message:
        syncResult.addedCount > 0
          ? `Group updated & ${syncResult.addedCount} new members synced.`
          : 'Group updated.',
    });
  } catch (error) {
    console.error('[Community] updateGroup error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to update group.' });
  }
}

export async function syncGroupMembers(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!isInstituteAdminOrTeacher(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Admins or Teachers can sync members.' });
    }

    const groupId = parseInt(req.params.id, 10);
    const group = await prisma.group.findFirst({ where: { id: groupId, instituteId } });
    if (!group) {
      return res.status(404).json({ success: false, message: 'Group not found in your institute.' });
    }

    const result = await syncGroupMembersForScope(instituteId, group);
    res.json({
      success: true,
      data: result,
      message:
        result.addedCount > 0
          ? `Synced! Added ${result.addedCount} newly enrolled member${result.addedCount === 1 ? '' : 's'} (${result.totalMembers} total).`
          : `All enrolled students are already in this group (${result.totalMembers} total).`,
    });
  } catch (error) {
    console.error('[Community] syncGroupMembers error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to sync group members.' });
  }
}

export async function deleteGroup(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!isInstituteAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Institute Admins can delete groups.' });
    }

    const groupId = parseInt(req.params.id, 10);
    const existing = await prisma.group.findFirst({
      where: { id: groupId, instituteId },
      include: { messages: { where: { mediaUrl: { not: null } }, select: { mediaUrl: true } } },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Group not found in your institute.' });
    }

    // Clean up physical media files in this group before cascade delete
    for (const m of existing.messages) {
      safeUnlinkCommunityMedia(m.mediaUrl);
    }

    await prisma.group.delete({ where: { id: existing.id } });
    res.json({ success: true, message: 'Group deleted successfully.' });
  } catch (error) {
    console.error('[Community] deleteGroup error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to delete group.' });
  }
}

async function canManageGroupDp(instituteId, group, user) {
  if (isInstituteAdmin(user)) return true;
  if (group.createdById === user.id) return true;
  const role = String(user?.role || '').toUpperCase();
  if (role === 'TEACHER') {
    const membership = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: user.id } },
      select: { role: true },
    });
    if (membership && (membership.role === 'ADMIN' || membership.role === 'MODERATOR')) {
      return true;
    }
    if (group.classId || group.subjectId) {
      const teacher = await prisma.teacher.findFirst({
        where: { userId: user.id, instituteId },
        select: { id: true },
      });
      if (teacher) {
        const assignment = await prisma.teacherAssignment.findFirst({
          where: {
            instituteId,
            teacherId: teacher.id,
            ...(group.classId ? { classId: group.classId } : {}),
            ...(group.subjectId ? { subjectId: group.subjectId } : {}),
          },
          select: { id: true },
        });
        if (assignment) return true;
      }
    }
  }
  return false;
}

export async function uploadGroupAvatar(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Avatar image file is required.' });
    }

    const groupId = parseInt(req.params.id, 10);
    const existing = await prisma.group.findFirst({ where: { id: groupId, instituteId } });
    if (!existing) {
      try { fs.unlinkSync(req.file.path); } catch {}
      return res.status(404).json({ success: false, message: 'Group not found in your institute.' });
    }

    const allowed = await canManageGroupDp(instituteId, existing, req.user);
    if (!allowed) {
      try { fs.unlinkSync(req.file.path); } catch {}
      return res.status(403).json({
        success: false,
        message: 'Only Institute Admins or the assigned Teacher can update this group DP.',
      });
    }

    // Store compressed circular DP directly in DB as Base64 Data URL (survives Railway ephemeral redeploys)
    const buffer = fs.readFileSync(req.file.path);
    const mime = req.file.mimetype || 'image/webp';
    const avatarUrl = `data:${mime};base64,${buffer.toString('base64')}`;
    try { fs.unlinkSync(req.file.path); } catch {}

    const updated = await prisma.group.update({
      where: { id: existing.id },
      data: { avatarUrl },
    });

    res.json({ success: true, data: { avatarUrl: updated.avatarUrl }, message: 'Group DP updated.' });
  } catch (error) {
    if (req.file) try { fs.unlinkSync(req.file.path); } catch {}
    console.error('[Community] uploadGroupAvatar error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to upload group DP.' });
  }
}

export async function removeGroupAvatar(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const existing = await prisma.group.findFirst({ where: { id: groupId, instituteId } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Group not found in your institute.' });
    }

    const allowed = await canManageGroupDp(instituteId, existing, req.user);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: 'Only Institute Admins or the assigned Teacher can remove this group DP.',
      });
    }

    await prisma.group.update({
      where: { id: existing.id },
      data: { avatarUrl: null },
    });

    res.json({ success: true, data: { avatarUrl: null }, message: 'Group DP removed.' });
  } catch (error) {
    console.error('[Community] removeGroupAvatar error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to remove group DP.' });
  }
}

// =========================================================================
// 2. GROUP MESSAGES (PAGINATION, SWIPE-TO-REPLY, MODERATION, 48H MEDIA)
// =========================================================================

export async function markGroupRead(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }

    const now = new Date();
    await prisma.groupMember.upsert({
      where: { groupId_userId: { groupId, userId: req.user.id } },
      create: {
        instituteId,
        groupId,
        userId: req.user.id,
        role: isInstituteAdmin(req.user) ? 'ADMIN' : 'MEMBER',
        lastReadAt: now,
      },
      update: { lastReadAt: now },
    });

    res.json({ success: true, data: { groupId, lastReadAt: now } });
  } catch (error) {
    console.error('[Community] markGroupRead error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to mark group as read.' });
  }
}

export async function getGroupMessages(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }
    const group = access.group;

    const userId = req.user.id;
    touchUserPresence(userId);
    const isMod = isInstituteAdminOrTeacher(req.user);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 40, 10), 100);
    const cursorId = req.query.cursor ? parseInt(req.query.cursor, 10) : null;

    // Capture previous lastReadAt BEFORE updating so initial open can compute unread divider accurately
    const existingMember = !cursorId
      ? await prisma.groupMember.findUnique({
          where: { groupId_userId: { groupId, userId } },
          select: { lastReadAt: true },
        })
      : null;
    const previousLastReadAt = existingMember?.lastReadAt || null;

    // Update lastReadAt cleanly on open
    await prisma.groupMember.upsert({
      where: { groupId_userId: { groupId, userId } },
      create: {
        instituteId,
        groupId,
        userId,
        role: isInstituteAdmin(req.user) ? 'ADMIN' : isMod ? 'MODERATOR' : 'MEMBER',
        lastReadAt: new Date(),
      },
      update: { lastReadAt: new Date() },
    });

    const whereClause = {
      instituteId,
      groupId,
      ...(cursorId ? { id: { lt: cursorId } } : {}),
      status: { in: ['APPROVED', 'PENDING'] },
    };

    const rawMessages = await prisma.groupMessage.findMany({
      where: whereClause,
      include: {
        sender: { select: USER_PROFILE_SELECT },
        replyTo: {
          include: { sender: { select: USER_PROFILE_SELECT } },
        },
        reactions: {
          where: { instituteId },
          select: { emoji: true, userId: true },
        },
        poll: {
          include: {
            options: { orderBy: { order: 'asc' } },
            votes: { select: { optionId: true, userId: true } },
          },
        },
      },
      orderBy: { id: 'desc' },
      take: limit + 1,
    });

    const hasMore = rawMessages.length > limit;
    const pageRows = hasMore ? rawMessages.slice(0, limit) : rawMessages;
    const ordered = pageRows.reverse();
    const nextCursor = hasMore && ordered.length > 0 ? ordered[0].id : null;

    const senderIds = ordered.map((m) => m.senderId).filter(Boolean);
    const quizScoreMap = await getDailyQuizScoreMap(instituteId, senderIds);

    const messages = ordered.map((m) => {
      const baseSender = formatSender(m.sender);
      const qStats = quizScoreMap.get(baseSender.id) || { dailyQuizScore: 0, dailyStreak: 0 };
      const sender = {
        ...baseSender,
        dailyQuizScore: qStats.dailyQuizScore,
        dailyStreak: qStats.dailyStreak,
      };
      const isDeleted = Boolean(m.isDeletedForAll);
      const isExpired =
        m.mediaExpired || (m.expiresAt && new Date(m.expiresAt).getTime() <= Date.now());
      return {
        id: m.id,
        groupId: m.groupId,
        content: isDeleted ? 'This message was deleted' : m.content,
        mediaUrl: isDeleted || isExpired ? null : m.mediaUrl,
        mediaType: isDeleted ? null : m.mediaType,
        mediaName: isDeleted ? null : m.mediaName,
        mediaExpired: isDeleted ? false : Boolean(isExpired && (m.mediaType || m.mediaExpired)),
        status: 'APPROVED',
        rejectionReason: null,
        expiresAt: isDeleted ? null : m.expiresAt,
        hoursLeft: !isDeleted && m.mediaUrl && !isExpired ? computeHoursLeft(m.expiresAt) : null,
        createdAt: m.createdAt,
        editedAt: isDeleted ? null : m.editedAt,
        isEdited: !isDeleted && Boolean(m.editedAt),
        isDeletedForAll: isDeleted,
        isMine: m.senderId === userId,
        sender,
        reactions: isDeleted ? [] : summarizeReactions(m.reactions || [], userId),
        poll: isDeleted ? null : serializeGroupPoll(m.poll, userId),
        replyTo:
          !isDeleted && m.replyTo
            ? {
                id: m.replyTo.id,
                content: m.replyTo.isDeletedForAll ? 'This message was deleted' : m.replyTo.content,
                mediaType: m.replyTo.isDeletedForAll ? null : m.replyTo.mediaType,
                mediaExpired: m.replyTo.mediaExpired,
                senderName: formatSender(m.replyTo.sender).name,
              }
            : null,
      };
    });

    // Compute unread divider metadata (only on initial page fetch, excluding own messages)
    let unreadCount = 0;
    let firstUnreadMessageId = null;
    if (!cursorId && existingMember) {
      const unreadMsgs = messages.filter(
        (m) =>
          !m.isMine &&
          (!previousLastReadAt || new Date(m.createdAt).getTime() > new Date(previousLastReadAt).getTime())
      );
      unreadCount = unreadMsgs.length;
      firstUnreadMessageId = unreadMsgs[0]?.id || null;
    }

    // Load pinned announcement message if set (strictly tenant-isolated)
    let pinnedMessage = null;
    if (group.pinnedMessageId) {
      const pinnedRow = await prisma.groupMessage.findFirst({
        where: { id: group.pinnedMessageId, groupId, instituteId, isDeletedForAll: false },
        include: { sender: { select: USER_PROFILE_SELECT } },
      });
      if (pinnedRow) {
        pinnedMessage = {
          id: pinnedRow.id,
          content: pinnedRow.content,
          mediaType: pinnedRow.mediaType,
          mediaName: pinnedRow.mediaName,
          senderName: formatSender(pinnedRow.sender).name,
          createdAt: pinnedRow.createdAt,
        };
      }
    }

    res.json({
      success: true,
      data: {
        group: {
          id: group.id,
          name: group.name,
          type: group.type,
          description: group.description,
          avatarUrl: group.avatarUrl,
          classId: group.classId || null,
          subjectId: group.subjectId || null,
          requireApproval: group.requireApproval,
          allowReplies: group.allowReplies,
          isAdminOnly: Boolean(group.isAdminOnly),
          slowModeSeconds: group.slowModeSeconds || 0,
          pinnedMessageId: pinnedMessage ? pinnedMessage.id : null,
          pinnedMessage,
        },
        messages,
        typingUsers: getGroupTypingUsers(instituteId, groupId, userId),
        unreadCount,
        firstUnreadMessageId,
        nextCursor,
        hasMore,
      },
    });
  } catch (error) {
    console.error('[Community] getGroupMessages error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to load messages.' });
  }
}

export async function postGroupMessage(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      if (req.file) try { fs.unlinkSync(req.file.path); } catch {}
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }
    const group = access.group;

    const userId = req.user.id;
    touchUserPresence(userId);
    const isAdminUser = isInstituteAdmin(req.user);
    const isStaff = isInstituteAdminOrTeacher(req.user);
    const content = (req.body.content || '').trim();
    const replyToId = req.body.replyToId ? parseInt(req.body.replyToId, 10) : null;

    if (!content && !req.file) {
      return res.status(400).json({ success: false, message: 'Message text or media attachment is required.' });
    }

    // Admin-Only Announcement Mode enforcement (strictly blocks non-moderators)
    if (group.isAdminOnly && !isStaff) {
      if (req.file) try { fs.unlinkSync(req.file.path); } catch {}
      return res.status(403).json({
        success: false,
        message: 'Only admins and teachers can send messages in this group.',
      });
    }

    // Slow Mode cooldown enforcement for non-moderators
    const slowModeSec = Number(group.slowModeSeconds) || 0;
    if (slowModeSec > 0 && !isStaff) {
      const lastSent = await prisma.groupMessage.findFirst({
        where: { instituteId, groupId, senderId: userId, isDeletedForAll: false },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      if (lastSent?.createdAt) {
        const elapsedMs = Date.now() - new Date(lastSent.createdAt).getTime();
        const cooldownMs = slowModeSec * 1000;
        if (elapsedMs < cooldownMs) {
          const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
          if (req.file) try { fs.unlinkSync(req.file.path); } catch {}
          return res.status(429).json({
            success: false,
            retryAfterSeconds,
            message: `Slow mode active. Please wait ${retryAfterSeconds} second${retryAfterSeconds === 1 ? '' : 's'}.`,
          });
        }
      }
    }

    // Noticeboard posting rule
    if (group.type === 'NOTICEBOARD' && !isStaff) {
      if (!group.allowReplies || !replyToId) {
        if (req.file) try { fs.unlinkSync(req.file.path); } catch {}
        return res.status(403).json({
          success: false,
          message: group.allowReplies
            ? 'Noticeboard is announcement-only. Swipe a notice to reply.'
            : 'Noticeboard is read-only for students.',
        });
      }
    }

    // Cross-tenant reply check
    if (replyToId) {
      const targetReply = await prisma.groupMessage.findFirst({
        where: { id: replyToId, groupId, instituteId },
        select: { id: true },
      });
      if (!targetReply) {
        if (req.file) try { fs.unlinkSync(req.file.path); } catch {}
        return res.status(404).json({ success: false, message: 'Quoted message not found in this group.' });
      }
    }

    const hasMedia = Boolean(req.file);
    const mediaUrl = hasMedia
      ? `/api/community/media/groups/${instituteId}/${path.basename(req.file.path)}`
      : null;
    const mediaType = hasMedia ? classifyMediaType(req.file.mimetype, req.file.originalname) : null;
    const mediaName = hasMedia ? req.file.originalname : null;

    // Always publish messages immediately as APPROVED (7-day retention for group media & voice notes)
    const now = new Date();
    const status = 'APPROVED';
    const expiresAt = hasMedia ? new Date(Date.now() + GROUP_CHAT_MEDIA_TTL_MS) : null;

    if (hasMedia && req.file?.path) {
      await persistCommunityFileToR2('groups', instituteId, req.file.path, req.file.mimetype);
    }

    const created = await prisma.groupMessage.create({
      data: {
        instituteId,
        groupId,
        senderId: userId,
        content: content || null,
        replyToId,
        mediaUrl,
        mediaType,
        mediaName,
        mediaExpired: false,
        status,
        reviewedById: userId,
        reviewedAt: now,
        expiresAt,
      },
      include: {
        sender: { select: USER_PROFILE_SELECT },
        replyTo: { include: { sender: { select: USER_PROFILE_SELECT } } },
      },
    });

    await prisma.group.update({
      where: { id: group.id },
      data: { updatedAt: now },
    });

    res.status(201).json({
      success: true,
      message:
        status === 'PENDING'
          ? 'Submitted for Admin approval before publishing.'
          : 'Message sent.',
      data: {
        id: created.id,
        groupId: created.groupId,
        content: created.content,
        mediaUrl: created.mediaUrl,
        mediaType: created.mediaType,
        mediaName: created.mediaName,
        mediaExpired: false,
        status: created.status,
        expiresAt: created.expiresAt,
        hoursLeft: created.mediaUrl ? computeHoursLeft(created.expiresAt) : null,
        createdAt: created.createdAt,
        isMine: true,
        sender: formatSender(created.sender),
        replyTo: created.replyTo
          ? {
              id: created.replyTo.id,
              content: created.replyTo.content,
              mediaType: created.replyTo.mediaType,
              mediaExpired: created.replyTo.mediaExpired,
              senderName: formatSender(created.replyTo.sender).name,
            }
          : null,
      },
    });
  } catch (error) {
    if (req.file) try { fs.unlinkSync(req.file.path); } catch {}
    console.error('[Community] postGroupMessage error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to send message.' });
  }
}

export async function deleteGroupMessage(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const msgId = parseInt(req.params.msgId, 10);
    const msg = await prisma.groupMessage.findFirst({
      where: { id: msgId, groupId, instituteId },
    });
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found in your institute.' });
    }
    if (msg.senderId !== req.user.id && !isInstituteAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this message.' });
    }

    if (msg.mediaUrl) safeUnlinkCommunityMedia(msg.mediaUrl);
    await prisma.groupMessage.update({
      where: { id: msg.id },
      data: {
        isDeletedForAll: true,
        content: 'This message was deleted',
        mediaUrl: null,
        mediaType: null,
        mediaName: null,
        expiresAt: null,
      },
    });
    // Clear pinnedMessageId on the group if the deleted message was pinned
    await prisma.group.updateMany({
      where: { id: groupId, instituteId, pinnedMessageId: msg.id },
      data: { pinnedMessageId: null },
    });
    res.json({
      success: true,
      message: 'Message deleted for everyone.',
      data: { id: msg.id, isDeletedForAll: true, content: 'This message was deleted' },
    });
  } catch (error) {
    console.error('[Community] deleteGroupMessage error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to delete message.' });
  }
}

const EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export async function editGroupMessage(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const msgId = parseInt(req.params.msgId, 10);
    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }

    const cleanContent = String(req.body?.content || '').trim();
    if (!cleanContent) {
      return res.status(400).json({ success: false, message: 'Message text cannot be empty.' });
    }

    const msg = await prisma.groupMessage.findFirst({
      where: { id: msgId, groupId, instituteId },
    });
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found in this group.' });
    }
    if (msg.senderId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only edit your own messages.' });
    }
    if (msg.isDeletedForAll) {
      return res.status(400).json({ success: false, message: 'Cannot edit a deleted message.' });
    }
    if (Date.now() - new Date(msg.createdAt).getTime() > EDIT_WINDOW_MS) {
      return res.status(400).json({ success: false, message: 'Messages can only be edited within 15 minutes of sending.' });
    }

    const now = new Date();
    const updated = await prisma.groupMessage.update({
      where: { id: msg.id },
      data: {
        content: cleanContent,
        editedAt: now,
      },
    });

    res.json({
      success: true,
      data: {
        id: updated.id,
        content: updated.content,
        editedAt: updated.editedAt,
        isEdited: true,
      },
    });
  } catch (error) {
    console.error('[Community] editGroupMessage error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to edit message.' });
  }
}

export async function updateGroupSettings(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    if (!isInstituteAdminOrTeacher(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Admins & Teachers can update group moderation settings.' });
    }

    const groupId = parseInt(req.params.id, 10);
    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }

    const data = {};
    if (req.body?.isAdminOnly !== undefined) {
      data.isAdminOnly = Boolean(req.body.isAdminOnly);
    }
    if (req.body?.slowModeSeconds !== undefined) {
      const parsed = parseInt(req.body.slowModeSeconds, 10);
      if (isNaN(parsed) || parsed < 0 || parsed > 300) {
        return res.status(400).json({ success: false, message: 'Slow mode must be between 0 and 300 seconds.' });
      }
      data.slowModeSeconds = parsed;
    }

    const updated = await prisma.group.update({
      where: { id: groupId },
      data,
      select: { id: true, isAdminOnly: true, slowModeSeconds: true },
    });

    res.json({
      success: true,
      data: {
        id: updated.id,
        isAdminOnly: Boolean(updated.isAdminOnly),
        slowModeSeconds: updated.slowModeSeconds || 0,
      },
    });
  } catch (error) {
    console.error('[Community] updateGroupSettings error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to update group settings.' });
  }
}

export async function pingGroupTyping(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }

    touchUserPresence(req.user.id);
    const displayName = req.user.name || req.user.username || 'Member';
    setGroupTyping(instituteId, groupId, req.user.id, displayName);
    res.json({ success: true });
  } catch (error) {
    console.error('[Community] pingGroupTyping error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to update typing status.' });
  }
}

export async function createGroupPoll(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }
    const group = access.group;
    const userId = req.user.id;
    const isStaff = isInstituteAdminOrTeacher(req.user);
    touchUserPresence(userId);

    // Enforce Admin-Only & Noticeboard rules
    if ((group.isAdminOnly || group.type === 'NOTICEBOARD') && !isStaff) {
      return res.status(403).json({
        success: false,
        message: 'Only admins and teachers can post in this group.',
      });
    }

    // Enforce Slow Mode cooldown for non-moderators
    const slowModeSec = Number(group.slowModeSeconds) || 0;
    if (slowModeSec > 0 && !isStaff) {
      const lastSent = await prisma.groupMessage.findFirst({
        where: { instituteId, groupId, senderId: userId, isDeletedForAll: false },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      if (lastSent?.createdAt) {
        const elapsedMs = Date.now() - new Date(lastSent.createdAt).getTime();
        const cooldownMs = slowModeSec * 1000;
        if (elapsedMs < cooldownMs) {
          const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
          return res.status(429).json({
            success: false,
            retryAfterSeconds,
            message: `Slow mode active. Please wait ${retryAfterSeconds} second${retryAfterSeconds === 1 ? '' : 's'}.`,
          });
        }
      }
    }

    const question = String(req.body?.question || '').trim();
    const rawOptions = Array.isArray(req.body?.options) ? req.body.options : [];
    const cleanOptions = rawOptions
      .map((o) => String(o || '').trim())
      .filter((o) => o.length > 0)
      .slice(0, 6);
    const allowMultiple = Boolean(req.body?.allowMultiple);

    if (!question || question.length > 255) {
      return res.status(400).json({ success: false, message: 'Poll question is required (max 255 chars).' });
    }
    if (cleanOptions.length < 2) {
      return res.status(400).json({ success: false, message: 'At least 2 poll options are required.' });
    }

    const now = new Date();
    const createdMsg = await prisma.$transaction(async (tx) => {
      const msg = await tx.groupMessage.create({
        data: {
          instituteId,
          groupId,
          senderId: userId,
          content: question,
          mediaType: 'POLL',
          status: 'APPROVED',
          reviewedById: userId,
          reviewedAt: now,
        },
      });

      const poll = await tx.groupPoll.create({
        data: {
          instituteId,
          groupId,
          messageId: msg.id,
          question,
          allowMultiple,
          options: {
            create: cleanOptions.map((text, idx) => ({ text: text.slice(0, 160), order: idx })),
          },
        },
        include: {
          options: { orderBy: { order: 'asc' } },
          votes: { select: { optionId: true, userId: true } },
        },
      });

      await tx.group.update({
        where: { id: groupId },
        data: { updatedAt: now },
      });

      const senderRow = await tx.user.findUnique({
        where: { id: userId },
        select: USER_PROFILE_SELECT,
      });

      return { msg, poll, senderRow };
    });

    res.status(201).json({
      success: true,
      data: {
        id: createdMsg.msg.id,
        groupId,
        content: createdMsg.msg.content,
        mediaUrl: null,
        mediaType: 'POLL',
        mediaName: null,
        mediaExpired: false,
        status: 'APPROVED',
        createdAt: createdMsg.msg.createdAt,
        editedAt: null,
        isEdited: false,
        isDeletedForAll: false,
        isMine: true,
        sender: formatSender(createdMsg.senderRow),
        reactions: [],
        poll: serializeGroupPoll(createdMsg.poll, userId),
        replyTo: null,
      },
    });
  } catch (error) {
    console.error('[Community] createGroupPoll error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to create group poll.' });
  }
}

export async function voteGroupPoll(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const pollId = parseInt(req.params.pollId, 10);
    const optionId = parseInt(req.body?.optionId, 10);
    const userId = req.user.id;
    touchUserPresence(userId);

    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }

    if (!optionId || isNaN(optionId)) {
      return res.status(400).json({ success: false, message: 'Valid optionId is required.' });
    }

    const poll = await prisma.groupPoll.findFirst({
      where: { id: pollId, groupId, instituteId },
      include: { options: { select: { id: true } } },
    });
    if (!poll) {
      return res.status(404).json({ success: false, message: 'Poll not found in this group.' });
    }
    if (!poll.options.some((o) => o.id === optionId)) {
      return res.status(400).json({ success: false, message: 'Option does not belong to this poll.' });
    }

    const existingVote = await prisma.groupPollVote.findUnique({
      where: { pollId_optionId_userId: { pollId: poll.id, optionId, userId } },
    });

    if (poll.allowMultiple) {
      if (existingVote) {
        await prisma.groupPollVote.delete({ where: { id: existingVote.id } });
      } else {
        await prisma.groupPollVote.create({
          data: { pollId: poll.id, optionId, userId },
        });
      }
    } else {
      if (existingVote) {
        await prisma.groupPollVote.delete({ where: { id: existingVote.id } });
      } else {
        await prisma.$transaction([
          prisma.groupPollVote.deleteMany({ where: { pollId: poll.id, userId } }),
          prisma.groupPollVote.create({ data: { pollId: poll.id, optionId, userId } }),
        ]);
      }
    }

    const refreshed = await prisma.groupPoll.findUnique({
      where: { id: poll.id },
      include: {
        options: { orderBy: { order: 'asc' } },
        votes: { select: { optionId: true, userId: true } },
      },
    });

    res.json({
      success: true,
      data: {
        messageId: refreshed.messageId,
        poll: serializeGroupPoll(refreshed, userId),
      },
    });
  } catch (error) {
    console.error('[Community] voteGroupPoll error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to record poll vote.' });
  }
}

export async function listGroupMembers(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }

    const rows = await prisma.groupMember.findMany({
      where: {
        groupId,
        instituteId,
        user: { isActive: true },
      },
      include: {
        user: { select: USER_PROFILE_SELECT },
      },
      take: 250,
    });

    const memberMap = new Map();
    for (const r of rows) {
      if (!r.user) continue;
      const formatted = formatSender(r.user);
      if (formatted.id && !memberMap.has(formatted.id)) {
        memberMap.set(formatted.id, formatted);
      }
    }

    const memberIds = Array.from(memberMap.keys());
    const quizScoreMap = await getDailyQuizScoreMap(instituteId, memberIds);
    const members = Array.from(memberMap.values())
      .map((m) => {
        const qStats = quizScoreMap.get(m.id) || { dailyQuizScore: 0, dailyStreak: 0 };
        return { ...m, dailyQuizScore: qStats.dailyQuizScore, dailyStreak: qStats.dailyStreak };
      })
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

    res.json({ success: true, data: members });
  } catch (error) {
    console.error('[Community] listGroupMembers error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to load group members.' });
  }
}

export async function getDailyChallenge(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    touchUserPresence(req.user.id);
    const data = await getDailyChallengeForUser(instituteId, req.user.id, {
      isModerator: isInstituteAdmin(req.user),
    });
    res.json({ success: true, data });
  } catch (error) {
    console.error('[Community] getDailyChallenge error:', error.message);
    res.status(error.status || 500).json({ success: false, message: error.message || 'Failed to load daily challenge.' });
  }
}

export async function createDailyChallengeQuestion(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!isInstituteAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Institute Admins can manage Daily Quiz questions.' });
    }
    const data = await addDailyChallengeQuestion(instituteId, req.user.id, req.body || {});
    res.status(201).json({ success: true, data });
  } catch (error) {
    console.error('[Community] createDailyChallengeQuestion error:', error.message);
    res.status(error.status || 500).json({ success: false, message: error.message || 'Failed to add daily quiz question.' });
  }
}

export async function bulkCreateDailyChallengeQuestions(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!isInstituteAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Institute Admins can bulk publish Daily Quiz questions.' });
    }
    const data = await bulkSetDailyChallengeQuestions(instituteId, req.user.id, req.body || {});
    res.status(201).json({ success: true, data });
  } catch (error) {
    console.error('[Community] bulkCreateDailyChallengeQuestions error:', error.message);
    res.status(error.status || 500).json({ success: false, message: error.message || 'Failed to bulk publish daily quiz questions.' });
  }
}

export async function removeDailyChallengeQuestion(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!isInstituteAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Institute Admins can manage Daily Quiz questions.' });
    }
    const data = await deleteDailyChallengeQuestion(instituteId, req.params.id, req.query?.activeDate);
    res.json({ success: true, data });
  } catch (error) {
    console.error('[Community] removeDailyChallengeQuestion error:', error.message);
    res.status(error.status || 500).json({ success: false, message: error.message || 'Failed to delete daily quiz question.' });
  }
}

export async function submitDailyChallengeAttempt(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    touchUserPresence(req.user.id);
    const data = await recordDailyChallengeAttempt(instituteId, req.user.id, req.params.id, req.body || {});
    res.json({ success: true, data });
  } catch (error) {
    console.error('[Community] submitDailyChallengeAttempt error:', error.message);
    res.status(error.status || 500).json({ success: false, message: error.message || 'Failed to record quiz attempt.' });
  }
}

export async function togglePinGroupMessage(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }

    const rawMsgId = req.body?.messageId;
    const messageId = rawMsgId === null || rawMsgId === undefined || rawMsgId === ''
      ? null
      : parseInt(rawMsgId, 10);

    let pinnedMessage = null;
    if (messageId !== null) {
      if (isNaN(messageId)) {
        return res.status(400).json({ success: false, message: 'Invalid messageId.' });
      }
      const targetMsg = await prisma.groupMessage.findFirst({
        where: { id: messageId, groupId, instituteId },
        include: { sender: { select: USER_PROFILE_SELECT } },
      });
      if (!targetMsg) {
        return res.status(404).json({ success: false, message: 'Message not found in this group.' });
      }
      pinnedMessage = {
        id: targetMsg.id,
        content: targetMsg.content,
        mediaType: targetMsg.mediaType,
        mediaName: targetMsg.mediaName,
        senderName: formatSender(targetMsg.sender).name,
        createdAt: targetMsg.createdAt,
      };
    }

    await prisma.group.update({
      where: { id: groupId },
      data: { pinnedMessageId: messageId },
    });

    res.json({
      success: true,
      data: {
        groupId,
        pinnedMessageId: messageId,
        pinnedMessage,
      },
    });
  } catch (error) {
    console.error('[Community] togglePinGroupMessage error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to update pinned message.' });
  }
}

export async function toggleMessageReaction(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const groupId = parseInt(req.params.id, 10);
    const msgId = parseInt(req.params.msgId, 10);
    const access = await assertGroupAccess(instituteId, groupId, req.user);
    if (access.errorStatus) {
      return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
    }
    const emoji = String(req.body?.emoji || '').trim();
    if (!emoji || emoji.length > 16) {
      return res.status(400).json({ success: false, message: 'Valid emoji is required.' });
    }

    const msg = await prisma.groupMessage.findFirst({
      where: { id: msgId, groupId, instituteId },
      select: { id: true },
    });
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found in your institute.' });
    }

    const userId = req.user.id;
    const existing = await prisma.groupMessageReaction.findUnique({
      where: { messageId_userId: { messageId: msg.id, userId } },
    });

    if (existing && existing.emoji === emoji) {
      // Toggle off same emoji
      await prisma.groupMessageReaction.delete({ where: { id: existing.id } });
    } else if (existing) {
      // Swap to new emoji (WhatsApp 1-reaction-per-user style)
      await prisma.groupMessageReaction.update({
        where: { id: existing.id },
        data: { emoji },
      });
    } else {
      await prisma.groupMessageReaction.create({
        data: { instituteId, messageId: msg.id, userId, emoji },
      });
    }

    const allReactions = await prisma.groupMessageReaction.findMany({
      where: { messageId: msg.id, instituteId },
      select: { emoji: true, userId: true },
    });

    res.json({
      success: true,
      data: {
        messageId: msg.id,
        reactions: summarizeReactions(allReactions, userId),
      },
    });
  } catch (error) {
    console.error('[Community] toggleMessageReaction error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to update reaction.' });
  }
}

// =========================================================================
// 3. STORIES / STATUS (48H AUTO-DELETE + ADMIN APPROVAL)
// =========================================================================

export async function listStories(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const userId = req.user.id;
    const now = new Date();

    const stories = await prisma.story.findMany({
      where: {
        instituteId,
        mediaExpired: false,
        OR: [
          { status: 'APPROVED', expiresAt: { gt: now } },
          { userId, status: 'PENDING' },
        ],
      },
      include: {
        user: { select: USER_PROFILE_SELECT },
        views: {
          where: { instituteId },
          select: { viewerId: true, viewedAt: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // Group stories by author (double-check exact UTC ms expiry so items never expire early or stay past expiry)
    const nowMs = Date.now();
    const storyAuthorIds = stories.map((s) => s.userId).filter(Boolean);
    const storyQuizMap = await getDailyQuizScoreMap(instituteId, storyAuthorIds);
    const authorMap = new Map();
    for (const s of stories) {
      if (s.status === 'APPROVED' && s.expiresAt && new Date(s.expiresAt).getTime() <= nowMs) {
        continue;
      }
      const baseAuthor = formatSender(s.user);
      const qStats = storyQuizMap.get(baseAuthor.id) || { dailyQuizScore: 0, dailyStreak: 0 };
      const author = {
        ...baseAuthor,
        dailyQuizScore: qStats.dailyQuizScore,
        dailyStreak: qStats.dailyStreak,
      };
      const viewedByMe = s.views.some((v) => v.viewerId === userId);
      const item = {
        id: s.id,
        mediaUrl: s.mediaUrl,
        mediaType: s.mediaType,
        caption: s.caption,
        status: s.status,
        expiresAt: s.expiresAt,
        hoursLeft: s.status === 'APPROVED' ? computeHoursLeft(s.expiresAt, 48) : null,
        createdAt: s.createdAt,
        viewedByMe,
        viewCount: s.views.filter((v) => v.viewerId !== s.userId).length,
        isMine: s.userId === userId,
      };

      if (!authorMap.has(author.id)) {
        authorMap.set(author.id, {
          user: author,
          isMine: s.userId === userId,
          hasUnviewed: false,
          hasPending: false,
          stories: [],
        });
      }
      const bucket = authorMap.get(author.id);
      bucket.stories.push(item);
      if (s.status === 'APPROVED' && !viewedByMe) bucket.hasUnviewed = true;
      if (s.status === 'PENDING') bucket.hasPending = true;
    }

    // Put current user's stories first, then unviewed, then viewed
    const grouped = Array.from(authorMap.values()).sort((a, b) => {
      if (a.isMine && !b.isMine) return -1;
      if (!a.isMine && b.isMine) return 1;
      if (a.hasUnviewed && !b.hasUnviewed) return -1;
      if (!a.hasUnviewed && b.hasUnviewed) return 1;
      return 0;
    });

    res.json({ success: true, data: grouped });
  } catch (error) {
    console.error('[Community] listStories error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to load stories.' });
  }
}

export async function createStory(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const caption = (req.body.caption || '').trim();
    if (!req.file && !caption) {
      return res.status(400).json({ success: false, message: 'Please upload an image or enter a story caption.' });
    }

    const now = new Date();
    const status = 'APPROVED';
    const expiresAt = new Date(Date.now() + COMMUNITY_MEDIA_TTL_MS);

    const mediaUrl = req.file
      ? `/api/community/media/stories/${instituteId}/${path.basename(req.file.path)}`
      : null;

    if (req.file?.path) {
      await persistCommunityFileToR2('stories', instituteId, req.file.path, req.file.mimetype);
    }

    const story = await prisma.story.create({
      data: {
        instituteId,
        userId: req.user.id,
        mediaUrl,
        mediaType: req.file ? 'IMAGE' : 'TEXT',
        caption: caption || null,
        status,
        reviewedById: req.user.id,
        reviewedAt: now,
        expiresAt,
        mediaExpired: false,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Story published live for 48 hours!',
      data: story,
    });
  } catch (error) {
    if (req.file) try { fs.unlinkSync(req.file.path); } catch {}
    console.error('[Community] createStory error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to create story.' });
  }
}

export async function viewStory(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const storyId = parseInt(req.params.id, 10);
    const story = await prisma.story.findFirst({ where: { id: storyId, instituteId } });
    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found in your institute.' });
    }

    if (story.userId === req.user.id) {
      return res.json({ success: true });
    }

    await prisma.storyView.upsert({
      where: { storyId_viewerId: { storyId: story.id, viewerId: req.user.id } },
      create: { instituteId, storyId: story.id, viewerId: req.user.id },
      update: { viewedAt: new Date() },
    });

    res.json({ success: true });
  } catch (error) {
    console.error('[Community] viewStory error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to record story view.' });
  }
}

export async function listStoryViews(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const storyId = parseInt(req.params.id, 10);
    const story = await prisma.story.findFirst({ where: { id: storyId, instituteId } });
    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found in your institute.' });
    }

    const canInspect = story.userId === req.user.id || ['ADMIN', 'TEACHER'].includes(req.user.role);
    if (!canInspect) {
      return res.status(403).json({ success: false, message: 'Only the story author can view the viewers list.' });
    }

    const views = await prisma.storyView.findMany({
      where: {
        storyId: story.id,
        instituteId,
        viewerId: { not: story.userId },
      },
      include: {
        viewer: { select: USER_PROFILE_SELECT },
      },
      orderBy: { viewedAt: 'desc' },
    });

    const viewers = views.map((v) => ({
      ...formatSender(v.viewer),
      viewedAt: v.viewedAt,
    }));

    res.json({
      success: true,
      data: {
        count: viewers.length,
        viewers,
      },
    });
  } catch (error) {
    console.error('[Community] listStoryViews error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to load story views.' });
  }
}

export async function replyToStory(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const storyId = parseInt(req.params.id, 10);
    const replyText = (req.body.message || req.body.content || '').trim();
    if (!replyText) {
      return res.status(400).json({ success: false, message: 'Reply message cannot be empty.' });
    }

    const story = await prisma.story.findFirst({
      where: { id: storyId, instituteId, status: 'APPROVED' },
      include: { user: { select: USER_PROFILE_SELECT } },
    });
    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found in your institute.' });
    }

    const senderId = req.user.id;
    const recipientId = story.userId;

    // Create/find direct conversation inside the same institute and post the story-linked reply
    let conv = await prisma.conversation.findFirst({
      where: {
        instituteId,
        AND: [
          { participants: { some: { userId: senderId } } },
          { participants: { some: { userId: recipientId } } },
        ],
      },
    });

    if (!conv) {
      conv = await prisma.conversation.create({
        data: {
          instituteId,
          createdById: senderId,
          subject: 'Story Reply',
          lastMessageAt: new Date(),
          participants: {
            create:
              senderId === recipientId
                ? [{ instituteId, userId: senderId }]
                : [
                    { instituteId, userId: senderId },
                    { instituteId, userId: recipientId },
                  ],
          },
        },
      });
    }

    const prefix = story.caption
      ? `[Replied to story: "${story.caption.slice(0, 50)}"]\n`
      : '[Replied to story]\n';

    const dm = await prisma.message.create({
      data: {
        instituteId,
        conversationId: conv.id,
        senderId,
        body: `${prefix}${replyText}`,
      },
    });

    await prisma.conversation.update({
      where: { id: conv.id },
      data: { lastMessageAt: new Date() },
    });

    res.status(201).json({
      success: true,
      message: 'Reply sent to story author.',
      data: { conversationId: conv.id, messageId: dm.id },
    });
  } catch (error) {
    console.error('[Community] replyToStory error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to send story reply.' });
  }
}

export async function deleteStory(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });

    const storyId = parseInt(req.params.id, 10);
    const story = await prisma.story.findFirst({ where: { id: storyId, instituteId } });
    if (!story) {
      return res.status(404).json({ success: false, message: 'Story not found in your institute.' });
    }
    if (story.userId !== req.user.id && !isInstituteAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this story.' });
    }

    if (story.mediaUrl) safeUnlinkCommunityMedia(story.mediaUrl);
    await prisma.story.delete({ where: { id: story.id } });
    res.json({ success: true, message: 'Story deleted.' });
  } catch (error) {
    console.error('[Community] deleteStory error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to delete story.' });
  }
}

// =========================================================================
// 4. MANUAL ADMIN / MODERATOR APPROVAL QUEUE (STRICTLY TENANT-SCOPED)
// =========================================================================

export async function listPendingApprovals(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!isInstituteAdminOrTeacher(req.user)) {
      return res.status(403).json({ success: false, message: 'Admin or Teacher access required.' });
    }

    const [pendingMessages, pendingStories] = await Promise.all([
      prisma.groupMessage.findMany({
        where: { instituteId, status: 'PENDING' },
        include: {
          sender: { select: USER_PROFILE_SELECT },
          group: { select: { id: true, name: true, type: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.story.findMany({
        where: { instituteId, status: 'PENDING' },
        include: {
          user: { select: USER_PROFILE_SELECT },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    res.json({
      success: true,
      data: {
        messages: pendingMessages.map((m) => ({
          id: m.id,
          groupId: m.groupId,
          groupName: m.group?.name || 'Group',
          groupType: m.group?.type || 'BATCH',
          content: m.content,
          mediaUrl: m.mediaUrl,
          mediaType: m.mediaType,
          mediaName: m.mediaName,
          createdAt: m.createdAt,
          sender: formatSender(m.sender),
        })),
        stories: pendingStories.map((s) => ({
          id: s.id,
          mediaUrl: s.mediaUrl,
          mediaType: s.mediaType,
          caption: s.caption,
          createdAt: s.createdAt,
          author: formatSender(s.user),
        })),
        totalPending: pendingMessages.length + pendingStories.length,
      },
    });
  } catch (error) {
    console.error('[Community] listPendingApprovals error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to load pending approvals.' });
  }
}

export async function reviewGroupMessage(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!isInstituteAdminOrTeacher(req.user)) {
      return res.status(403).json({ success: false, message: 'Admin or Teacher access required.' });
    }

    const msgId = parseInt(req.params.id, 10);
    const { action, rejectionReason = '' } = req.body;
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Action must be "approve" or "reject".' });
    }

    const msg = await prisma.groupMessage.findFirst({ where: { id: msgId, instituteId } });
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Pending message not found in your institute.' });
    }

    const now = new Date();
    if (action === 'approve') {
      const updated = await prisma.groupMessage.update({
        where: { id: msg.id },
        data: {
          status: 'APPROVED',
          reviewedById: req.user.id,
          reviewedAt: now,
          rejectionReason: null,
          // Start full 7-day timer from approval time for group media attachments
          expiresAt: msg.mediaUrl ? new Date(Date.now() + GROUP_CHAT_MEDIA_TTL_MS) : null,
        },
      });
      await prisma.group.update({ where: { id: msg.groupId }, data: { updatedAt: now } });
      return res.json({ success: true, message: 'Post approved and published.', data: updated });
    }

    // Reject & immediately delete media file if present
    if (msg.mediaUrl) safeUnlinkCommunityMedia(msg.mediaUrl);
    const updated = await prisma.groupMessage.update({
      where: { id: msg.id },
      data: {
        status: 'REJECTED',
        reviewedById: req.user.id,
        reviewedAt: now,
        rejectionReason: rejectionReason ? String(rejectionReason).trim() : 'Rejected by moderator',
        mediaUrl: null,
        mediaExpired: Boolean(msg.mediaUrl),
      },
    });

    res.json({ success: true, message: 'Post rejected.', data: updated });
  } catch (error) {
    console.error('[Community] reviewGroupMessage error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to review message.' });
  }
}

export async function reviewStory(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!isInstituteAdminOrTeacher(req.user)) {
      return res.status(403).json({ success: false, message: 'Admin or Teacher access required.' });
    }

    const storyId = parseInt(req.params.id, 10);
    const { action, rejectionReason = '' } = req.body;
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Action must be "approve" or "reject".' });
    }

    const story = await prisma.story.findFirst({ where: { id: storyId, instituteId } });
    if (!story) {
      return res.status(404).json({ success: false, message: 'Pending story not found in your institute.' });
    }

    const now = new Date();
    if (action === 'approve') {
      const updated = await prisma.story.update({
        where: { id: story.id },
        data: {
          status: 'APPROVED',
          reviewedById: req.user.id,
          reviewedAt: now,
          rejectionReason: null,
          // Start full 48h expiry timer from approval time
          expiresAt: new Date(Date.now() + COMMUNITY_MEDIA_TTL_MS),
        },
      });
      return res.json({ success: true, message: 'Story approved and live for 48 hours.', data: updated });
    }

    if (story.mediaUrl) safeUnlinkCommunityMedia(story.mediaUrl);
    const updated = await prisma.story.update({
      where: { id: story.id },
      data: {
        status: 'REJECTED',
        reviewedById: req.user.id,
        reviewedAt: now,
        rejectionReason: rejectionReason ? String(rejectionReason).trim() : 'Rejected by moderator',
        mediaUrl: null,
        mediaExpired: true,
      },
    });

    res.json({ success: true, message: 'Story rejected.', data: updated });
  } catch (error) {
    console.error('[Community] reviewStory error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to review story.' });
  }
}

// =========================================================================
// 5. USER PROFILE CIRCULAR DP UPLOAD (PERMANENT)
// =========================================================================

export async function uploadMyAvatar(req, res) {
  try {
    const instituteId = getStrictInstituteId(req);
    if (!instituteId) return res.status(403).json({ success: false, message: 'Institute context required.' });
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Avatar image file is required.' });
    }

    // Store compressed circular DP directly in DB as Base64 Data URL (survives Railway ephemeral redeploys)
    const buffer = fs.readFileSync(req.file.path);
    const mime = req.file.mimetype || 'image/webp';
    const avatarUrl = `data:${mime};base64,${buffer.toString('base64')}`;
    try { fs.unlinkSync(req.file.path); } catch {}

    await prisma.user.updateMany({
      where: { id: req.user.id, instituteId },
      data: { avatarUrl },
    });

    res.json({ success: true, data: { avatarUrl }, message: 'Profile picture updated.' });
  } catch (error) {
    console.error('[Community] uploadMyAvatar error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to upload profile picture.' });
  }
}

// =========================================================================
// 6. PROTECTED TENANT-ISOLATED MEDIA STREAMING
// =========================================================================

export async function streamCommunityMedia(req, res) {
  try {
    const callerInstituteId = getStrictInstituteId(req);
    if (!callerInstituteId) {
      return res.status(403).json({ success: false, message: 'Institute context required.' });
    }

    const { category, instituteId: rawTargetInstId, filename } = req.params;
    const targetInstituteId = Number(rawTargetInstId);

    // STRICT MULTI-TENANT GUARD: Block any cross-tenant media access
    if (!Number.isInteger(targetInstituteId) || targetInstituteId !== callerInstituteId) {
      return res.status(403).json({ success: false, message: 'Cross-tenant media access denied.' });
    }

    if (!['groups', 'stories', 'avatars'].includes(category)) {
      return res.status(404).json({ success: false, message: 'Invalid media category.' });
    }

    const safeName = path.basename(filename || '');
    if (!safeName) return res.status(404).json({ success: false, message: 'Media not found.' });

    // For group attachments, verify live enrollment/admin access and exact 48h UTC expiry
    if (category === 'groups') {
      const expectedMediaUrl = `/api/community/media/groups/${targetInstituteId}/${safeName}`;
      const ownerMsg = await prisma.groupMessage.findFirst({
        where: { instituteId: targetInstituteId, mediaUrl: expectedMediaUrl },
        select: { groupId: true, mediaExpired: true, expiresAt: true },
      });
      if (!ownerMsg) {
        if (!isInstituteAdmin(req.user)) {
          return res.status(404).json({ success: false, message: 'Media not found in your institute.' });
        }
      } else {
        if (!isInstituteAdmin(req.user)) {
          const access = await assertGroupAccess(targetInstituteId, ownerMsg.groupId, req.user);
          if (access.errorStatus) {
            return res.status(access.errorStatus).json({ success: false, message: access.errorMessage });
          }
        }
        if (
          ownerMsg.mediaExpired ||
          (ownerMsg.expiresAt && new Date(ownerMsg.expiresAt).getTime() <= Date.now())
        ) {
          return res.status(410).json({
            success: false,
            expired: true,
            message: 'Media expired or deleted after 7 days.',
          });
        }
      }
    }

    // For stories, verify exact 48h UTC expiry
    if (category === 'stories') {
      const expectedMediaUrl = `/api/community/media/stories/${targetInstituteId}/${safeName}`;
      const ownerStory = await prisma.story.findFirst({
        where: { instituteId: targetInstituteId, mediaUrl: expectedMediaUrl },
        select: { id: true, mediaExpired: true, expiresAt: true },
      });
      if (
        ownerStory &&
        (ownerStory.mediaExpired ||
          (ownerStory.expiresAt && new Date(ownerStory.expiresAt).getTime() <= Date.now()))
      ) {
        return res.status(410).json({
          success: false,
          expired: true,
          message: 'Media expired or deleted after 48 hours.',
        });
      }
    }

    const baseRoot = category === 'avatars' ? AVATARS_UPLOADS_ROOT : COMMUNITY_UPLOADS_ROOT;
    const fullPath =
      category === 'avatars'
        ? path.resolve(AVATARS_UPLOADS_ROOT, String(targetInstituteId), safeName)
        : path.resolve(COMMUNITY_UPLOADS_ROOT, String(targetInstituteId), category, safeName);

    if (!fullPath.startsWith(baseRoot)) {
      return res.status(403).json({ success: false, message: 'Invalid media path.' });
    }

    if (!fs.existsSync(fullPath)) {
      // Fallback to Cloudflare R2 if configured (survives ephemeral container redeploys)
      if ((category === 'stories' || category === 'groups') && isR2Configured()) {
        try {
          const r2Key = buildCommunityR2Key(category, targetInstituteId, safeName);
          const r2Obj = await getObjectFromR2(r2Key);
          if (r2Obj && r2Obj.Body) {
            const contentType =
              r2Obj.ContentType || mime.lookup(safeName) || 'application/octet-stream';
            res.setHeader('Content-Type', contentType);
            res.setHeader('Cache-Control', 'private, max-age=3600');
            if (r2Obj.ContentLength) {
              res.setHeader('Content-Length', String(r2Obj.ContentLength));
            }
            if (typeof r2Obj.Body.pipe === 'function') {
              return r2Obj.Body.pipe(res);
            }
            const bytes = await r2Obj.Body.transformToByteArray();
            return res.send(Buffer.from(bytes));
          }
        } catch (r2Err) {
          console.warn(`[Community] R2 stream fallback failed for ${category}/${safeName}:`, r2Err.message);
        }
      }

      if (category === 'avatars') {
        return res.status(404).json({
          success: false,
          message: 'Avatar not found.',
        });
      }
      return res.status(410).json({
        success: false,
        expired: true,
        message:
          category === 'groups'
            ? 'Media expired or deleted after 7 days.'
            : 'Media expired or deleted after 48 hours.',
      });
    }

    res.setHeader(
      'Cache-Control',
      category === 'avatars' ? 'private, max-age=86400' : 'private, max-age=3600'
    );
    const detectedMime = mime.lookup(fullPath);
    if (detectedMime) {
      res.setHeader('Content-Type', detectedMime);
    }
    return res.sendFile(fullPath);
  } catch (error) {
    console.error('[Community] streamCommunityMedia error:', error.message);
    res.status(500).json({ success: false, message: 'Failed to stream media.' });
  }
}
