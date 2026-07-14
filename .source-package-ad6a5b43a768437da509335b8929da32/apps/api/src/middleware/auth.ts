import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { AppError } from '../lib/errors.js';

export type AuthClaims = { sub: string; role: Role };

export function createToken(userId: string, role: Role) {
  return jwt.sign({ sub: userId, role }, config.jwtSecret, { expiresIn: '12h' });
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return next(new AppError(401, 'Authentication is required'));
  try {
    const claims = jwt.verify(token, config.jwtSecret) as AuthClaims;
    req.auth = { userId: claims.sub, role: claims.role };
    next();
  } catch {
    next(new AppError(401, 'Session is invalid or expired'));
  }
}

export function authorize(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      return next(new AppError(403, 'You do not have permission to perform this action'));
    }
    next();
  };
}
