import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../src/auth/password.js';
import { signAuthToken, verifyAuthToken } from '../src/auth/jwt.js';

describe('auth crypto helpers', () => {
  it('hashes and verifies passwords with bcryptjs', async () => {
    const hash = await hashPassword('super-secret-pass');
    expect(hash).not.toBe('super-secret-pass');
    expect(hash.startsWith('$2')).toBe(true);
    expect(await verifyPassword('super-secret-pass', hash)).toBe(true);
    expect(await verifyPassword('wrong-password', hash)).toBe(false);
  });

  it('signs and verifies JWT payloads', () => {
    const secret = 'unit-test-secret-at-least-32-chars-long';
    const user = {
      id: '11111111-1111-1111-1111-111111111111',
      email: 'fan@example.com',
      name: 'Test Fan',
      role: 'fan' as const,
    };

    const token = signAuthToken(user, secret, '1h');
    const decoded = verifyAuthToken(token, secret);
    expect(decoded).toEqual(user);
  });

  it('rejects JWT signed with wrong secret or tampered token', () => {
    const secret = 'unit-test-secret-at-least-32-chars-long';
    const token = signAuthToken(
      {
        id: '11111111-1111-1111-1111-111111111111',
        email: 'fan@example.com',
        name: 'Test Fan',
        role: 'fan',
      },
      secret,
      '1h',
    );

    expect(verifyAuthToken(token, 'different-secret-that-is-also-very-long')).toBeNull();
    expect(verifyAuthToken(`${token}tampered`, secret)).toBeNull();
    expect(verifyAuthToken('not.a.jwt', secret)).toBeNull();
  });
});
