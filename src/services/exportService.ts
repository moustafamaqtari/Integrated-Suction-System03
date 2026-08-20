import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { Order, Currency, CURRENCIES } from '../types';
import { formatNum, safeCopyToClipboard } from '../utils/helpers';

export interface ExportDetailItem {
  label: string;
  value: string | number;
}

interface ExportConfig {
  title: string;
  filename: string;
  appName: string;
  currency: Currency;
  logoUrl?: string | null;
  exportDetails?: ExportDetailItem[];
  onProgress?: (progress: number) => void;
  isShare?: boolean;
}

export const ExportService = {
  /**
   * Generates a professional Excel file with advanced styling and RTL support
   */
  async exportToExcel(data: any[], columns: { header: string; key: string; width?: number; type?: 'number' | 'currency' | 'date' | 'string' }[], config: ExportConfig) {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(config.title, {
      views: [{ rightToLeft: true, state: 'frozen', xSplit: 0, ySplit: config.exportDetails && config.exportDetails.length > 0 ? 5 : 4 }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 }
    });

    const activeCurrency = CURRENCIES.find(c => c.code === config.currency) || CURRENCIES[0];

    // 1. Branding Header
    const colCount = Math.max(columns.length, 6);
    const endColLetter = String.fromCharCode(64 + Math.min(colCount, 26));

    worksheet.mergeCells(`A1:${endColLetter}1`);
    const titleCell = worksheet.getCell('A1');
    titleCell.value = config.title;
    titleCell.font = { size: 18, bold: true, color: { argb: 'FF0F172A' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };

    worksheet.mergeCells(`A2:${endColLetter}2`);
    const subTitleCell = worksheet.getCell('A2');
    subTitleCell.value = `${config.appName} - تاريخ التصدير: ${new Date().toLocaleString('ar-SA')}`;
    subTitleCell.font = { size: 10, italic: true, color: { argb: 'FF64748B' } };
    subTitleCell.alignment = { vertical: 'middle', horizontal: 'center' };

    // 2. Export Details / Criteria Metadata
    if (config.exportDetails && config.exportDetails.length > 0) {
      const detailsStr = config.exportDetails.map(d => `${d.label}: ${d.value}`).join('  |  ');
      worksheet.mergeCells(`A3:${endColLetter}3`);
      const detailsCell = worksheet.getCell('A3');
      detailsCell.value = `معايير التصدير: ${detailsStr}`;
      detailsCell.font = { size: 9, bold: true, color: { argb: 'FF334155' } };
      detailsCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF1F5F9' }
      };
      detailsCell.alignment = { vertical: 'middle', horizontal: 'center' };
      worksheet.addRow([]);
    } else {
      worksheet.addRow([]);
    }

    // 2. Define Columns & Styling
    worksheet.columns = columns.map(col => ({
      header: col.header,
      key: col.key,
      width: col.width || 15,
      style: { alignment: { horizontal: 'center', vertical: 'middle' } }
    }));

    // Start table at Row 4
    const headerRow = worksheet.getRow(4);
    headerRow.values = columns.map(c => c.header);
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF10B981' } // Brand Primary
      };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
      };
    });

    // 3. Add Data Rows
    data.forEach((item, index) => {
      const row = worksheet.addRow(item);
      
      // Zebra Stripes
      if (index % 2 === 0) {
        row.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' }
        };
      }

      // Cell Borders & Formatting
      row.eachCell((cell, colNumber) => {
        const colDef = columns[colNumber - 1];
        
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };

        // Conditional Formatting for Currency/Numbers
        if (colDef.type === 'currency') {
          cell.numFmt = `#,##0.00 "${activeCurrency.symbol}"`;
          const val = Number(cell.value);
          if (val < 0) cell.font = { color: { argb: 'FFEF4444' }, bold: true };
          if (val > 1000) cell.font = { bold: true };
        }
      });

      if (config.onProgress) config.onProgress(Math.round((index / data.length) * 100));
    });

    // 4. Footer Summary (Optional based on data)
    const lastRowIndex = worksheet.rowCount;
    worksheet.addRow([]);
    worksheet.mergeCells(`A${lastRowIndex + 2}:F${lastRowIndex + 2}`);
    const footerCell = worksheet.getCell(`A${lastRowIndex + 2}`);
    footerCell.value = `نظام إدارة التوريدات الذكي - جميع الحقوق محفوظة لـ ${config.appName}`;
    footerCell.font = { size: 8, color: { argb: 'FF94A3B8' } };
    footerCell.alignment = { horizontal: 'center' };

    // 5. Generate and Download or Share
    const buffer = await workbook.xlsx.writeBuffer();
    const excelBlob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const fullFilename = `${config.filename}.xlsx`;
    const safeExcelFilename = 'report_' + new Date().toISOString().split('T')[0] + '.xlsx';
    const file = new File([excelBlob], safeExcelFilename, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });

    let shareText = `📊 *${config.title}*\n`;
    if (config.appName) shareText += `🏢 *المؤسسة: ${config.appName}*\n`;
    shareText += `📅 *تاريخ التصدير: ${new Date().toLocaleDateString('ar-SA')}*\n`;

    if (config.exportDetails && config.exportDetails.length > 0) {
      shareText += `\n*معايير التقرير:*\n`;
      config.exportDetails.forEach(d => {
        shareText += `• ${d.label}: ${d.value}\n`;
      });
    }

    shareText += `\n*ملخص البيانات:*\n`;
    const shareRows = data.slice(0, 25);
    shareRows.forEach((item, idx) => {
      const rowStr = columns.map(col => {
        let val = item[col.key];
        if (col.type === 'currency' && typeof val === 'number') {
          val = `${formatNum(val, config.currency)}`;
        }
        return val !== undefined && val !== null && String(val).trim() !== '' ? `${col.header}: ${val}` : null;
      }).filter(Boolean).join(' | ');

      if (rowStr) {
        shareText += `${idx + 1}. ${rowStr}\n`;
      }
    });

    if (data.length > 25) {
      shareText += `...وغيرها (${data.length - 25} سجل إضافي)\n`;
    }

    if (!config.isShare) {
      saveAs(excelBlob, fullFilename);
    }

    return { file, text: shareText };
  },

  /**
   * Professional CSV Export with UTF-8 BOM for Arabic support
   */
  async exportToCSV(data: any[], columns: any[], filename: string, isShare: boolean = false, appName: string = '') {
    const headers = columns.map(c => c.header).join(',');
    const rows = data.map(item => {
      return columns.map(col => {
        let val = item[col.key];
        // Handle commas in values
        if (typeof val === 'string' && val.includes(',')) {
          val = `"${val}"`;
        }
        return val;
      }).join(',');
    });

    const csvContent = "\uFEFF" + [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const fullFilename = `${filename}.csv`;
    const safeCsvFilename = 'report_' + new Date().toISOString().split('T')[0] + '.csv';
    const file = new File([blob], safeCsvFilename, { type: 'text/csv' });

    let shareText = `📊 *${filename}*\n`;
    if (appName) shareText += `🏢 *المؤسسة: ${appName}*\n\n`;
    const shareRows = data.slice(0, 20);
    shareRows.forEach((item, idx) => {
      const rowStr = columns.map(col => `${col.header}: ${item[col.key] || ''}`).join(' | ');
      shareText += `${idx + 1}. ${rowStr}\n`;
    });

    if (!isShare) {
      saveAs(blob, fullFilename);
    }

    return { file, text: shareText };
  }
};
