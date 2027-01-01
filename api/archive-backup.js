import { deleteObject, getObject, listObjects, putObject, r2Prefix } from '../lib/r2.js';

const ARCHIVE_PATH = `${r2Prefix}archive.json`;
const BACKUP_PREFIX = `${r2Prefix}archive-backups/`;
const DAILY_PREFIX = `${r2Prefix}daily-backup/`;
const NON_SPECIAL_LIMIT = 30;
const DAILY_LIMIT = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
const timestamp = date => date.toISOString().replace(/[:.]/g, '-');

async function createBackup(prefix, data, limit) {
  const existing = await listObjects(prefix, 1000);
  existing.sort((a, b) => (a.LastModified?.getTime?.() || Date.parse(a.LastModified) || 0) - (b.LastModified?.getTime?.() || Date.parse(b.LastModified) || 0));
  while (existing.length >= limit) {
    const oldest = existing.shift();
    await deleteObject(oldest.Key);
  }
  const date = new Date();
  const result = await putObject(`${prefix}${timestamp(date)}.json`, data, 'application/json');
  return result.url;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const objects = await listObjects(ARCHIVE_PATH, 10);
    if (!objects.some(object => object.Key === ARCHIVE_PATH)) return res.status(404).json({ error: 'Archive not found' });
    const data = await getObject(ARCHIVE_PATH);
    const now = new Date();
    const daily = req.query?.daily === '1';
    if (daily) {
      const dailyUrl = await createBackup(DAILY_PREFIX, data, DAILY_LIMIT);
      const cutoff = now.getTime() - DAY_MS;
      const recent = await listObjects(BACKUP_PREFIX, 1000);
      await Promise.all(recent.filter(object => {
        const modified = object.LastModified?.getTime?.() || Date.parse(object.LastModified) || 0;
        return modified >= cutoff;
      }).map(object => deleteObject(object.Key)));
      return res.status(200).json({ ok: true, special: true, url: dailyUrl, removedRecentBackups: true });
    }
    const url = await createBackup(BACKUP_PREFIX, data, NON_SPECIAL_LIMIT);
    return res.status(200).json({ ok: true, url });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: error.message || 'Backup failed' });
  }
}
