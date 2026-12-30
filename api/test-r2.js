
import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { r2 } from "../lib/r2.js";

export default async function handler(req, res) {
  try {
    const result = await r2.send(
      new ListObjectsV2Command({
        Bucket: process.env.R2_BUCKET_NAME,
        MaxKeys: 5,
      })
    );

    return res.status(200).json({
      success: true,
      files: result.Contents || [],
    });
  } catch (error) {
    console.error("R2 error:", error);

    return res.status(500).json({
      success: false,
      error: error.message,
    });
  }
}
