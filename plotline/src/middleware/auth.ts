import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/queries.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: {
    id: number;
    uid: string;
    email: string;
    displayName: string;
  };
}

/**
 * Local-development login that skips Firebase. Only active when
 * DEV_AUTH_BYPASS=true, NODE_ENV is not "production", and not running on Vercel.
 * Token format: "dev:<uid>" or "dev:<uid>:<Display Name>".
 */
export const DEV_AUTH_ENABLED =
  process.env.DEV_AUTH_BYPASS === 'true' &&
  process.env.NODE_ENV !== 'production' &&
  !process.env.VERCEL;

const DEV_UID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

async function decodeToken(token: string): Promise<DecodedIdToken> {
  if (DEV_AUTH_ENABLED && token.startsWith('dev:')) {
    const [, uid, ...nameParts] = token.split(':');
    if (!uid || !DEV_UID_REGEX.test(uid)) {
      throw new Error('Invalid dev token');
    }
    const name = nameParts.join(':').slice(0, 60) || uid;
    return { uid, name, email: `${uid}@dev.plotline.local` } as unknown as DecodedIdToken;
  }
  return adminAuth.verifyIdToken(token);
}

async function authenticate(req: AuthRequest, token: string) {
  const decodedToken = await decodeToken(token);
  req.user = decodedToken;

  const email = decodedToken.email || `${decodedToken.uid}@plotline.local`;
  const displayName =
    (typeof decodedToken.name === 'string' && decodedToken.name) ||
    email.split('@')[0] ||
    'Plotline Explorer';

  req.dbUser = await getOrCreateUser(decodedToken.uid, email, displayName);
}

function readBearer(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  return token || null;
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const token = readBearer(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
  }

  try {
    await authenticate(req, token);
    return next();
  } catch (error) {
    console.error('Authentication or user sync failed:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
  }
};

/** Attaches the user when a valid token is sent; otherwise continues anonymously. */
export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const token = readBearer(req);
  if (token) {
    try {
      await authenticate(req, token);
    } catch {
      // Ignore invalid tokens on public routes
    }
  }
  return next();
};
