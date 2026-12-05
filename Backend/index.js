import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const backendDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(backendDir, '.env') });
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import connectDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import messageRoutes, { whatsappWebhookRouter } from './routes/messageRoutes.js';
import { whatsappAutomationRoutes, whatsappPublicWebhookRoutes } from './whatsapp/index.js';
import userRoutes from './routes/userRoutes.js';
import employeeRoutes from './routes/employeeRoutes.js';
import leaveRoutes from './routes/leaveRoutes.js';
import holidayRoutes from './routes/holidayRoutes.js';
import attendanceRoutes from './routes/attendanceRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import clientRoutes from './routes/clientRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import announcementRoutes from './routes/announcementRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import dealRoutes from './routes/dealRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import departmentRoutes from './routes/departmentRoutes.js';
import designationRoutes from './routes/designationRoutes.js';
import payslipRoutes from './routes/payslipRoutes.js';
import shiftRoutes from './routes/shiftRoutes.js';
import appreciationRoutes from './routes/appreciationRoutes.js';
import ticketRoutes from './routes/ticketRoutes.js';
import jobRoutes from './routes/jobRoutes.js';
import meetingRoutes from './routes/meetingRoutes.js';
import callRoutes from './routes/callRoutes.js';
import campaignRoutes from './routes/campaignRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import activityRoutes from './routes/activityRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import invoiceRoutes from './routes/invoiceRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import importRoutes from './routes/importRoutes.js';
import aiRoutes from './routes/ai.routes.js';
import billingRoutes from './routes/billingRoutes.js';
import demoRoutes from './routes/demoRoutes.js';
import executiveRoutes from './routes/executiveRoutes.js';
import aiInboxRoutes from './routes/aiInboxRoutes.js';
import systemRoutes from './routes/systemRoutes.js';
import workspaceRoutes from './routes/workspaceRoutes.js';
import wfhRoutes from './routes/wfhRoutes.js';
import formRoutes from './routes/formRoutes.js';
import { infraRoutes, startInfrastructureJobs } from './infrastructure/index.js';
import { githubRoutes, startGithubJobs } from './github/index.js';
import { app, server } from './socket/socket.js';
import { resolveTenant } from './middlewares/tenantMiddleware.js';
import { protect } from './middlewares/authMiddleware.js';
import { findFormUploadFile } from './utils/uploadSafe.js';
import { contextMiddleware } from './middlewares/contextMiddleware.js';

process.on('uncaughtException', (err) => {
  console.error('🔥 [Uncaught Exception]', err.message, err.stack);
});
process.on('unhandledRejection', (reason) => {
  console.error('⚠️ [Unhandled Rejection]', reason);
});

connectDB().catch((err) => console.error('[Database Connect Error]', err.message));

const __dirname = path.resolve();
app.set('trust proxy', 1);

{
  const secret = process.env.JWT_SECRET || '';
  const secretFile = path.join(backendDir, 'data', '.jwt-secret');
  if (!secret || secret.length < 24 || secret.includes('change-me')) {
    let generated = '';
    try {
      generated = fs.readFileSync(secretFile, 'utf8').trim();
    } catch {
      generated = '';
    }
    if (!generated || generated.length < 24) {
      generated = crypto.randomBytes(32).toString('hex');
      fs.mkdirSync(path.dirname(secretFile), { recursive: true });
      fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    }
    process.env.JWT_SECRET = generated;
    console.warn('⚠️ WARNING: JWT_SECRET missing/weak — using a saved runtime secret. Set JWT_SECRET in .env so deploys do not sign employees out.');
  }
}

// ─── Security Headers (Helmet) ───────────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false,
}));

// ─── CORS ────────────────────────────────────────────────────────────────────
const DEFAULT_ALLOWED_ORIGINS = [
  'https://apnadigitalindia.com',
  'https://www.apnadigitalindia.com',
  'https://form.apnadigitalindia.com',
  'http://apnadigitalindia.com',
  'http://www.apnadigitalindia.com',
  'https://hrm.vastoratech.com',
  'https://hrmadmin.vastoratech.com',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:3000',
];

const envOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const allowedOrigins = Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins]));

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }

    let originHost = '';
    try {
      originHost = new URL(origin).hostname.toLowerCase();
    } catch {
      originHost = String(origin || '').toLowerCase();
    }

    const isApnaDigital =
      originHost === 'apnadigitalindia.com' ||
      originHost.endsWith('.apnadigitalindia.com');

    const isVastora =
      originHost === 'vastoratech.com' ||
      originHost.endsWith('.vastoratech.com');

    const isLoopback = originHost === 'localhost' || originHost === '127.0.0.1';
    const isPrivateLan = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(originHost);
    // Private LAN origins only in non-production (dev/VPN testing).
    const localHost = isLoopback || (process.env.NODE_ENV !== 'production' && isPrivateLan);

    const isAllowed =
      allowedOrigins.includes(origin) ||
      isApnaDigital ||
      isVastora ||
      localHost;

    if (isAllowed) {
      callback(null, true);
    } else {
      callback(new Error(`CORS: Origin "${origin}" not allowed.`));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'x-tenant-id',
    'Accept',
    'Origin',
    'Access-Control-Request-Method',
    'Access-Control-Request-Headers',
  ],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));

// ─── Rate Limiting ────────────────────────────────────────────────────────────
const standardLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again later.' },
  skip: (req) => {
    const path = String(req.originalUrl || '').split('?')[0];
    return (
      path.endsWith('/employees/login') ||
      path.endsWith('/employees/logout') ||
      path.endsWith('/auth/refresh') ||
      path.endsWith('/auth/admin/login') ||
      path.endsWith('/auth/admin/logout')
    );
  },
});

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'AI rate limit exceeded. Please wait before sending more AI requests.' },
});

// ─── Body Parsers ─────────────────────────────────────────────────────────────
app.use(express.json({
  limit: '5mb',
  verify: (req, _res, buf) => {
    // Preserve raw body for WhatsApp HMAC verification
    if (
      req.originalUrl?.startsWith('/api/whatsapp/webhook') ||
      req.originalUrl?.startsWith('/webhook/whatsapp') ||
      req.originalUrl?.startsWith('/api/github/webhooks')
    ) {
      req.rawBody = buf;
    }
  },
}));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));
app.use(cookieParser());

// ─── Tenant & Context Middleware ──────────────────────────────────────────────
app.use(resolveTenant);
app.use(contextMiddleware);

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/messages', standardLimiter, messageRoutes);
app.use('/api/whatsapp/webhook', whatsappWebhookRouter);
app.use('/webhook', whatsappPublicWebhookRoutes);
app.use('/api/whatsapp-automation', standardLimiter, whatsappAutomationRoutes);
app.use('/api/users', standardLimiter, userRoutes);
app.use('/api/employees', standardLimiter, employeeRoutes);
app.use('/api/leaves', standardLimiter, leaveRoutes);
app.use('/api/holidays', standardLimiter, holidayRoutes);
app.use('/api/attendance', standardLimiter, attendanceRoutes);
app.use('/api/tasks', standardLimiter, taskRoutes);
app.use('/api/clients', standardLimiter, clientRoutes);
app.use('/api/projects', standardLimiter, projectRoutes);
app.use('/api/announcements', standardLimiter, announcementRoutes);
app.use('/api/reports', standardLimiter, reportRoutes);
app.use('/api/deals', standardLimiter, dealRoutes);
app.use('/api/dashboard', standardLimiter, dashboardRoutes);
app.use('/api/departments', standardLimiter, departmentRoutes);
app.use('/api/designations', standardLimiter, designationRoutes);
app.use('/api/payslips', standardLimiter, payslipRoutes);
app.use('/api/shifts', standardLimiter, shiftRoutes);
app.use('/api/appreciations', standardLimiter, appreciationRoutes);
app.use('/api/tickets', standardLimiter, ticketRoutes);
app.use('/api/jobs', standardLimiter, jobRoutes);
app.use('/api/meetings', standardLimiter, meetingRoutes);
app.use('/api/calls', standardLimiter, callRoutes);
app.use('/api/campaigns', standardLimiter, campaignRoutes);
app.use('/api/documents', standardLimiter, documentRoutes);
app.use('/api/forms', formRoutes);
app.use('/api/settings', standardLimiter, settingsRoutes);
app.use('/api/activities', standardLimiter, activityRoutes);
app.use('/api/notifications', standardLimiter, notificationRoutes);
app.use('/api/workspace', standardLimiter, workspaceRoutes);
const wfhLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many work tracking updates. Please try again later.' },
});
app.use('/api/wfh', wfhLimiter, wfhRoutes);
app.use('/api/audit', standardLimiter, auditRoutes);
app.use('/api/invoices', standardLimiter, invoiceRoutes);
app.use('/api/search', standardLimiter, searchRoutes);
app.use('/api/import', standardLimiter, importRoutes);
app.use('/api/ai', aiLimiter, aiRoutes);
app.use('/api/ai-inbox', standardLimiter, aiInboxRoutes);
app.use('/api/system', standardLimiter, systemRoutes);
app.use('/api/billing', standardLimiter, billingRoutes);
app.use('/api/demo', (req, res, next) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ message: 'Not found.' });
  }
  next();
}, standardLimiter, demoRoutes);
app.use('/api/executive', standardLimiter, executiveRoutes);
app.use('/api/infrastructure', standardLimiter, infraRoutes);
app.use('/api/github', standardLimiter, githubRoutes);

