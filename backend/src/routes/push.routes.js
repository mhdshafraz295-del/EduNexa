import { Router } from 'express';
import prisma from '../config/prisma.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { getVapidPublicKey, isPushConfigured } from '../services/push.service.js';

const router = Router();

// GET /api/push/public-key
router.get('/public-key', (req, res) => {
  return res.json({
    success: true,
    configured: isPushConfigured(),
    publicKey: getVapidPublicKey(),
  });
});

// POST /api/push/subscribe
router.post('/subscribe', authenticate, async (req, res) => {
  try {
    const subscription = req.body?.subscription || req.body;
    const endpoint = String(subscription?.endpoint || '').trim();
    const p256dh = String(subscription?.keys?.p256dh || '').trim();
    const auth = String(subscription?.keys?.auth || '').trim();

    if (!endpoint || !p256dh || !auth) {
      return res.status(400).json({
        success: false,
        message: 'Valid push subscription (endpoint, keys.p256dh, keys.auth) is required.',
      });
    }

    if (req.user?.role !== 'SUPER_ADMIN' && !req.user?.instituteId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: valid institute context is required.',
      });
    }

    const saved = await prisma.pushSubscription.upsert({
      where: { endpoint: endpoint.slice(0, 512) },
      create: {
        instituteId: req.user?.instituteId ?? null,
        userId: req.user.id,
        role: String(req.user.role || 'STUDENT').toUpperCase(),
        endpoint: endpoint.slice(0, 512),
        p256dh: p256dh.slice(0, 255),
        auth: auth.slice(0, 255),
      },
      update: {
        instituteId: req.user?.instituteId ?? null,
        userId: req.user.id,
        role: String(req.user.role || 'STUDENT').toUpperCase(),
        p256dh: p256dh.slice(0, 255),
        auth: auth.slice(0, 255),
      },
      select: { id: true, endpoint: true, role: true },
    });

    return res.json({ success: true, data: saved });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/push/unsubscribe
router.post('/unsubscribe', authenticate, async (req, res) => {
  try {
    const endpoint = String(req.body?.endpoint || '').trim().slice(0, 512);
    if (!endpoint) {
      return res.status(400).json({ success: false, message: 'Endpoint is required.' });
    }
    await prisma.pushSubscription.deleteMany({
      where: {
        endpoint,
        userId: req.user.id,
        ...(req.user?.instituteId ? { instituteId: req.user.instituteId } : {}),
      },
    });
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
