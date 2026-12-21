import type { Pool } from 'pg';
import type { PublicUser, UserRole } from '@krikbuzz/shared';
import type { AppEnv } from '../config/env.js';
import { HttpError } from '../middleware/errorHandler.js';
import { hashPassword, verifyPassword } from './password.js';

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
}

function toPublicUser(row: Omit<UserRow, 'password_hash'>): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
  };
}

export async function signupUser(
  pool: Pool,
  input: { email: string; password: string; name: string },
): Promise<PublicUser> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const passwordHash = await hashPassword(input.password);

  try {
    // Public signup ALWAYS enforces role = 'fan', ignoring any client-supplied role.
    const { rows } = await pool.query<Omit<UserRow, 'password_hash'>>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'fan')
       RETURNING id, name, email, role`,
      [name, email, passwordHash],
    );
    const created = rows[0];
    if (!created) {
      throw new HttpError(500, 'Failed to create user');
    }
    return toPublicUser(created);
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      throw new HttpError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
    }
    throw err;
  }
}

export async function loginUser(
  pool: Pool,
  input: { email: string; password: string },
): Promise<PublicUser> {
  const email = input.email.trim().toLowerCase();
  const { rows } = await pool.query<UserRow>(
    `SELECT id, name, email, password_hash, role
     FROM users
     WHERE email = $1`,
    [email],
  );
  const user = rows[0];
  if (!user) {
    throw new HttpError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(input.password, user.password_hash);
  if (!valid) {
    throw new HttpError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  return toPublicUser(user);
}

export async function getUserById(pool: Pool, id: string): Promise<PublicUser | null> {
  const { rows } = await pool.query<Omit<UserRow, 'password_hash'>>(
    `SELECT id, name, email, role FROM users WHERE id = $1`,
    [id],
  );
  const row = rows[0];
  return row ? toPublicUser(row) : null;
}

export async function seedAdminIfConfigured(
  pool: Pool,
  env: AppEnv,
): Promise<'seeded' | 'exists' | 'skipped'> {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    return 'skipped';
  }

  if (env.NODE_ENV === 'production' && env.ADMIN_PASSWORD.length < 12) {
    console.warn(
      JSON.stringify({
        event: 'admin_seed_skipped',
        reason: 'ADMIN_PASSWORD must be at least 12 characters in production',
      }),
    );
    return 'skipped';
  }

  const email = env.ADMIN_EMAIL.trim().toLowerCase();
  const existing = await pool.query<{ id: string; role: UserRole }>(
    `SELECT id, role FROM users WHERE email = $1`,
    [email],
  );

  if (existing.rows[0]) {
    if (existing.rows[0].role !== 'admin') {
      await pool.query(
        `UPDATE users SET role = 'admin', updated_at = NOW() WHERE id = $1`,
        [existing.rows[0].id],
      );
      return 'seeded';
    }
    return 'exists';
  }

  const passwordHash = await hashPassword(env.ADMIN_PASSWORD);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO NOTHING`,
    [env.ADMIN_NAME, email, passwordHash],
  );
  return 'seeded';
}
