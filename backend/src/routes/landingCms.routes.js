import express from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/role.middleware.js';
import { uploadLandingMedia } from '../middleware/upload.middleware.js';
import {
  getPublicLandingPage,
  getDraftLandingPage,
  saveDraftLandingPage,
  publishLandingPage,
  uploadMedia,
  getMediaList,
  deleteMedia,
  streamMedia,
} from '../controllers/landingCms.controller.js';

const router = express.Router();

// =========================================================================
// 1. PUBLIC READ ROUTES (No Auth Required)
// =========================================================================
// Authoritative published landing page data (cached, ETag enabled)
router.get('/public', getPublicLandingPage);

// Public media delivery for images and videos (supports HTTP 206 for video streaming)
router.get('/media/:filename', streamMedia);

// =========================================================================
// 2. SUPER ADMIN CMS MANAGEMENT ROUTES (SUPER_ADMIN Role Only)
// =========================================================================
router.get('/admin/draft', authenticate, requireRoles('SUPER_ADMIN'), getDraftLandingPage);
router.put('/admin/draft', authenticate, requireRoles('SUPER_ADMIN'), saveDraftLandingPage);
router.post('/admin/publish', authenticate, requireRoles('SUPER_ADMIN'), publishLandingPage);

// Media Library Management
router.get('/admin/media', authenticate, requireRoles('SUPER_ADMIN'), getMediaList);
router.post(
  '/admin/media',
  authenticate,
  requireRoles('SUPER_ADMIN'),
  uploadLandingMedia.single('file'),
  uploadMedia
);
router.delete('/admin/media/:id', authenticate, requireRoles('SUPER_ADMIN'), deleteMedia);

export default router;

