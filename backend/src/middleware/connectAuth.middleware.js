import jwt from 'jsonwebtoken';
import prisma from '../config/prisma.js';

const getConnectJwtSecret = () =>
  process.env.CONNECT_JWT_SECRET || `${process.env.JWT_SECRET || 'edunexa_secret'}_connect_isolated`;

export const signConnectToken = (connectUser) =>
  jwt.sign(
    {
      connectUserId: connectUser.id,
      role: connectUser.role,
      scope: 'edunexa_connect',
    },
    getConnectJwtSecret(),
    { expiresIn: '30d' }
  );

const extractBearerToken = (req) => {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
};

export const connectAuthOptional = async (req, res, next) => {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      req.connectUser = null;
      return next();
    }

    const decoded = jwt.verify(token, getConnectJwtSecret());
    if (decoded?.scope !== 'edunexa_connect' || !decoded?.connectUserId) {
      req.connectUser = null;
      return next();
    }

    const user = await prisma.connectUser.findUnique({
      where: { id: decoded.connectUserId },
    });
    req.connectUser = user || null;
    return next();
  } catch {
    req.connectUser = null;
    return next();
  }
};

export const connectAuthRequired = async (req, res, next) => {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Sign in to EduNexa Connect to continue.',
      });
    }

    const decoded = jwt.verify(token, getConnectJwtSecret());
    if (decoded?.scope !== 'edunexa_connect' || !decoded?.connectUserId) {
      return res.status(401).json({
        success: false,
        message: 'Invalid Connect session token.',
      });
    }

    const user = await prisma.connectUser.findUnique({
      where: { id: decoded.connectUserId },
    });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Connect account not found.',
      });
    }

    req.connectUser = user;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Session expired. Please sign in again.',
    });
  }
};

export const requireConnectAdminKey = (req, res, next) => {
  const configuredKey = process.env.CONNECT_ADMIN_KEY || 'edunexa_connect_admin_dev';
  const providedKey = String(req.headers['x-connect-admin-key'] || '').trim();

  if (!providedKey || providedKey !== configuredKey) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: valid x-connect-admin-key header is required.',
    });
  }

  return next();
};