// ─── Static Files (forms media public; other docs auth protected) ─────────────
// Answer here. express.static fallthrough was handing missing files to /uploads + protect,
// which turned a public image into 401 or "Cannot GET".
app.use('/uploads/forms', (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ message: 'Method not allowed.' });
  }
  const filePath = findFormUploadFile(req.path);
  if (!filePath) {
    return res.status(404).json({ message: 'File not found.' });
  }
  return res.sendFile(filePath);
});
app.use('/uploads', protect, express.static(path.join(backendDir, 'uploads')));

// ─── Health / Readiness ───────────────────────────────────────────────────────
app.get(['/', '/api'], (req, res) => res.json({ status: 'ok', service: 'Vastora API', version: '1.0.0-rc2' }));
app.get(['/health', '/api/health'], (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.json({
    status: 'ok',
    service: 'Vastora API',
    version: '1.0.0-rc2',
    uptime: process.uptime(),
    database: dbReady ? 'connected' : 'disconnected',
    databaseState: mongoose.connection.readyState,
  });
});
app.get(['/ready', '/api/ready'], (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  if (!dbReady) {
    return res.status(503).json({ status: 'not_ready', database: 'disconnected', state: mongoose.connection.readyState });
  }
  res.json({ status: 'ready', database: 'connected' });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  if (err.message?.startsWith('CORS:')) {
    const reqOrigin = req.headers.origin;
    if (reqOrigin) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    return res.status(403).json({ message: err.message });
  }
  console.error('[Unhandled Error]', err);
  res.status(500).json({ message: 'Internal server error.' });
});

const port = process.env.PORT || 5000;

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`🔥 [Port Conflict] Port ${port} is already in use (EADDRINUSE). Another server instance may be running.`);
    process.exit(1);
  }
  console.error('🔥 [Server Error]', err);
  process.exit(1);
});

server.listen(port, '0.0.0.0', () => {
  console.log(`✅ Vastora Server started on port ${port}`);
  try {
    startInfrastructureJobs();
  } catch (err) {
    console.error('[infra] failed to start jobs', err.message);
  }
  try {
    startGithubJobs();
  } catch (err) {
    console.error('[github] failed to start jobs', err.message);
  }
});

const shutdown = async (signal) => {
  console.log(`[Shutdown] ${signal} received — closing server`);
  server.close(async () => {
    try {
      await mongoose.connection.close();
      console.log('[Shutdown] MongoDB connection closed');
    } catch (e) {
      console.error('[Shutdown] Mongo close error', e.message);
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
