import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, TokenPayload } from '../utils/jwt.util';
import { sendError } from '../utils/apiResponse.util';
import { prisma } from '../config/db';

declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload & {
        effectiveCompanyId?: string | null;
      };
    }
  }
}

let forceLogoutAtMs: number | null = null;
let forceLogoutLoaded = false;

export const setForceLogoutAt = (timestampMs: number) => {
  forceLogoutAtMs = timestampMs;
  forceLogoutLoaded = true;
};

const getForceLogoutAt = async (): Promise<number | null> => {
  if (forceLogoutLoaded) return forceLogoutAtMs;
  try {
    const note = await prisma.note.findFirst({
      where: { targetType: 'SYSTEM_SETTINGS', targetId: 'GLOBAL' },
      select: { content: true },
    });
    if (note?.content) {
      const parsed = JSON.parse(note.content);
      if (typeof parsed.forceLogoutAt === 'number') {
        forceLogoutAtMs = parsed.forceLogoutAt;
      }
    }
  } catch (e) {
    // Ignore DB lookup errors so auth doesn't break on transient issues
  } finally {
    forceLogoutLoaded = true;
  }
  return forceLogoutAtMs;
};

export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  let authHeader = req.headers.authorization;

  if ((!authHeader || !authHeader.startsWith('Bearer ')) && req.query.token) {
    authHeader = `Bearer ${req.query.token}`;
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return sendError(res, 'UNAUTHORIZED', 'Authentication token is missing or malformed', 401);
  }

  const token = authHeader.split(' ')[1];

  try {
    const payload = verifyAccessToken(token) as TokenPayload & { iat?: number };

    const logoutCutoff = await getForceLogoutAt();
    if (logoutCutoff && payload.iat && payload.iat * 1000 < logoutCutoff) {
      return sendError(res, 'SESSION_REVOKED', 'Session invalidated by administrator. Please log in again.', 401);
    }

    // Super Admin / Admin can switch company context via X-Company-Context header
    let effectiveCompanyId = payload.companyId;
    const contextHeader = req.headers['x-company-context'] as string | undefined;

    if (payload.role === 'SUPER_ADMIN' || payload.role === 'ADMIN') {
      if (contextHeader === '' || contextHeader === 'all') {
        effectiveCompanyId = null;
      } else if (contextHeader) {
        effectiveCompanyId = contextHeader;
      } else {
        effectiveCompanyId = null;
      }
    }

    req.user = {
      ...payload,
      effectiveCompanyId,
    };

    return next();
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      return sendError(res, 'TOKEN_EXPIRED', 'Access token has expired', 401);
    }
    return sendError(res, 'UNAUTHORIZED', 'Invalid or revoked access token', 401);
  }
};

