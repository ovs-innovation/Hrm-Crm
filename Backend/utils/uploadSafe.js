import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Directories where form uploads may live (app dir, and process cwd for older deploys). */
export function formUploadRoots() {
  return [...new Set([
    path.join(backendRoot, 'uploads', 'forms'),
    path.join(process.cwd(), 'uploads', 'forms'),
  ])];
}

/** Resolve a stored /uploads/forms URL to a real file. Ignores any extra path segments. */
export function findFormUploadFile(rawUrlOrName) {
  const safe = path.basename(String(rawUrlOrName || '').split('?')[0].split('#')[0]);
  if (!safe || !/^[\w.\-]+$/.test(safe)) return null;
  for (const root of formUploadRoots()) {
    const full = path.resolve(root, safe);
    const rel = path.relative(path.resolve(root), full);
    if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
    try {
      if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
    } catch {
      /* try the next root */
    }
  }
  return null;
}

/** Map trusted MIME → extension (never trust originalname). */
export const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'audio/webm': '.webm',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

export function safeUploadFilename(prefix, mimetype) {
  const ext = MIME_TO_EXT[mimetype] || '.bin';
  return `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
}

export function extFromOriginal(name) {
  return path.extname(name || '').toLowerCase();
}
