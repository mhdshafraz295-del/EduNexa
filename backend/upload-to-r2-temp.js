import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mime from 'mime-types';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from backend/.env
dotenv.config({ path: path.join(__dirname, '.env') });

const {
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  R2_ENDPOINT,
  R2_BUCKET_NAME,
  R2_REGION = 'auto',
} = process.env;

if (!R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_ENDPOINT || !R2_BUCKET_NAME) {
  console.error('❌ Missing required R2 environment variables in backend/.env:');
  console.error('   Required: R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT, R2_BUCKET_NAME');
  process.exit(1);
}

const s3Client = new S3Client({
  region: R2_REGION,
  endpoint: R2_ENDPOINT,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  },
});

const UPLOADS_ROOT = path.join(__dirname, 'uploads');

function collectFilesRecursively(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursively(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

async function uploadFile(filePath, index, total) {
  const relativeFromBackend = path.relative(__dirname, filePath).replace(/\\/g, '/');
  const key = relativeFromBackend; // e.g. uploads/branding/...
  const contentType = mime.lookup(filePath) || 'application/octet-stream';
  const fileBuffer = fs.readFileSync(filePath);

  const command = new PutObjectCommand({
    Bucket: R2_BUCKET_NAME,
    Key: key,
    Body: fileBuffer,
    ContentType: contentType,
  });

  await s3Client.send(command);
  console.log(`[${index}/${total}] ✅ Uploaded: ${key} (${fileBuffer.length} bytes, ${contentType})`);
  return { key, bytes: fileBuffer.length };
}

async function main() {
  const startTime = Date.now();
  const files = collectFilesRecursively(UPLOADS_ROOT);

  if (files.length === 0) {
    console.log(`⚠️ No files found in ${UPLOADS_ROOT}`);
    return;
  }

  console.log(`🚀 Starting upload of ${files.length} files from backend/uploads to R2 bucket "${R2_BUCKET_NAME}"...`);

  const concurrency = 5;
  let nextIndex = 0;
  let succeeded = 0;
  let totalBytes = 0;
  const failed = [];

  async function worker() {
    while (nextIndex < files.length) {
      const current = nextIndex++;
      const filePath = files[current];
      const relativeKey = path.relative(__dirname, filePath).replace(/\\/g, '/');
      try {
        const res = await uploadFile(filePath, current + 1, files.length);
        succeeded++;
        totalBytes += res.bytes;
      } catch (err) {
        console.error(`[${current + 1}/${files.length}] ❌ Failed: ${relativeKey} -> ${err.message}`);
        failed.push({ key: relativeKey, error: err.message });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, () => worker()));

  const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(2);
  const totalMB = (totalBytes / (1024 * 1024)).toFixed(2);

  console.log('\n================ UPLOAD SUMMARY ================');
  console.log(`Bucket:          ${R2_BUCKET_NAME}`);
  console.log(`Total files:     ${files.length}`);
  console.log(`Succeeded:       ${succeeded}`);
  console.log(`Failed:          ${failed.length}`);
  console.log(`Total size:      ${totalMB} MB (${totalBytes} bytes)`);
  console.log(`Elapsed time:    ${elapsedSec}s`);
  console.log('================================================');

  if (failed.length > 0) {
    console.error('\nFailed files:');
    for (const f of failed) {
      console.error(`  - ${f.key}: ${f.error}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('❌ Fatal error during R2 upload:', err);
  process.exit(1);
});
