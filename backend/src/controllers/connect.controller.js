import fs from 'fs/promises';
import path from 'path';
import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import { signConnectToken } from '../middleware/connectAuth.middleware.js';
import { sendSms, formatInstituteSms } from '../services/notify.service.js';
import {
  sendPushToUsersAsync,
  sendPushToConnectUserAsync,
  getVapidPublicKey,
  isPushConfigured,
} from '../services/push.service.js';
import {
  handleConnectAutoReplyAsync,
  handleConnectBookingNotificationsAsync,
} from '../services/connectAutopilot.service.js';

const sanitizeSafeHttpUrl = (raw) => {
  if (raw === undefined) return undefined;
  const trimmed = String(raw || '').trim().slice(0, 500);
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
};

const BOOKING_INCLUDE = {
  student: { select: { id: true, name: true, avatarUrl: true, district: true, phone: true } },
  teacher: {
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      district: true,
      phone: true,
      subjects: true,
      hourlyRate: true,
      whatsappGroupUrl: true,
      studentAppUrl: true,
    },
  },
};

/**
 * Strictly hides teacher invite links from students until booking is APPROVED (or COMPLETED).
 */
const serializeBooking = (booking, viewerId) => {
  if (!booking) return null;
  const isUnlocked =
    booking.status === 'APPROVED' ||
    booking.status === 'COMPLETED' ||
    (viewerId && booking.teacherId === viewerId);

  const teacher = booking.teacher
    ? {
        id: booking.teacher.id,
        name: booking.teacher.name,
        avatarUrl: booking.teacher.avatarUrl || '',
        district: booking.teacher.district,
        subjects: booking.teacher.subjects || '',
        hourlyRate: booking.teacher.hourlyRate ?? null,
        ...(isUnlocked
          ? {
              whatsappGroupUrl: booking.teacher.whatsappGroupUrl || '',
              studentAppUrl: booking.teacher.studentAppUrl || '',
            }
          : {}),
      }
    : null;

  return {
    id: booking.id,
    studentId: booking.studentId,
    teacherId: booking.teacherId,
    subject: booking.subject,
    scheduledAt: booking.scheduledAt,
    mode: booking.mode,
    status: booking.status,
    slipUrl: booking.slipUrl || '',
    approvalNote: booking.approvalNote || '',
    createdAt: booking.createdAt,
    student: booking.student,
    teacher,
    linksUnlocked: Boolean(isUnlocked && (teacher?.whatsappGroupUrl || teacher?.studentAppUrl)),
  };
};

const sendConnectSms = ({ phone, recipientUserId = null, triggerType, message }) => {
  if (!phone || !message) return;
  const rawBody = String(message).replace(/^\[EDUNEXA CONNECT\]\s*/i, '').trim();
  const cleanMsg = formatInstituteSms('EduNexa Connect', rawBody).slice(0, 500);
  const cleanTrigger = String(triggerType || 'MANUAL').slice(0, 50);

  Promise.resolve()
    .then(async () => {
      const result = await sendSms({ to: phone, message: cleanMsg });
      const status = result.ok ? 'SENT' : result.skipped ? 'SKIPPED' : 'FAILED';
      await prisma.connectSmsLog.create({
        data: {
          recipientPhone: String(result.normalizedPhone || phone).slice(0, 20),
          recipientUserId: recipientUserId || null,
          triggerType: cleanTrigger,
          message: cleanMsg,
          status,
          errorMessage: result.ok ? null : String(result.reason || 'Unknown error').slice(0, 255),
        },
      });
    })
    .catch(() => {});
};

const createConnectNotification = ({ userId, type, title, body = null, linkTab = 'home' }) => {
  if (!userId || !type || !title) return;
  const cleanTab = linkTab ? String(linkTab).slice(0, 40) : 'home';
  prisma.connectNotification
    .create({
      data: {
        userId,
        type: String(type).slice(0, 40),
        title: String(title).slice(0, 160),
        body: body ? String(body).slice(0, 280) : null,
        linkTab: cleanTab,
      },
    })
    .catch((err) => {
      console.error('[ConnectNotification] create failed:', err?.message || err);
    });

  // Also dispatch Web Push with sound to all subscribed devices for this Connect user
  sendPushToConnectUserAsync({
    userId,
    title: String(title).slice(0, 120),
    body: body ? String(body).slice(0, 180) : 'Open EduNexa Connect to view.',
    url: `/connect?tab=${encodeURIComponent(cleanTab)}`,
    tag: `connect-${String(type).toLowerCase()}-${userId}`,
  });
};

const getConnectUserStats = async (userId) => {
  const [followersCount, followingCount, postsCount, repliesCount, bookingsCount] = await Promise.all([
    prisma.connectFollow.count({ where: { followingId: userId } }),
    prisma.connectFollow.count({ where: { followerId: userId } }),
    prisma.connectPost.count({ where: { authorId: userId } }),
    prisma.connectPostComment.count({ where: { authorId: userId } }),
    prisma.connectBooking.count({
      where: { OR: [{ studentId: userId }, { teacherId: userId }] },
    }),
  ]);
  return { followersCount, followingCount, postsCount, repliesCount, bookingsCount };
};

const isTeacherFeaturedActive = (user) => {
  if (!user?.isFeatured) return false;
  if (!user.featuredUntil) return true;
  return new Date(user.featuredUntil).getTime() > Date.now();
};

const POSTER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ACTIVE_POSTERS = 3;

async function getActiveTeacherPosters(teacherId, legacyPosterUrl = null) {
  const now = new Date();
  // Best-effort cleanup of expired posters
  prisma.connectTeacherPoster
    .deleteMany({ where: { teacherId, expiresAt: { lt: now } } })
    .catch(() => {});

  const rows = await prisma.connectTeacherPoster.findMany({
    where: { teacherId, expiresAt: { gte: now } },
    orderBy: { createdAt: 'desc' },
    take: MAX_ACTIVE_POSTERS,
    select: { id: true, imageUrl: true, createdAt: true, expiresAt: true },
  });

  if (rows.length > 0) return rows;
  if (legacyPosterUrl && String(legacyPosterUrl).trim()) {
    return [
      {
        id: 'legacy',
        imageUrl: String(legacyPosterUrl).trim(),
        createdAt: null,
        expiresAt: null,
        isLegacy: true,
      },
    ];
  }
  return [];
}

const sanitizeConnectUser = (user, extras = {}) => {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    status: user.status,
    avatarUrl: user.avatarUrl || '',
    coverBannerUrl: user.coverBannerUrl || '',
    posterUrl: user.posterUrl || '',
    district: user.district,
    medium: user.medium,
    subjects: user.subjects || '',
    qualification: user.qualification || '',
    experience: user.experience || '',
    hourlyRate: user.hourlyRate ?? null,
    bio: user.bio || '',
    isOnline: Boolean(user.isOnline),
    isPhysical: Boolean(user.isPhysical),
    availabilityStatus: user.availabilityStatus || 'available',
    isFeatured: Boolean(user.isFeatured),
    featuredUntil: user.featuredUntil || null,
    isFeaturedActive: isTeacherFeaturedActive(user),
    createdAt: user.createdAt,
    ...extras,
  };
};

// =========================================================================
// 1. AUTH & PROFILE (/api/connect/auth/*, /api/connect/profile)
// =========================================================================

