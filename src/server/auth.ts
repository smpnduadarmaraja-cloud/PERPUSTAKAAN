import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

export interface StaffUser {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: 'admin' | 'petugas';
  is_active: number;
  created_at: string;
}

export interface AuthRequest extends Request {
  user?: StaffUser;
  sessionTokenHash?: string;
}

const SESSION_TTL_HOURS = 24;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(staffId: number): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000).toISOString();

  // Opportunistically clean expired sessions
  db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).run(new Date().toISOString());

  db.prepare(`INSERT INTO sessions (token_hash, staff_id, expires_at) VALUES (?, ?, ?)`).run(
    tokenHash,
    staffId,
    expiresAt
  );

  return { token, expiresAt };
}

export function revokeSession(tokenHash: string): void {
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
}

export function revokeAllUserSessions(staffId: number): void {
  db.prepare(`DELETE FROM sessions WHERE staff_id = ?`).run(staffId);
}

export function hasEnvAdminPassword(): boolean {
  return typeof process.env.ADMIN_PASSWORD === 'string' && process.env.ADMIN_PASSWORD.trim().length > 0;
}

export function countAdmins(): number {
  const row = db
    .prepare(`SELECT COUNT(*) AS count FROM staff WHERE role = 'admin' AND is_active = 1`)
    .get() as { count: number };
  return row.count;
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length < 16) {
    res.status(401).json({ error: 'Token sesi tidak valid.' });
    return;
  }

  const tokenHash = hashToken(token);
  const nowIso = new Date().toISOString();

  const row = db
    .prepare(
      `SELECT s.id, s.username, s.full_name, s.email, s.role, s.is_active, s.created_at, sess.expires_at
       FROM sessions sess
       JOIN staff s ON s.id = sess.staff_id
       WHERE sess.token_hash = ? AND sess.expires_at > ? AND s.is_active = 1`
    )
    .get(tokenHash, nowIso) as (StaffUser & { expires_at: string }) | undefined;

  if (!row) {
    res.status(401).json({ error: 'Sesi telah berakhir atau tidak valid. Silakan masuk kembali.' });
    return;
  }

  req.user = {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    is_active: row.is_active,
    created_at: row.created_at,
  };
  req.sessionTokenHash = tokenHash;
  next();
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Tidak terautentikasi.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus untuk Administrator.' });
    return;
  }
  next();
}

// Lightweight in-memory sliding-window rate limiter for auth endpoints
const attemptsByIp = new Map<string, number[]>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 25;

export function authRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const prev = attemptsByIp.get(ip) ?? [];
  const recent = prev.filter((ts) => now - ts < WINDOW_MS);
  if (recent.length >= MAX_ATTEMPTS) {
    res.status(429).json({ error: 'Terlalu banyak percobaan login. Silakan coba lagi dalam beberapa menit.' });
    return;
  }
  recent.push(now);
  attemptsByIp.set(ip, recent);
  next();
}
