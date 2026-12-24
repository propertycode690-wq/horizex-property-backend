import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Response } from 'express';
import { env } from './env';
import { prisma } from './db';
import { AppError } from '../middlewares/errorHandler';

/**
 * Local file storage. Files live in the uploads folder on this server.
 * The database keeps only a relative path such as /api/uploads/branding/logo-<id>.png,
 * so records stay valid when the domain changes.
 */
export const UPLOAD_URL_PREFIX = '/api/uploads/';
export const UPLOAD_ROOT = env.UPLOAD_DIR
  ? path.resolve(env.UPLOAD_DIR)
  : path.resolve(__dirname, '../../uploads');

// Tenant/company documents are never served publicly, only through the
// authenticated /documents/:id/download endpoints.
export const PRIVATE_FOLDER = 'documents';

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  bmp: 'image/bmp',
  avif: 'image/avif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv',
  txt: 'text/plain',
  zip: 'application/zip',
};

const EXT_BY_MIME: Record<string, string> = {
  ...Object.fromEntries(Object.entries(MIME_BY_EXT).map(([ext, mime]) => [mime, ext])),
  'image/jpg': 'jpg',
  'application/x-zip-compressed': 'zip',
};

const extensionOf = (name?: string | null) => {
  const ext = path.extname(String(name || '')).slice(1).toLowerCase();
  return ext === 'jpeg' ? 'jpg' : ext;
};

const cleanFolder = (folder: string) =>
  folder
    .split('/')
    .map((part) => part.replace(/[^a-zA-Z0-9_-]/g, '_'))
    .filter(Boolean)
    .join('/') || 'general';

export const isStoredFile = (url: unknown): url is string =>
  typeof url === 'string' && url.startsWith(UPLOAD_URL_PREFIX);

/** Absolute disk path of a stored file, or null when the value does not point inside the uploads folder. */
export const storedFilePath = (url: unknown): string | null => {
  if (!isStoredFile(url)) return null;
  let relative: string;
  try {
    relative = decodeURIComponent(url.slice(UPLOAD_URL_PREFIX.length).split('?')[0]);
  } catch {
    return null;
  }
  if (relative.includes('\0')) return null;
  const absolute = path.resolve(UPLOAD_ROOT, relative);
  return absolute.startsWith(UPLOAD_ROOT + path.sep) ? absolute : null;
};

export type UploadKind = 'any' | 'image' | 'media';

/** Saves a base64 data URI to the uploads folder and returns its stored URL. */
export const saveBase64File = async (
  dataUri: string,
  folder: string,
  options: { fileName?: string; kind?: UploadKind } = {}
): Promise<{ url: string }> => {
  const comma = typeof dataUri === 'string' ? dataUri.indexOf(',') : -1;
  const header = comma > 0 ? dataUri.slice(0, comma) : '';
  if (!/^data:[^,]*;base64$/i.test(header)) {
    throw new AppError('Invalid file data', 400, 'INVALID_FILE');
  }

  const mime = header.slice(5).split(';')[0].toLowerCase();
  const nameExt = extensionOf(options.fileName);
  const isGenericMime = !mime || mime === 'application/octet-stream';
  const ext = EXT_BY_MIME[mime] || (isGenericMime && MIME_BY_EXT[nameExt] ? nameExt : '');
  const finalMime = MIME_BY_EXT[ext] || '';
  const kind = options.kind || 'any';
  const allowed =
    Boolean(ext) &&
    (kind === 'any' ||
      finalMime.startsWith('image/') ||
      (kind === 'media' && finalMime.startsWith('video/')));
  if (!allowed) {
    const expected =
      kind === 'image'
        ? 'Please upload an image (JPG, PNG, WEBP or GIF)'
        : kind === 'media'
          ? 'Please upload a photo or video'
          : 'Please upload an image, video, PDF, Office, CSV, TXT or ZIP file';
    throw new AppError(`Unsupported file type. ${expected}.`, 400, 'UNSUPPORTED_FILE_TYPE');
  }

  const buffer = Buffer.from(dataUri.slice(comma + 1), 'base64');
  if (buffer.length === 0) {
    throw new AppError('The uploaded file is empty', 400, 'EMPTY_FILE');
  }

  const label = path
    .basename(String(options.fileName || ''), path.extname(String(options.fileName || '')))
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const id = crypto.randomUUID().replace(/-/g, '');
  const relative = `${cleanFolder(folder)}/${label ? `${label}-` : ''}${id}.${ext}`;
  const absolute = path.join(UPLOAD_ROOT, relative);

  try {
    await fs.promises.mkdir(path.dirname(absolute), { recursive: true });
    await fs.promises.writeFile(absolute, buffer, { flag: 'wx' });
  } catch (err: any) {
    console.error('Upload folder write failed:', err?.message || err);
    throw new AppError('Could not save the file on the server', 500, 'UPLOAD_FAILED');
  }

  return { url: `${UPLOAD_URL_PREFIX}${relative}` };
};