export const registerStudent = async (req, res) => {
  try {
    const { name, email, phone, password, district, medium, subjects, preferredSubjects } = req.body || {};
    const cleanName = String(name || '').trim();
    const rawIdentifier = String(email || phone || '').trim().toLowerCase();
    const cleanPhone = String(phone || '').trim();

    // Parse mandatory student subjects (accepts array or comma-separated string)
    const rawSubj = preferredSubjects !== undefined ? preferredSubjects : subjects;
    const parsedSubjects = (
      Array.isArray(rawSubj) ? rawSubj : String(rawSubj || '').split(',')
    )
      .map((s) => String(s || '').trim())
      .filter(Boolean);
    const uniqueSubjects = Array.from(new Set(parsedSubjects));

    if (!cleanName || !rawIdentifier || !password || String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Full name, email or phone, and a password (min 6 chars) are required.',
      });
    }

    if (uniqueSubjects.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please select at least one subject you are looking for to create your account.',
      });
    }

    const normalizedEmail = rawIdentifier.includes('@')
      ? rawIdentifier
      : `${rawIdentifier.replace(/[^a-z0-9]/g, '')}@phone.connect.edunexa.lk`;

    const existing = await prisma.connectUser.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email or phone already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const created = await prisma.connectUser.create({
      data: {
        name: cleanName,
        email: normalizedEmail,
        phone: cleanPhone || (rawIdentifier.includes('@') ? null : rawIdentifier),
        passwordHash,
        role: 'STUDENT',
        status: 'APPROVED',
        district: String(district || 'Colombo').trim(),
        medium: String(medium || 'English').trim(),
        subjects: uniqueSubjects.join(', ').slice(0, 500),
      },
    });

    const token = signConnectToken(created);
    return res.status(201).json({
      success: true,
      token,
      user: sanitizeConnectUser(created, {
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        repliesCount: 0,
        bookingsCount: 0,
      }),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const applyTeacher = async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      district,
      medium,
      subjects,
      preferredSubjects,
      qualification,
      experience,
      hourlyRate,
      bio,
      isOnline,
      isPhysical,
      avatarUrl,
      coverBannerUrl,
      posterUrl,
    } = req.body || {};

    const cleanName = String(name || '').trim();
    const rawIdentifier = String(email || phone || '').trim().toLowerCase();
    const cleanSubjects = String(subjects || '').trim();

    if (!cleanName || !rawIdentifier || !password || String(password).length < 6 || !cleanSubjects) {
      return res.status(400).json({
        success: false,
        message: 'Name, email/phone, password (min 6 chars), and subjects are required.',
      });
    }

    if (!posterUrl || !String(posterUrl).trim()) {
      return res.status(400).json({
        success: false,
        message: 'A class poster or flyer image is required for teacher verification.',
      });
    }

    const normalizedEmail = rawIdentifier.includes('@')
      ? rawIdentifier
      : `${rawIdentifier.replace(/[^a-z0-9]/g, '')}@phone.connect.edunexa.lk`;

    const existing = await prisma.connectUser.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email or phone already exists.',
      });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const parsedRate =
      hourlyRate !== undefined && hourlyRate !== null && String(hourlyRate).trim() !== ''
        ? parseInt(hourlyRate, 10)
        : null;

    const created = await prisma.connectUser.create({
      data: {
        name: cleanName,
        email: normalizedEmail,
        phone: String(phone || '').trim() || (rawIdentifier.includes('@') ? null : rawIdentifier),
        passwordHash,
        role: 'TEACHER',
        status: 'PENDING',
        avatarUrl: avatarUrl ? String(avatarUrl) : null,
        posterUrl: String(posterUrl),
        district: String(district || 'Colombo').trim(),
        medium: String(medium || 'English').trim(),
        subjects: cleanSubjects,
        qualification: qualification ? String(qualification).trim() : null,
        hourlyRate: parsedRate !== null && !isNaN(parsedRate) ? parsedRate : null,
        bio: bio ? String(bio).trim() : null,
        isOnline: isOnline !== false,
        isPhysical: isPhysical !== false,
      },
    });

    const token = signConnectToken(created);
    return res.status(201).json({
      success: true,
      message: 'Application submitted — pending review.',
      token,
      user: sanitizeConnectUser(created, { followersCount: 0, postsCount: 0, bookingsCount: 0 }),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const loginConnect = async (req, res) => {
  try {
    const { identifier, email, password } = req.body || {};
    const raw = String(identifier || email || '').trim().toLowerCase();

    if (!raw || !password) {
      return res.status(400).json({ success: false, message: 'Email/phone and password are required.' });
    }

    const normalizedEmail = raw.includes('@')
      ? raw
      : `${raw.replace(/[^a-z0-9]/g, '')}@phone.connect.edunexa.lk`;

    const user = await prisma.connectUser.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { phone: raw }],
      },
    });

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    const valid = await bcrypt.compare(String(password), user.passwordHash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    const stats = await getConnectUserStats(user.id);

    const token = signConnectToken(user);
    return res.json({
      success: true,
      token,
      user: sanitizeConnectUser(user, {
        ...stats,
        whatsappGroupUrl: user.whatsappGroupUrl || '',
        studentAppUrl: user.studentAppUrl || '',
        examLabel: user.examLabel || '',
        examDate: user.examDate || '',
      }),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getConnectMe = async (req, res) => {
  try {
    const user = req.connectUser;
    const [stats, posters] = await Promise.all([
      getConnectUserStats(user.id),
      user.role === 'TEACHER' ? getActiveTeacherPosters(user.id, user.posterUrl) : Promise.resolve([]),
    ]);

    return res.json({
      success: true,
      user: sanitizeConnectUser(user, {
        ...stats,
        posters,
        whatsappGroupUrl: user.whatsappGroupUrl || '',
        studentAppUrl: user.studentAppUrl || '',
        examLabel: user.examLabel || '',
        examDate: user.examDate || '',
      }),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateConnectProfile = async (req, res) => {
  try {
    const user = req.connectUser;
    const {
      name,
      phone,
      district,
      medium,
      subjects,
      preferredSubjects,
      qualification,
      experience,
      hourlyRate,
      bio,
      isOnline,
      isPhysical,
      availabilityStatus,
      avatarUrl,
      coverBannerUrl,
      posterUrl,
      whatsappGroupUrl,
      studentAppUrl,
      examLabel,
      examDate,
    } = req.body || {};

    const data = {};
    if (name !== undefined && String(name).trim()) data.name = String(name).trim();
    if (phone !== undefined) data.phone = String(phone || '').trim() || null;
    if (district !== undefined) data.district = String(district || 'Colombo').trim();
    if (medium !== undefined) data.medium = String(medium || 'English').trim();
    if (examLabel !== undefined) data.examLabel = String(examLabel || '').trim().slice(0, 80) || null;
    if (examDate !== undefined) {
      const cleanDate = String(examDate || '').trim().slice(0, 20);
      data.examDate = /^\d{4}-\d{2}-\d{2}$/.test(cleanDate) ? cleanDate : null;
    }
    // Only update avatarUrl when explicitly removed (null) or given a valid non-empty string (never wipe on '')
    if (avatarUrl === null) {
      data.avatarUrl = null;
    } else if (typeof avatarUrl === 'string' && avatarUrl.trim().length > 0 && !avatarUrl.startsWith('blob:')) {
      data.avatarUrl = avatarUrl.trim();
    }

    const incomingSubjects = preferredSubjects !== undefined ? preferredSubjects : subjects;
    if (incomingSubjects !== undefined) {
      const normalized = Array.isArray(incomingSubjects)
        ? incomingSubjects.map((s) => String(s || '').trim()).filter(Boolean).join(', ')
        : String(incomingSubjects || '').trim();
      data.subjects = normalized ? normalized.slice(0, 500) : null;
    }
    if (bio !== undefined) data.bio = String(bio || '').trim() || null;

    if (user.role === 'TEACHER') {
      if (qualification !== undefined) data.qualification = String(qualification || '').trim() || null;
      if (experience !== undefined) data.experience = String(experience || '').trim().slice(0, 40) || null;
      if (hourlyRate !== undefined) {
        const parsed = String(hourlyRate).trim() === '' ? null : parseInt(hourlyRate, 10);
        data.hourlyRate = parsed !== null && !isNaN(parsed) ? parsed : null;
      }
      if (typeof isOnline === 'boolean') data.isOnline = isOnline;
      if (typeof isPhysical === 'boolean') data.isPhysical = isPhysical;
      if (availabilityStatus !== undefined) data.availabilityStatus = String(availabilityStatus);
      if (posterUrl === null) {
        data.posterUrl = null;
      } else if (typeof posterUrl === 'string' && posterUrl.trim().length > 0 && !posterUrl.startsWith('blob:')) {
        data.posterUrl = posterUrl.trim();
      }
      if (coverBannerUrl === null) {
        data.coverBannerUrl = null;
      } else if (
        typeof coverBannerUrl === 'string' &&
        coverBannerUrl.trim().length > 0 &&
        !coverBannerUrl.startsWith('blob:') &&
        coverBannerUrl.length <= 6_000_000
      ) {
        data.coverBannerUrl = coverBannerUrl.trim();
      }
      if (whatsappGroupUrl !== undefined) {
        data.whatsappGroupUrl = sanitizeSafeHttpUrl(whatsappGroupUrl);
      }
      if (studentAppUrl !== undefined) {
        data.studentAppUrl = sanitizeSafeHttpUrl(studentAppUrl);
      }
    }

    const previousCoverBanner = user.coverBannerUrl || null;
    const updated = await prisma.connectUser.update({
      where: { id: user.id },
      data,
    });

    // Clean up previous local uploaded cover banner file if replaced or removed
    if (
      data.coverBannerUrl !== undefined &&
      previousCoverBanner &&
      previousCoverBanner !== data.coverBannerUrl &&
      previousCoverBanner.startsWith('/uploads/')
    ) {
      const uploadsRoot = path.resolve(process.cwd(), 'uploads');
      const fullPath = path.resolve(uploadsRoot, previousCoverBanner.replace(/^\/uploads\//, ''));
      if (fullPath.startsWith(uploadsRoot)) {
        fs.unlink(fullPath).catch(() => {});
      }
    }

    const stats = await getConnectUserStats(user.id);

    return res.json({
      success: true,
      user: sanitizeConnectUser(updated, {
        ...stats,
        whatsappGroupUrl: updated.whatsappGroupUrl || '',
        studentAppUrl: updated.studentAppUrl || '',
        examLabel: updated.examLabel || '',
        examDate: updated.examDate || '',
      }),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 2. ADMIN APPROVALS (Protected by x-connect-admin-key)
// =========================================================================

export const listPendingTeachers = async (req, res) => {
  try {
    const status = String(req.query.status || 'PENDING').toUpperCase();
    const where = { role: 'TEACHER' };
    if (['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      where.status = status;
    }

    const teachers = await prisma.connectUser.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    return res.json({
      success: true,
      data: teachers.map((t) => sanitizeConnectUser(t)),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateTeacherStatus = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const nextStatus = String(req.body?.status || '').toUpperCase();
    if (isNaN(id) || !['APPROVED', 'REJECTED', 'PENDING'].includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Valid teacher ID and status (APPROVED, REJECTED, or PENDING) are required.',
      });
    }

    const existing = await prisma.connectUser.findFirst({
      where: { id, role: 'TEACHER' },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Teacher application not found.' });
    }

    const updated = await prisma.connectUser.update({
      where: { id },
      data: { status: nextStatus },
    });

    if (nextStatus === 'APPROVED' && updated.phone) {
      sendConnectSms({
        phone: updated.phone,
        recipientUserId: updated.id,
        triggerType: 'TEACHER_APPROVED',
        message: `Congratulations ${updated.name}! Your teacher account is now APPROVED. Open edunexa.lk/connect to manage your schedule and bookings.`,
      });
    } else if (nextStatus === 'REJECTED' && updated.phone) {
      sendConnectSms({
        phone: updated.phone,
        recipientUserId: updated.id,
        triggerType: 'TEACHER_REJECTED',
        message: `Hi ${updated.name}, your teacher application was not approved at this time. Please contact support for assistance.`,
      });
    }

    return res.json({
      success: true,
      message: `Teacher ${updated.name} marked as ${nextStatus}.`,
      data: sanitizeConnectUser(updated),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 3. PUBLIC TEACHER DIRECTORY & FOLLOW (/api/connect/teachers)
// =========================================================================

export const listApprovedTeachers = async (req, res) => {
  try {
    const { district, medium, q } = req.query;
    const where = {
      role: 'TEACHER',
      status: 'APPROVED',
    };

    if (district && String(district).trim()) {
      where.district = String(district).trim();
    }
    if (medium && String(medium).trim() && String(medium).trim() !== 'All') {
      where.medium = String(medium).trim();
    }
    if (q && String(q).trim()) {
      const search = String(q).trim();
      where.OR = [
        { name: { contains: search } },
        { subjects: { contains: search } },
        { district: { contains: search } },
      ];
    }

    const teachers = await prisma.connectUser.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        avatarUrl: true,
        district: true,
        medium: true,
        subjects: true,
        qualification: true,
        hourlyRate: true,
        bio: true,
        isOnline: true,
        isPhysical: true,
        availabilityStatus: true,
        isFeatured: true,
        featuredUntil: true,
        createdAt: true,
        _count: { select: { followers: true, posts: true } },
      },
      take: 60,
    });

    const teacherIds = teachers.map((t) => t.id);
    const [follows, reviewGroups, teacherBookmarks] = await Promise.all([
      req.connectUser
        ? prisma.connectFollow.findMany({
            where: { followerId: req.connectUser.id },
            select: { followingId: true },
          })
        : Promise.resolve([]),
      teacherIds.length > 0
        ? prisma.connectReview.groupBy({
            by: ['teacherId'],
            where: { teacherId: { in: teacherIds } },
            _avg: { rating: true },
            _count: { id: true },
          })
        : Promise.resolve([]),
      req.connectUser && teacherIds.length > 0
        ? prisma.connectBookmark.findMany({
            where: { userId: req.connectUser.id, teacherId: { in: teacherIds } },
            select: { teacherId: true },
          })
        : Promise.resolve([]),
    ]);

    const followingSet = new Set(follows.map((f) => f.followingId));
    const bookmarkedTeacherSet = new Set(teacherBookmarks.map((b) => b.teacherId));
    const reviewMap = new Map(
      reviewGroups.map((g) => [
        g.teacherId,
        {
          avgRating: g._avg.rating ? Number(g._avg.rating.toFixed(1)) : null,
          reviewsCount: g._count.id || 0,
        },
      ])
    );

    const data = teachers
      .map((t) => {
        const rev = reviewMap.get(t.id) || { avgRating: null, reviewsCount: 0 };
        return sanitizeConnectUser(t, {
          followersCount: t._count.followers,
          postsCount: t._count.posts,
          isFollowing: followingSet.has(t.id),
          isBookmarked: bookmarkedTeacherSet.has(t.id),
          avgRating: rev.avgRating,
          reviewsCount: rev.reviewsCount,
        });
      })
      .sort((a, b) => {
        if (a.isFeaturedActive !== b.isFeaturedActive) {
          return a.isFeaturedActive ? -1 : 1;
        }
        const ratingA = a.avgRating ?? 0;
        const ratingB = b.avgRating ?? 0;
        if (ratingA !== ratingB) return ratingB - ratingA;
        if ((a.reviewsCount || 0) !== (b.reviewsCount || 0)) {
          return (b.reviewsCount || 0) - (a.reviewsCount || 0);
        }
        if ((a.followersCount || 0) !== (b.followersCount || 0)) {
          return (b.followersCount || 0) - (a.followersCount || 0);
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

    return res.json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getApprovedTeacherById = async (req, res) => {
  try {
    const teacherId = parseInt(req.params.id, 10);
    if (isNaN(teacherId)) {
      return res.status(400).json({ success: false, message: 'Invalid teacher ID.' });
    }

    const teacher = await prisma.connectUser.findFirst({
      where: { id: teacherId, role: 'TEACHER', status: 'APPROVED' },
    });
    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Approved teacher not found.' });
    }

    const [stats, followRow, reviewAgg, schedules, eligibleBooking, posters] = await Promise.all([
      getConnectUserStats(teacher.id),
      req.connectUser
        ? prisma.connectFollow.findUnique({
            where: {
              followerId_followingId: {
                followerId: req.connectUser.id,
                followingId: teacher.id,
              },
            },
            select: { id: true },
          })
        : Promise.resolve(null),
      prisma.connectReview.aggregate({
        where: { teacherId: teacher.id },
        _avg: { rating: true },
        _count: { id: true },
      }),
      prisma.connectTeacherSchedule.findMany({
        where: { teacherId: teacher.id, isActive: true },
        orderBy: [{ id: 'asc' }],
      }),
      req.connectUser && req.connectUser.role === 'STUDENT'
        ? prisma.connectBooking.findFirst({
            where: {
              teacherId: teacher.id,
              studentId: req.connectUser.id,
              status: 'COMPLETED',
              review: { is: null },
            },
            orderBy: { scheduledAt: 'desc' },
            select: { id: true },
          })
        : Promise.resolve(null),
      getActiveTeacherPosters(teacher.id, teacher.posterUrl),
    ]);

    return res.json({
      success: true,
      data: sanitizeConnectUser(teacher, {
        followersCount: stats.followersCount,
        postsCount: stats.postsCount,
        bookingsCount: stats.bookingsCount,
        isFollowing: Boolean(followRow),
        avgRating: reviewAgg._avg.rating ? Number(reviewAgg._avg.rating.toFixed(1)) : null,
        reviewsCount: reviewAgg._count.id || 0,
        schedules,
        posters,
        eligibleBookingId: eligibleBooking?.id || null,
      }),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const toggleFollowTeacher = async (req, res) => {
  try {
    const teacherId = parseInt(req.params.id, 10);
    const followerId = req.connectUser.id;

    if (isNaN(teacherId)) {
      return res.status(400).json({ success: false, message: 'Invalid teacher ID.' });
    }
    if (teacherId === followerId) {
      return res.status(400).json({ success: false, message: 'You cannot follow yourself.' });
    }

    const teacher = await prisma.connectUser.findFirst({
      where: { id: teacherId, role: 'TEACHER', status: 'APPROVED' },
      select: { id: true },
    });
    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Approved teacher not found.' });
    }

    const existing = await prisma.connectFollow.findUnique({
      where: { followerId_followingId: { followerId, followingId: teacherId } },
    });

    let isFollowing = false;
    if (existing) {
      await prisma.connectFollow.delete({ where: { id: existing.id } });
      isFollowing = false;
    } else {
      await prisma.connectFollow.create({
        data: { followerId, followingId: teacherId },
      });
      isFollowing = true;
    }

    const followersCount = await prisma.connectFollow.count({
      where: { followingId: teacherId },
    });

    return res.json({
      success: true,
      data: { teacherId, isFollowing, followersCount },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 4. POSTS & LIKES (/api/connect/posts)
// =========================================================================

const ALLOWED_REACTION_EMOJIS = ['👍', '❤️', '💡', '🙏'];
const VALID_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// Lightweight 30-second in-memory cache for public landing page stats
let publicStatsCache = { data: null, expiresAt: 0 };

export const getConnectPublicStats = async (req, res) => {
  try {
    const now = Date.now();
    if (publicStatsCache.data && publicStatsCache.expiresAt > now) {
      return res.json({ success: true, data: publicStatsCache.data });
    }

    const [totalUsers, approvedTeachers, studentsCount, postsCount, studyCirclesCount] =
      await Promise.all([
        prisma.connectUser.count(),
        prisma.connectUser.count({ where: { role: 'TEACHER', status: 'APPROVED' } }),
        prisma.connectUser.count({ where: { role: 'STUDENT' } }),
        prisma.connectPost.count(),
        prisma.connectStudyCircle.count(),
      ]);

    const data = {
      totalUsers,
      approvedTeachers,
      studentsCount,
      postsCount,
      studyCirclesCount,
    };

    publicStatsCache = { data, expiresAt: now + 30_000 };
    return res.json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const buildReactionsSummary = (rows, currentUserId) => {
  const map = new Map();
  for (const r of rows) {
    if (!ALLOWED_REACTION_EMOJIS.includes(r.emoji)) continue;
    const prev = map.get(r.emoji) || { emoji: r.emoji, count: 0, reacted: false };
    prev.count += 1;
    if (currentUserId && r.userId === currentUserId) prev.reacted = true;
    map.set(r.emoji, prev);
  }
  return ALLOWED_REACTION_EMOJIS.filter((e) => map.has(e)).map((e) => map.get(e));
};

export const listPosts = async (req, res) => {
  try {
    const filter = String(req.query.filter || 'all').toLowerCase();
    const rawSubject = String(req.query.subject || '').trim();
    const subjectFilter = rawSubject.replace(/^#+/, '').trim();
    const authorIdParam = req.query.authorId ? parseInt(req.query.authorId, 10) : null;

    let followingSet = new Set();
    if (req.connectUser) {
      const follows = await prisma.connectFollow.findMany({
        where: { followerId: req.connectUser.id },
        select: { followingId: true },
      });
      followingSet = new Set(follows.map((f) => f.followingId));
    }

    const andConditions = [
      {
        author: {
          OR: [
            { role: 'STUDENT' },
            { role: 'TEACHER', status: 'APPROVED' },
          ],
        },
      },
    ];

    if (authorIdParam && !isNaN(authorIdParam)) {
      andConditions.push({ authorId: authorIdParam });
    } else if (filter === 'following') {
      if (!req.connectUser || followingSet.size === 0) {
        return res.json({ success: true, data: [] });
      }
      andConditions.push({ authorId: { in: Array.from(followingSet) } });
    }

    if (subjectFilter && subjectFilter.toLowerCase() !== 'all') {
      andConditions.push({
        OR: [
          { subjectTag: { contains: subjectFilter } },
          { author: { subjects: { contains: subjectFilter } } },
        ],
      });
    }

    const where = { AND: andConditions };

    const posts = await prisma.connectPost.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        authorId: true,
        content: true,
        linkUrl: true,
        subjectTag: true,
        createdAt: true,
        author: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            district: true,
            medium: true,
            subjects: true,
            role: true,
            status: true,
          },
        },
        _count: { select: { likes: true, comments: true } },
      },
    });

    const postIds = posts.map((p) => p.id);
    const teacherAuthorIds = Array.from(
      new Set(posts.filter((p) => p.author?.role === 'TEACHER').map((p) => p.author.id))
    );

    const [likesRows, reactionRows, authorReviewGroups, postBookmarks] = postIds.length
      ? await Promise.all([
          req.connectUser
            ? prisma.connectPostLike.findMany({
                where: { userId: req.connectUser.id, postId: { in: postIds } },
                select: { postId: true },
              })
            : Promise.resolve([]),
          prisma.connectPostReaction.findMany({
            where: { postId: { in: postIds } },
            select: { postId: true, userId: true, emoji: true },
          }),
          teacherAuthorIds.length
            ? prisma.connectReview.groupBy({
                by: ['teacherId'],
                where: { teacherId: { in: teacherAuthorIds } },
                _avg: { rating: true },
                _count: { id: true },
              })
            : Promise.resolve([]),
          req.connectUser
            ? prisma.connectBookmark.findMany({
                where: { userId: req.connectUser.id, postId: { in: postIds } },
                select: { postId: true },
              })
            : Promise.resolve([]),
        ])
      : [[], [], [], []];

    const likedPostIds = new Set(likesRows.map((l) => l.postId));
    const bookmarkedPostIds = new Set(postBookmarks.map((b) => b.postId));
    const reactionsByPost = new Map();
    for (const r of reactionRows) {
      if (!reactionsByPost.has(r.postId)) reactionsByPost.set(r.postId, []);
      reactionsByPost.get(r.postId).push(r);
    }
    const authorReviewMap = new Map(
      authorReviewGroups.map((g) => [
        g.teacherId,
        {
          avgRating: g._avg.rating ? Number(g._avg.rating.toFixed(1)) : null,
          reviewsCount: g._count.id || 0,
        },
      ])
    );

    let data = posts.map((p) => {
      const rev = p.author?.role === 'TEACHER'
        ? authorReviewMap.get(p.author.id) || { avgRating: null, reviewsCount: 0 }
        : { avgRating: null, reviewsCount: 0 };
      return {
        id: p.id,
        content: p.content,
        imageUrl: '',
        linkUrl: p.linkUrl || '',
        subjectTag: p.subjectTag || '',
        createdAt: p.createdAt,
        likesCount: p._count.likes,
        commentsCount: p._count.comments,
        isLiked: likedPostIds.has(p.id),
        isBookmarked: bookmarkedPostIds.has(p.id),
        isFollowingAuthor: followingSet.has(p.authorId),
        isOwnPost: Boolean(req.connectUser && req.connectUser.id === p.authorId),
        reactions: buildReactionsSummary(reactionsByPost.get(p.id) || [], req.connectUser?.id),
        author: {
          ...p.author,
          avgRating: rev.avgRating,
          reviewsCount: rev.reviewsCount,
        },
      };
    });

    // Balanced ranking for All Q&A: recency + verified teacher rating boost
    if (filter === 'all' && !authorIdParam) {
      const nowMs = Date.now();
      const scorePost = (p) => {
        const ageHours = Math.max(0, (nowMs - new Date(p.createdAt).getTime()) / 3600000);
        const ratingBoostHours =
          p.author?.role === 'TEACHER' && p.author.reviewsCount > 0 && p.author.avgRating
            ? (p.author.avgRating - 3) * 12
            : 0;
        return ratingBoostHours - ageHours;
      };
      data = data.sort((a, b) => scorePost(b) - scorePost(a));
    }

    return res.json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createPost = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role === 'TEACHER' && user.status !== 'APPROVED') {
      return res.status(403).json({
        success: false,
        message: 'Your teacher account must be approved before posting.',
      });
    }

    const content = String(req.body?.content || '').trim();
    const subjectTag = String(req.body?.subjectTag || user.subjects || '').trim().replace(/^#+/, '').slice(0, 80);
    const rawLink = req.body?.linkUrl ? String(req.body.linkUrl).trim().slice(0, 500) : '';
    let linkUrl = '';
    if (rawLink) {
      const candidate = /^https?:\/\//i.test(rawLink) ? rawLink : `https://${rawLink}`;
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          linkUrl = parsed.toString();
        }
      } catch {
        return res.status(400).json({ success: false, message: 'Invalid link URL.' });
      }
    }

    if (!content) {
      return res.status(400).json({ success: false, message: 'Post content is required.' });
    }

    const post = await prisma.connectPost.create({
      data: {
        authorId: user.id,
        content: content.slice(0, 2000),
        imageUrl: null,
        linkUrl: linkUrl || null,
        subjectTag: subjectTag || null,
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            district: true,
            medium: true,
            subjects: true,
            role: true,
            status: true,
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        id: post.id,
        content: post.content,
        imageUrl: '',
        linkUrl: post.linkUrl || '',
        subjectTag: post.subjectTag || '',
        createdAt: post.createdAt,
        likesCount: 0,
        commentsCount: 0,
        isLiked: false,
        isFollowingAuthor: false,
        isOwnPost: true,
        reactions: [],
        author: post.author,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const togglePostReaction = async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    const emoji = String(req.body?.emoji || '').trim();

    if (isNaN(postId) || !ALLOWED_REACTION_EMOJIS.includes(emoji)) {
      return res.status(400).json({
        success: false,
        message: 'Valid post ID and supported reaction emoji are required.',
      });
    }

    const post = await prisma.connectPost.findUnique({ where: { id: postId }, select: { id: true, authorId: true, content: true } });
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    const existing = await prisma.connectPostReaction.findUnique({
      where: { postId_userId_emoji: { postId, userId, emoji } },
    });

    if (existing) {
      await prisma.connectPostReaction.delete({ where: { id: existing.id } });
    } else {
      await prisma.connectPostReaction.create({ data: { postId, userId, emoji } });
      if (post.authorId !== userId) {
        createConnectNotification({
          userId: post.authorId,
          type: 'REACTION',
          title: `${req.connectUser.name} reacted ${emoji} to your post`,
          body: post.content?.slice(0, 120) || null,
          linkTab: 'home',
        });
      }
    }

    const allRows = await prisma.connectPostReaction.findMany({
      where: { postId },
      select: { userId: true, emoji: true },
    });

    return res.json({
      success: true,
      data: {
        postId,
        reactions: buildReactionsSummary(allRows, userId),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 4B. TEACHER REVIEWS & WEEKLY SCHEDULE
// =========================================================================

export const listTeacherReviews = async (req, res) => {
  try {
    const teacherId = parseInt(req.params.id, 10);
    if (isNaN(teacherId)) {
      return res.status(400).json({ success: false, message: 'Invalid teacher ID.' });
    }

    const [reviews, agg] = await Promise.all([
      prisma.connectReview.findMany({
        where: { teacherId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          student: { select: { id: true, name: true, avatarUrl: true, district: true } },
        },
      }),
      prisma.connectReview.aggregate({
        where: { teacherId },
        _avg: { rating: true },
        _count: { id: true },
      }),
    ]);

    return res.json({
      success: true,
      data: {
        avgRating: agg._avg.rating ? Number(agg._avg.rating.toFixed(1)) : null,
        reviewsCount: agg._count.id || 0,
        reviews,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createTeacherReview = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'STUDENT') {
      return res.status(403).json({
        success: false,
        message: 'Only students can submit teacher reviews.',
      });
    }

    const teacherId = parseInt(req.params.id, 10);
    const rating = parseInt(req.body?.rating, 10);
    const comment = String(req.body?.comment || '').trim();

    if (isNaN(teacherId) || isNaN(rating) || rating < 1 || rating > 5 || !comment) {
      return res.status(400).json({
        success: false,
        message: 'Valid rating (1-5) and review comment are required.',
      });
    }

    const eligibleBooking = await prisma.connectBooking.findFirst({
      where: {
        teacherId,
        studentId: user.id,
        status: 'COMPLETED',
        review: { is: null },
      },
      orderBy: { scheduledAt: 'desc' },
      select: { id: true },
    });

    if (!eligibleBooking) {
      return res.status(403).json({
        success: false,
        message: 'You can only review a teacher after completing a booked session.',
      });
    }

    const created = await prisma.connectReview.create({
      data: {
        teacherId,
        studentId: user.id,
        bookingId: eligibleBooking.id,
        rating,
        comment: comment.slice(0, 1000),
      },
      include: {
        student: { select: { id: true, name: true, avatarUrl: true, district: true } },
      },
    });

    const agg = await prisma.connectReview.aggregate({
      where: { teacherId },
      _avg: { rating: true },
      _count: { id: true },
    });

    return res.status(201).json({
      success: true,
      data: {
        review: created,
        avgRating: agg._avg.rating ? Number(agg._avg.rating.toFixed(1)) : rating,
        reviewsCount: agg._count.id || 1,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listMySchedule = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'TEACHER' || user.status !== 'APPROVED') {
      return res.status(403).json({ success: false, message: 'Approved teachers only.' });
    }

    const slots = await prisma.connectTeacherSchedule.findMany({
      where: { teacherId: user.id, isActive: true },
      orderBy: { id: 'asc' },
    });

    return res.json({ success: true, data: slots });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createMyScheduleSlot = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'TEACHER' || user.status !== 'APPROVED') {
      return res.status(403).json({ success: false, message: 'Approved teachers only.' });
    }

    const dayOfWeek = String(req.body?.dayOfWeek || '').trim();
    const startTime = String(req.body?.startTime || '').trim().slice(0, 16);
    const endTime = String(req.body?.endTime || '').trim().slice(0, 16);
    const mode = String(req.body?.mode || 'ONLINE').toUpperCase() === 'PHYSICAL' ? 'PHYSICAL' : 'ONLINE';
    const subject = String(req.body?.subject || '').trim().slice(0, 120) || null;
    const rawDate = String(req.body?.specificDate || '').trim().slice(0, 20);
    const specificDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;

    if (!VALID_DAYS.includes(dayOfWeek) || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: 'Valid day of week, start time, and end time are required.',
      });
    }

    const slot = await prisma.connectTeacherSchedule.create({
      data: {
        teacherId: user.id,
        subject,
        specificDate,
        dayOfWeek,
        startTime,
        endTime,
        mode,
        isActive: true,
      },
    });

    return res.status(201).json({ success: true, data: slot });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteMyScheduleSlot = async (req, res) => {
  try {
    const user = req.connectUser;
    const slotId = parseInt(req.params.slotId, 10);
    if (isNaN(slotId)) {
      return res.status(400).json({ success: false, message: 'Invalid slot ID.' });
    }

    const existing = await prisma.connectTeacherSchedule.findFirst({
      where: { id: slotId, teacherId: user.id },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Schedule slot not found.' });
    }

    await prisma.connectTeacherSchedule.delete({ where: { id: slotId } });
    return res.json({ success: true, message: 'Slot removed.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deletePost = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID.' });
    }

    const existing = await prisma.connectPost.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }
    if (existing.authorId !== req.connectUser.id) {
      return res.status(403).json({ success: false, message: 'You can only delete your own posts.' });
    }

    await prisma.connectPost.delete({ where: { id } });
    return res.json({ success: true, message: 'Post deleted.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const togglePostLike = async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    if (isNaN(postId)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID.' });
    }

    const post = await prisma.connectPost.findUnique({ where: { id: postId }, select: { id: true } });
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    const existing = await prisma.connectPostLike.findUnique({
      where: { postId_userId: { postId, userId } },
    });

    let isLiked = false;
    if (existing) {
      await prisma.connectPostLike.delete({ where: { id: existing.id } });
      isLiked = false;
    } else {
      await prisma.connectPostLike.create({ data: { postId, userId } });
      isLiked = true;
    }

    const likesCount = await prisma.connectPostLike.count({ where: { postId } });
    return res.json({ success: true, data: { postId, isLiked, likesCount } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listPostComments = async (req, res) => {
  try {
    const postId = parseInt(req.params.id, 10);
    if (isNaN(postId)) {
      return res.status(400).json({ success: false, message: 'Invalid post ID.' });
    }

    const comments = await prisma.connectPostComment.findMany({
      where: { postId },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: {
        author: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            role: true,
            status: true,
          },
        },
      },
    });

    return res.json({
      success: true,
      data: comments.map((c) => ({
        id: c.id,
        postId: c.postId,
        content: c.content,
        createdAt: c.createdAt,
        isOwnComment: Boolean(req.connectUser && req.connectUser.id === c.authorId),
        author: c.author,
      })),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createPostComment = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role === 'TEACHER' && user.status !== 'APPROVED') {
      return res.status(403).json({
        success: false,
        message: 'Only students and approved teachers can reply to posts.',
      });
    }

    const postId = parseInt(req.params.id, 10);
    const content = String(req.body?.content || '').trim();
    if (isNaN(postId) || !content) {
      return res.status(400).json({ success: false, message: 'Valid post ID and reply content are required.' });
    }

    const post = await prisma.connectPost.findUnique({ where: { id: postId }, select: { id: true, authorId: true } });
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found.' });
    }

    const created = await prisma.connectPostComment.create({
      data: {
        postId,
        authorId: user.id,
        content: content.slice(0, 1000),
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            role: true,
            status: true,
          },
        },
      },
    });

    const commentsCount = await prisma.connectPostComment.count({ where: { postId } });

    if (post.authorId !== user.id) {
      createConnectNotification({
        userId: post.authorId,
        type: 'REPLY',
        title: `${user.name} replied to your post`,
        body: content.slice(0, 140),
        linkTab: 'home',
      });
    }

    return res.status(201).json({
      success: true,
      data: {
        comment: {
          id: created.id,
          postId: created.postId,
          content: created.content,
          createdAt: created.createdAt,
          isOwnComment: true,
          author: created.author,
        },
        commentsCount,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deletePostComment = async (req, res) => {
  try {
    const commentId = parseInt(req.params.commentId, 10);
    if (isNaN(commentId)) {
      return res.status(400).json({ success: false, message: 'Invalid comment ID.' });
    }

    const existing = await prisma.connectPostComment.findUnique({ where: { id: commentId } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Comment not found.' });
    }
    if (existing.authorId !== req.connectUser.id) {
      return res.status(403).json({ success: false, message: 'You can only delete your own comments.' });
    }

    await prisma.connectPostComment.delete({ where: { id: commentId } });
    const commentsCount = await prisma.connectPostComment.count({ where: { postId: existing.postId } });

    return res.json({
      success: true,
      data: { postId: existing.postId, commentId, commentsCount },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 5. BOOKINGS (/api/connect/bookings)
// =========================================================================

export const listBookings = async (req, res) => {
  try {
    const userId = req.connectUser.id;
    const bookings = await prisma.connectBooking.findMany({
      where: {
        OR: [{ studentId: userId }, { teacherId: userId }],
      },
      orderBy: { createdAt: 'desc' },
      include: BOOKING_INCLUDE,
    });

    return res.json({
      success: true,
      data: bookings.map((b) => serializeBooking(b, userId)),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createBooking = async (req, res) => {
  try {
    const studentId = req.connectUser.id;
    const teacherId = parseInt(req.body?.teacherId, 10);
    const subject = String(req.body?.subject || '').trim();
    const mode = String(req.body?.mode || 'ONLINE').toUpperCase() === 'PHYSICAL' ? 'PHYSICAL' : 'ONLINE';
    const scheduledAtRaw = req.body?.scheduledAt;
    const saveOnly = Boolean(req.body?.saveOnly);

    if (isNaN(teacherId)) {
      return res.status(400).json({ success: false, message: 'Valid teacherId is required.' });
    }
    if (teacherId === studentId) {
      return res.status(400).json({ success: false, message: 'You cannot book your own class.' });
    }

    const teacher = await prisma.connectUser.findFirst({
      where: { id: teacherId, role: 'TEACHER', status: 'APPROVED' },
    });
    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Approved teacher not found.' });
    }

    const scheduledAt = scheduledAtRaw
      ? new Date(scheduledAtRaw)
      : new Date(Date.now() + 24 * 60 * 60 * 1000);
    const rawSlip = req.body?.slipUrl;
    const slipUrl =
      typeof rawSlip === 'string' && rawSlip.trim().length > 0 && !rawSlip.startsWith('blob:')
        ? rawSlip.trim()
        : null;

    const initialStatus = saveOnly ? 'SAVED' : slipUrl ? 'PENDING_APPROVAL' : 'UPCOMING';

    const created = await prisma.connectBooking.create({
      data: {
        studentId,
        teacherId,
        subject: subject || teacher.subjects || 'General Session',
        scheduledAt: isNaN(scheduledAt.getTime()) ? new Date(Date.now() + 86400000) : scheduledAt,
        mode,
        status: initialStatus,
        slipUrl: saveOnly ? null : slipUrl,
      },
      include: BOOKING_INCLUDE,
    });

    if (initialStatus === 'PENDING_APPROVAL') {
      createConnectNotification({
        userId: teacherId,
        type: 'BOOKING_PENDING',
        title: `New booking receipt from ${req.connectUser.name}`,
        body: `${created.subject} (${mode}) — tap to review & approve.`,
        linkTab: 'bookings',
      });
      if (teacher.phone) {
        sendConnectSms({
          phone: teacher.phone,
          recipientUserId: teacher.id,
          triggerType: 'BOOKING_RECEIPT',
          message: `${req.connectUser.name} uploaded a payment receipt for ${created.subject}. Open Bookings on edunexa.lk/connect to approve.`,
        });
      }
    }

    // Instant Booking Confirmation (GSM-7 SMS to student + Admin Web Push alert)
    if (!saveOnly) {
      handleConnectBookingNotificationsAsync({
        booking: created,
        student: req.connectUser,
        teacher,
      });
    }

    return res.status(201).json({ success: true, data: serializeBooking(created, studentId) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const uploadBookingReceipt = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    const rawSlip = req.body?.slipUrl;
    const slipUrl =
      typeof rawSlip === 'string' && rawSlip.trim().length > 0 && !rawSlip.startsWith('blob:')
        ? rawSlip.trim()
        : null;

    if (isNaN(id) || !slipUrl) {
      return res.status(400).json({ success: false, message: 'Valid booking ID and payment receipt image are required.' });
    }

    const existing = await prisma.connectBooking.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }
    if (existing.studentId !== userId) {
      return res.status(403).json({ success: false, message: 'Only the student who created this booking can upload a receipt.' });
    }
    if (!['SAVED', 'REJECTED', 'UPCOMING'].includes(existing.status)) {
      return res.status(400).json({ success: false, message: 'Receipt can only be uploaded for saved or rejected bookings.' });
    }

    const updated = await prisma.connectBooking.update({
      where: { id },
      data: {
        slipUrl,
        status: 'PENDING_APPROVAL',
        approvalNote: null,
      },
      include: BOOKING_INCLUDE,
    });

    createConnectNotification({
      userId: existing.teacherId,
      type: 'BOOKING_PENDING',
      title: `Payment receipt uploaded by ${req.connectUser.name}`,
      body: `${updated.subject} — review receipt to release class links.`,
      linkTab: 'bookings',
    });

    if (updated.teacher?.phone) {
      sendConnectSms({
        phone: updated.teacher.phone,
        recipientUserId: existing.teacherId,
        triggerType: 'BOOKING_RECEIPT',
        message: `${req.connectUser.name} uploaded a payment receipt for ${updated.subject}. Open Bookings on edunexa.lk/connect to review & approve.`,
      });
    }

    return res.json({ success: true, data: serializeBooking(updated, userId) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const approveBooking = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID.' });
    }

    const existing = await prisma.connectBooking.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }
    if (existing.teacherId !== userId) {
      return res.status(403).json({ success: false, message: 'Only the assigned teacher can approve this booking.' });
    }

    const updated = await prisma.connectBooking.update({
      where: { id },
      data: {
        status: 'APPROVED',
        approvalNote: null,
      },
      include: BOOKING_INCLUDE,
    });

    createConnectNotification({
      userId: existing.studentId,
      type: 'BOOKING_APPROVED',
      title: `${req.connectUser.name} approved your booking!`,
      body: `Your class invite links for ${updated.subject} are now unlocked.`,
      linkTab: 'bookings',
    });

    if (updated.student?.phone) {
      sendConnectSms({
        phone: updated.student.phone,
        recipientUserId: existing.studentId,
        triggerType: 'BOOKING_APPROVED',
        message: `${req.connectUser.name} approved your booking for ${updated.subject}! Open Bookings on edunexa.lk/connect to access your class links.`,
      });
    }

    return res.json({ success: true, data: serializeBooking(updated, userId) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const rejectBooking = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    const approvalNote = String(req.body?.approvalNote || '').trim().slice(0, 500) || null;
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID.' });
    }

    const existing = await prisma.connectBooking.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }
    if (existing.teacherId !== userId) {
      return res.status(403).json({ success: false, message: 'Only the assigned teacher can reject this booking.' });
    }

    const updated = await prisma.connectBooking.update({
      where: { id },
      data: {
        status: 'REJECTED',
        approvalNote,
      },
      include: BOOKING_INCLUDE,
    });

    createConnectNotification({
      userId: existing.studentId,
      type: 'BOOKING_REJECTED',
      title: `Receipt needs attention (${req.connectUser.name})`,
      body: approvalNote || `Please re-upload your payment receipt for ${updated.subject}.`,
      linkTab: 'bookings',
    });

    if (updated.student?.phone) {
      const noteSnippet = approvalNote ? ` Note: ${approvalNote.slice(0, 120)}` : '';
      sendConnectSms({
        phone: updated.student.phone,
        recipientUserId: existing.studentId,
        triggerType: 'BOOKING_REJECTED',
        message: `Your payment receipt for ${updated.subject} was rejected by ${req.connectUser.name}.${noteSnippet} Please re-upload in Bookings.`,
      });
    }

    return res.json({ success: true, data: serializeBooking(updated, userId) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateBooking = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    const status = String(req.body?.status || '').toUpperCase();

    if (isNaN(id) || !['SAVED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'UPCOMING', 'COMPLETED', 'CANCELLED'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid booking ID or status.' });
    }

    const existing = await prisma.connectBooking.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }
    if (existing.studentId !== userId && existing.teacherId !== userId) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }
    // Prevent student from self-approving via PATCH
    if (status === 'APPROVED' && existing.teacherId !== userId) {
      return res.status(403).json({ success: false, message: 'Only the teacher can approve a booking.' });
    }

    const updated = await prisma.connectBooking.update({
      where: { id },
      data: { status },
      include: BOOKING_INCLUDE,
    });

    return res.json({ success: true, data: serializeBooking(updated, userId) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 6. MESSAGES (/api/connect/messages/*)
// =========================================================================

export const listMessageThreads = async (req, res) => {
  try {
    const userId = req.connectUser.id;
    const [messages, unreadGroups] = await Promise.all([
      prisma.connectMessage.findMany({
        where: {
          OR: [{ senderId: userId }, { receiverId: userId }],
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          senderId: true,
          receiverId: true,
          body: true,
          linkUrl: true,
          imageExpiresAt: true,
          createdAt: true,
          sender: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              role: true,
              subjects: true,
              district: true,
              isOnline: true,
              availabilityStatus: true,
            },
          },
          receiver: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              role: true,
              subjects: true,
              district: true,
              isOnline: true,
              availabilityStatus: true,
            },
          },
        },
        take: 150,
      }),
      prisma.connectMessage.groupBy({
        by: ['senderId'],
        where: { receiverId: userId, isRead: false },
        _count: { id: true },
      }),
    ]);

    const unreadBySender = new Map(unreadGroups.map((g) => [g.senderId, g._count.id || 0]));

    const threadMap = new Map();
    for (const msg of messages) {
      const peer = msg.senderId === userId ? msg.receiver : msg.sender;
      if (!peer || threadMap.has(peer.id)) continue;
      threadMap.set(peer.id, {
        peer,
        unreadCount: unreadBySender.get(peer.id) || 0,
        lastMessage: {
          id: msg.id,
          body: msg.body || (msg.imageExpiresAt ? 'Photo' : msg.linkUrl ? 'Link' : ''),
          senderId: msg.senderId,
          createdAt: msg.createdAt,
        },
      });
    }

    return res.json({ success: true, data: Array.from(threadMap.values()) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
let lastImageCleanupAt = 0;

const cleanupExpiredConnectChatImages = () => {
  const now = Date.now();
  if (now - lastImageCleanupAt < 5 * 60 * 1000) return;
  lastImageCleanupAt = now;
  const cutoff = new Date(now);
  Promise.all([
    prisma.connectMessage.updateMany({
      where: { imageUrl: { not: null }, imageExpiresAt: { lt: cutoff } },
      data: { imageUrl: null },
    }),
    prisma.connectStudyCircleMessage.updateMany({
      where: { imageUrl: { not: null }, imageExpiresAt: { lt: cutoff } },
      data: { imageUrl: null },
    }),
  ]).catch(() => {});
};

const extractFirstHttpUrl = (text) => {
  if (!text || typeof text !== 'string') return null;
  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return null;
  return sanitizeSafeHttpUrl(match[0]);
};

const serializeChatMediaFields = (msg) => {
  const nowMs = Date.now();
  const expiresAtMs = msg.imageExpiresAt ? new Date(msg.imageExpiresAt).getTime() : null;
  const isExpired = Boolean(expiresAtMs && expiresAtMs <= nowMs);
  return {
    linkUrl: msg.linkUrl || '',
    imageUrl: isExpired ? '' : msg.imageUrl || '',
    imageExpiresAt: msg.imageExpiresAt || null,
    imageExpired: isExpired,
  };
};

export const getMessagesWithUser = async (req, res) => {
  try {
    cleanupExpiredConnectChatImages();
    const meId = req.connectUser.id;
    const peerId = parseInt(req.params.userId, 10);
    if (isNaN(peerId)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.' });
    }

    const [peer, messages] = await Promise.all([
      prisma.connectUser.findUnique({
        where: { id: peerId },
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          role: true,
          subjects: true,
          district: true,
          isOnline: true,
          availabilityStatus: true,
        },
      }),
      prisma.connectMessage.findMany({
        where: {
          OR: [
            { senderId: meId, receiverId: peerId },
            { senderId: peerId, receiverId: meId },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    if (!peer) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    // Mark incoming unread messages from this peer as read
    await prisma.connectMessage.updateMany({
      where: { senderId: peerId, receiverId: meId, isRead: false },
      data: { isRead: true },
    });

    const serialized = messages.reverse().map((m) => ({
      id: m.id,
      senderId: m.senderId,
      receiverId: m.receiverId,
      body: m.body,
      createdAt: m.createdAt,
      ...serializeChatMediaFields(m),
    }));

    let threadState = null;
    if (req.connectUser.role === 'TEACHER' && peer.role === 'STUDENT') {
      const ts = await prisma.connectChatThreadState.findUnique({
        where: { teacherId_studentId: { teacherId: meId, studentId: peerId } },
        select: { aiPaused: true, needsAdminReply: true },
      });
      threadState = {
        aiPaused: Boolean(ts?.aiPaused),
        needsAdminReply: Boolean(ts?.needsAdminReply),
        aiAutoReplyEnabled: Boolean(req.connectUser.aiAutoReplyEnabled && req.connectUser.linkedInstituteId),
      };
    }

    return res.json({ success: true, data: { peer, messages: serialized, threadState } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const sendConnectMessage = async (req, res) => {
  try {
    const senderId = req.connectUser.id;
    const receiverId = parseInt(req.body?.receiverId, 10);
    const body = String(req.body?.body || '').trim();
    const rawLink = req.body?.linkUrl;
    const linkUrl = rawLink ? sanitizeSafeHttpUrl(rawLink) : extractFirstHttpUrl(body);
    const rawImg = req.body?.imageUrl;
    const imageUrl =
      typeof rawImg === 'string' && rawImg.trim().length > 0 && !rawImg.startsWith('blob:')
        ? rawImg.trim()
        : null;

    if (isNaN(receiverId) || (!body && !imageUrl && !linkUrl)) {
      return res.status(400).json({
        success: false,
        message: 'receiverId and message text, image, or link are required.',
      });
    }
    if (receiverId === senderId) {
      return res.status(400).json({ success: false, message: 'Cannot message yourself.' });
    }

    const receiver = await prisma.connectUser.findUnique({
      where: { id: receiverId },
      select: { id: true, email: true, role: true },
    });
    if (!receiver) {
      return res.status(404).json({ success: false, message: 'Recipient not found.' });
    }

    const imageExpiresAt = imageUrl ? new Date(Date.now() + SEVEN_DAYS_MS) : null;

    const created = await prisma.connectMessage.create({
      data: {
        senderId,
        receiverId,
        body: body.slice(0, 2000),
        linkUrl: linkUrl || null,
        imageUrl,
        imageExpiresAt,
      },
    });

    // Non-blocking push notification if a student messages a Connect teacher linked to an Admin account
    if (req.connectUser?.role === 'STUDENT' && receiver?.email) {
      Promise.resolve()
        .then(async () => {
          const matchedUsers = await prisma.user.findMany({
            where: { email: receiver.email, isActive: true },
            select: { id: true, instituteId: true },
          });
          const userIds = matchedUsers.map((u) => u.id);
          if (userIds.length > 0) {
            sendPushToUsersAsync({
              userIds,
              title: `New message from ${req.connectUser.name || 'a Student'}`,
              body: (body || 'Sent an attachment in EduNexa Connect').slice(0, 120),
              url: '/connect',
              tag: `connect-msg-${senderId}`,
            });
          }
        })
        .catch(() => {});
    }

    // Dispatch Connect Web Push heads-up notification with sound to receiver
    if (receiverId !== senderId) {
      sendPushToConnectUserAsync({
        userId: receiverId,
        title: `New message from ${req.connectUser?.name || 'EduNexa Connect'}`,
        body: (body || 'Sent an attachment in EduNexa Connect').slice(0, 140),
        url: '/connect?tab=chat',
        tag: `connect-dm-${senderId}`,
      });
    }

    // Trigger EduNexa Connect AI Auto-Pilot if student messaged a linked teacher
    if (req.connectUser?.role === 'STUDENT' && receiver?.role === 'TEACHER' && body) {
      handleConnectAutoReplyAsync({
        teacherId: receiverId,
        studentId: senderId,
        studentName: req.connectUser.name,
        messageBody: body,
      });
    }

    // If teacher manually replies, clear needsAdminReply flag
    if (req.connectUser?.role === 'TEACHER' && receiver?.role === 'STUDENT') {
      prisma.connectChatThreadState
        .updateMany({
          where: { teacherId: senderId, studentId: receiverId, needsAdminReply: true },
          data: { needsAdminReply: false },
        })
        .catch(() => {});
    }

    return res.status(201).json({
      success: true,
      data: {
        id: created.id,
        senderId: created.senderId,
        receiverId: created.receiverId,
        body: created.body,
        createdAt: created.createdAt,
        ...serializeChatMediaFields(created),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 7. SUPER ADMIN GOVERNANCE (/api/connect/super-admin/*)
// =========================================================================

export const getSuperAdminConnectStats = async (req, res) => {
  try {
    const [
      pendingTeachers,
      approvedTeachers,
      rejectedTeachers,
      totalStudents,
      totalPosts,
      totalBookings,
      pendingBoostRequests,
    ] = await Promise.all([
      prisma.connectUser.count({ where: { role: 'TEACHER', status: 'PENDING' } }),
      prisma.connectUser.count({ where: { role: 'TEACHER', status: 'APPROVED' } }),
      prisma.connectUser.count({ where: { role: 'TEACHER', status: 'REJECTED' } }),
      prisma.connectUser.count({ where: { role: 'STUDENT' } }),
      prisma.connectPost.count(),
      prisma.connectBooking.count(),
      prisma.connectFeaturedRequest.count({ where: { status: 'PENDING' } }),
    ]);

    return res.json({
      success: true,
      data: {
        pendingTeachers,
        approvedTeachers,
        rejectedTeachers,
        totalStudents,
        totalPosts,
        totalBookings,
        pendingBoostRequests,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listSuperAdminConnectTeachers = async (req, res) => {
  try {
    const status = String(req.query.status || 'PENDING').toUpperCase();
    const where = { role: 'TEACHER' };
    if (['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      where.status = status;
    }

    const teachers = await prisma.connectUser.findMany({
      where,
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      include: {
        _count: { select: { followers: true, posts: true, teacherBookings: true } },
      },
    });

    return res.json({
      success: true,
      data: teachers.map((t) =>
        sanitizeConnectUser(t, {
          followersCount: t._count.followers,
          postsCount: t._count.posts,
          bookingsCount: t._count.teacherBookings,
        })
      ),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateSuperAdminTeacherFeatured = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid teacher ID.' });
    }

    const existing = await prisma.connectUser.findFirst({
      where: { id, role: 'TEACHER' },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Teacher not found.' });
    }

    const isFeatured = Boolean(req.body?.isFeatured);
    let featuredUntil = null;
    if (isFeatured && req.body?.featuredUntil) {
      const parsed = new Date(req.body.featuredUntil);
      if (!isNaN(parsed.getTime())) featuredUntil = parsed;
    }

    const updated = await prisma.connectUser.update({
      where: { id },
      data: {
        isFeatured,
        featuredUntil: isFeatured ? featuredUntil : null,
      },
    });

    return res.json({
      success: true,
      message: isFeatured
        ? `${updated.name} is now Featured on EduNexa Connect.`
        : `${updated.name} removed from Featured teachers.`,
      data: sanitizeConnectUser(updated),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listSuperAdminConnectStudents = async (req, res) => {
  try {
    const students = await prisma.connectUser.findMany({
      where: { role: 'STUDENT' },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { following: true, studentBookings: true } },
      },
      take: 200,
    });

    return res.json({
      success: true,
      data: students.map((s) =>
        sanitizeConnectUser(s, {
          followingCount: s._count.following,
          bookingsCount: s._count.studentBookings,
        })
      ),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 8. FEATURED TEACHER BOOST REQUESTS (BANK TRANSFER SLIP FLOW)
// =========================================================================

export const submitFeaturedRequest = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'TEACHER' || user.status !== 'APPROVED') {
      return res.status(403).json({
        success: false,
        message: 'Only approved teachers can submit a Featured Boost request.',
      });
    }

    const slipUrl = String(req.body?.slipUrl || '').trim();
    const planDays = Math.max(7, Math.min(365, parseInt(req.body?.planDays, 10) || 30));
    const amountLkr = Math.max(0, parseInt(req.body?.amountLkr, 10) || 1500);
    const note = req.body?.note ? String(req.body.note).trim().slice(0, 500) : null;

    if (!slipUrl) {
      return res.status(400).json({
        success: false,
        message: 'Please upload your bank transfer payment slip image.',
      });
    }

    const existingPending = await prisma.connectFeaturedRequest.findFirst({
      where: { teacherId: user.id, status: 'PENDING' },
    });
    if (existingPending) {
      return res.status(409).json({
        success: false,
        message: 'You already have a Boost request pending Super Admin review.',
        data: existingPending,
      });
    }

    const created = await prisma.connectFeaturedRequest.create({
      data: {
        teacherId: user.id,
        planDays,
        amountLkr,
        slipUrl,
        note,
        status: 'PENDING',
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Boost request submitted! Super Admin will verify your slip shortly.',
      data: created,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getMyFeaturedRequests = async (req, res) => {
  try {
    const user = req.connectUser;
    const [requests, bankAccounts] = await Promise.all([
      prisma.connectFeaturedRequest.findMany({
        where: { teacherId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.platformBankAccount.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          bankName: true,
          branchName: true,
          accountHolderName: true,
          accountNumber: true,
          instructions: true,
        },
      }),
    ]);

    return res.json({
      success: true,
      data: {
        latest: requests[0] || null,
        requests,
        bankAccounts,
        defaultPlan: { planDays: 30, amountLkr: 1500 },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listSuperAdminFeaturedRequests = async (req, res) => {
  try {
    const status = String(req.query.status || 'PENDING').toUpperCase();
    const where = ['PENDING', 'APPROVED', 'REJECTED'].includes(status) ? { status } : {};

    const requests = await prisma.connectFeaturedRequest.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        teacher: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatarUrl: true,
            district: true,
            medium: true,
            subjects: true,
            isFeatured: true,
            featuredUntil: true,
          },
        },
      },
      take: 100,
    });

    return res.json({ success: true, data: requests });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const reviewSuperAdminFeaturedRequest = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const nextStatus = String(req.body?.status || '').toUpperCase();
    const note = req.body?.note ? String(req.body.note).trim().slice(0, 500) : undefined;

    if (isNaN(id) || !['APPROVED', 'REJECTED'].includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Valid request ID and status (APPROVED or REJECTED) are required.',
      });
    }

    const existing = await prisma.connectFeaturedRequest.findUnique({
      where: { id },
      include: { teacher: { select: { id: true, name: true, phone: true, featuredUntil: true } } },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Boost request not found.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const updatedRequest = await tx.connectFeaturedRequest.update({
        where: { id },
        data: {
          status: nextStatus,
          reviewedAt: new Date(),
          ...(note !== undefined ? { note } : {}),
        },
      });

      let featuredUntil = null;
      if (nextStatus === 'APPROVED') {
        const baseMs =
          existing.teacher?.featuredUntil &&
          new Date(existing.teacher.featuredUntil).getTime() > Date.now()
            ? new Date(existing.teacher.featuredUntil).getTime()
            : Date.now();
        featuredUntil = new Date(baseMs + (existing.planDays || 30) * 24 * 60 * 60 * 1000);

        await tx.connectUser.update({
          where: { id: existing.teacherId },
          data: {
            isFeatured: true,
            featuredUntil,
          },
        });
      }

      return { updatedRequest, featuredUntil };
    });

    if (nextStatus === 'APPROVED' && existing.teacher?.phone) {
      sendConnectSms({
        phone: existing.teacher.phone,
        recipientUserId: existing.teacherId,
        triggerType: 'FEATURED_APPROVED',
        message: `Your Featured Teacher boost is now LIVE for ${existing.planDays || 30} days! Your profile is pinned to the top of Search.`,
      });
    }

    return res.json({
      success: true,
      message:
        nextStatus === 'APPROVED'
          ? `${existing.teacher?.name || 'Teacher'} approved & featured for ${existing.planDays} days.`
          : 'Boost request rejected.',
      data: result,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 9. STUDY CIRCLES (/api/connect/circles)
// =========================================================================

export const listStudyCircles = async (req, res) => {
  try {
    const circles = await prisma.connectStudyCircle.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        creator: { select: { id: true, name: true, avatarUrl: true, district: true } },
        _count: { select: { members: true } },
      },
    });

    const circleIds = circles.map((c) => c.id);
    const [memberships, latestMsgGroups] =
      circleIds.length > 0
        ? await Promise.all([
            req.connectUser
              ? prisma.connectStudyCircleMember.findMany({
                  where: { userId: req.connectUser.id, circleId: { in: circleIds } },
                  select: { circleId: true },
                })
              : Promise.resolve([]),
            prisma.connectStudyCircleMessage.groupBy({
              by: ['circleId'],
              where: { circleId: { in: circleIds } },
              _max: { createdAt: true },
            }),
          ])
        : [[], []];

    const joinedIds = new Set(memberships.map((m) => m.circleId));
    const lastMessageMap = new Map(
      latestMsgGroups.map((g) => [g.circleId, g._max?.createdAt || null])
    );

    return res.json({
      success: true,
      data: circles.map((c) => ({
        id: c.id,
        name: c.name,
        subject: c.subject,
        district: c.district,
        createdAt: c.createdAt,
        creator: c.creator,
        membersCount: c._count.members,
        isJoined: joinedIds.has(c.id),
        lastMessageAt: lastMessageMap.get(c.id) || null,
      })),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createStudyCircle = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'TEACHER' || user.status !== 'APPROVED') {
      return res.status(403).json({
        success: false,
        message: 'Only approved teachers can create a Study Circle.',
      });
    }

    const name = String(req.body?.name || '').trim().slice(0, 80);
    const subject = String(req.body?.subject || '').trim().replace(/^#+/, '').slice(0, 50);
    const district = String(req.body?.district || user.district || 'Colombo').trim().slice(0, 50);

    if (!name || !subject) {
      return res.status(400).json({
        success: false,
        message: 'Study Circle name and subject are required.',
      });
    }

    const created = await prisma.$transaction(async (tx) => {
      const circle = await tx.connectStudyCircle.create({
        data: {
          name,
          subject,
          district,
          creatorId: user.id,
        },
        include: {
          creator: { select: { id: true, name: true, avatarUrl: true, district: true } },
        },
      });

      await tx.connectStudyCircleMember.create({
        data: {
          circleId: circle.id,
          userId: user.id,
        },
      });

      return circle;
    });

    return res.status(201).json({
      success: true,
      data: {
        id: created.id,
        name: created.name,
        subject: created.subject,
        district: created.district,
        createdAt: created.createdAt,
        creator: created.creator,
        membersCount: 1,
        isJoined: true,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const toggleJoinStudyCircle = async (req, res) => {
  try {
    const circleId = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    if (isNaN(circleId)) {
      return res.status(400).json({ success: false, message: 'Invalid study circle ID.' });
    }

    const circle = await prisma.connectStudyCircle.findUnique({
      where: { id: circleId },
      select: { id: true },
    });
    if (!circle) {
      return res.status(404).json({ success: false, message: 'Study circle not found.' });
    }

    const existing = await prisma.connectStudyCircleMember.findUnique({
      where: { circleId_userId: { circleId, userId } },
    });

    let isJoined = false;
    if (existing) {
      await prisma.connectStudyCircleMember.delete({ where: { id: existing.id } });
      isJoined = false;
    } else {
      await prisma.connectStudyCircleMember.create({ data: { circleId, userId } });
      isJoined = true;
    }

    const membersCount = await prisma.connectStudyCircleMember.count({ where: { circleId } });
    return res.json({
      success: true,
      data: { circleId, isJoined, membersCount },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listStudyCircleMessages = async (req, res) => {
  try {
    cleanupExpiredConnectChatImages();
    const circleId = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    if (isNaN(circleId)) {
      return res.status(400).json({ success: false, message: 'Invalid study circle ID.' });
    }

    const membership = await prisma.connectStudyCircleMember.findUnique({
      where: { circleId_userId: { circleId, userId } },
      select: { id: true },
    });
    if (!membership) {
      return res.status(403).json({
        success: false,
        message: 'Join this study circle to view group messages.',
      });
    }

    const messages = await prisma.connectStudyCircleMessage.findMany({
      where: { circleId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            role: true,
            status: true,
            district: true,
            subjects: true,
          },
        },
        replyTo: {
          select: {
            id: true,
            body: true,
            sender: { select: { id: true, name: true } },
          },
        },
      },
    });

    const data = messages.reverse().map((m) => ({
      id: m.id,
      circleId: m.circleId,
      senderId: m.senderId,
      body: m.body,
      ...serializeChatMediaFields(m),
      replyToId: m.replyToId || null,
      replyTo: m.replyTo
        ? {
            id: m.replyTo.id,
            body: m.replyTo.body,
            sender: m.replyTo.sender,
          }
        : null,
      createdAt: m.createdAt,
      sender: {
        id: m.sender.id,
        name: m.sender.name,
        avatarUrl: m.sender.avatarUrl || '',
        role: m.sender.role,
        teacherApprovalStatus: m.sender.status,
        district: m.sender.district,
        subjects: m.sender.subjects || '',
      },
    }));

    return res.json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const sendStudyCircleMessage = async (req, res) => {
  try {
    const circleId = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    const body = String(req.body?.body || '').trim();
    const rawReplyToId = req.body?.replyToId ? parseInt(req.body.replyToId, 10) : null;
    const rawLink = req.body?.linkUrl;
    const linkUrl = rawLink ? sanitizeSafeHttpUrl(rawLink) : extractFirstHttpUrl(body);
    const rawImg = req.body?.imageUrl;
    const imageUrl =
      typeof rawImg === 'string' && rawImg.trim().length > 0 && !rawImg.startsWith('blob:')
        ? rawImg.trim()
        : null;

    if (isNaN(circleId) || (!body && !imageUrl && !linkUrl)) {
      return res.status(400).json({
        success: false,
        message: 'Valid study circle ID and message text, image, or link are required.',
      });
    }

    const membership = await prisma.connectStudyCircleMember.findUnique({
      where: { circleId_userId: { circleId, userId } },
      select: { id: true },
    });
    if (!membership) {
      return res.status(403).json({
        success: false,
        message: 'Join this study circle to send messages.',
      });
    }

    let validReplyToId = null;
    if (rawReplyToId && !isNaN(rawReplyToId)) {
      const targetMsg = await prisma.connectStudyCircleMessage.findFirst({
        where: { id: rawReplyToId, circleId },
        select: { id: true },
      });
      if (targetMsg) validReplyToId = targetMsg.id;
    }

    const imageExpiresAt = imageUrl ? new Date(Date.now() + SEVEN_DAYS_MS) : null;

    const created = await prisma.connectStudyCircleMessage.create({
      data: {
        circleId,
        senderId: userId,
        body: body.slice(0, 2000),
        linkUrl: linkUrl || null,
        imageUrl,
        imageExpiresAt,
        replyToId: validReplyToId,
      },
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            role: true,
            status: true,
            district: true,
            subjects: true,
          },
        },
        replyTo: {
          select: {
            id: true,
            body: true,
            sender: { select: { id: true, name: true } },
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        id: created.id,
        circleId: created.circleId,
        senderId: created.senderId,
        body: created.body,
        ...serializeChatMediaFields(created),
        replyToId: created.replyToId || null,
        replyTo: created.replyTo
          ? {
              id: created.replyTo.id,
              body: created.replyTo.body,
              sender: created.replyTo.sender,
            }
          : null,
        createdAt: created.createdAt,
        sender: {
          id: created.sender.id,
          name: created.sender.name,
          avatarUrl: created.sender.avatarUrl || '',
          role: created.sender.role,
          teacherApprovalStatus: created.sender.status,
          district: created.sender.district,
          subjects: created.sender.subjects || '',
        },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 9B. STUDY CIRCLE POLLS (/api/connect/circles/:id/polls)
// =========================================================================

const serializeCirclePoll = (poll, userId) => {
  const options = Array.isArray(poll.options) ? poll.options : [];
  const votes = Array.isArray(poll.votes) ? poll.votes : [];
  const voteCounts = options.map(() => 0);
  let myVoteIndex = null;

  for (const v of votes) {
    if (v.optionIndex >= 0 && v.optionIndex < voteCounts.length) {
      voteCounts[v.optionIndex] += 1;
    }
    if (userId && v.userId === userId) {
      myVoteIndex = v.optionIndex;
    }
  }

  return {
    id: poll.id,
    circleId: poll.circleId,
    creatorId: poll.creatorId,
    question: poll.question,
    options,
    voteCounts,
    totalVotes: votes.length,
    myVoteIndex,
    createdAt: poll.createdAt,
    creator: poll.creator
      ? {
          id: poll.creator.id,
          name: poll.creator.name,
          avatarUrl: poll.creator.avatarUrl || '',
          role: poll.creator.role,
          teacherApprovalStatus: poll.creator.status,
        }
      : null,
  };
};

export const listStudyCirclePolls = async (req, res) => {
  try {
    const circleId = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    if (isNaN(circleId)) {
      return res.status(400).json({ success: false, message: 'Invalid study circle ID.' });
    }

    const membership = await prisma.connectStudyCircleMember.findUnique({
      where: { circleId_userId: { circleId, userId } },
      select: { id: true },
    });
    if (!membership) {
      return res.status(403).json({ success: false, message: 'Join this study circle to view polls.' });
    }

    const polls = await prisma.connectCirclePoll.findMany({
      where: { circleId },
      orderBy: { createdAt: 'asc' },
      take: 50,
      include: {
        creator: { select: { id: true, name: true, avatarUrl: true, role: true, status: true } },
        votes: { select: { userId: true, optionIndex: true } },
      },
    });

    return res.json({
      success: true,
      data: polls.map((p) => serializeCirclePoll(p, userId)),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createStudyCirclePoll = async (req, res) => {
  try {
    const circleId = parseInt(req.params.id, 10);
    const userId = req.connectUser.id;
    const question = String(req.body?.question || '').trim().slice(0, 280);
    const rawOptions = Array.isArray(req.body?.options) ? req.body.options : [];
    const options = rawOptions
      .map((o) => String(o || '').trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 4);

    if (isNaN(circleId) || !question || options.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'A poll question and 2 to 4 non-empty options are required.',
      });
    }

    const membership = await prisma.connectStudyCircleMember.findUnique({
      where: { circleId_userId: { circleId, userId } },
      select: { id: true },
    });
    if (!membership) {
      return res.status(403).json({ success: false, message: 'Join this study circle to create polls.' });
    }

    const created = await prisma.connectCirclePoll.create({
      data: {
        circleId,
        creatorId: userId,
        question,
        options,
      },
      include: {
        creator: { select: { id: true, name: true, avatarUrl: true, role: true, status: true } },
        votes: { select: { userId: true, optionIndex: true } },
      },
    });

    return res.status(201).json({
      success: true,
      data: serializeCirclePoll(created, userId),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const voteStudyCirclePoll = async (req, res) => {
  try {
    const circleId = parseInt(req.params.id, 10);
    const pollId = parseInt(req.params.pollId, 10);
    const userId = req.connectUser.id;
    const optionIndex = parseInt(req.body?.optionIndex, 10);

    if (isNaN(circleId) || isNaN(pollId) || isNaN(optionIndex)) {
      return res.status(400).json({ success: false, message: 'Valid circleId, pollId, and optionIndex are required.' });
    }

    const membership = await prisma.connectStudyCircleMember.findUnique({
      where: { circleId_userId: { circleId, userId } },
      select: { id: true },
    });
    if (!membership) {
      return res.status(403).json({ success: false, message: 'Join this study circle to vote.' });
    }

    const poll = await prisma.connectCirclePoll.findFirst({
      where: { id: pollId, circleId },
    });
    if (!poll) {
      return res.status(404).json({ success: false, message: 'Poll not found.' });
    }

    const options = Array.isArray(poll.options) ? poll.options : [];
    if (optionIndex < 0 || optionIndex >= options.length) {
      return res.status(400).json({ success: false, message: 'Invalid poll option.' });
    }

    await prisma.connectCirclePollVote.upsert({
      where: { pollId_userId: { pollId, userId } },
      create: { pollId, userId, optionIndex },
      update: { optionIndex },
    });

    const refreshed = await prisma.connectCirclePoll.findUnique({
      where: { id: pollId },
      include: {
        creator: { select: { id: true, name: true, avatarUrl: true, role: true, status: true } },
        votes: { select: { userId: true, optionIndex: true } },
      },
    });

    return res.json({
      success: true,
      data: serializeCirclePoll(refreshed, userId),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 10. NOTIFICATIONS, BOOKMARKS & NOTES VAULT
// =========================================================================

export const listConnectNotifications = async (req, res) => {
  try {
    const userId = req.connectUser.id;
    const [notifications, unreadCount] = await Promise.all([
      prisma.connectNotification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.connectNotification.count({
        where: { userId, isRead: false },
      }),
    ]);

    return res.json({
      success: true,
      data: { notifications, unreadCount },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const markAllConnectNotificationsRead = async (req, res) => {
  try {
    const userId = req.connectUser.id;
    await prisma.connectNotification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    return res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listConnectBookmarks = async (req, res) => {
  try {
    const userId = req.connectUser.id;
    const rows = await prisma.connectBookmark.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        post: {
          include: {
            author: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
                district: true,
                role: true,
                status: true,
              },
            },
            _count: { select: { likes: true, comments: true } },
          },
        },
        teacher: {
          include: {
            _count: { select: { followers: true, posts: true } },
          },
        },
      },
    });

    const posts = rows
      .filter((r) => r.post)
      .map((r) => ({
        bookmarkId: r.id,
        id: r.post.id,
        content: r.post.content,
        linkUrl: r.post.linkUrl || '',
        subjectTag: r.post.subjectTag || '',
        createdAt: r.post.createdAt,
        likesCount: r.post._count.likes,
        commentsCount: r.post._count.comments,
        author: r.post.author
          ? {
              id: r.post.author.id,
              name: r.post.author.name,
              avatarUrl: r.post.author.avatarUrl || '',
              district: r.post.author.district || '',
              role: r.post.author.role,
              status: r.post.author.status,
              teacherApprovalStatus: r.post.author.status,
            }
          : null,
      }));

    const teachers = rows
      .filter((r) => r.teacher && r.teacher.role === 'TEACHER' && r.teacher.status === 'APPROVED')
      .map((r) =>
        sanitizeConnectUser(r.teacher, {
          bookmarkId: r.id,
          followersCount: r.teacher._count.followers,
          postsCount: r.teacher._count.posts,
          isBookmarked: true,
        })
      );

    return res.json({ success: true, data: { posts, teachers } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const toggleConnectBookmark = async (req, res) => {
  try {
    const userId = req.connectUser.id;
    const postId = req.body?.postId ? parseInt(req.body.postId, 10) : null;
    const teacherId = req.body?.teacherId ? parseInt(req.body.teacherId, 10) : null;

    if ((!postId || isNaN(postId)) && (!teacherId || isNaN(teacherId))) {
      return res.status(400).json({ success: false, message: 'Valid postId or teacherId is required.' });
    }

    if (postId && !isNaN(postId)) {
      const existing = await prisma.connectBookmark.findFirst({
        where: { userId, postId },
      });
      if (existing) {
        await prisma.connectBookmark.delete({ where: { id: existing.id } });
        return res.json({ success: true, data: { postId, isBookmarked: false } });
      }
      await prisma.connectBookmark.create({ data: { userId, postId } });
      return res.json({ success: true, data: { postId, isBookmarked: true } });
    }

    const existing = await prisma.connectBookmark.findFirst({
      where: { userId, teacherId },
    });
    if (existing) {
      await prisma.connectBookmark.delete({ where: { id: existing.id } });
      return res.json({ success: true, data: { teacherId, isBookmarked: false } });
    }
    await prisma.connectBookmark.create({ data: { userId, teacherId } });
    return res.json({ success: true, data: { teacherId, isBookmarked: true } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listConnectResources = async (req, res) => {
  try {
    const { subject, grade, medium, q } = req.query;
    const where = {};

    if (subject && String(subject).trim() && String(subject).trim() !== 'All') {
      where.subject = { contains: String(subject).trim() };
    }
    if (grade && String(grade).trim() && String(grade).trim() !== 'All') {
      where.grade = String(grade).trim();
    }
    if (medium && String(medium).trim() && String(medium).trim() !== 'All') {
      where.medium = String(medium).trim();
    }
    if (q && String(q).trim()) {
      const search = String(q).trim();
      where.OR = [
        { title: { contains: search } },
        { subject: { contains: search } },
        { resourceType: { contains: search } },
      ];
    }

    const resources = await prisma.connectResource.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        uploader: {
          select: { id: true, name: true, avatarUrl: true, district: true, role: true, status: true },
        },
      },
    });

    const data = resources.map((r) => ({
      id: r.id,
      title: r.title,
      subject: r.subject,
      grade: r.grade,
      medium: r.medium,
      resourceType: r.resourceType,
      linkUrl: r.linkUrl,
      createdAt: r.createdAt,
      isOwn: Boolean(req.connectUser && req.connectUser.id === r.uploaderId),
      uploader: r.uploader,
    }));

    return res.json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createConnectResource = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'TEACHER' || user.status !== 'APPROVED') {
      return res.status(403).json({
        success: false,
        message: 'Only approved teachers can upload free past papers and notes.',
      });
    }

    const title = String(req.body?.title || '').trim().slice(0, 160);
    const subject = String(req.body?.subject || '').trim().slice(0, 100);
    const grade = String(req.body?.grade || 'A/L').trim().slice(0, 40);
    const medium = String(req.body?.medium || user.medium || 'English').trim().slice(0, 30);
    const resourceType = String(req.body?.resourceType || 'Short Note').trim().slice(0, 40);
    const linkUrl = sanitizeSafeHttpUrl(req.body?.linkUrl);

    if (!title || !subject || !linkUrl) {
      return res.status(400).json({
        success: false,
        message: 'Title, subject, and a valid http/https link are required.',
      });
    }

    const created = await prisma.connectResource.create({
      data: {
        uploaderId: user.id,
        title,
        subject,
        grade,
        medium,
        resourceType,
        linkUrl,
      },
      include: {
        uploader: {
          select: { id: true, name: true, avatarUrl: true, district: true, role: true, status: true },
        },
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        id: created.id,
        title: created.title,
        subject: created.subject,
        grade: created.grade,
        medium: created.medium,
        resourceType: created.resourceType,
        linkUrl: created.linkUrl,
        createdAt: created.createdAt,
        isOwn: true,
        uploader: created.uploader,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteConnectResource = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid resource ID.' });
    }

    const existing = await prisma.connectResource.findFirst({
      where: { id, uploaderId: req.connectUser.id },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Resource not found.' });
    }

    await prisma.connectResource.delete({ where: { id } });
    return res.json({ success: true, message: 'Resource deleted.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 11. TEACHER CLASS POSTERS (MAX 3, 7-DAY AUTO-EXPIRY)
// =========================================================================

export const listMyPosters = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'TEACHER') {
      return res.status(403).json({ success: false, message: 'Only teachers can manage class posters.' });
    }
    const posters = await getActiveTeacherPosters(user.id, user.posterUrl);
    return res.json({ success: true, data: posters });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const addMyPoster = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'TEACHER' || user.status !== 'APPROVED') {
      return res.status(403).json({ success: false, message: 'Only approved teachers can upload posters.' });
    }
    const imageUrl = String(req.body?.imageUrl || '').trim();
    if (!imageUrl || imageUrl.startsWith('blob:')) {
      return res.status(400).json({ success: false, message: 'A valid poster image is required.' });
    }

    const now = new Date();
    await prisma.connectTeacherPoster.deleteMany({
      where: { teacherId: user.id, expiresAt: { lt: now } },
    });

    const activeCount = await prisma.connectTeacherPoster.count({
      where: { teacherId: user.id, expiresAt: { gte: now } },
    });
    if (activeCount >= MAX_ACTIVE_POSTERS) {
      return res.status(400).json({
        success: false,
        message: 'Maximum 3 active posters allowed. Replace or delete an existing poster first.',
      });
    }

    const expiresAt = new Date(Date.now() + POSTER_TTL_MS);
    const created = await prisma.connectTeacherPoster.create({
      data: {
        teacherId: user.id,
        imageUrl,
        expiresAt,
      },
      select: { id: true, imageUrl: true, createdAt: true, expiresAt: true },
    });

    await prisma.connectUser.update({
      where: { id: user.id },
      data: { posterUrl: imageUrl },
    });

    const posters = await getActiveTeacherPosters(user.id, imageUrl);
    return res.status(201).json({ success: true, data: created, posters });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const replaceMyPoster = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'TEACHER' || user.status !== 'APPROVED') {
      return res.status(403).json({ success: false, message: 'Only approved teachers can update posters.' });
    }
    const imageUrl = String(req.body?.imageUrl || '').trim();
    if (!imageUrl || imageUrl.startsWith('blob:')) {
      return res.status(400).json({ success: false, message: 'A valid poster image is required.' });
    }

    const rawId = String(req.params.posterId || '');
    const expiresAt = new Date(Date.now() + POSTER_TTL_MS);

    if (rawId === 'legacy') {
      const created = await prisma.connectTeacherPoster.create({
        data: { teacherId: user.id, imageUrl, expiresAt },
        select: { id: true, imageUrl: true, createdAt: true, expiresAt: true },
      });
      await prisma.connectUser.update({
        where: { id: user.id },
        data: { posterUrl: imageUrl },
      });
      const posters = await getActiveTeacherPosters(user.id, imageUrl);
      return res.json({ success: true, data: created, posters });
    }

    const posterId = parseInt(rawId, 10);
    if (isNaN(posterId)) {
      return res.status(400).json({ success: false, message: 'Invalid poster ID.' });
    }

    const existing = await prisma.connectTeacherPoster.findFirst({
      where: { id: posterId, teacherId: user.id },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Poster not found.' });
    }

    const updated = await prisma.connectTeacherPoster.update({
      where: { id: posterId },
      data: { imageUrl, expiresAt },
      select: { id: true, imageUrl: true, createdAt: true, expiresAt: true },
    });

    await prisma.connectUser.update({
      where: { id: user.id },
      data: { posterUrl: imageUrl },
    });

    const posters = await getActiveTeacherPosters(user.id, imageUrl);
    return res.json({ success: true, data: updated, posters });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteMyPoster = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'TEACHER') {
      return res.status(403).json({ success: false, message: 'Only teachers can delete posters.' });
    }

    const rawId = String(req.params.posterId || '');
    if (rawId === 'legacy') {
      await prisma.connectUser.update({
        where: { id: user.id },
        data: { posterUrl: null },
      });
      const posters = await getActiveTeacherPosters(user.id, null);
      return res.json({ success: true, posters });
    }

    const posterId = parseInt(rawId, 10);
    if (isNaN(posterId)) {
      return res.status(400).json({ success: false, message: 'Invalid poster ID.' });
    }

    const existing = await prisma.connectTeacherPoster.findFirst({
      where: { id: posterId, teacherId: user.id },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Poster not found.' });
    }

    await prisma.connectTeacherPoster.delete({ where: { id: posterId } });

    const remaining = await prisma.connectTeacherPoster.findMany({
      where: { teacherId: user.id, expiresAt: { gte: new Date() } },
      orderBy: { createdAt: 'desc' },
      take: MAX_ACTIVE_POSTERS,
      select: { id: true, imageUrl: true, createdAt: true, expiresAt: true },
    });

    await prisma.connectUser.update({
      where: { id: user.id },
      data: { posterUrl: remaining[0]?.imageUrl || null },
    });

    return res.json({ success: true, posters: remaining });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const toggleConnectThreadAiState = async (req, res) => {
  try {
    const user = req.connectUser;
    if (user.role !== 'TEACHER') {
      return res.status(403).json({ success: false, message: 'Only teachers can manage AI auto-reply state.' });
    }
    const studentId = parseInt(req.params.studentId, 10);
    if (isNaN(studentId)) {
      return res.status(400).json({ success: false, message: 'Invalid studentId.' });
    }
    const aiPaused = Boolean(req.body?.aiPaused);

    const updated = await prisma.connectChatThreadState.upsert({
      where: { teacherId_studentId: { teacherId: user.id, studentId } },
      create: {
        teacherId: user.id,
        studentId,
        aiPaused,
        needsAdminReply: false,
      },
      update: {
        aiPaused,
        ...(aiPaused ? { needsAdminReply: false } : {}),
      },
      select: { aiPaused: true, needsAdminReply: true },
    });

    return res.json({
      success: true,
      data: {
        ...updated,
        aiAutoReplyEnabled: Boolean(user.aiAutoReplyEnabled && user.linkedInstituteId),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// CONNECT WEB PUSH SUBSCRIPTION ENDPOINTS (Heads-Up Notifications + Sound)
// =========================================================================

// GET /api/connect/push/vapid-public-key
export const getConnectPushVapidKey = async (req, res) => {
  return res.json({
    success: true,
    data: {
      configured: isPushConfigured(),
      publicKey: getVapidPublicKey(),
    },
  });
};

// POST /api/connect/push/subscribe
export const subscribeConnectPush = async (req, res) => {
  try {
    const userId = req.connectUser?.id;
    const subscription = req.body?.subscription || req.body;
    const endpoint = String(subscription?.endpoint || '').trim();
    const p256dh = String(subscription?.keys?.p256dh || '').trim();
    const auth = String(subscription?.keys?.auth || '').trim();

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Sign in required.' });
    }
    if (!endpoint || !p256dh || !auth) {
      return res.status(400).json({ success: false, message: 'Invalid push subscription payload.' });
    }

    await prisma.connectPushSubscription.upsert({
      where: { endpoint },
      create: { userId, endpoint, p256dh, auth },
      update: { userId, p256dh, auth },
    });

    return res.json({ success: true, message: 'Connect sound notifications enabled.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/connect/push/unsubscribe
export const unsubscribeConnectPush = async (req, res) => {
  try {
    const endpoint = String(req.body?.endpoint || '').trim();
    if (endpoint) {
      await prisma.connectPushSubscription.deleteMany({ where: { endpoint } });
    }
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
