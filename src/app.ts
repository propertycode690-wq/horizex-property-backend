import path from 'path';
import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import masterRouter from './routes';
import { env } from './config/env';
import { generalLimiter } from './middlewares/rateLimiter';
import { errorHandler } from './middlewares/errorHandler';
import { sendError } from './utils/apiResponse.util';
import { PRIVATE_FOLDER, UPLOAD_ROOT, allowEmbedding, toStoredUrls } from './config/storage';

const app: Application = express();

// 1. Edge Security & Headers
app.use(helmet());

// 2. CORS Configuration
const configuredOrigins = String(env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOrigins = Array.from(
  new Set([
    ...configuredOrigins,
    'https://horizex.netlify.app',
    'http://localhost:5173',
    'http://localhost:3000',
  ])
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, or Postman)
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.trim().replace(/\/+$/, '');
      if (allowedOrigins.includes(cleanOrigin) || process.env.NODE_ENV !== 'production') {
        return callback(null, true);
      }
      return callback(new Error('CORS origin policy blocked request'));
    },
    credentials: true,
  })
);

// 3. Body Parsing & Cookies
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());
app.use((req, _res, next) => {
  if (req.body && typeof req.body === 'object') req.body = toStoredUrls(req.body);
  next();
});

// Uploaded photos and videos (documents are private: /documents/:id/download)
app.use(
  '/api/uploads',
  (req, res, next) => {
    let requested = '';
    try {
      requested = path.posix.normalize(decodeURIComponent(req.path).replace(/\\/g, '/'));
    } catch {
      return sendError(res, 'FILE_NOT_FOUND', 'File not found', 404);
    }
    if (requested.split('/').filter(Boolean)[0]?.toLowerCase() === PRIVATE_FOLDER) {
      return sendError(res, 'FILE_NOT_FOUND', 'File not found', 404);
    }
    return next();
  },
  express.static(UPLOAD_ROOT, { index: false, redirect: false, maxAge: '1h', setHeaders: allowEmbedding }),
  (_req: Request, res: Response) => sendError(res, 'FILE_NOT_FOUND', 'File not found', 404)
);

// 4. Rate Limiting
app.use('/api', generalLimiter);

// 5. API Routes
app.use('/api', masterRouter);

// 6. 404 Route Handler
app.use((req: Request, res: Response) => {
  return sendError(res, 'ENDPOINT_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`, 404);
});

// 7. Centralized Global Error Handler
app.use(errorHandler);

export default app;

