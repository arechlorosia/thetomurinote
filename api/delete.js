import { del } from '@vercel/blob';
import { unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useBlobStorage } from './storage-mode.js';
const token=process.env.TMSN_READ_WRITE_TOKEN||process.env.TMSN_BLOB_READ_WRITE_TOKEN||process.env.TMSN||process.env.BLOB_READ_WRITE_TOKEN;
const storeId=process.env.TMSN_STORE_ID||process.env.BLOB_STORE_ID;
function urlsOf(asset){if(typeof asset==='string')return [asset];return asset?[asset.display,asset.thumbnail].filter(Boolean):[]}
function imageUrls(html){return [...String(html||'').matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map(m=>m[1])}
function referencedIds(value,assets,out=new Set()){
  if(!value||typeof value!=='object')return out;
  for(const [key,item] of Object.entries(value)){
    if((key==='coverId'||key==='imageId'||key==='menuBackgroundId')&&typeof item==='string'&&assets[item])out.add(item);
    else if(key==='images'&&Array.isArray(item))item.forEach(id=>{if(typeof id==='string'&&assets[id])out.add(id)});
    if(typeof item==='string'&&/<img\b/i.test(item))imageUrls(item).forEach(url=>out.add(url));
    else if(item&&typeof item==='object')referencedIds(item,assets,out);
  }
  return out;
}
export default async function handler(req,res){
  if(req.method!=='POST')return res.status(405).end();
  try{
    const{window:w,archive,asset}=req.body||{};
    if(!w||!archive||!Array.isArray(archive.windows))return res.status(400).json({error:'Invalid deletion request'});
    const assets=archive.assets||{};
    const candidateIds=referencedIds(w,assets);
    const candidates=[...urlsOf(asset),...imageUrls(w.content),...imageUrls(w.chapters?.map(c=>c.content).join(' '))];
    candidateIds.forEach(id=>candidates.push(...urlsOf(assets[id])));
    const usedIds=referencedIds({menuBackgroundId:archive.menuBackgroundId,windows:archive.windows},assets);
    const usedUrls=new Set([...usedIds].flatMap(id=>urlsOf(assets[id])));
    usedIds.forEach(id=>{if(/^https?:\/\//i.test(id)){usedUrls.add(id);return}const a=assets[id];if(typeof a==='string')usedUrls.add(a)});
    const removable=[...new Set(candidates)].filter(url=>{
      if(usedUrls.has(url))return false;
      if(!useBlobStorage){
        try{const parsed=new URL(url,'http://localhost');return parsed.origin==='http://localhost'&&/^\/local-uploads\/[0-9a-f-]+-(?:display|thumb)\.(?:jpg|avif)$/i.test(parsed.pathname)}catch{return false}
      }
      try{const parsed=new URL(url);return parsed.hostname.endsWith('.public.blob.vercel-storage.com')&&parsed.pathname.startsWith('/phosperous-library/images/')}catch{return false}
    });
    let deleted=0;for(const url of removable){if(useBlobStorage)await del(url,{token,storeId});else{const name=basename(new URL(url,'http://localhost').pathname);const dir=fileURLToPath(new URL('../local-uploads/',import.meta.url));await unlink(join(dir,name)).catch(e=>{if(e.code!=='ENOENT')throw e})}deleted++}
    return res.status(200).json({deleted,requested:removable.length});
  }catch(e){console.error(e);return res.status(500).json({error:e.message||'Blob cleanup failed'})}
}
