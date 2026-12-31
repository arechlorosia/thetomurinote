import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const endpoint = process.env.R2_ENDPOINT;
const bucket = process.env.R2_BUCKET_NAME;
const defaultPublicUrl = 'https://pub-a52fbdca119d41afb80a650af57b6f0d.r2.dev';

export const r2 = new S3Client({
  region: 'auto',
  endpoint,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

export const r2Bucket = bucket;
export const r2Prefix = 'phosperous-library/';

export function publicUrl(key) {
  const base = (process.env.R2_PUBLIC_URL || defaultPublicUrl || endpoint || '').replace(/\/$/, '');
  return `${base}/${encodeURI(key)}`;
}

export async function putObject(key, body, contentType) {
  await r2.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
  return { key, url: publicUrl(key) };
}

export async function getObject(key) {
  const result = await r2.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return result.Body.transformToString();
}

export async function objectExists(key) {
  try {
    await r2.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch (error) {
    if (error?.$metadata?.httpStatusCode === 404 || error?.name === 'NotFound' || error?.name === 'NoSuchKey') return false;
    throw error;
  }
}

export async function listObjects(prefix, limit = 1000) {
  const objects = [];
  let ContinuationToken;
  do {
    const result = await r2.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, MaxKeys: Math.min(limit - objects.length, 1000), ContinuationToken }));
    objects.push(...(result.Contents || []));
    ContinuationToken = result.IsTruncated ? result.NextContinuationToken : undefined;
  } while (ContinuationToken && objects.length < limit);
  return objects;
}

export async function deleteObject(key) {
  await r2.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export function keyFromUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const publicBase = process.env.R2_PUBLIC_URL || defaultPublicUrl;
    if (publicBase && url.origin !== new URL(publicBase).origin) return null;
    const key = decodeURIComponent(url.pathname.replace(/^\//, ''));
    return key.startsWith(r2Prefix) ? key : null;
  } catch {
    return value.startsWith(r2Prefix) ? value : null;
  }
}

export function responseBody(body) {
  return body?.transformToString ? body.transformToString() : body;
}