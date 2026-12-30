import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';

/**
 * Strip characters outside WinAnsi encoding so pdf-lib's StandardFonts never throw
 * when stamping student/institute names that may contain non-Latin scripts.
 */
function sanitizeWinAnsi(text) {
  if (!text) return '';
  return String(text)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E\u00A0-\u00FF\u2022]/g, '')
    .trim();
}

/**
 * Convert a Node Readable stream (local fs or R2 S3 stream) into a Buffer.
 */
export async function streamToBuffer(readableStream) {
  const chunks = [];
  for await (const chunk of readableStream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/**
 * Stamp every page of a PDF Buffer with a repeating diagonal anti-leak watermark.
 * Never mutates the original file on disk/R2 — returns a brand-new watermarked Buffer.
 *
 * @param {Buffer|Uint8Array} pdfBuffer
 * @param {{ studentId?: string, fullName?: string, phone?: string, instituteName?: string, dateStr?: string }} info
 * @returns {Promise<Buffer>}
 */
export async function watermarkPdfBuffer(
  pdfBuffer,
  { studentId = '', fullName = '', phone = '', instituteName = '', dateStr } = {}
) {
  const pdfDoc = await PDFDocument.load(pdfBuffer, {
    ignoreEncryption: false,
    updateMetadata: false,
  });

  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const today = dateStr || new Date().toISOString().slice(0, 10);

  const parts = [
    sanitizeWinAnsi(studentId) || 'STUDENT',
    sanitizeWinAnsi(fullName) || 'Authorized User',
    sanitizeWinAnsi(phone) || sanitizeWinAnsi(instituteName) || 'EduNexa',
    today,
  ].filter(Boolean);

  const watermarkText = parts.join(' \u2022 ');

  const pages = pdfDoc.getPages();
  const fontSize = 13;
  const textWidth = font.widthOfTextAtSize(watermarkText, fontSize);
  // Diagonal projection of rotated 45° text
  const diagOffset = (textWidth * Math.SQRT1_2) / 2;

  for (const page of pages) {
    const { width, height } = page.getSize();

    // Place 2–3 subtle, well-spaced diagonal stamps per page so downloaded notes stay clean and readable
    const yRatios = height >= 650 ? [0.24, 0.52, 0.8] : [0.34, 0.68];
    const centerX = width / 2;

    for (const ratio of yRatios) {
      const centerY = height * ratio;
      page.drawText(watermarkText, {
        x: Math.max(24, centerX - diagOffset),
        y: Math.max(36, centerY - diagOffset),
        size: fontSize,
        font,
        color: rgb(0.2, 0.25, 0.33), // light slate gray
        opacity: 0.055,
        rotate: degrees(45),
      });
    }

    // Crisp small bottom footer stamp for quick traceability
    const footerSize = 8;
    const footerWidth = font.widthOfTextAtSize(watermarkText, footerSize);
    page.drawText(watermarkText, {
      x: Math.max(16, (width - footerWidth) / 2),
      y: 12,
      size: footerSize,
      font,
      color: rgb(0.2, 0.25, 0.33),
      opacity: 0.35,
    });
  }

  const stampedBytes = await pdfDoc.save();
  return Buffer.from(stampedBytes);
}
