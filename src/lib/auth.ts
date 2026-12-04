import crypto from 'crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { ROLE_LEVEL, type UserRole } from '@/lib/acl';

const AUTH_COOKIE = 'escala_auth';
const SESSION_TTL_HOURS = 12;
function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('AUTH_SECRET environment variable is required in production.');
    }
    return 'dev-secret-change-me';
  }
  return secret;
}

function sha256(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, passwordHash: string | null) {
  if (!passwordHash) return false;
  const [salt, stored] = passwordHash.split(':');
  if (!salt || !stored) return false;
  const current = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(stored, 'hex'), Buffer.from(current, 'hex'));
}

function signToken(raw: string) {
  return crypto.createHmac('sha256', getAuthSecret()).update(raw).digest('hex');
}

function parseCookieValue(cookieValue: string) {
  const [token, signature] = cookieValue.split('.');
  if (!token || !signature) return null;
  const expected = signToken(token);
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  return token;
}

export async function createSession(user: { id: string; role: string }) {
  const exp = Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000;
  const token = `${user.id}|${user.role}|${exp}|${crypto.randomBytes(12).toString('hex')}`;
  const tokenHash = sha256(token);
  const expiresAt = new Date(exp);

  await prisma.userSession.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
  });

  const value = `${token}.${signToken(token)}`;
  cookies().set(AUTH_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  });
}

export async function clearSession() {
  const raw = cookies().get(AUTH_COOKIE)?.value;
  if (raw) {
    const token = parseCookieValue(raw);
    if (token) {
      await prisma.userSession.updateMany({
        where: {
          tokenHash: sha256(token),
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    }
  }

  cookies().set(AUTH_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: new Date(0),
  });
}

export async function getCurrentUser() {
  const raw = cookies().get(AUTH_COOKIE)?.value;
  if (!raw) return null;

  const token = parseCookieValue(raw);
  if (!token) return null;

  const session = await prisma.userSession.findFirst({
    where: {
      tokenHash: sha256(token),
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: { user: true },
  });

  if (!session || !session.user.active) return null;
  return session.user;
}

export async function requireUser(minRole: UserRole = 'OPERADORA') {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const userLevel = ROLE_LEVEL[user.role as UserRole] || 0;
  if (userLevel < ROLE_LEVEL[minRole]) {
    throw new Error('Sem permissao para executar esta acao.');
  }

  return user;
}

export async function requireRouteRole(minRole: UserRole = 'OPERADORA') {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  if (!isAuthorizedRole(user.role, minRole)) {
    redirect('/dashboard?error=forbidden');
  }

  return user;
}

export function isAuthorizedRole(role: string, minRole: UserRole) {
  return (ROLE_LEVEL[role as UserRole] || 0) >= ROLE_LEVEL[minRole];
}
