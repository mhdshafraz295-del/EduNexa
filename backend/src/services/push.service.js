import * as webpush from 'web-push';
import prisma from '../config/prisma.js';

const DAYS_OF_WEEK = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
let vapidInitialized = false;

// Dedupe set for 15-minute class reminders (key: `${sessionId}:${YYYY-MM-DD}`)
const sentClassReminders = new Set();

export function getVapidPublicKey() {
  return String(process.env.VAPID_PUBLIC_KEY || '').trim();
}

export function isPushConfigured() {
  return Boolean(
    String(process.env.VAPID_PUBLIC_KEY || '').trim() &&
      String(process.env.VAPID_PRIVATE_KEY || '').trim()
  );
}

function ensureVapidConfigured() {
  if (vapidInitialized) return true;
  const pub = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const priv = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(process.env.VAPID_SUBJECT || 'mailto:support@edunexa.lk').trim();
  if (!pub || !priv) return false;
  try {
    webpush.setVapidDetails(subject, pub, priv);
    vapidInitialized = true;
    return true;
  } catch {
    return false;
  }
}

export async function sendPushToSubscription(sub, payload, { isConnect = false } = {}) {
  if (!ensureVapidConfigured()) return { ok: false, skipped: true };
  try {
    await webpush.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      },
      JSON.stringify({
        title: payload.title || (isConnect ? 'EduNexa Connect' : 'EduNexa'),
        body: payload.body || '',
        url: payload.url || (isConnect ? '/connect' : '/'),
        tag: payload.tag || (isConnect ? 'connect-notification' : 'edunexa-notification'),
        icon: payload.icon || (isConnect ? '/icons/connect-icon-192.png' : '/logo.png'),
        badge: payload.badge || (isConnect ? '/icons/connect-icon-192.png' : '/logo.png'),
      })
    );
    return { ok: true };
  } catch (err) {
    // Clean up expired / unsubscribed endpoints automatically
    if (err?.statusCode === 404 || err?.statusCode === 410) {
      if (isConnect) {
        prisma.connectPushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
      } else {
        prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
      }
    } else {
      console.error(`[WebPush${isConnect ? ':Connect' : ''}] delivery error:`, err?.statusCode || '', err?.message || err);
    }
    return { ok: false, error: err?.message };
  }
}

export function sendPushToConnectUserAsync({
  userId,
  title,
  body,
  url = '/connect',
  tag = 'connect-alert',
}) {
  if (!userId || !title) return;
  if (!isPushConfigured()) return;

  Promise.resolve()
    .then(async () => {
      const subs = await prisma.connectPushSubscription.findMany({
        where: { userId },
        take: 25,
      });
      if (subs.length === 0) return;
      await Promise.all(
        subs.map((sub) =>
          sendPushToSubscription(
            sub,
            {
              title,
              body,
              url,
              tag,
              icon: '/icons/connect-icon-192.png',
              badge: '/icons/connect-icon-192.png',
            },
            { isConnect: true }
          )
        )
      );
    })
    .catch((err) => {
      console.error('[WebPush:Connect] dispatch failed:', err?.message || err);
    });
}

export function sendPushToUsersAsync({
  userIds = null,
  instituteId = null,
  role = null,
  title,
  body,
  url = '/',
  tag = 'edunexa-alert',
}) {
  if (!isPushConfigured()) return;
  Promise.resolve()
    .then(async () => {
      const where = {};
      const hasUserIds = Array.isArray(userIds) && userIds.length > 0;
      if (hasUserIds) {
        where.userId = { in: userIds };
      }
      if (instituteId != null) where.instituteId = instituteId;
      if (role) {
        // Strict tenant guard: never allow role-wide push without an explicit instituteId
        if (!hasUserIds && instituteId == null) return;
        where.role = String(role).toUpperCase();
      }

      if (Object.keys(where).length === 0) return;

      const subs = await prisma.pushSubscription.findMany({ where, take: 200 });
      if (subs.length === 0) return;

      await Promise.all(
        subs.map((sub) => sendPushToSubscription(sub, { title, body, url, tag }))
      );
    })
    .catch(() => {});
}

// =========================================================================
// 15-MINUTE CLASS REMINDER SCHEDULER (Runs every minute, Asia/Colombo time)
// =========================================================================

async function runClassReminderCheck() {
  if (!isPushConfigured()) return;

  try {
    // Current time + 15 minutes in Asia/Colombo (UTC+5:30)
    const nowColombo = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const targetColombo = new Date(nowColombo.getTime() + 15 * 60 * 1000);

    const yyyy = targetColombo.getUTCFullYear();
    const mm = String(targetColombo.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(targetColombo.getUTCDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const dayOfWeek = DAYS_OF_WEEK[targetColombo.getUTCDay()];
    const targetHH = String(targetColombo.getUTCHours()).padStart(2, '0');
    const targetMM = String(targetColombo.getUTCMinutes()).padStart(2, '0');
    const targetTime = `${targetHH}:${targetMM}`;

    // Prune old dedupe keys daily to keep memory tiny
    if (sentClassReminders.size > 500) {
      for (const k of sentClassReminders) {
        if (!k.endsWith(dateStr)) sentClassReminders.delete(k);
      }
    }

    const sessions = await prisma.timetableSession.findMany({
      where: {
        dayOfWeek,
        startTime: targetTime,
        isActive: true,
      },
      include: {
        class: { select: { id: true, name: true, section: true } },
        subject: { select: { name: true } },
        institute: { select: { id: true, name: true } },
      },
    });

    for (const sess of sessions) {
      const dedupeKey = `${sess.id}:${dateStr}`;
      if (sentClassReminders.has(dedupeKey)) continue;
      sentClassReminders.add(dedupeKey);

      const className = `${sess.class?.name || 'Class'}${sess.class?.section ? ` - ${sess.class.section}` : ''}`;
      const subjectName = sess.subject?.name || className;
      const title = `Class starts in 15 mins`;
      const body = `${subjectName} (${className}) starts at ${sess.startTime}.`;

      // Notify enrolled active students
      const students = await prisma.student.findMany({
        where: {
          instituteId: sess.instituteId,
          classId: sess.classId,
          approvalStatus: 'ACTIVE',
          user: { isActive: true },
        },
        select: { userId: true },
      });
      const studentUserIds = students.map((s) => s.userId).filter(Boolean);

      if (studentUserIds.length > 0) {
        sendPushToUsersAsync({
          userIds: studentUserIds,
          instituteId: sess.instituteId,
          title,
          body,
          url: '/student/timetable',
          tag: `class-reminder-${sess.id}`,
        });
      }

      // Notify institute admins
      sendPushToUsersAsync({
        instituteId: sess.instituteId,
        role: 'ADMIN',
        title,
        body: `${body} (${sess.institute?.name || 'EduNexa'})`,
        url: '/admin/timetable',
        tag: `class-reminder-admin-${sess.id}`,
      });
    }
  } catch {
    // Non-blocking background job
  }
}

export function startClassReminderCronJob() {
  const interval = setInterval(() => {
    runClassReminderCheck();
  }, 60 * 1000);
  interval.unref?.();
  return () => clearInterval(interval);
}
