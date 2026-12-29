import path from 'path';
import fs from 'fs';
import * as landingCmsService from '../services/landingCms.service.js';
import { PUBLIC_LANDING_MEDIA_DIR } from '../middleware/upload.middleware.js';
import { isR2Configured, getObjectFromR2 } from '../services/storage/r2Storage.service.js';

/**
 * Public endpoint for fetching live published landing page content.
 * High performance: multi-instance safe ETag and Cache-Control headers.
 */
export async function getPublicLandingPage(req, res) {
  try {
    const data = await landingCmsService.getPublishedLandingContent();

    // Multi-instance safe ETag based on version and updatedAt timestamp
    const updatedAtTime = data.updatedAt ? new Date(data.updatedAt).getTime() : Date.now();
    const etag = `W/"landing-v${data.version}-${updatedAtTime}"`;

    if (req.headers['if-none-match'] === etag) {
      return res.status(304).end();
    }

    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300');

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    console.error('Error fetching public landing page:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load landing page content.',
    });
  }
}

/**
 * Super Admin endpoint to get the current DRAFT for editing.
 */
export async function getDraftLandingPage(req, res) {
  try {
    const data = await landingCmsService.getDraftLandingContent(req.user.id);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    console.error('Error fetching landing draft:', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Failed to load landing draft.',
    });
  }
}

/**
 * Super Admin endpoint to save changes to DRAFT state.
 */
export async function saveDraftLandingPage(req, res) {
  try {
    const result = await landingCmsService.saveDraftLandingContent(req.body, req.user);
    return res.status(200).json(result);
  } catch (err) {
    console.error('Error saving landing draft:', err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || 'Failed to save landing draft.',
    });
  }
}

/**
 * Super Admin endpoint to publish current DRAFT to live status.
 */
export async function publishLandingPage(req, res) {
  try {
    const result = await landingCmsService.publishLandingContent(req.user);
    return res.status(200).json(result);
  } catch (err) {
    console.error('Error publishing landing page:', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Failed to publish landing page.',
    });
  }
}

/**
 * Super Admin endpoint to upload media to Media Library.
 */
export async function uploadMedia(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded.' });
    }
    const media = await landingCmsService.uploadLandingMediaAsset(req.file, req.user);
    return res.status(201).json({
      success: true,
      message: 'Media uploaded successfully.',
      data: media,
    });
  } catch (err) {
    console.error('Error uploading landing media:', err);
    return res.status(err.status || 500).json({
      success: false,
      message: err.message || 'Failed to upload media asset.',
    });
  }
}

/**
 * Super Admin endpoint to list media library assets.
 */
export async function getMediaList(req, res) {
  try {
    const data = await landingCmsService.getLandingMediaList();
    return res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    console.error('Error listing landing media:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch media library.',
    });
  }
}

/**
 * Super Admin endpoint to delete a media asset.
 */
export async function deleteMedia(req, res) {
  try {
    const mediaId = parseInt(req.params.id, 10);
    if (isNaN(mediaId)) {
      return res.status(400).json({ success: false, message: 'Invalid media ID.' });
    }
    const result = await landingCmsService.deleteLandingMediaAsset(mediaId, req.user);
    return res.status(200).json(result);
  } catch (err) {
    console.error('Error deleting landing media:', err);
    return res.status(err.status || 500).json({
      success: false,
      inUse: err.inUse || false,
      references: err.references || [],
      message: err.message || 'Failed to delete media asset.',
    });
  }
}

/**
 * Public media delivery endpoint (GET /api/landing-cms/media/:filename).
 * Streams images and videos directly from Cloudflare R2 (or local volume fallback).
 * Supports HTTP Range requests for video streaming.
 */
export async function streamMedia(req, res) {
  try {
    const rawFilename = req.params.filename || '';
    const filename = path.basename(rawFilename);

    if (!filename) {
      return res.status(404).json({ success: false, message: 'File not specified.' });
    }

    const ext = path.extname(filename).toLowerCase();
    const mimeMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
    };
    const contentType = mimeMap[ext] || 'application/octet-stream';

    // 1. Check local volume disk first
    const localFilePath = path.join(PUBLIC_LANDING_MEDIA_DIR, filename);
    if (fs.existsSync(localFilePath)) {
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.sendFile(localFilePath);
    }

    // 2. Check Cloudflare R2
    if (isR2Configured()) {
      const storageKey = `landing-cms/media/${filename}`;
      try {
        const range = req.headers.range;
        const { Body, ContentType, ContentLength, ContentRange, StatusCode } = await getObjectFromR2(storageKey, range);

        res.status(StatusCode || (range ? 206 : 200));
        res.setHeader('Content-Type', ContentType || contentType);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        if (ContentLength) res.setHeader('Content-Length', ContentLength);
        if (ContentRange) res.setHeader('Content-Range', ContentRange);
        if (range) res.setHeader('Accept-Ranges', 'bytes');

        return Body.pipe(res);
      } catch (err) {
        console.warn(`R2 fetch failed for key '${storageKey}':`, err.message);
      }
    }

    return res.status(404).json({ success: false, message: 'Media asset not found.' });
  } catch (err) {
    console.error('Error streaming landing media:', err);
    return res.status(500).json({ success: false, message: 'Error streaming media asset.' });
  }
}

