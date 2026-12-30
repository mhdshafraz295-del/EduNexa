import fs from 'fs';
import path from 'path';
import prisma from '../config/prisma.js';
import { TEMP_RECEIPT_DIR } from '../middleware/upload.middleware.js';

export const TEMP_RECEIPT_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours (2 days)
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // Run every 6 hours
export const EXPIRED_RECEIPT_MARKER = '__EXPIRED__';

/**
 * Deletes temporary payment slip files inside uploads/temp-receipts/ older than 48 hours
 * and marks matching DB Transaction rows as __EXPIRED__ so the UI shows a clean notice.
 * Permanent assets (logos, study notes, exam images, R2 storage) are NEVER touched.
 */
export async function cleanupExpiredTempReceipts() {
  const cutoffMs = Date.now() - TEMP_RECEIPT_TTL_MS;
  const cutoffDate = new Date(cutoffMs);
  let deletedFilesCount = 0;
  let updatedDbCount = 0;

  try {
    // 1. Clean expired DB-tracked temporary receipts
    const oldTempTransactions = await prisma.transaction.findMany({
      where: {
        receiptFile: {
          startsWith: 'temp-receipts/',
        },
        paymentDate: {
          lt: cutoffDate,
        },
      },
      select: {
        id: true,
        receiptFile: true,
      },
    });

    for (const tx of oldTempTransactions) {
      const safeName = path.basename(tx.receiptFile || '');
      if (safeName) {
        const fullPath = path.join(TEMP_RECEIPT_DIR, safeName);
        if (fs.existsSync(fullPath)) {
          try {
            const stat = fs.statSync(fullPath);
            // Verify file itself is older than 48 hours before deleting (handles backdated paymentDate)
            if (stat.mtimeMs < cutoffMs) {
              fs.unlinkSync(fullPath);
              deletedFilesCount++;
              await prisma.transaction.update({
                where: { id: tx.id },
                data: { receiptFile: EXPIRED_RECEIPT_MARKER },
              });
              updatedDbCount++;
            }
          } catch (fileErr) {
            console.warn(`⚠️ Temp receipt cleanup skipped ${safeName}:`, fileErr.message);
          }
        } else {
          // File already gone on disk — mark expired cleanly
          await prisma.transaction.update({
            where: { id: tx.id },
            data: { receiptFile: EXPIRED_RECEIPT_MARKER },
          });
          updatedDbCount++;
        }
      }
    }

    // 1b. Clean expired DB-tracked student registration receipts
    const expiredRegStudents = await prisma.student.findMany({
      where: {
        registrationReceiptPath: {
          startsWith: 'temp-receipts/',
        },
        OR: [
          { registrationReceiptExpiresAt: { lt: new Date() } },
          { registrationReceiptUploadedAt: { lt: cutoffDate } },
        ],
      },
      select: {
        id: true,
        registrationReceiptPath: true,
      },
    });

    for (const st of expiredRegStudents) {
      const safeName = path.basename(st.registrationReceiptPath || '');
      if (safeName) {
        const fullPath = path.join(TEMP_RECEIPT_DIR, safeName);
        if (fs.existsSync(fullPath)) {
          try {
            fs.unlinkSync(fullPath);
            deletedFilesCount++;
          } catch (fileErr) {
            console.warn(`⚠️ Registration receipt cleanup skipped ${safeName}:`, fileErr.message);
          }
        }
      }
      await prisma.student.update({
        where: { id: st.id },
        data: { registrationReceiptPath: EXPIRED_RECEIPT_MARKER },
      });
      updatedDbCount++;
    }

    // 2. Sweep any orphaned files in TEMP_RECEIPT_DIR older than 48 hours (by file mtime)
    if (fs.existsSync(TEMP_RECEIPT_DIR)) {
      const files = fs.readdirSync(TEMP_RECEIPT_DIR);
      for (const fileName of files) {
        const safeName = path.basename(fileName);
        const fullPath = path.join(TEMP_RECEIPT_DIR, safeName);
        try {
          const stat = fs.statSync(fullPath);
          if (stat.isFile() && stat.mtimeMs < cutoffMs) {
            fs.unlinkSync(fullPath);
            deletedFilesCount++;

            // Also mark any DB transaction or student registration receipt referencing this file as expired
            const [txRes, stRes] = await Promise.all([
              prisma.transaction.updateMany({
                where: {
                  receiptFile: `temp-receipts/${safeName}`,
                },
                data: {
                  receiptFile: EXPIRED_RECEIPT_MARKER,
                },
              }),
              prisma.student.updateMany({
                where: {
                  registrationReceiptPath: `temp-receipts/${safeName}`,
                },
                data: {
                  registrationReceiptPath: EXPIRED_RECEIPT_MARKER,
                },
              }),
            ]);
            updatedDbCount += txRes.count + stRes.count;
          }
        } catch (sweepErr) {
          console.warn(`⚠️ Temp receipt sweep error for ${safeName}:`, sweepErr.message);
        }
      }
    }

    if (deletedFilesCount > 0 || updatedDbCount > 0) {
      console.log(
        `🧹 Temp Receipt Cleanup: deleted ${deletedFilesCount} expired file(s), updated ${updatedDbCount} record(s).`
      );
    }
  } catch (error) {
    console.error('❌ Error in cleanupExpiredTempReceipts:', error.message);
  }
}

export function startTempReceiptCleanupJob() {
  // Run initial sweep shortly after boot
  const initialTimer = setTimeout(() => {
    cleanupExpiredTempReceipts();
  }, 5000);
  if (initialTimer.unref) initialTimer.unref();

  const interval = setInterval(() => {
    cleanupExpiredTempReceipts();
  }, CLEANUP_INTERVAL_MS);
  if (interval.unref) interval.unref();

  return () => {
    clearTimeout(initialTimer);
    clearInterval(interval);
  };
}
