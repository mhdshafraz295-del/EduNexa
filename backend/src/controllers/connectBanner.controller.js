import fs from 'fs/promises';
import path from 'path';
import prisma from '../config/prisma.js';

const VALID_TARGETS = new Set(['CONNECT', 'SAAS', 'BOTH']);

function normalizeTarget(raw, fallback = 'BOTH') {
  const upper = String(raw || '').trim().toUpperCase();
  return VALID_TARGETS.has(upper) ? upper : fallback;
}

function sanitizeBannerLink(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
  if (trimmed.startsWith('/')) return trimmed.slice(0, 500);
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 500);
  return `https://${trimmed}`.slice(0, 500);
}

// GET /api/connect/banners?target=CONNECT|SAAS
// Public endpoint returning active banners filtered by target audience
export const listPublicConnectBanners = async (req, res) => {
  try {
    const rawTarget = String(req.query?.target || '').trim().toUpperCase();
    let where = { isActive: true };

    if (rawTarget === 'CONNECT') {
      where = { isActive: true, target: { in: ['CONNECT', 'BOTH'] } };
    } else if (rawTarget === 'SAAS') {
      where = { isActive: true, target: { in: ['SAAS', 'BOTH'] } };
    }

    const banners = await prisma.connectBanner.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        imageUrl: true,
        linkUrl: true,
        title: true,
        target: true,
        sortOrder: true,
        createdAt: true,
      },
    });

    return res.json({ success: true, data: banners });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// GET /api/connect/super-admin/banners
export const listSuperAdminBanners = async (req, res) => {
  try {
    const banners = await prisma.connectBanner.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    return res.json({ success: true, data: banners });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// POST /api/connect/super-admin/banners
// Supports multi-image batch upload ({ banners: [...], defaultTarget }) or single banner
export const createSuperAdminBanners = async (req, res) => {
  try {
    const batchDefaultTarget = normalizeTarget(req.body?.defaultTarget || req.body?.target, 'BOTH');
    const rawList = Array.isArray(req.body?.banners)
      ? req.body.banners
      : req.body?.imageUrl
      ? [req.body]
      : [];

    if (rawList.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please select at least one banner image to upload.',
      });
    }
    if (rawList.length > 15) {
      return res.status(400).json({
        success: false,
        message: 'You can upload up to 15 banner images at a time.',
      });
    }

    const existingCount = await prisma.connectBanner.count();
    const toCreate = [];

    for (let i = 0; i < rawList.length; i++) {
      const item = rawList[i] || {};
      const imageUrl = String(item.imageUrl || '').trim();
      if (!imageUrl || imageUrl.length < 10) {
        return res.status(400).json({
          success: false,
          message: `Banner #${i + 1} is missing a valid image.`,
        });
      }
      if (imageUrl.length > 6_000_000) {
        return res.status(400).json({
          success: false,
          message: `Banner #${i + 1} is too large. Please keep images under 4MB.`,
        });
      }

      toCreate.push({
        imageUrl,
        linkUrl: sanitizeBannerLink(item.linkUrl),
        title: String(item.title || '').trim().slice(0, 160) || null,
        target: normalizeTarget(item.target, batchDefaultTarget),
        sortOrder:
          item.sortOrder !== undefined && Number.isFinite(Number(item.sortOrder))
            ? parseInt(item.sortOrder, 10)
            : existingCount + i,
        isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
      });
    }

    const created = await prisma.$transaction(
      toCreate.map((data) => prisma.connectBanner.create({ data }))
    );

    return res.status(201).json({
      success: true,
      message:
        created.length === 1
          ? 'Banner uploaded successfully!'
          : `${created.length} banners uploaded successfully!`,
      data: created,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// PATCH /api/connect/super-admin/banners/:id
export const updateSuperAdminBanner = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || Number.isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid banner ID.' });
    }

    const data = {};
    if (req.body?.linkUrl !== undefined) {
      data.linkUrl = sanitizeBannerLink(req.body.linkUrl);
    }
    if (req.body?.title !== undefined) {
      data.title = String(req.body.title || '').trim().slice(0, 160) || null;
    }
    if (req.body?.target !== undefined) {
      data.target = normalizeTarget(req.body.target, 'BOTH');
    }
    if (req.body?.isActive !== undefined) {
      data.isActive = Boolean(req.body.isActive);
    }
    if (req.body?.sortOrder !== undefined && Number.isFinite(Number(req.body.sortOrder))) {
      data.sortOrder = parseInt(req.body.sortOrder, 10);
    }

    const updated = await prisma.connectBanner.update({
      where: { id },
      data,
    });

    return res.json({ success: true, data: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// DELETE /api/connect/super-admin/banners/:id
export const deleteSuperAdminBanner = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || Number.isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid banner ID.' });
    }

    const existing = await prisma.connectBanner.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Banner not found.' });
    }

    await prisma.connectBanner.delete({ where: { id } });

    // Remove local uploaded file if imageUrl points inside uploads/
    if (
      typeof existing.imageUrl === 'string' &&
      existing.imageUrl.startsWith('/uploads/')
    ) {
      const uploadsRoot = path.resolve(process.cwd(), 'uploads');
      const relativePart = existing.imageUrl.replace(/^\/uploads\//, '');
      const fullPath = path.resolve(uploadsRoot, relativePart);
      if (fullPath.startsWith(uploadsRoot)) {
        fs.unlink(fullPath).catch(() => {});
      }
    }

    return res.json({ success: true, message: 'Banner deleted.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
