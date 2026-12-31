import { getObject, listObjects, putObject, r2Prefix } from '../lib/r2.js';

const ARCHIVE_PATH = `${r2Prefix}archive.json`;
const BACKUP_PREFIX = `${r2Prefix}archive-backups/`;

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const objects = await listObjects(ARCHIVE_PATH, 10);
    if (!objects.some(object => object.Key === ARCHIVE_PATH)) return res.status(404).json({ error: 'Archive not found' });
    const data = await getObject(ARCHIVE_PATH);
    const name = `${BACKUP_PREFIX}${new Date().toISOString().replace(/[.:]/g, '-')}.json`;
    const backup = await putObject(name, data, 'application/json');
    return res.status(200).json({ ok: true, url: backup.url });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: error.message || 'Backup failed' });
  }
}