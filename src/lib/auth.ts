import crypto from 'crypto';
import { NextRequest } from 'next/server';

export const AUTH_COOKIE_NAME = 'canon_admin_auth';

export const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || 'Vrak').trim();
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || 'xplegend23').trim();
const TOKEN_SECRET = process.env.AUTH_SECRET?.trim() || `molva-hmac-${ADMIN_USERNAME}-${ADMIN_PASSWORD}`;

export const VRAK_USER = {
  username: 'Vrak_23',
  displayName: 'Vrak',
  email: 'rodrigodanielllanos2@gmail.com',
  bio: 'Curador y Fundador en Tune Tracker y Molva.',
  avatarUrl: '',
  spotifyUrl: 'https://open.spotify.com',
  lastfmUrl: 'https://www.last.fm/user/Vrak_23',
};

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyCredentials(username: string, password: string): boolean {
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '').trim();
  const expectedUser = ADMIN_USERNAME.toLowerCase();

  // Aceptar Vrak (y Vrak_23 por compatibilidad con el handle público)
  const userMatches =
    safeEqual(cleanUser, expectedUser) ||
    safeEqual(cleanUser, 'vrak_23');
  const passMatches = safeEqual(cleanPass, ADMIN_PASSWORD);

  return userMatches && passMatches;
}

interface SessionPayload {
  u: string;
  exp: number;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payloadB64)
    .digest('base64url');
}

export function createSessionToken(): string {
  const payload: SessionPayload = {
    u: ADMIN_USERNAME,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 días
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(payloadB64);
  return `${payloadB64}.${signature}`;
}

export function verifySessionToken(token?: string | null): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [payloadB64, signature] = parts;
  if (!payloadB64 || !signature) return false;

  const expectedSig = signPayload(payloadB64);
  if (!safeEqual(signature, expectedSig)) return false;

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload || typeof payload.exp !== 'number') return false;
    return Date.now() < payload.exp;
  } catch {
    return false;
  }
}

export function isRequestAuthenticated(req: NextRequest): boolean {
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
