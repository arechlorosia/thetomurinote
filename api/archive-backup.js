import { list, put } from '@vercel/blob';

const ARCHIVE_PATH = 'phosperous-library/archive.json';
const BACKUP_PREFIX = 'phosperous-library/archive-backups/';
const token = process.env.TMSN_READ_WRITE_TOKEN || process.env.TMSN_BLOB_READ_WRITE_TOKEN || process.env.TMSN || process.env.BLOB_READ_WRITE_TOKEN;
const storeId = process.env.TMSN_STORE_ID || process.env.BLOB_STORE_ID;

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { blobs } = await list({ prefix: ARCHIVE_PATH, limit: 10, token, storeId });
    const current = blobs.find(blob => blob.pathname === ARCHIVE_PATH);
    if (!current) return res.status(404).json({ error: 'Archive not found' });
    const response = await fetch(current.url, { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not read archive');
    const data = await response.text();
    const name = `${BACKUP_PREFIX}${new Date().toISOString().replace(/[.:]/g, '-')}.json`;
    const backup = await put(name, data, { access: 'public', addRandomSuffix: false, contentType: 'application/json', token, storeId });
    return res.status(200).json({ ok: true, url: backup.url });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: error.message || 'Backup failed' });
  }
}
