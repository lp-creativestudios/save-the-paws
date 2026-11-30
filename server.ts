import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface StoredCredential {
  username: string;
  salt: string;
  hash: string;
}

interface AdminSession {
  username: string;
  expiresAt: number;
}

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 8;
const MAX_SERVER_LOGS = 500;

interface ServerAdminLog {
  id: string;
  timestamp: string;
  actor: string;
  category: 'auth' | 'product' | 'offer' | 'coupon' | 'service' | 'system';
  action: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
  target: string;
  details: string;
}

const VALID_LOG_CATEGORIES = new Set<ServerAdminLog['category']>([
  'auth',
  'product',
  'offer',
  'coupon',
  'service',
  'system',
]);

const VALID_LOG_SEVERITIES = new Set<ServerAdminLog['severity']>([
  'info',
  'success',
  'warning',
  'danger',
]);

let claimedAdmin: StoredCredential | null = null;
const activeSessions = new Map<string, AdminSession>();
const loginAttempts = new Map<string, AttemptRecord>();
let serverAdminLogs: ServerAdminLog[] = [];

function cleanLogField(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen) || fallback;
}

function recordServerLog(input: {
  id?: string;
  actor: string;
  category: ServerAdminLog['category'];
  action: string;
  severity: ServerAdminLog['severity'];
  target: string;
  details: string;
}): ServerAdminLog {
  const entry: ServerAdminLog = {
    id:
      cleanLogField(input.id, 64) ||
      `srv-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    timestamp: new Date().toISOString(),
    actor: cleanLogField(input.actor, 40, 'admin'),
    category: VALID_LOG_CATEGORIES.has(input.category) ? input.category : 'system',
    action: cleanLogField(input.action, 40, 'ACTIVITY').toUpperCase(),
    severity: VALID_LOG_SEVERITIES.has(input.severity) ? input.severity : 'info',
    target: cleanLogField(input.target, 140, 'Admin Portal'),
    details: cleanLogField(input.details, 400, ''),
  };
  serverAdminLogs = [
    entry,
    ...serverAdminLogs.filter((existing) => existing.id !== entry.id),
  ].slice(0, MAX_SERVER_LOGS);
  return entry;
}

function getEnvAdminConfig(): { username: string; passcode: string } | null {
  const passcode = (process.env.ADMIN_PASSCODE ?? '').trim();
  if (!passcode) return null;
  const username = (process.env.ADMIN_USERNAME ?? 'admin').trim() || 'admin';
  return { username, passcode };
}

function hashSecret(secret: string, salt: string): string {
  return crypto.scryptSync(secret, salt, 64).toString('hex');
}

function safeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare against dummy buffer of equal length to avoid length-timing leak
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return (raw?.split(',')[0]?.trim() || req.ip || 'local').slice(0, 64);
}

function isRateLimited(clientKey: string, now = Date.now()): boolean {
  const rec = loginAttempts.get(clientKey);
  if (!rec) return false;
  if (now >= rec.resetAt) {
    loginAttempts.delete(clientKey);
    return false;
  }
  return rec.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(clientKey: string, now = Date.now()): void {
  const rec = loginAttempts.get(clientKey);
  if (!rec || now >= rec.resetAt) {
    loginAttempts.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    rec.count += 1;
  }
}

function clearAttempts(clientKey: string): void {
  loginAttempts.delete(clientKey);
}

function createSessionToken(username: string): { token: string; expiresAt: number } {
  const now = Date.now();
  // Prune expired sessions opportunistically
  for (const [key, session] of activeSessions.entries()) {
    if (session.expiresAt <= now) {
      activeSessions.delete(key);
    }
  }
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = now + SESSION_TTL_MS;
  activeSessions.set(token, { username, expiresAt });
  return { token, expiresAt };
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token.length > 0 ? token : null;
}

function verifySession(token: string | null): AdminSession | null {
  if (!token) return null;
  const session = activeSessions.get(token);
  if (!session) return null;
  if (Date.now() >= session.expiresAt) {
    activeSessions.delete(token);
    return null;
  }
  return session;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  // Admin status endpoint: informs UI whether to show First-Run Setup or Sign-In
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const envAdmin = getEnvAdminConfig();
    const configured = Boolean(envAdmin || claimedAdmin);
    res.json({
      configured,
      source: envAdmin ? 'env' : claimedAdmin ? 'claimed' : 'none',
    });
  });

  // One-time atomic first-run admin setup when ADMIN_PASSCODE env var is unset
  app.post('/api/admin/setup', (req: Request, res: Response) => {
    if (getEnvAdminConfig() || claimedAdmin) {
      res.status(409).json({
        error: 'Admin credentials are already configured. Please sign in.',
      });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (rawUsername.length < 3 || rawUsername.length > 40) {
      res.status(400).json({ error: 'Username must be between 3 and 40 characters.' });
      return;
    }
    if (rawPassword.length < 8 || rawPassword.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashSecret(rawPassword, salt);
    claimedAdmin = { username: rawUsername, salt, hash };

    const { token, expiresAt } = createSessionToken(rawUsername);
    recordServerLog({
      actor: rawUsername,
      category: 'auth',
      action: 'SETUP',
      severity: 'success',
      target: 'Admin Portal',
      details: `Initialized administrator credentials for "${rawUsername}" and started session.`,
    });
    res.status(201).json({
      token,
      username: rawUsername,
      expiresAt,
    });
  });

  // Server-verified admin sign-in with constant-time comparison & rate limiting
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const clientKey = getClientKey(req);
    if (isRateLimited(clientKey)) {
      recordServerLog({
        actor: 'unknown',
        category: 'auth',
        action: 'LOGIN_BLOCKED',
        severity: 'danger',
        target: 'Admin Portal',
        details: 'Sign-in attempt blocked due to rate limiting after repeated failed attempts.',
      });
      res.status(429).json({
        error: 'Too many failed sign-in attempts. Please wait 15 minutes before trying again.',
      });
      return;
    }

    const envAdmin = getEnvAdminConfig();
    if (!envAdmin && !claimedAdmin) {
      res.status(409).json({
        error: 'Admin access has not been initialized yet. Complete first-time setup first.',
      });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    let valid = false;
    let verifiedUsername = '';

    if (envAdmin) {
      const userOk = safeStringEqual(rawUsername, envAdmin.username);
      const passOk = safeStringEqual(rawPassword, envAdmin.passcode);
      valid = userOk && passOk;
      verifiedUsername = envAdmin.username;
    } else if (claimedAdmin) {
      const userOk = safeStringEqual(rawUsername, claimedAdmin.username);
      const candidateHash = hashSecret(rawPassword, claimedAdmin.salt);
      const passOk = safeStringEqual(candidateHash, claimedAdmin.hash);
      valid = userOk && passOk;
      verifiedUsername = claimedAdmin.username;
    }

    if (!valid) {
      recordFailedAttempt(clientKey);
      const attemptedLabel = cleanLogField(rawUsername, 32, 'empty');
      recordServerLog({
        actor: attemptedLabel,
        category: 'auth',
        action: 'LOGIN_FAILED',
        severity: 'warning',
        target: 'Admin Portal',
        details: `Failed sign-in attempt for username "${attemptedLabel}".`,
      });
      res.status(401).json({ error: 'Invalid username or password. Access restricted.' });
      return;
    }

    clearAttempts(clientKey);
    const { token, expiresAt } = createSessionToken(verifiedUsername);
    recordServerLog({
      actor: verifiedUsername,
      category: 'auth',
      action: 'LOGIN',
      severity: 'success',
      target: 'Admin Portal',
      details: `Signed in to the Admin Dashboard as "${verifiedUsername}".`,
    });
    res.json({
      token,
      username: verifiedUsername,
      expiresAt,
    });
  });

  // Verify active Bearer session token
  app.get('/api/admin/verify', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const session = verifySession(token);
    if (!session) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      username: session.username,
      expiresAt: session.expiresAt,
    });
  });

  // Revoke active Bearer session token
  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const session = verifySession(token);
    if (token) {
      activeSessions.delete(token);
    }
    if (session) {
      recordServerLog({
        actor: session.username,
        category: 'auth',
        action: 'LOGOUT',
        severity: 'info',
        target: 'Admin Portal',
        details: `Signed out from the Admin Dashboard.`,
      });
    }
    res.json({ ok: true });
  });

  // Protected Admin Activity Logs API
  app.get('/api/admin/logs', (req: Request, res: Response) => {
    const session = verifySession(extractBearerToken(req));
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ logs: serverAdminLogs });
  });

  app.post('/api/admin/logs', (req: Request, res: Response) => {
    const session = verifySession(extractBearerToken(req));
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = req.body ?? {};
    const category = VALID_LOG_CATEGORIES.has(body.category)
      ? (body.category as ServerAdminLog['category'])
      : 'system';
    const severity = VALID_LOG_SEVERITIES.has(body.severity)
      ? (body.severity as ServerAdminLog['severity'])
      : 'info';

    const entry = recordServerLog({
      id: typeof body.id === 'string' ? body.id : undefined,
      actor: session.username,
      category,
      action: typeof body.action === 'string' ? body.action : 'ACTIVITY',
      severity,
      target: typeof body.target === 'string' ? body.target : 'Admin Portal',
      details: typeof body.details === 'string' ? body.details : '',
    });
    res.status(201).json({ log: entry });
  });

  app.delete('/api/admin/logs', (req: Request, res: Response) => {
    const session = verifySession(extractBearerToken(req));
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const clearedCount = serverAdminLogs.length;
    serverAdminLogs = [];
    const marker = recordServerLog({
      actor: session.username,
      category: 'system',
      action: 'LOGS_CLEARED',
      severity: 'warning',
      target: 'Activity Logs',
      details: `Cleared ${clearedCount} previous admin activity log entries.`,
    });
    res.json({ ok: true, logs: [marker] });
  });

  // Health endpoint for diagnostics
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '7d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) &&
            /\.[a-f0-9]{8,}\.(js|css)$/i.test(filePath)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('/{*splat}', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    app.use('/assets', (_req, res, next) => {
      res.setHeader('Cache-Control', 'public, max-age=3600');
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Save The Paws server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
