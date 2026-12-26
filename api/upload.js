import { put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useBlobStorage } from './storage-mode.js';

const token = process.env.TMSN_READ_WRITE_TOKEN || process.env.TMSN_BLOB_READ_WRITE_TOKEN || process.env.TMSN || process.env.BLOB_READ_WRITE_TOKEN;
const storeId = process.env.TMSN_STORE_ID || process.env.BLOB_STORE_ID;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).end();
  }

  try {
    const { dataUrl, makeThumbnail = true } = req.body || {};
    const match = typeof dataUrl === 'string' && dataUrl.match(/^data:image\/(?:png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return res.status(400).json({ error: 'Upload PNG, JPEG, WebP, or GIF' });

    const bytes = Buffer.from(match[1], 'base64');
    if (!bytes.length || bytes.length > 2800 * 1024) return res.status(413).json({ error: 'Original image must be under 2.8 MB' });

    const image = sharp(bytes, { limitInputPixels: 40000000 }).rotate();
    const displayTask = image.clone()
      .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 75, mozjpeg: true }).toBuffer();
    const thumbnailTask = makeThumbnail
      ? image.clone()
        .resize({ width: 360, height: 360, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 55, mozjpeg: true }).toBuffer()
      : Promise.resolve(null);
    const [display, thumbnail] = await Promise.all([displayTask, thumbnailTask]);

    const id = randomUUID();
    let displayUrl;
    let thumbnailUrl = null;
    if (!useBlobStorage) {
      const dir = fileURLToPath(new URL('../local-uploads/', import.meta.url));
      await mkdir(dir, { recursive: true });
      const writes = [writeFile(join(dir, id + '-display.jpg'), display)];
      if (thumbnail) writes.push(writeFile(join(dir, id + '-thumb.jpg'), thumbnail));
      await Promise.all(writes);
      displayUrl = '/local-uploads/' + id + '-display.jpg';
      if (thumbnail) thumbnailUrl = '/local-uploads/' + id + '-thumb.jpg';
    } else {
      const uploads = [put('phosperous-library/images/' + id + '-display.jpg', display, {
        access: 'public', contentType: 'image/jpeg', token, storeId
      })];
      if (thumbnail) uploads.push(put('phosperous-library/images/' + id + '-thumb.jpg', thumbnail, {
        access: 'public', contentType: 'image/jpeg', token, storeId
      }));
      const [displayBlob, thumbnailBlob] = await Promise.all(uploads);
      displayUrl = displayBlob.url;
      if (thumbnailBlob) thumbnailUrl = thumbnailBlob.url;
    }

    return res.status(200).json({ displayUrl, thumbnailUrl });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: error.message || 'Image upload failed' });
  }
}
