import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import express, { Router } from 'express';
import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { sendSuccess } from '../../core/http/apiResponse.js';
import { NotFoundError, ValidationError } from '../../core/errors/AppError.js';
import { authenticate, authorize } from '../../core/middleware/authenticate.js';

export const IMAGE_URL_PREFIX = '/api/v1/catalog/images/';
const MAX_BYTES = 2 * 1024 * 1024;
const FILE_PATTERN = /^[0-9a-f-]{36}\.(png|jpg|webp)$/;
const CONTENT_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};

/** Trusts the file's magic bytes, not the client-declared type. */
export function detectImageExtension(buffer: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (
    buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buffer.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

const upload = async (req: Request, res: Response): Promise<void> => {
  const body: unknown = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) {
    throw new ValidationError([
      { field: 'file', message: 'Send the image as the raw request body' },
    ]);
  }
  const ext = detectImageExtension(body);
  if (!ext) {
    throw new ValidationError([
      { field: 'file', message: 'Only PNG, JPEG or WebP images are allowed' },
    ]);
  }
  const name = `${randomUUID()}.${ext}`;
  const dir = path.resolve(env.UPLOADS_DIR);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), body);
  sendSuccess(res, { url: `${IMAGE_URL_PREFIX}${name}` }, { status: 201 });
};

const serve = (req: Request, res: Response): void => {
  const file = String(req.params.file);
  if (!FILE_PATTERN.test(file)) throw new NotFoundError('Image not found');
  res.type(CONTENT_TYPES[file.split('.')[1]!]!);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.sendFile(file, { root: path.resolve(env.UPLOADS_DIR), dotfiles: 'deny' }, (error) => {
    if (error && !res.headersSent)
      res
        .status(404)
        .json({ success: false, error: { code: 'NOT_FOUND', message: 'Image not found' } });
  });
};

/** Public read (random, unguessable names; <img> tags cannot send tokens); staff-only upload. */
export function createImageRouter(): Router {
  const router = Router();
  router.get('/:file', serve);
  router.post(
    '/',
    authenticate,
    authorize('admin', 'manager', 'sales'),
    express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: MAX_BYTES }),
    upload,
  );
  return router;
}
