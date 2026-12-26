import { list, put } from '@vercel/blob';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useBlobStorage } from './storage-mode.js';
const ARCHIVE_PATH = 'phosperous-library/archive.json';
const blobToken = process.env.TMSN_READ_WRITE_TOKEN || process.env.TMSN_BLOB_READ_WRITE_TOKEN || process.env.TMSN || process.env.BLOB_READ_WRITE_TOKEN;
const blobStoreId = process.env.TMSN_STORE_ID || process.env.BLOB_STORE_ID;
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    const local = !useBlobStorage;
    const localArchive = fileURLToPath(new URL('../local-archive.json', import.meta.url));
    if (req.method === 'GET') {
      if (local) {
        try { return res.status(200).json(JSON.parse(await readFile(localArchive, 'utf8'))); }
        catch (error) { if (error.code !== 'ENOENT') throw error; return res.status(200).json({ version: 1, title: 'Phosperous Library Archive', assets: { 'violet.jpg': 'violet.jpg' }, windows: [], menuBackgroundId: 'violet.jpg' }); }
      }
      const { blobs } = await list({ prefix: ARCHIVE_PATH, limit: 10, token: blobToken, storeId: blobStoreId });
      const archiveBlob = blobs.find(blob => blob.pathname === ARCHIVE_PATH);
      if (!archiveBlob) return res.status(200).json({ version: 1, title: 'Phosperous Library Archive', assets: { 'violet.jpg': 'violet.jpg' }, windows: [], menuBackgroundId: 'violet.jpg' });
      const response = await fetch(archiveBlob.url);
      if (!response.ok) throw new Error('Could not read saved archive');
      return res.status(200).json(await response.json());
    }
    if (req.method === 'PUT') {
      const data = req.body;
      if (!data || !Array.isArray(data.windows) || !data.assets || typeof data.assets !== 'object') return res.status(400).json({ error: 'Invalid archive format' });
      if (local) { await mkdir(dirname(localArchive), { recursive: true }); await writeFile(localArchive, JSON.stringify(data, null, 2), 'utf8'); return res.status(200).json({ ok: true, local: true }); }
      const blob = await put(ARCHIVE_PATH, JSON.stringify(data), { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 1, token: blobToken, storeId: blobStoreId });
      return res.status(200).json({ ok: true, url: blob.url });
    }
    res.setHeader('Allow', 'GET, PUT, OPTIONS');
    return res.status(405).end();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: error.message || 'Archive service error' });
  }
}
