import html2pdf from 'html2pdf.js';
import { withOklabCompatibility, safeCopyToClipboard } from '../utils/helpers';

export interface ExportDetailItem {
  label: string;
  value: string | number;
}

export interface PdfConfig {
  title: string;
  filename: string;
  appName: string;
  logoUrl?: string | null;
  columns: { header: string; dataKey: string; width?: number }[];
  data: any[];
  stats?: { label: string; value: string | number }[];
  exportDetails?: ExportDetailItem[];
  primaryColor?: string;
  orientation?: 'p' | 'l';
  isShare?: boolean;
}

export const PdfExportService = {
  async generateTableReport(config: PdfConfig) {
    const { 
      title, 
      filename, 
      appName, 
      columns, 
      data, 
      stats = [], 
      exportDetails = [],
      primaryColor = '#10B981',
      orientation = 'p' 
    } = config;

    // Create a visible backdrop overlay container so html2canvas captures 100% visible, fully rendered DOM
    const backdrop = document.createElement('div');
    backdrop.id = 'pdf-export-backdrop';
    backdrop.dir = 'rtl';
    backdrop.style.position = 'fixed';
    backdrop.style.inset = '0';
    backdrop.style.backgroundColor = 'rgba(15, 23, 42, 0.75)';
    backdrop.style.backdropFilter = 'blur(4px)';
    backdrop.style.zIndex = '999999';
    backdrop.style.display = 'flex';
    backdrop.style.flexDirection = 'column';
    backdrop.style.alignItems = 'center';
    backdrop.style.justifyContent = 'center';
    backdrop.style.overflowY = 'auto';
    backdrop.style.padding = '20px';

    // Loading banner inside overlay
    const banner = document.createElement('div');
    banner.style.color = '#ffffff';
    banner.style.fontSize = '14px';
    banner.style.fontWeight = 'bold';
    banner.style.marginBottom = '15px';
    banner.style.fontFamily = "'Tajawal', system-ui, sans-serif";
    banner.innerText = '⚡ جاري إنشاء واستخراج ملف PDF... يُرجى الانتظار لحظات';
    backdrop.appendChild(banner);

    // Document Card
    const container = document.createElement('div');
    container.className = 'pdf-export-content-card';
    container.style.width = orientation === 'p' ? '210mm' : '297mm';
    container.style.backgroundColor = '#ffffff';
    container.style.color = '#0f172a';
    container.style.padding = '18mm';
    container.style.boxSizing = 'border-box';
    container.style.borderRadius = '8px';
    container.style.boxShadow = '0 20px 25px -5px rgba(0, 0, 0, 0.3)';
    container.style.fontFamily = "'Tajawal', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

    // Build the HTML template
    let exportDetailsHtml = '';
    if (exportDetails && exportDetails.length > 0) {
      exportDetailsHtml = `
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; font-family: 'Tajawal', sans-serif;">
          <div style="font-size: 11px; font-weight: 800; color: ${primaryColor}; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
            <span>📋 معايير وتفاصيل التصدير المعتمدة:</span>
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px 16px;">
            ${exportDetails.map(item => `
              <div style="font-size: 10px; color: #475569; display: flex; gap: 6px; align-items: center;">
                <span style="font-weight: 800; color: #0f172a; white-space: nowrap;">${item.label}:</span>
                <span style="color: #334155; font-weight: 600; background-color: #ffffff; padding: 2px 8px; border-radius: 4px; border: 1px solid #cbd5e1;">${item.value}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    let statsHtml = '';
    if (stats.length > 0) {
      statsHtml = `
        <div style="display: grid; grid-template-columns: repeat(${Math.min(stats.length, 4)}, 1fr); gap: 12px; margin-bottom: 25px;">
          ${stats.map(s => `
            <div style="padding: 12px; background-color: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; text-align: center;">
              <div style="font-size: 10px; color: #64748b; margin-bottom: 4px; font-weight: bold; font-family: 'Tajawal', sans-serif;">${s.label}</div>
              <div style="font-size: 13px; font-weight: 800; color: #0f172a; font-family: 'Tajawal', sans-serif;">${s.value}</div>
            </div>
          `).join('')}
        </div>
      `;
    }

    const tableRows = data.map((item, idx) => `
      <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid;">
        ${columns.map(c => `
          <td style="padding: 8px 10px; font-size: 10px; text-align: right; border-left: 1px solid #f1f5f9; color: #1e293b; font-family: 'Tajawal', sans-serif;">${item[c.dataKey] !== undefined && item[c.dataKey] !== null ? item[c.dataKey] : ''}</td>
        `).join('')}
      </tr>
    `).join('');

    const tableHtml = `
      <table style="width: 100%; border-collapse: collapse; margin-top: 10px; border: 1px solid #cbd5e1; font-family: 'Tajawal', sans-serif;">
        <thead>
          <tr style="background-color: ${primaryColor}; color: #ffffff; page-break-inside: avoid;">
            ${columns.map(c => `
              <th style="padding: 10px; font-size: 11px; text-align: right; font-weight: 800; border-left: 1px solid rgba(255,255,255,0.2); font-family: 'Tajawal', sans-serif;">${c.header}</th>
            `).join('')}
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    `;

    container.innerHTML = `
      <div style="width: 100%; border-bottom: 3px solid ${primaryColor}; padding-bottom: 15px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; font-family: 'Tajawal', sans-serif;">
        <div>
          <h1 style="font-size: 24px; font-weight: 900; color: ${primaryColor}; margin: 0; display: block; font-family: 'Tajawal', sans-serif;">${appName}</h1>
          <p style="font-size: 13px; color: #475569; margin: 4px 0 0 0; font-weight: bold; font-family: 'Tajawal', sans-serif;">${title}</p>
        </div>
        <div style="text-align: left; font-family: 'Tajawal', sans-serif;">
          <div style="font-size: 11px; color: #64748b; font-weight: bold;">تاريخ الاستخراج: ${new Date().toLocaleDateString('ar-SA')} - ${new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}</div>
          <div style="font-size: 10px; color: #94a3b8; margin-top: 4px;">الرقم المرجعي: PDF-${Math.floor(Math.random()*100000)}</div>
        </div>
      </div>
      
      ${exportDetailsHtml}
      ${statsHtml}
      ${tableHtml}
    `;

    backdrop.appendChild(container);
    document.body.appendChild(backdrop);

    try {
      // Ensure fonts are fully loaded
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      // Small pause for paint/reflow
      await new Promise(resolve => setTimeout(resolve, 500));

      const opt = {
        margin: [6, 6, 12, 6] as [number, number, number, number],
        filename: `${filename}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { 
          scale: 2, 
          useCORS: true, 
          allowTaint: true,
          letterRendering: true,
          backgroundColor: '#ffffff',
          scrollX: 0,
          scrollY: 0
        },
        jsPDF: { 
          unit: 'mm' as const, 
          format: 'a4' as const, 
          orientation: (orientation === 'p' ? 'portrait' : 'landscape') as 'portrait' | 'landscape'
        },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
      };

      const result = await withOklabCompatibility(async () => {
        const worker = (html2pdf() as any)
          .set(opt)
          .from(container)
          .toPdf()
          .get('pdf')
          .then((pdf: any) => {
            const totalPages = pdf.internal.getNumberOfPages();
            const pageWidth = pdf.internal.pageSize.getWidth();
            const pageHeight = pdf.internal.pageSize.getHeight();

            for (let i = 1; i <= totalPages; i++) {
              pdf.setPage(i);

              // Create a canvas element for rendering high quality Arabic footer
              const footerCanvas = document.createElement('canvas');
              footerCanvas.width = 1200;
              footerCanvas.height = 70;
              const ctx = footerCanvas.getContext('2d');

              if (ctx) {
                ctx.clearRect(0, 0, footerCanvas.width, footerCanvas.height);

                // Top divider line
                ctx.strokeStyle = '#cbd5e1';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(40, 5);
                ctx.lineTo(1160, 5);
                ctx.stroke();

                ctx.font = "bold 24px 'Tajawal', system-ui, -apple-system, sans-serif";
                ctx.fillStyle = '#475569';
                ctx.textBaseline = 'middle';

                // Center page numbering: "صفحة X من Y"
                ctx.textAlign = 'center';
                ctx.fillText(`صفحة ${i} من ${totalPages}`, footerCanvas.width / 2, 40);

                // Right side text
                ctx.textAlign = 'right';
                ctx.font = "20px 'Tajawal', system-ui, -apple-system, sans-serif";
                ctx.fillText(`تم الاستخراج بواسطة نظام ${appName} الإلكتروني`, 1160, 40);

                // Left side text (Date)
                ctx.textAlign = 'left';
                ctx.font = "20px 'Tajawal', system-ui, -apple-system, sans-serif";
                ctx.fillText(new Date().toLocaleDateString('ar-SA'), 40, 40);

                const imgData = footerCanvas.toDataURL('image/png');
                pdf.addImage(imgData, 'PNG', 0, pageHeight - 12, pageWidth, 10);
              }
            }
          });

        let file: File | null = null;
        let shareText = `📄 *${title}*\n`;
        if (appName) shareText += `🏢 *المؤسسة: ${appName}*\n`;
        shareText += `📅 *التاريخ: ${new Date().toLocaleDateString('ar-SA')}*\n\n`;

        if (config.stats && config.stats.length > 0) {
          shareText += `*المؤشرات الإحصائية:*\n`;
          config.stats.forEach(s => {
            shareText += `• ${s.label}: ${s.value}\n`;
          });
          shareText += `\n`;
        }

        if (config.data && config.data.length > 0) {
          shareText += `*ملخص البيانات:*\n`;
          const shareRows = config.data.slice(0, 20);
          shareRows.forEach((row, idx) => {
            const rowVals = config.columns.map(c => row[c.dataKey]).filter(Boolean).join(' | ');
            if (rowVals) shareText += `${idx + 1}. ${rowVals}\n`;
          });
        }

        const pdfBlob: Blob = await worker.output('blob');
        const safePdfFilename = 'report_' + new Date().toISOString().split('T')[0] + '.pdf';
        file = new File([pdfBlob], safePdfFilename, { type: 'application/pdf' });

        if (!config.isShare) {
          await worker.save();
        }

        return { file, text: shareText };
      });

      return result;
    } catch (err) {
      console.error('PDF Generation Error:', err);
      throw err;
    } finally {
      if (document.body.contains(backdrop)) {
        document.body.removeChild(backdrop);
      }
    }
  }
};
