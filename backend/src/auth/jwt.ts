import jwt, { type SignOptions } from 'jsonwebtoken';
import type { PublicUser, UserRole } from '@krikbuzz/shared';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export function signAuthToken(
  user: PublicUser,
  secret: string,
  expiresIn: string = '7d',
): string {
  const payload: Omit<AuthTokenPayload, 'iat' | 'exp'> = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  return jwt.sign(payload, secret, {
    algorithm: 'HS256',
    expiresIn: expiresIn as SignOptions['expiresIn'],
  });
}

export function verifyAuthToken(token: string, secret: string): PublicUser | null {
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] }) as AuthTokenPayload;
    if (
      !decoded ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.email !== 'string' ||
      typeof decoded.name !== 'string' ||
      (decoded.role !== 'fan' && decoded.role !== 'admin')
    ) {
      return null;
    }
    return {
      id: decoded.sub,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
    };
  } catch {
    return null;
  }
}
