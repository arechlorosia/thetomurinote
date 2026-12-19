import { put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
const blobToken = process.env.TMSN_READ_WRITE_TOKEN || process.env.TMSN_BLOB_READ_WRITE_TOKEN || process.env.TMSN || process.env.BLOB_READ_WRITE_TOKEN;
const blobStoreId = process.env.TMSN_STORE_ID || process.env.BLOB_STORE_ID;
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST, OPTIONS'); return res.status(405).end(); }
  try {
    const { dataUrl } = req.body || {};
    const match = typeof dataUrl === 'string' && dataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif|avif));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return res.status(400).json({ error: 'Send a PNG, JPEG, WebP, GIF, or AVIF image' });
    const bytes = Buffer.from(match[2], 'base64');
    if (!bytes.length || bytes.length > 2800 * 1024) return res.status(413).json({ error: 'Image must be under 4 MB' });
    const ext = match[1].split('/')[1].replace('jpeg', 'jpg');
    const blob = await put('phosperous-library/images/' + randomUUID() + '.' + ext, bytes, { access: 'public', addRandomSuffix: false, contentType: match[1], token: blobToken, storeId: blobStoreId });
    return res.status(200).json({ url: blob.url });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: error.message || 'Image upload failed' });
  }
}
