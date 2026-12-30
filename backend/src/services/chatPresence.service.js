import prisma from '../config/prisma.js';

const TYPING_TTL_MS = 4500;
const ONLINE_WINDOW_MS = 90 * 1000;
const LAST_SEEN_DB_THROTTLE_MS = 30 * 1000;

// Lightweight in-memory TTL maps (tenant-scoped keys: `${instituteId}:${roomId}`)
const groupTypingMap = new Map();
const dmTypingMap = new Map();
const userLastSeenMemory = new Map();
const userLastSeenDbSync = new Map();

/**
 * Opportunistically updates user presence without hammering the database on every request.
 */
export function touchUserPresence(userId) {
  if (!userId) return;
  const now = Date.now();
  userLastSeenMemory.set(userId, now);

  const lastDbWrite = userLastSeenDbSync.get(userId) || 0;
  if (now - lastDbWrite >= LAST_SEEN_DB_THROTTLE_MS) {
    userLastSeenDbSync.set(userId, now);
    prisma.user
      .update({
        where: { id: userId },
        data: { lastSeenAt: new Date(now) },
      })
      .catch(() => {});
  }
}

/**
 * Computes effective lastSeenAt and isOnline (active within last 90 seconds).
 */
export function getPresenceStatus(userId, dbLastSeenAt = null) {
  const memMs = userId ? userLastSeenMemory.get(userId) || 0 : 0;
  const dbMs = dbLastSeenAt ? new Date(dbLastSeenAt).getTime() : 0;
  const latestMs = Math.max(memMs, dbMs);
  if (!latestMs) {
    return { lastSeenAt: null, isOnline: false };
  }
  return {
    lastSeenAt: new Date(latestMs).toISOString(),
    isOnline: Date.now() - latestMs <= ONLINE_WINDOW_MS,
  };
}

export function setGroupTyping(instituteId, groupId, userId, name) {
  if (!instituteId || !groupId || !userId) return;
  const key = `${instituteId}:${groupId}`;
  let bucket = groupTypingMap.get(key);
  if (!bucket) {
    bucket = new Map();
    groupTypingMap.set(key, bucket);
  }
  bucket.set(userId, {
    userId,
    name: name || 'Member',
    expiresAt: Date.now() + TYPING_TTL_MS,
  });
}

export function getGroupTypingUsers(instituteId, groupId, excludeUserId = null) {
  const key = `${instituteId}:${groupId}`;
  const bucket = groupTypingMap.get(key);
  if (!bucket) return [];
  const now = Date.now();
  const active = [];
  for (const [uid, entry] of bucket.entries()) {
    if (entry.expiresAt <= now) {
      bucket.delete(uid);
      continue;
    }
    if (excludeUserId && uid === excludeUserId) continue;
    active.push({ userId: entry.userId, name: entry.name });
  }
  if (bucket.size === 0) groupTypingMap.delete(key);
  return active;
}

export function setDmTyping(instituteId, conversationId, userId) {
  if (!instituteId || !conversationId || !userId) return;
  const key = `${instituteId}:${conversationId}`;
  let bucket = dmTypingMap.get(key);
  if (!bucket) {
    bucket = new Map();
    dmTypingMap.set(key, bucket);
  }
  bucket.set(userId, {
    userId,
    expiresAt: Date.now() + TYPING_TTL_MS,
  });
}

export function isOtherDmUserTyping(instituteId, conversationId, currentUserId) {
  const key = `${instituteId}:${conversationId}`;
  const bucket = dmTypingMap.get(key);
  if (!bucket) return false;
  const now = Date.now();
  let otherTyping = false;
  for (const [uid, entry] of bucket.entries()) {
    if (entry.expiresAt <= now) {
      bucket.delete(uid);
      continue;
    }
    if (uid !== currentUserId) {
      otherTyping = true;
    }
  }
  if (bucket.size === 0) dmTypingMap.delete(key);
  return otherTyping;
}
