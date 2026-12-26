// Vercel deployments set VERCEL_ENV to "preview" or "production".
// `vercel dev` sets it to "development"; ordinary local servers may omit it.
export const useBlobStorage = process.env.VERCEL_ENV === 'preview' || process.env.VERCEL_ENV === 'production';
