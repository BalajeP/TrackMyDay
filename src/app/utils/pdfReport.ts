import { jsPDF } from 'jspdf';

export interface UserAvatarProfile {
  name: string;
  avatarType: 'photo' | 'emoji' | 'letter';
  photo?: string;
  emoji?: string;
  letter: string;
  bgColor: string;
}

/**
 * Normalizes text for jsPDF's built-in Helvetica (WinAnsi) font by replacing ₹
 * and stripping unsupported non-Latin/emoji characters.
 */
export function sanitizePdfText(text: string): string {
  if (!text) return '';
  return text
    .replace(/₹/g, 'Rs. ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hexToRgb(hex?: string): [number, number, number] {
  const cleaned = (hex || '#4F46E5').replace('#', '').trim();
  const fullHex =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(fullHex)) return [79, 70, 229];
  return [
    parseInt(fullHex.slice(0, 2), 16),
    parseInt(fullHex.slice(2, 4), 16),
    parseInt(fullHex.slice(4, 6), 16),
  ];
}

export function getLastAutoTableY(doc: jsPDF, fallback: number): number {
  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  return typeof finalY === 'number' ? finalY : fallback;
}

export interface ReportHeaderOptions {
  title: string;
  subtitle: string;
  periodLabel: string;
  exportDateLabel: string;
  userName: string;
  userAvatarProfile?: UserAvatarProfile;
  accentRgb: [number, number, number];
  accentBorderRgb: [number, number, number];
  margin?: number;
}

/**
 * Draws the standard 3-column Track My Day PDF report header:
 * Left = Export Date + Period, Center = Title + Subtitle, Right = User Name + Logo.
 * Returns the Y position below the header divider where report content should begin.
 */
export function drawReportHeader(doc: jsPDF, opts: ReportHeaderOptions): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = opts.margin ?? 14;
  const darkTextRgb: [number, number, number] = [30, 41, 59];
  const mutedTextRgb: [number, number, number] = [100, 116, 139];

  // Top Accent Bar
  doc.setFillColor(...opts.accentRgb);
  doc.rect(0, 0, pageWidth, 3, 'F');

  // Left: Date of Report Export & Period
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...mutedTextRgb);
  doc.text('EXPORTED ON', margin, 13);
  doc.setFontSize(9);
  doc.setTextColor(...darkTextRgb);
  doc.text(opts.exportDateLabel, margin, 18.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...mutedTextRgb);
  doc.text(sanitizePdfText(opts.periodLabel) || 'All Dates', margin, 24);

  // Center: Brand / Tracker Title & Subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(30, 27, 75);
  doc.text(sanitizePdfText(opts.title), pageWidth / 2, 17, { align: 'center' });
  doc.setFontSize(9.5);
  doc.setTextColor(...opts.accentRgb);
  doc.text(sanitizePdfText(opts.subtitle), pageWidth / 2, 23.5, { align: 'center' });

  // Right: User Logo + User Name
  const logoRadius = 5;
  const logoCenterX = pageWidth - margin - logoRadius;
  const logoCenterY = 17.5;
  let drewPhoto = false;
  if (opts.userAvatarProfile?.avatarType === 'photo' && opts.userAvatarProfile.photo) {
    try {
      const imgFormat = opts.userAvatarProfile.photo.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(
        opts.userAvatarProfile.photo,
        imgFormat,
        logoCenterX - logoRadius,
        logoCenterY - logoRadius,
        logoRadius * 2,
        logoRadius * 2
      );
      doc.setDrawColor(...opts.accentBorderRgb);
      doc.setLineWidth(0.4);
      doc.rect(
        logoCenterX - logoRadius,
        logoCenterY - logoRadius,
        logoRadius * 2,
        logoRadius * 2
      );
      drewPhoto = true;
    } catch {
      drewPhoto = false;
    }
  }
  if (!drewPhoto) {
    const avatarRgb = hexToRgb(opts.userAvatarProfile?.bgColor);
    doc.setFillColor(...avatarRgb);
    doc.circle(logoCenterX, logoCenterY, logoRadius, 'F');
    const initial = (
      sanitizePdfText(opts.userAvatarProfile?.letter || opts.userName[0] || 'U').slice(0, 1) || 'U'
    ).toUpperCase();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(initial, logoCenterX, logoCenterY + 1.2, { align: 'center' });
  }

  const userTextRightX = logoCenterX - logoRadius - 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...mutedTextRgb);
  doc.text('USER', userTextRightX, 14.5, { align: 'right' });
  doc.setFontSize(9.5);
  doc.setTextColor(...darkTextRgb);
  doc.text(sanitizePdfText(opts.userName) || 'User', userTextRightX, 20.5, { align: 'right' });

  // Divider Line Below Header
  const dividerY = 29.5;
  doc.setDrawColor(...opts.accentBorderRgb);
  doc.setLineWidth(0.6);
  doc.line(margin, dividerY, pageWidth - margin, dividerY);

  return 34;
}

/**
 * Adds consistent footers and page numbers ("Page X of Y") to all pages in a jsPDF document.
 */
export function drawReportFooters(doc: jsPDF, footerLeftText: string, margin = 14): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const mutedTextRgb: [number, number, number] = [100, 116, 139];
  const totalPages = doc.getNumberOfPages();

  for (let pageIdx = 1; pageIdx <= totalPages; pageIdx++) {
    doc.setPage(pageIdx);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...mutedTextRgb);
    doc.text(sanitizePdfText(footerLeftText), margin, pageHeight - 8.5);
    doc.text(`Page ${pageIdx} of ${totalPages}`, pageWidth - margin, pageHeight - 8.5, {
      align: 'right',
    });
  }
}
