import PDFDocument from 'pdfkit';

function formatLkr(amount) {
  const num = Number(amount) || 0;
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function truncateText(str, maxLen) {
  const clean = String(str ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '—';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

const STATUS_COLORS = {
  'Missing Slip': '#b91c1c',     // rose-700
  'Overdue': '#dc2626',          // red-600
  'Pending Approval': '#b45309', // amber-700
  'Partially Paid': '#1d4ed8',   // blue-700
};

/**
 * Stream an auto-paginated A4 Landscape Unpaid & Missing Slip Students PDF directly to Express `res`.
 * Built with PDFKit + bufferPages so 1,000+ rows render cleanly with repeating table headers
 * and accurate "Page X of Y" footers.
 */
export function streamUnpaidStudentsPdf(res, {
  instituteName = 'Institute',
  periodLabel = 'This Month',
  classLabel = 'All Classes',
  filterLabel = 'All Unpaid',
  filename = 'unpaid-students-report.pdf',
  rows = [],
}) {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margins: { top: 28, bottom: 34, left: 28, right: 28 },
    bufferPages: true,
    info: {
      Title: `${instituteName} - Unpaid & Missing Slip Students Report`,
      Author: instituteName,
      Creator: 'EduNexa Finance Engine',
    },
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'private, no-store');

  doc.pipe(res);

  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;
  const marginX = 28;
  const contentWidth = pageWidth - marginX * 2; // ~785.89pt on A4 Landscape
  const bottomLimit = pageHeight - 44;

  // Column definitions (sum = 785pt)
  const columns = [
    { key: 'idx', label: '#', width: 28, align: 'left' },
    { key: 'studentCode', label: 'Student ID', width: 78, align: 'left' },
    { key: 'fullName', label: 'Student Name', width: 142, align: 'left' },
    { key: 'className', label: 'Class', width: 118, align: 'left' },
    { key: 'phone', label: 'Phone / Parent', width: 96, align: 'left' },
    { key: 'invoiceAmount', label: 'Due (LKR)', width: 78, align: 'right' },
    { key: 'paidAmount', label: 'Paid (LKR)', width: 76, align: 'right' },
    { key: 'balanceAmount', label: 'Balance (LKR)', width: 83, align: 'right' },
    { key: 'slipStatus', label: 'Status', width: 86, align: 'left' },
  ];

  // Summary metrics
  const totalDefaulters = rows.length;
  const totalPendingLkr = rows.reduce((sum, r) => sum + (Number(r.balanceAmount) || 0), 0);
  const missingSlipCount = rows.filter((r) => r.slipStatus === 'Missing Slip').length;

  const generatedAt = new Date().toLocaleString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  // --- PAGE 1 HEADER ---
  let y = 26;

  // Top Navy Accent Bar
  doc.rect(marginX, y, contentWidth, 4).fill('#0f172a');
  y += 12;

  // Institute Name & Report Title
  doc
    .font('Helvetica-Bold')
    .fontSize(15)
    .fillColor('#0f172a')
    .text(String(instituteName).toUpperCase(), marginX, y, { width: contentWidth - 180 });

  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#64748b')
    .text(`Generated: ${generatedAt}`, marginX + contentWidth - 180, y + 3, {
      width: 180,
      align: 'right',
    });

  y += 19;
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor('#334155')
    .text('Unpaid & Missing Slip Students Report', marginX, y);

  y += 15;
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#475569')
    .text(
      `Period: ${periodLabel}   |   Class: ${classLabel}   |   Filter: ${filterLabel}`,
      marginX,
      y
    );

  y += 18;

  // --- SUMMARY STRIP (3 Clean KPI Boxes) ---
  const boxGap = 10;
  const boxW = (contentWidth - boxGap * 2) / 3;
  const boxH = 38;
  const summaryBoxes = [
    {
      label: 'TOTAL DEFAULTERS',
      value: `${totalDefaulters.toLocaleString()} Students`,
      bg: '#f8fafc',
      border: '#cbd5e1',
      valColor: '#0f172a',
    },
    {
      label: 'TOTAL PENDING AMOUNT',
      value: `LKR ${formatLkr(totalPendingLkr)}`,
      bg: '#fffbeb',
      border: '#fde68a',
      valColor: '#b45309',
    },
    {
      label: 'MISSING SLIP COUNT',
      value: `${missingSlipCount.toLocaleString()} Students`,
      bg: '#fef2f2',
      border: '#fecaca',
      valColor: '#b91c1c',
    },
  ];

  summaryBoxes.forEach((box, idx) => {
    const bx = marginX + idx * (boxW + boxGap);
    doc.roundedRect(bx, y, boxW, boxH, 5).fillAndStroke(box.bg, box.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor('#64748b')
      .text(box.label, bx + 10, y + 7, { width: boxW - 20 });
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(box.valColor)
      .text(box.value, bx + 10, y + 18, { width: boxW - 20 });
  });

  y += boxH + 14;

  // --- TABLE HEADER RENDERER (Called on Page 1 & every subsequent page) ---
  const drawTableHeader = (startY) => {
    const headerH = 22;
    doc.rect(marginX, startY, contentWidth, headerH).fill('#0f172a');

    let cx = marginX;
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#ffffff');
    for (const col of columns) {
      doc.text(col.label, cx + 4, startY + 7, {
        width: col.width - 8,
        align: col.align,
        lineBreak: false,
      });
      cx += col.width;
    }
    return startY + headerH;
  };

  y = drawTableHeader(y);

  // --- AUTO-PAGINATED COMPACT TABLE ROWS ---
  const rowH = 18;
  for (let i = 0; i < rows.length; i++) {
    if (y + rowH > bottomLimit) {
      doc.addPage();
      // Compact continuation header
      doc
        .font('Helvetica-Bold')
        .fontSize(9)
        .fillColor('#0f172a')
        .text(`${String(instituteName).toUpperCase()} — Unpaid & Missing Slip Report (${periodLabel})`, marginX, 20, {
          width: contentWidth,
        });
      y = drawTableHeader(35);
    }

    const r = rows[i];

    // Subtle zebra striping
    if (i % 2 === 1) {
      doc.rect(marginX, y, contentWidth, rowH).fill('#f8fafc');
    }

    // Bottom divider
    doc
      .moveTo(marginX, y + rowH)
      .lineTo(marginX + contentWidth, y + rowH)
      .lineWidth(0.4)
      .strokeColor('#e2e8f0')
      .stroke();

    const cellValues = {
      idx: String(i + 1),
      studentCode: truncateText(r.studentCode, 15),
      fullName: truncateText(r.fullName, 28),
      className: truncateText(r.className, 23),
      phone: truncateText(r.phone, 18),
      invoiceAmount: formatLkr(r.invoiceAmount),
      paidAmount: formatLkr(r.paidAmount),
      balanceAmount: formatLkr(r.balanceAmount),
      slipStatus: truncateText(r.slipStatus, 18),
    };

    let cx = marginX;
    for (const col of columns) {
      const isStatus = col.key === 'slipStatus';
      const isBalance = col.key === 'balanceAmount';
      doc
        .font(isStatus || isBalance ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(7.5)
        .fillColor(
          isStatus
            ? STATUS_COLORS[r.slipStatus] || '#334155'
            : isBalance && Number(r.balanceAmount) > 0
            ? '#b91c1c'
            : '#1e293b'
        )
        .text(cellValues[col.key], cx + 4, y + 5, {
          width: col.width - 8,
          align: col.align,
          lineBreak: false,
        });
      cx += col.width;
    }

    y += rowH;
  }

  // --- GRAND TOTAL ROW ---
  if (y + 24 > bottomLimit) {
    doc.addPage();
    y = 35;
  }
  const totalDue = rows.reduce((s, r) => s + (Number(r.invoiceAmount) || 0), 0);
  const totalPaid = rows.reduce((s, r) => s + (Number(r.paidAmount) || 0), 0);
  doc.rect(marginX, y, contentWidth, 22).fill('#f1f5f9');
  doc
    .moveTo(marginX, y + 22)
    .lineTo(marginX + contentWidth, y + 22)
    .lineWidth(0.8)
    .strokeColor('#94a3b8')
    .stroke();

  const dueX = marginX + 28 + 78 + 142 + 118 + 96;
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a');
  doc.text(`TOTAL (${totalDefaulters} Students)`, marginX + 6, y + 7, { width: 350, lineBreak: false });
  doc.text(formatLkr(totalDue), dueX + 4, y + 7, { width: 70, align: 'right', lineBreak: false });
  doc.text(formatLkr(totalPaid), dueX + 78 + 4, y + 7, { width: 68, align: 'right', lineBreak: false });
  doc.fillColor('#b91c1c').text(formatLkr(totalPendingLkr), dueX + 78 + 76 + 4, y + 7, {
    width: 75,
    align: 'right',
    lineBreak: false,
  });

  // --- PAGE X OF Y FOOTERS ACROSS ALL PAGES ---
  const range = doc.bufferedPageRange();
  const totalPages = range.count;
  for (let p = range.start; p < range.start + totalPages; p++) {
    doc.switchToPage(p);
    const footerY = pageHeight - 24;
    doc
      .moveTo(marginX, footerY - 4)
      .lineTo(marginX + contentWidth, footerY - 4)
      .lineWidth(0.4)
      .strokeColor('#e2e8f0')
      .stroke();
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#64748b')
      .text(`${instituteName} • EduNexa Finance Report (All amounts in LKR)`, marginX, footerY, {
        width: contentWidth - 120,
        lineBreak: false,
      });
    doc.text(`Page ${p - range.start + 1} of ${totalPages}`, marginX + contentWidth - 120, footerY, {
      width: 120,
      align: 'right',
      lineBreak: false,
    });
  }

  doc.end();
}
