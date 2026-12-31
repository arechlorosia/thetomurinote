import { getObject, listObjects, putObject, r2Prefix } from '../lib/r2.js';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useR2Storage } from './storage-mode.js';
const ARCHIVE_PATH = `${r2Prefix}archive.json`;
const defaultArchive = () => ({ version: 1, title: 'Phosperous Library Archive', assets: { 'violet.jpg': 'violet.jpg' }, windows: [], menuBackgroundId: 'violet.jpg' });
const richness = value => (Array.isArray(value?.windows) ? value.windows.length : 0) + (value?.assets && typeof value.assets === 'object' ? Object.keys(value.assets).length : 0);
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    const local = !useR2Storage;
    const localArchive = fileURLToPath(new URL('../local-archive.json', import.meta.url));
    if (req.method === 'GET') {
      if (local) {
        try { return res.status(200).json(JSON.parse(await readFile(localArchive, 'utf8'))); }
        catch (error) { if (error.code !== 'ENOENT') throw error; return res.status(200).json(defaultArchive()); }
      }
      const objects = await listObjects(ARCHIVE_PATH, 10);
      if (!objects.some(object => object.Key === ARCHIVE_PATH)) return res.status(200).json(defaultArchive());
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json(JSON.parse(await getObject(ARCHIVE_PATH)));
    }
    if (req.method === 'PUT') {
      const data = req.body;
      if (!data || !Array.isArray(data.windows) || !data.assets || typeof data.assets !== 'object') return res.status(400).json({ error: 'Invalid archive format' });
      if (local) {
        await mkdir(dirname(localArchive), { recursive: true });
        try {
          const current = JSON.parse(await readFile(localArchive, 'utf8'));
          const currentTime = Date.parse(current.updatedAt || '') || 0;
          const incomingTime = Date.parse(data.updatedAt || '') || 0;
          if (currentTime > incomingTime) return res.status(409).json({ error: 'Local archive is newer; reload before saving', currentUpdatedAt: current.updatedAt });
          if (richness(current) > richness(data) && richness(data) <= 1) return res.status(409).json({ error: 'Refusing to replace populated local archive with an empty archive' });
          const backupDir = join(dirname(localArchive), 'local-archive-backups');
          await mkdir(backupDir, { recursive: true });
          await copyFile(localArchive, join(backupDir, `archive-${Date.now()}.json`));
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
        await writeFile(localArchive, JSON.stringify(data, null, 2), 'utf8');
        return res.status(200).json({ ok: true, local: true });
      }
      const objects = await listObjects(ARCHIVE_PATH, 10);
      if (objects.some(object => object.Key === ARCHIVE_PATH)) {
        const current = JSON.parse(await getObject(ARCHIVE_PATH));
        const incomingTime = Date.parse(data.updatedAt || '') || 0;
        const currentTime = Date.parse(current.updatedAt || '') || 0;
        if (currentTime > incomingTime) return res.status(409).json({ error: 'Archive is newer; reload before saving', currentUpdatedAt: current.updatedAt });
        if (richness(current) > richness(data) && richness(data) <= 1) return res.status(409).json({ error: 'Refusing to replace populated archive with an empty archive' });
        await putObject(`${r2Prefix}archive-backups/${Date.now()}.json`, JSON.stringify(current), 'application/json');
      }
      const saved = await putObject(ARCHIVE_PATH, JSON.stringify(data), 'application/json');
      return res.status(200).json({ ok: true, url: saved.url });
    }
    res.setHeader('Allow', 'GET, PUT, OPTIONS');
    return res.status(405).end();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: error.message || 'Archive service error' });
  }
}