/** Accepts existing external links and new data URIs; anything else is dropped. */
export const saveMediaList = async (items: unknown, folder: string, alreadyStored: string[] = []) => {
  const list = (Array.isArray(items) ? items : []).filter((i): i is string => typeof i === 'string');
  if (list.filter((i) => i.startsWith('data:')).length > 10) {
    throw new AppError('You can upload up to 10 files at a time', 400, 'TOO_MANY_FILES');
  }
  const urls: string[] = [];
  const added: string[] = [];
  try {
    for (const item of list) {
      if (item.startsWith('data:')) {
        const { url } = await saveBase64File(item, folder, { kind: 'media' });
        added.push(url);
        urls.push(url);
      } else if (/^https?:\/\//.test(item) || alreadyStored.includes(item)) {
        urls.push(item);
      }
    }
  } catch (err) {
    await removeFiles(added);
    throw err;
  }
  return urls;
};

const removeFiles = async (urls: string[]) => {
  for (const url of urls) {
    const absolute = storedFilePath(url);
    if (!absolute) continue;
    try {
      await fs.promises.unlink(absolute);
    } catch (err: any) {
      if (err?.code !== 'ENOENT') console.error('Could not delete uploaded file:', err?.message || err);
    }
  }
};

/**
 * Deletes files after the record that used them was deleted or changed.
 * A file that another active record still uses is kept. Links outside the uploads folder are ignored.
 */
export const deleteStoredFiles = async (urls: unknown[]) => {
  for (const url of new Set(urls.filter(isStoredFile))) {
    try {
      const [doc, ticket, talCase, note] = await Promise.all([
        prisma.document.findFirst({ where: { fileUrl: url, isActive: true }, select: { id: true } }),
        prisma.maintenanceTicket.findFirst({ where: { photoUrls: { has: url } }, select: { id: true } }),
        prisma.talCase.findFirst({ where: { evidenceUrls: { has: url } }, select: { id: true } }),
        prisma.note.findFirst({ where: { content: { contains: url } }, select: { id: true } }),
      ]);
      if (!doc && !ticket && !talCase && !note) await removeFiles([url]);
    } catch (err: any) {
      console.error('Uploaded file cleanup failed:', err?.message || err);
    }
  }
};

/** Adds the real file extension when a document was given a name without one. */
export const downloadName = (name: string | null | undefined, url: string) => {
  const ext = extensionOf(url.split('?')[0]);
  const base = name || 'document';
  return !ext || extensionOf(base) === ext ? base : `${base}.${ext}`;
};

/** Streams a stored file. Returns false when the file no longer exists. */
export const sendStoredFile = (
  res: Response,
  url: unknown,
  name: string | null | undefined,
  disposition: 'inline' | 'attachment'
): boolean => {
  const absolute = storedFilePath(url);
  if (!absolute || !fs.existsSync(absolute)) return false;

  const fileName = downloadName(name, String(url));
  const asciiName = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
  allowEmbedding(res);
  res.setHeader('Content-Type', MIME_BY_EXT[extensionOf(absolute)] || 'application/octet-stream');
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
  );
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(absolute, { cacheControl: false, dotfiles: 'allow' });
  return true;
};

/** Lets the frontend (different origin) show uploaded images and PDFs. */
export const allowEmbedding = (res: Response) => {
  res.removeHeader('X-Frame-Options');
  res.removeHeader('Content-Security-Policy');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
};

/** Turns absolute upload links sent back by the frontend into the relative form stored in the database. */
export const toStoredUrls = (value: any): any => {
  if (typeof value === 'string') {
    return value.length < 2048 ? value.replace(/^https?:\/\/[^/]+(?=\/api\/uploads\/)/, '') : value;
  }
  if (Array.isArray(value)) return value.map(toStoredUrls);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = toStoredUrls(value[key]);
  }
  return value;
};
