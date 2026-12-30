import fs from 'fs';
import path from 'path';
import prisma from '../config/prisma.js';
import { isR2Configured, deleteFromR2 } from './storage/r2Storage.service.js';

export const COMMUNITY_MEDIA_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours (Stories)
export const GROUP_CHAT_MEDIA_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days / 168 hours (Group Chat media & voice notes)
export const COMMUNITY_UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads', 'community');
export const AVATARS_UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads', 'avatars');

export function buildCommunityR2Key(category, instituteId, filename) {
  return `institutes/${instituteId}/community/${category}/${path.basename(filename)}`;
}

/**
 * Safely delete a community media file (groups or stories ONLY).
 * Strictly refuses to touch anything outside uploads/community/ (so DPs in uploads/avatars/ are permanent).
 */
export function safeUnlinkCommunityMedia(mediaUrl) {
  if (!mediaUrl || typeof mediaUrl !== 'string') return false;

  // Expected format: /api/community/media/<groups|stories>/<instituteId>/<filename>
  const match = mediaUrl.match(/^\/api\/community\/media\/(groups|stories)\/(\d+)\/([^/\\]+)$/);
  if (!match) return false;

  const [, category, instId, rawFilename] = match;
  const safeName = path.basename(rawFilename);
  const fullPath = path.resolve(COMMUNITY_UPLOADS_ROOT, instId, category, safeName);

  // Path traversal guard
  if (!fullPath.startsWith(COMMUNITY_UPLOADS_ROOT)) return false;

  let deleted = false;
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      deleted = true;
    }
  } catch (err) {
    console.warn(`[CommunityCleanup] Could not unlink ${fullPath}:`, err.message);
  }

  if (isR2Configured()) {
    const r2Key = buildCommunityR2Key(category, instId, safeName);
    deleteFromR2(r2Key).catch((err) => {
      console.warn(`[CommunityCleanup] Could not delete R2 object ${r2Key}:`, err.message);
    });
    deleted = true;
  }

  return deleted;
}

/**
 * Find expired GroupMessage attachments and Stories (expiresAt <= NOW()),
 * delete physical files from uploads/community/<instituteId>/...,
 * and mark DB records mediaExpired = true, mediaUrl = null while preserving text discussions.
 */
export async function cleanupExpiredCommunityMedia() {
  const now = new Date();
  const nowMs = now.getTime();
  let deletedMessages = 0;
  let deletedStories = 0;

  try {
    const expiredMessages = await prisma.groupMessage.findMany({
      where: {
        mediaExpired: false,
        mediaUrl: { not: null },
        expiresAt: { lte: now },
      },
      select: { id: true, instituteId: true, mediaUrl: true, expiresAt: true },
      take: 500,
    });

    for (const msg of expiredMessages) {
      // Exact UTC ms guard: never delete before expiresAt <= Date.now()
      if (!msg.expiresAt || new Date(msg.expiresAt).getTime() > nowMs) continue;
      safeUnlinkCommunityMedia(msg.mediaUrl);
      await prisma.groupMessage.updateMany({
        where: { id: msg.id, instituteId: msg.instituteId },
        data: { mediaExpired: true, mediaUrl: null },
      });
      deletedMessages += 1;
    }

    const expiredStories = await prisma.story.findMany({
      where: {
        mediaExpired: false,
        mediaUrl: { not: null },
        expiresAt: { lte: now },
      },
      select: { id: true, instituteId: true, mediaUrl: true, expiresAt: true },
      take: 500,
    });

    for (const story of expiredStories) {
      // Exact UTC ms guard: never delete before expiresAt <= Date.now()
      if (!story.expiresAt || new Date(story.expiresAt).getTime() > nowMs) continue;
      safeUnlinkCommunityMedia(story.mediaUrl);
      await prisma.story.updateMany({
        where: { id: story.id, instituteId: story.instituteId },
        data: { mediaExpired: true, mediaUrl: null },
      });
      deletedStories += 1;
    }

    if (deletedMessages > 0 || deletedStories > 0) {
      console.log(
        `[CommunityCleanup] Expired media cleaned: ${deletedMessages} group attachments (7d), ${deletedStories} stories (48h).`
      );
    }
  } catch (err) {
    console.error('[CommunityCleanup] Cleanup cycle error:', err.message);
  }

  return { deletedMessages, deletedStories };
}

/**
 * Start hourly background cleanup job for 48-hour Community & Story media.
 */
export function startCommunityMediaCleanupJob() {
  const initialTimer = setTimeout(() => {
    cleanupExpiredCommunityMedia().catch(() => {});
  }, 15000);
  if (typeof initialTimer.unref === 'function') initialTimer.unref();

  const intervalId = setInterval(() => {
    cleanupExpiredCommunityMedia().catch(() => {});
  }, 60 * 60 * 1000); // every 1 hour
  if (typeof intervalId.unref === 'function') intervalId.unref();

  return () => {
    clearTimeout(initialTimer);
    clearInterval(intervalId);
  };
}
