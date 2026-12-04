import crypto from 'node:crypto';
import { db } from './db.js';

const SESSION_COOKIE = 'roforge_session';
const SESSION_DAYS = 30;

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password, salt, hash) {
  const candidate = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  db.insert('sessions', { token, userId, expiresAt, createdAt: Date.now() });
  return { token, expiresAt };
}

export function sessionCookie(token, expiresAt) {
  const maxAge = Math.floor((expiresAt - Date.now()) / 1000);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function userFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies[SESSION_COOKIE] || req.headers['x-roforge-session'];
  if (!token) return null;
  const session = db.find('sessions', (s) => s.token === token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    db.remove('sessions', (s) => s.token === token);
    return null;
  }
  const user = db.find('users', (u) => u.id === session.userId);
  if (!user) return null;
  return user;
}

export function requireAuth(req, res, next) {
  const user = userFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Not signed in. Please sign in to continue.' });
    return;
  }
  req.user = user;
  next();
}

export function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
    settings: user.settings || {},
  };
}

export function validateCredentials(email, password) {
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return 'Enter a valid email address.';
  }
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  return null;
}
