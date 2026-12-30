import fs from 'fs';
import path from 'path';
import multer from 'multer';
import {
  COMMUNITY_UPLOADS_ROOT,
  AVATARS_UPLOADS_ROOT,
} from '../services/communityMediaCleanup.service.js';

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function getTenantIdFromReq(req) {
  const id = Number(req.user?.instituteId || req.instituteId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function makeSafeFilename(prefix, originalName, fallbackExt = '.bin') {
  const ext = (path.extname(originalName || '') || fallbackExt).toLowerCase().replace(/[^a-z0-9.]/g, '');
  const rand = Math.round(Math.random() * 1e9);
  return `${prefix}_${Date.now()}_${rand}${ext || fallbackExt}`;
}

const IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);
const GROUP_MEDIA_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/aac',
  'audio/x-m4a',
  'audio/m4a',
  'video/webm',
]);

function normalizeMime(mimetype) {
  return String(mimetype || '').split(';')[0].trim().toLowerCase();
}

// 1. Group Message Media & Voice Notes (7d auto-delete) -> uploads/community/<instituteId>/groups/
export const uploadGroupMedia = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const instId = getTenantIdFromReq(req);
      if (!instId) return cb(new Error('Institute context required for upload.'));
      const dir = path.join(COMMUNITY_UPLOADS_ROOT, String(instId), 'groups');
      ensureDir(dir);
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      cb(null, makeSafeFilename('grp', file.originalname, '.bin'));
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
  fileFilter: (req, file, cb) => {
    const cleanMime = normalizeMime(file.mimetype);
    if (GROUP_MEDIA_MIMES.has(cleanMime) || cleanMime.startsWith('audio/')) {
      return cb(null, true);
    }
    return cb(new Error('Unsupported file type. Allowed: Images, Audio/Voice Notes, PDF, DOC, DOCX.'));
  },
});

// 2. Story Media (48h auto-delete) -> uploads/community/<instituteId>/stories/
export const uploadStoryMedia = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const instId = getTenantIdFromReq(req);
      if (!instId) return cb(new Error('Institute context required for upload.'));
      const dir = path.join(COMMUNITY_UPLOADS_ROOT, String(instId), 'stories');
      ensureDir(dir);
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      cb(null, makeSafeFilename('story', file.originalname, '.jpg'));
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (IMAGE_MIMES.has((file.mimetype || '').toLowerCase())) {
      return cb(null, true);
    }
    return cb(new Error('Stories support image files (JPG, PNG, WEBP, GIF).'));
  },
});

// 3. Permanent User / Group Circular DP -> uploads/avatars/<instituteId>/
export const uploadTenantAvatar = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const instId = getTenantIdFromReq(req);
      if (!instId) return cb(new Error('Institute context required for avatar upload.'));
      const dir = path.join(AVATARS_UPLOADS_ROOT, String(instId));
      ensureDir(dir);
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      cb(null, makeSafeFilename('dp', file.originalname, '.webp'));
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (IMAGE_MIMES.has((file.mimetype || '').toLowerCase())) {
      return cb(null, true);
    }
    return cb(new Error('Avatars must be image files (JPG, PNG, WEBP).'));
  },
});
