import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Share2, Printer, FileEdit, Trash2, Copy, OctagonAlert, Banknote, RotateCw, Filter, FileSpreadsheet, Trash, Landmark, CircleCheck, CircleX, Mail, RefreshCw, University, X, Check, MessageSquare, FileText, Plus, LayoutList, Table, List, LayoutGrid, Columns3, Clock, BarChart3, ArrowUpDown, CalendarDays } from 'lucide-react';
import { Order, OrderStatus, Sector, User, BankAccount, Currency, CURRENCIES } from '../types';
import { formatNum, getStatusBadgeClass, getStatusBorderClass, withOklabCompatibility, safeCopyToClipboard } from '../utils/helpers';

import { FixedSizeList } from 'react-window';
import { ExportService } from '../services/exportService';
import html2pdf from 'html2pdf.js';

import { api } from '../services/api';
import { DeleteReasonModal } from './DeleteReasonModal';

interface OrdersListProps {
  orders: Order[];
  trash: Order[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  setTrash: React.Dispatch<React.SetStateAction<Order[]>>;
  addLog: (action: string, details: string, type?: 'default' | 'delete' | 'edit') => void;
  addToast: (msg: string, type?: string) => void;
  invoiceNumber: number;
  setInvoiceNumber: (num: number) => void;
  setEditId: (id: number | null) => void;
  setActivePage: (page: string) => void;
  currentUser: User;
  bankAccounts: BankAccount[];
  appLogo: string | null;
  appName: string;
  appDescription: string;
  primaryColor: string;
  currency: Currency;
  logoSize: number;
  logoTopMargin: number;
  refreshStats?: () => void;
  onSearch?: (params: { search: string, sector: string, status: string }) => void;
  onLoadMore?: () => void;
  isSearching?: boolean;
  hasMore?: boolean;
}

export default function OrdersList({ 
  orders, setOrders, trash, setTrash, addLog, addToast, invoiceNumber, setInvoiceNumber, setEditId, setActivePage, currentUser, bankAccounts, appLogo, appName, appDescription, primaryColor, currency, logoSize, logoTopMargin, refreshStats,
  onSearch, onLoadMore, isSearching, hasMore
}: OrdersListProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const suggestions = useMemo(() => {
    if (!searchTerm) return [];
    // Extract unique names or other searchable fields
    const searchable = new Set(orders.flatMap(o => [o.name, o.sector, (o.notes || '')].filter(Boolean)));
    return Array.from(searchable).filter((item: any) => item.toLowerCase().includes(searchTerm.toLowerCase())).slice(0, 5);
  }, [searchTerm, orders]);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterSector, setFilterSector] = useState<Sector | ''>('');
  const [filterStatus, setFilterStatus] = useState<OrderStatus | ''>('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');

  React.useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  React.useEffect(() => {
    onSearch?.({ 
      search: debouncedSearch, 
      sector: filterSector, 
      status: filterStatus 
    });
  }, [debouncedSearch, filterSector, filterStatus]);
  const [statusConfirm, setStatusConfirm] = useState<{ order: Order, nextStatus: OrderStatus } | null>(null);
  const [tempQty, setTempQty] = useState(0);
  const [tempNote, setTempNote] = useState('');

  const [cloneConfirm, setCloneConfirm] = useState<Order | null>(null);
  const [quantityConfirm, setQuantityConfirm] = useState<{ order: Order, delta: number } | null>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState<number | null>(null);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const [showShareBanks, setShowShareBanks] = useState<Order | null>(null);
  const [selectedShareBanks, setSelectedShareBanks] = useState<string[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  const [showShareOptions, setShowShareOptions] = useState<Order | null>(null);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);

  type OrdersViewMode = 'cards' | 'table' | 'compact' | 'grid' | 'kanban' | 'timeline' | 'stats';
  type OrdersSortBy = 'date-desc' | 'date-asc' | 'price-desc' | 'price-asc' | 'name-asc' | 'progress-desc';

  const [viewMode, setViewMode] = useState<OrdersViewMode>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('orders_view_mode') as OrdersViewMode) || 'cards';
    }
    return 'cards';
  });

  const [sortBy, setSortBy] = useState<OrdersSortBy>('date-desc');

  const handleSetViewMode = (mode: OrdersViewMode) => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('orders_view_mode', mode);
    }
  };

    const getReceiptHtml = (o: Order, invNum: number) => {
      const styles = `
        @import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;900&display=swap');
        * { box-sizing: border-box !important; margin: 0; padding: 0; }
        body { margin: 0; padding: 0; background: white; }
        .pdf-container { 
          font-family: 'Tajawal', system-ui, -apple-system, sans-serif; 
          color: #1e293b; 
          line-height: 1.5;
          direction: rtl;
          background: #ffffff;
          width: 100%;
          box-sizing: border-box;
          padding: 0;
          margin: 0;
        }
        .header-grid {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 16px;
          border-bottom: 3px solid ${primaryColor};
          padding-bottom: 12px;
        }
        .header-right { text-align: right; flex: 1; }
        .header-center { text-align: center; flex: 1; }
        .header-left { text-align: left; flex: 1; }

        .logo { 
          max-height: 65px; 
          object-fit: contain;
          margin-bottom: 4px;
        }
        h1 { color: ${primaryColor}; font-weight: 900; margin: 0; font-size: 20px; }
        .app-desc { color: #64748b; font-size: 10px; font-weight: bold; margin-top: 2px; }

        .inv-label { font-size: 10px; font-weight: bold; color: #64748b; }
        .inv-num { font-size: 15px; font-weight: 900; color: ${primaryColor}; }

        .title-wrapper { text-align: center; margin-bottom: 14px; }
        .invoice-title {
          background: ${primaryColor};
          color: #ffffff;
          padding: 6px 28px;
          border-radius: 50px;
          display: inline-block;
          font-weight: 900;
          font-size: 14px;
        }

        .meta-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          margin-bottom: 16px;
        }
        .meta-box {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 10px 14px;
        }
        .meta-item { 
          display: flex; 
          justify-content: space-between; 
          align-items: center;
          margin-bottom: 6px; 
          border-bottom: 1px dashed #e2e8f0; 
          padding-bottom: 4px; 
        }
        .meta-item:last-child { border: none; margin: 0; padding: 0; }
        .meta-label { font-size: 10px; color: #64748b; font-weight: bold; }
        .meta-value { font-size: 11px; font-weight: 900; color: #0f172a; }

        .table-container { 
          margin-bottom: 16px; 
          width: 100%;
          border-radius: 10px;
          border: 1px solid #e2e8f0;
          overflow: hidden;
        }
        table { 
          width: 100%; 
          border-collapse: collapse; 
          table-layout: fixed;
        }
        th { 
          background: ${primaryColor}15;
          color: ${primaryColor};
          padding: 10px 12px;
          text-align: right;
          font-size: 11px;
          font-weight: 900;
          border-bottom: 2px solid ${primaryColor};
        }
        td { 
          padding: 10px 12px; 
          border-bottom: 1px solid #f1f5f9; 
          font-size: 11px; 
          font-weight: 700; 
          color: #1e293b;
          word-break: break-word;
        }

        .bottom-section {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          margin-top: 12px;
          margin-bottom: 16px;
        }
        .totals-container {
          width: 240px;
          background: #f8fafc;
          border-radius: 12px;
          padding: 10px 14px;
          border: 1px solid #e2e8f0;
        }
        .total-item { display: flex; justify-content: space-between; align-items: center; }
        .total-item.grand { 
          color: ${primaryColor};
          font-size: 14px;
          font-weight: 900;
        }
        .total-label { font-size: 11px; font-weight: bold; color: #64748b; }
        .total-value { font-size: 13px; font-weight: 900; }

        .qr-section {
          text-align: center;
        }
        .qr-label { font-size: 8px; font-weight: bold; color: #64748b; margin-bottom: 3px; }

        .footer {
          text-align: center;
          border-top: 1px solid #f1f5f9;
          padding-top: 10px;
          font-size: 9px;
          color: #94a3b8;
        }
        .slogan { font-weight: 900; margin-top: 3px; font-size: 10px; }
      `;

      return `
        <div class="pdf-container">
          <style>${styles}</style>
          
          <div class="header-grid">
            <div class="header-right">
              <h1>${appName}</h1>
              <p class="app-desc">${appDescription}</p>
            </div>
            <div class="header-center">
              ${appLogo ? `<img src="${appLogo}" class="logo" />` : ''}
            </div>
            <div class="header-left">
              <div class="inv-label">رقم السند</div>
              <div class="inv-num">#INV-${invNum}</div>
            </div>
          </div>

          <div class="title-wrapper">
            <div class="invoice-title">سند توريد وخدمات معتمد</div>
          </div>

          <div class="meta-grid">
            <div class="meta-box">
              <div class="meta-item">
                <span class="meta-label">إلى المكرم:</span>
                <span class="meta-value">${o.name}</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">الجوال:</span>
                <span class="meta-value" dir="ltr">${o.customerPhone || '---'}</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">الموقع:</span>
                <span class="meta-value">${o.customerLocation || 'موقع العميل'}</span>
              </div>
            </div>
            <div class="meta-box">
              <div class="meta-item">
                <span class="meta-label">التاريخ:</span>
                <span class="meta-value">${o.date}</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">طريقة الدفع:</span>
                <span class="meta-value">${o.paymentMethod || 'نقدي'}</span>
              </div>
              <div class="meta-item">
                <span class="meta-label">نوع العملية:</span>
                <span class="meta-value">${o.isUpgrade ? 'ترقية توريد' : 'توريد جديد'}</span>
              </div>
            </div>
          </div>

          <div class="table-container">
            <table>
              <thead>
                <tr>
                  <th style="width: 8%;">#</th>
                  <th style="width: 44%;">بيان الخدمة</th>
                  <th style="width: 14%;">الكمية</th>
                  <th style="width: 17%;">سعر الوحدة</th>
                  <th style="width: 17%;">الإجمالي</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>1</td>
                  <td>توريد ويت مياه (${o.type}) - ${o.sector}</td>
                  <td>${o.quantity}</td>
                  <td>${formatNum(o.totalPrice / o.quantity, currency)}</td>
                  <td>${formatNum(o.totalPrice, currency)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="bottom-section">
            <div class="qr-section">
               <div class="qr-label">قيد معتمد وموثق</div>
               <img src="https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=${encodeURIComponent(`Receipt:${invNum}|Customer:${o.name}|Net:${o.totalPrice}`)}" width="70" height="70" />
            </div>

            <div class="totals-container">
              <div class="total-item grand">
                <span class="total-label" style="color: ${primaryColor};">الإجمالي المستحق:</span>
                <span class="total-value">${formatNum(o.totalPrice, currency)}</span>
              </div>
            </div>
          </div>

          <div class="footer">
            <p>اعتمد في ${new Date().toLocaleDateString('ar-YE')}. جميع الحقوق محفوظة لـ ${appName}.</p>
            <p class="slogan" style="color: ${primaryColor};">ثقتكم بنا هي دافعنا للتميز</p>
          </div>
        </div>
      `;
    };

  const handleSharePDF = async (o: Order) => {
    setIsGeneratingPDF(true);
    try {
      await withOklabCompatibility(async () => {
        let html = getReceiptHtml(o, invoiceNumber + 1);
        // Clean up oklch/oklab colors as html2canvas doesn't support them
        html = html.replace(/oklch\([^)]+\)|oklab\([^)]+\)/g, '#1e293b');
        
        const backdrop = document.createElement('div');
        backdrop.id = 'pdf-receipt-backdrop';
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

        const banner = document.createElement('div');
        banner.style.color = '#ffffff';
        banner.style.fontSize = '14px';
        banner.style.fontWeight = 'bold';
        banner.style.marginBottom = '15px';
        banner.style.fontFamily = "'Tajawal', system-ui, sans-serif";
        banner.innerText = '⚡ جاري إنشاء واستخراج سند PDF... يُرجى الانتظار لحظات';
        backdrop.appendChild(banner);

        const container = document.createElement('div');
        container.style.width = '210mm';
        container.style.backgroundColor = '#ffffff';
        container.style.padding = '10mm 12mm';
        container.style.boxSizing = 'border-box';
        container.style.borderRadius = '8px';
        container.style.boxShadow = '0 20px 25px -5px rgba(0, 0, 0, 0.3)';
        container.innerHTML = html;
        backdrop.appendChild(container);
        document.body.appendChild(backdrop);

        const opt = {
          margin: 0,
          filename: `سند_${o.name}.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { 
            scale: 2, 
            useCORS: true, 
            allowTaint: true,
            letterRendering: true,
            logging: false,
            backgroundColor: '#ffffff',
            scrollX: 0,
            scrollY: 0,
            windowWidth: 794,
            onclone: (clonedDoc: any) => {
              // Replace all occurrences of oklch/oklab in the cloned document's styles
              const styleTags = clonedDoc.querySelectorAll('style');
              styleTags.forEach((style: any) => {
                if (style.innerHTML.includes('oklch') || style.innerHTML.includes('oklab')) {
                  style.innerHTML = style.innerHTML.replace(/oklch\([^)]+\)|oklab\([^)]+\)/g, '#1e293b');
                }
              });
              
              const elements = clonedDoc.querySelectorAll('*');
              elements.forEach((el: HTMLElement) => {
                if (el.style.color && (el.style.color.includes('oklch') || el.style.color.includes('oklab'))) {
                  el.style.color = '#1e293b';
                }
                if (el.style.backgroundColor && (el.style.backgroundColor.includes('oklch') || el.style.backgroundColor.includes('oklab'))) {
                  el.style.backgroundColor = 'transparent';
                }
              });
            }
          },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
        };

        try {
          if (document.fonts && document.fonts.ready) {
            await document.fonts.ready;
          }
          await new Promise(resolve => setTimeout(resolve, 400));
          const pdfBlob = await (html2pdf() as any)
            .from(container)
            .set(opt)
            .toPdf()
            .get('pdf')
            .then((pdf: any) => {
              const totalPages = pdf.internal.getNumberOfPages();
              const pageWidth = pdf.internal.pageSize.getWidth();
              const pageHeight = pdf.internal.pageSize.getHeight();

              for (let i = 1; i <= totalPages; i++) {
                pdf.setPage(i);

                const footerCanvas = document.createElement('canvas');
                footerCanvas.width = 1200;
                footerCanvas.height = 70;
                const ctx = footerCanvas.getContext('2d');

                if (ctx) {
                  ctx.clearRect(0, 0, footerCanvas.width, footerCanvas.height);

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
                  ctx.fillText(`نظام ${appName} الإلكتروني`, 1160, 40);

                  // Left side text (Date)
                  ctx.textAlign = 'left';
                  ctx.font = "20px 'Tajawal', system-ui, -apple-system, sans-serif";
                  ctx.fillText(new Date().toLocaleDateString('ar-SA'), 40, 40);

                  const imgData = footerCanvas.toDataURL('image/png');
                  pdf.addImage(imgData, 'PNG', 0, pageHeight - 12, pageWidth, 10);
                }
              }
            })
            .output('blob');
          const file = new File([pdfBlob], `سند_${o.name}_${o.date}.pdf`, { type: 'application/pdf' });

          let shared = false;
          if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
            try {
              await navigator.share({
                files: [file],
                title: `سند توريد - ${o.name}`,
                text: `مرفق سند التوريد للعميل ${o.name}`
              });
              addLog('مشاركة PDF', `مشاركة سند PDF للعميل: ${o.name}`);
              shared = true;
            } catch (shareErr) {
              console.warn('Navigator share failed, falling back to download:', shareErr);
            }
          }
          
          if (!shared) {
            const url = URL.createObjectURL(pdfBlob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `سند_${o.name}.pdf`;
            link.click();
            URL.revokeObjectURL(url);
            addToast('تم تحميل السند للجهاز');
          }
        } finally {
          if (document.body.contains(backdrop)) {
            document.body.removeChild(backdrop);
          }
        }
      });
    } catch (err) {
      console.error('PDF Receipt Error:', err);
      addToast('خطأ أثناء إنشاء PDF', 'error');
    } finally {
      setIsGeneratingPDF(false);
      setShowShareOptions(null);
    }
  };

  const handleShareWhatsApp = (o: Order) => {
    let text = `*سند توريد وخدمات - ${appName}*\n\nالعميل: ${o.name}\nالكمية: ${o.quantity}\nالبيان: توريد ${o.type} (${o.sector})\n\n`;
    text += `الإجمالي المستحق: ${formatNum(o.totalPrice, currency)}\n\n`;
    text += `الحالة: ${o.status}\nتاريخ: ${o.date}\n\nشكراً لتعاملكم معنا.`;
    
    const phone = o.customerPhone ? o.customerPhone.replace(/[^0-9]/g, '') : '';
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
    addLog('مشاركة واتساب', `مشاركة عبر واتساب لـ: ${o.name}`);
    setShowShareOptions(null);
  };

  const handleShareSMS = (o: Order) => {
    let text = `سند توريد: ${o.name}\nالإجمالي المستحق: ${formatNum(o.totalPrice, currency)}\n${appName}`;
    const url = `sms:${o.customerPhone || ''}?body=${encodeURIComponent(text)}`;
    window.location.href = url;
    addLog('مشاركة SMS', `مشاركة عبر SMS لـ: ${o.name}`);
    setShowShareOptions(null);
  };

  const handleShareUniversal = async (o: Order) => {
    const text = `سند توريد: ${o.name}\nالكمية: ${o.quantity}\nالصافي: ${formatNum(o.totalPrice, currency)}\nالحالة: ${o.status}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `سند ${o.name}`, text });
        addLog('مشاركة', `مشاركة نصية لـ: ${o.name}`);
      } catch(e) {}
    } else {
      safeCopyToClipboard(text).then(ok => {
        if (ok) addToast('تم نسخ النص للحافظة');
      });
    }
    setShowShareOptions(null);
  };

  const handleStatusChange = (orderId: number, newStatus: OrderStatus) => {
    const o = orders.find(x => x.id === orderId);
    if (!o) return;
    setStatusConfirm({ order: o, nextStatus: newStatus });
    setTempQty(o.completedQty || 0);
    setTempNote('');
  };

  const confirmStatusChange = async () => {
    if (!statusConfirm) return;
    const { order, nextStatus } = statusConfirm;
    
    if (nextStatus === 'ملغى' && !tempNote.trim()) {
      addToast('يجب كتابة سبب الإلغاء في الملاحظات', 'error');
      return;
    }

    const updates: Partial<Order> = { 
      status: nextStatus,
      completedQty: tempQty,
      notes: tempNote.trim() ? (order.notes ? `${order.notes} | ${tempNote}` : tempNote) : order.notes
    };

    try {
      await updateOrder(order.id!, updates);
      setStatusConfirm(null);
    } catch (err) {
      // toast handled in updateOrder
    }
  };

  const updateOrder = async (id: number, updates: Partial<Order>) => {
    try {
      const o = orders.find(x => x.id === id);
      if (!o) return;
      
      const updatedOrder = { ...o, ...updates };
      await api.updateOrder(id, updatedOrder);
      
      setOrders(orders.map(item => item.id === id ? updatedOrder : item));
      
      if (updates.status) {
        const notifType = updates.status === 'تم' ? 'success' : updates.status === 'ملغى' ? 'error' : 'info';
        await api.addNotification({ title: 'تحديث حالة', message: `تم تغيير حالة طلب "${o.name}" إلى ${updates.status}`, type: notifType }).catch(() => {});
        if (updates.status === 'تم') {
          addToast(`تم إتمام الطلب للعميل "${o.name}" بنجاح!`, 'success');
        } else {
          addToast(`إشعار: تم تغيير حالة طلب ${o.name} إلى ${updates.status}`, notifType);
        }
      } else {
        addToast('تم تحديث التوريدة بنجاح');
      }
      
      refreshStats?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل التحديث';
      addToast(`فشل التحديث: ${msg}`, 'error');
    }
  };

  const deleteOrder = async (id: number, reason: string = 'خطأ في إدخال البيانات') => {
    try {
      const o = orders.find(x => x.id === id);
      if (!o) return;

      await api.deleteOrder(id);
      setOrders(orders.filter(x => x.id !== id));
      
      const trashedOrder: Order = {
        ...o,
        deleteReason: reason,
        deletedAt: new Date().toISOString()
      };

      const newTrash = [trashedOrder, ...trash];
      setTrash(newTrash);
      await api.saveConfig('trash', newTrash);
      
      addLog('حذف', `نقل توريدة العميل إلى سلة المهملات: ${o?.name} | السبب: ${reason}`, 'delete');
      addToast('تم نقل التوريدة إلى سلة المهملات');
      setShowDeleteConfirm(null);
      refreshStats?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل الحذف';
      addToast(`فشل الحذف: ${msg}`, 'error');
    }
  };

  const clearAllOrders = async (reason: string = 'تصفير شامل') => {
    try {
      await api.deleteAllOrders();
      setOrders([]);
      addLog('تصفير سجل', `حذف جميع سجلات التوريد من صفحة السجل | السبب: ${reason}`, 'delete');
      addToast('تم حذف كافة السجلات بنجاح');
      setShowClearAllConfirm(false);
      refreshStats?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل الحذف';
      addToast(`فشل الحذف: ${msg}`, 'error');
    }
  };

  const cloneOrder = async (o: Order) => {
    const newOrder: Order = {
      ...o,
      status: 'قيد الانتظار',
      completedQty: 0,
      date: new Date().toISOString().split('T')[0]
    };
    delete newOrder.id; // Let backend handle ID
    try {
      const response = await api.addOrder(newOrder);
      const savedOrder = { ...newOrder, id: response.id };
      setOrders([savedOrder, ...orders]);
      addLog('نسخ', `استنساخ توريدة العميل: ${o.name}`);
      addToast('تم استنساخ التوريدة بنجاح');
      refreshStats?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل الاستنساخ';
      addToast(`فشل الاستنساخ: ${msg}`, 'error');
    }
  };

  const updateQuantity = async (id: number, delta: number) => {
    const o = orders.find(x => x.id === id);
    if (!o) return;

    const newQty = Math.max(0, Math.min(o.quantity, o.completedQty + delta));
    if (newQty !== o.completedQty) {
      const isDone = newQty === o.quantity;
      const updatedOrder = { ...o, completedQty: newQty, status: isDone ? 'تم' as OrderStatus : o.status };
      
      try {
        await api.updateOrder(id, updatedOrder);
        setOrders(orders.map(item => item.id === id ? updatedOrder : item));
        addLog('تحديث كمية', `تعديل الزفات المنجزة للعميل ${o.name} إلى ${newQty}`);
        
        if (isDone && o.status !== 'تم') {
          await api.addNotification({ title: 'اكتمال الطلب', message: `تم إنجاز كافة الزفات للطلب "${o.name}" وتغيرت الحالة إلى 'تم'`, type: 'success' }).catch(() => {});
          addToast(`إشعار: تم اكتمال طلب ${o.name} بنجاح!`, 'success');
        }
        
        refreshStats?.();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'فشل التحديث';
        addToast(`فشل تحديث الكمية: ${msg}`, 'error');
      }
    }
  };

  const quickUpdateStatus = async (id: number, status: OrderStatus) => {
    const o = orders.find(x => x.id === id);
    if (!o) return;
    
    const updatedOrder = { ...o, status };
    try {
      await api.updateOrder(id, updatedOrder);
      setOrders(orders.map(item => item.id === id ? updatedOrder : item));
      addLog('تغيير حالة', `تحديث حالة طلب ${o.name} إلى ${status}`);
      
      const notifType = status === 'تم' ? 'success' : status === 'ملغى' ? 'error' : 'info';
      await api.addNotification({ title: 'تحديث حالة', message: `تم تغيير حالة طلب "${o.name}" إلى ${status}`, type: notifType }).catch(() => {});
      if (status === 'تم') {
        addToast(`تم إتمام الطلب للعميل "${o.name}" بنجاح!`, 'success');
      } else {
        addToast(`إشعار: تم تحديث حالة طلب ${o.name} إلى ${status}`, notifType);
      }
      
      refreshStats?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل التحديث';
      addToast(`فشل تحديث الحالة: ${msg}`, 'error');
    }
  };

  const handlePrint = async (o: Order) => {
    // Increment invoice number
    const newInvoiceNumber = invoiceNumber + 1;
    setInvoiceNumber(newInvoiceNumber);
    await api.saveConfig('invoice_number', newInvoiceNumber);

    const printWindow = window.open('', '_blank');
    if (!printWindow) return addToast('يرجى السماح بالنوافذ المنبثقة للطباعة', 'error');

    const styles = `
      @import url('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;900&display=swap');
      body { 
        font-family: 'Tajawal', sans-serif; 
        padding: 40px; 
        color: #333; 
        line-height: 1.6;
        direction: rtl;
      }
      @page { size: A4; margin: 15mm; }
      .container { max-width: 800px; margin: 0 auto; }
      .header { 
        text-align: center; 
        border-bottom: 5px solid ${primaryColor}; 
        padding-bottom: 25px; 
        margin-bottom: 40px; 
      }
      .logo { 
        max-height: ${1.2 * logoSize}px; 
        max-width: ${2.5 * logoSize}px; 
        margin-top: ${logoTopMargin}px;
        margin-bottom: 20px; 
        object-fit: contain;
      }
      h1 { color: ${primaryColor}; font-weight: 900; margin: 0; font-size: 32px; }
      .app-desc { margin-top: 8px; color: #64748b; font-size: 14px; font-weight: bold; }
      
      .order-info { 
        display: grid; 
        grid-template-columns: 1fr 1fr; 
        gap: 20px; 
        margin-bottom: 40px; 
        padding: 25px;
        background: #f8fafc;
        border-radius: 25px;
        border: 1px solid #e2e8f0;
      }
      .info-item { display: flex; flex-direction: column; }
      .label { font-size: 10px; color: #64748b; font-weight: bold; margin-bottom: 4px; text-transform: uppercase; }
      .value { font-size: 16px; font-weight: 900; color: #1e293b; }
      
      .details-table { width: 100%; border-collapse: collapse; margin-bottom: 50px; }
      .details-table th { 
        padding: 15px; 
        border-bottom: 3px solid ${primaryColor}20; 
        text-align: right; 
        color: ${primaryColor}; 
        font-weight: 900; 
        font-size: 13px;
        background: ${primaryColor}05;
      }
      .details-table td { padding: 15px; border-bottom: 1px solid #f1f5f9; text-align: right; font-size: 14px; }
      
      .total-section { 
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 24px; 
        font-weight: 900; 
        color: ${primaryColor}; 
        border-top: 3px solid #f1f5f9;
        padding-top: 25px;
        margin-top: 30px;
      }
      .footer { 
        margin-top: 60px; 
        text-align: center; 
        font-size: 11px; 
        color: #94a3b8; 
        border-top: 1px solid #f1f5f9; 
        padding-top: 30px; 
      }
      .ribbon {
        background: ${primaryColor};
        color: white;
        padding: 5px 15px;
        border-radius: 10px;
        font-size: 10px;
        font-weight: bold;
        display: inline-block;
        margin-bottom: 10px;
      }
    `;

    const html = `
      <html dir="rtl">
        <head>
          <title>فاتورة - ${o.name}</title>
          <style>${styles}</style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              ${appLogo ? `<img src="${appLogo}" class="logo" crossOrigin="anonymous" />` : ''}
              <h1>${appName}</h1>
              <p class="app-desc">${appDescription}</p>
            </div>
            
            <div style="text-align: center; margin-bottom: 30px;">
              <span class="ribbon">سند توريد وخدمات معتمد</span>
            </div>

            <div class="order-info">
              <div class="info-item">
                <span class="label">اسم العميل</span>
                <span class="value">${o.name}</span>
              </div>
              ${o.customerPhone ? `
              <div class="info-item">
                <span class="label">رقم الجوال</span>
                <span class="value" dir="ltr">${o.customerPhone}</span>
              </div>` : ''}
              ${o.customerLocation ? `
              <div class="info-item">
                <span class="label">الموقع</span>
                <span class="value">${o.customerLocation}</span>
              </div>` : ''}
              <div class="info-item">
                <span class="label">رقم الفاتورة</span>
                <span class="value">#INV-${newInvoiceNumber}</span>
              </div>
              <div class="info-item">
                <span class="label">تاريخ الإصدار</span>
                <span class="value">${o.date}</span>
              </div>
              <div class="info-item">
                <span class="label">القطاع</span>
                <span class="value">${o.sector}</span>
              </div>
            </div>
            
            <table class="details-table">
              <thead>
                <tr>
                  <th>الوصف</th>
                  <th>الفئة</th>
                  <th>الكمية الإجمالية</th>
                  <th>سعر الوحدة</th>
                  <th>الإجمالي</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="font-weight: bold;">خدمات شفط مياه الصرف الصحي وضخ المياه</td>
                  <td>${o.type}</td>
                  <td>${o.quantity}</td>
                  <td>${formatNum(o.totalPrice / o.quantity, currency)}</td>
                  <td style="font-weight: 900; color: ${primaryColor};">${formatNum(o.totalPrice, currency)}</td>
                </tr>
              </tbody>
            </table>

            <div style="background: #f8fafc; padding: 20px; border-radius: 20px; margin-bottom: 30px;">
              <div style="display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 12px;">
                <span style="color: #64748b;">طريقة السداد المعتمدة:</span>
                <span style="font-weight: bold;">${o.paymentMethod || 'نقدي / تحويل'}</span>
              </div>
              <div style="display: flex; justify-content: space-between; font-size: 12px;">
                <span style="color: #64748b;">حالة السداد:</span>
                <span style="font-weight: bold; color: ${o.status === 'تم' ? '#10b981' : '#f59e0b'};">${o.status}</span>
              </div>
            </div>

            <div class="total-section" style="display: block;">
              <div style="display: flex; justify-content: space-between; font-size: 24px; font-weight: 900; color: ${primaryColor};">
                <span style="font-size: 14px; color: #64748b;">الإجمالي المستحق:</span>
                <span>${formatNum(o.totalPrice, currency)}</span>
              </div>
            </div>

            <div class="footer">
              <p>هذا السند تم إنشاؤه إلكترونياً من خلال نظام إدارة الشفط السحابي.</p>
              <p style="font-weight: 900; color: ${primaryColor}; margin: 15px 0;">ثقتكم هي سر نجاحنا</p>
              <div style="display: flex; justify-content: space-between; margin-top: 20px; opacity: 0.6;">
                <span>المعرف الفريد: ${o.id}-${Date.now()}</span>
                <span>توقيت الطباعة: ${new Date().toLocaleString('ar-SA')}</span>
              </div>
            </div>
          </div>
          <script>
            window.onload = () => {
              window.print();
              setTimeout(() => window.close(), 1000);
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
    addLog('طباعة', `طباعة فاتورة العميل: ${o.name} - رقم: ${newInvoiceNumber}`);
  };

  const handleShare = async (o: Order) => {
    let text = `فاتورة توريد:\nالعميل: ${o.name}`;
    if (o.customerPhone) text += `\nالجوال: ${o.customerPhone}`;
    if (o.customerLocation) text += `\nالموقع: ${o.customerLocation}`;
    text += `\nالقطاع: ${o.sector}\nالكمية: ${o.quantity}\nالإجمالي: ${formatNum(o.totalPrice, currency)}\nالحالة: ${o.status}`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: `فاتورة ${o.name}`,
          text: text,
          url: window.location.href
        });
        addLog('مشاركة', `مشاركة تفاصيل طلب العميل: ${o.name}`);
      } catch (err) {
        console.error(err);
      }
    } else {
      safeCopyToClipboard(text).then(ok => {
        if (ok) addToast('تم نسخ تفاصيل الفاتورة للحافظة');
      });
    }
  };

  const handleExportExcel = async () => {
    if (filteredOrders.length === 0) return addToast('لا توجد بيانات لتصديرها', 'error');
    setIsExporting(true);
    try {
      const columns = [
        { header: 'العميل', key: 'name', width: 25 },
        { header: 'رقم الجوال', key: 'customerPhone', width: 15 },
        { header: 'الموقع', key: 'customerLocation', width: 25 },
        { header: 'التاريخ', key: 'date', width: 15 },
        { header: 'القطاع', key: 'sector', width: 15 },
        { header: 'النوع', key: 'type', width: 15 },
        { header: 'الكمية', key: 'quantity', width: 10 },
        { header: 'المنجز', key: 'completedQty', width: 10 },
        { header: 'الإجمالي', key: 'totalPrice', width: 15, type: 'currency' as const },
        { header: 'الصافي', key: 'netPrice', width: 15, type: 'currency' as const },
        { header: 'التوريد', key: 'supplyPrice', width: 15, type: 'currency' as const },
        { header: 'الحالة', key: 'status', width: 15 },
        { header: 'طريقة الدفع', key: 'paymentMethod', width: 15 },
        { header: 'ملاحظات', key: 'notes', width: 30 }
      ];

      await ExportService.exportToExcel(
        filteredOrders,
        columns,
        {
          title: 'سجل التوريدات الشامل',
          filename: `سجل_توريدات_${new Date().toISOString().split('T')[0]}`,
          appName,
          currency
        }
      );

      addLog('تصدير', 'تصدير سجل التوريدات المفلتر إلى ملف Excel احترافي');
      addToast('تمت عملية التصدير بنجاح التنسيق المتقدم');
    } catch (err) {
      addToast('فشل التصدير', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const filteredOrders = useMemo(() => {
    let result = orders;
    
    if (debouncedSearch) {
      const lowerSearch = debouncedSearch.toLowerCase();
      result = result.filter(o => 
        o.name.toLowerCase().includes(lowerSearch) ||
        (o.notes && o.notes.toLowerCase().includes(lowerSearch)) ||
        o.sector.toLowerCase().includes(lowerSearch) ||
        o.id?.toString().includes(lowerSearch) ||
        (o.customerPhone && o.customerPhone.includes(lowerSearch)) ||
        (o.customerLocation && o.customerLocation.toLowerCase().includes(lowerSearch))
      );
    }

    if (filterSector) {
      result = result.filter(o => o.sector === filterSector);
    }

    if (filterStatus) {
      result = result.filter(o => o.status === filterStatus);
    }

    if (filterDateFrom) {
      result = result.filter(o => o.date >= filterDateFrom);
    }

    if (filterDateTo) {
      result = result.filter(o => o.date <= filterDateTo);
    }

    return result;
  }, [orders, debouncedSearch, filterSector, filterStatus, filterDateFrom, filterDateTo]);

  const sortedAndFilteredOrders = useMemo(() => {
    let result = [...filteredOrders];

    switch (sortBy) {
      case 'date-desc':
        result.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.id || 0) - (a.id || 0));
        break;
      case 'date-asc':
        result.sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.id || 0) - (b.id || 0));
        break;
      case 'price-desc':
        result.sort((a, b) => b.totalPrice - a.totalPrice);
        break;
      case 'price-asc':
        result.sort((a, b) => a.totalPrice - b.totalPrice);
        break;
      case 'name-asc':
        result.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
        break;
      case 'progress-desc':
        result.sort((a, b) => {
          const ratioA = a.quantity > 0 ? a.completedQty / a.quantity : 0;
          const ratioB = b.quantity > 0 ? b.completedQty / b.quantity : 0;
          return ratioB - ratioA;
        });
        break;
    }

    return result;
  }, [filteredOrders, sortBy]);

  const handleShareBanks = (mode: 'share' | 'email' = 'share') => {
    if (!showShareBanks) return;
    const selected = bankAccounts.filter(b => selectedShareBanks.includes(b.id));
    if (selected.length === 0) return addToast('يرجى تحديد حساب واحد على الأقل', 'error');

    let text = `*تفاصيل السداد لطلب العميل: ${showShareBanks.name}*\n`;
    text += `*المبلغ المطلوب: ${formatNum(showShareBanks.totalPrice, currency)}*\n\n`;
    text += `*الحسابات البنكية المعتمدة:*\n`;
    
    selected.forEach((b, i) => {
      text += `\n${i + 1}. *بنك ${b.bankName}*\n`;
      text += `الاسم: ${b.accName}\n`;
      text += `الحساب: ${b.accNum}\n`;
      if (b.iban) text += `IBAN: ${b.iban}\n`;
      text += `------------------`;
    });

    if (mode === 'email') {
      const subject = encodeURIComponent(`بيانات السداد - ${showShareBanks.name}`);
      const body = encodeURIComponent(text.replace(/\*/g, '')); // Plain text for email body
      window.location.href = `mailto:?subject=${subject}&body=${body}`;
      addLog('مشاركة', `مشاركة بيانات البنك للعميل ${showShareBanks.name} عبر البريد`);
    } else {
      if (navigator.share) {
        navigator.share({ title: 'بيانات السداد', text }).catch(() => {
          safeCopyToClipboard(text).then(ok => {
            if (ok) addToast('تم نسخ بيانات السداد');
          });
        });
      } else {
        safeCopyToClipboard(text).then(ok => {
          if (ok) addToast('تم نسخ بيانات السداد للحافظة');
        });
      }
    }
    setShowShareBanks(null);
  };

  const toggleShareBank = (id: string) => {
    setSelectedShareBanks(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const onItemsRendered = ({ visibleStopIndex }: any) => {
    if (visibleStopIndex >= orders.length - 5 && hasMore && !isSearching) {
      onLoadMore?.();
    }
  };

  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024);

  React.useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const itemSizeCalculated = useMemo(() => {
    if (windowWidth < 640) return 460;
    if (windowWidth < 768) return 420;
    return 390;
  }, [windowWidth]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
      <AnimatePresence>
        {isExporting && (
          <div className="fixed inset-0 bg-white/60 dark:bg-slate-900/60 z-[200] backdrop-blur-md flex items-center justify-center">
             <div className="bg-white dark:bg-slate-800 p-8 rounded-[3rem] shadow-2xl flex flex-col items-center gap-4 border border-slate-100 dark:border-slate-700">
                <RotateCw className="animate-spin text-primary" size={40} strokeWidth={2.5} />
                <div className="text-center">
                  <h4 className="font-black text-lg">جاري التصدير...</h4>
                  <p className="text-[10px] text-slate-500">من فضلك انتظر حتى يتم إنشاء ملف الإكسيل الاحترافي</p>
                </div>
             </div>
          </div>
        )}
      </AnimatePresence>

      {/* Search & Filters */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-[1.5rem] shadow-sm border border-slate-100 dark:border-slate-800 space-y-3">
        <div className="relative">
          <Search className="absolute right-3 top-3 text-slate-400" size={18} strokeWidth={2.5} />
          <input 
            type="text" 
            placeholder="ابحث باسم العميل..." 
            className="w-full p-3 pr-10 rounded-xl bg-slate-50 dark:bg-slate-800 border-none outline-none focus:ring-2 focus:ring-primary/50 text-sm font-bold placeholder:text-slate-400 dark:placeholder:text-slate-500 text-slate-700 dark:text-slate-200"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
          />
          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute top-full right-0 left-0 bg-white dark:bg-slate-900 shadow-xl rounded-b-xl border border-t-0 border-slate-100 dark:border-slate-800 z-50">
              {suggestions.map((s, i) => (
                <button 
                  key={i}
                  className="w-full text-right p-3 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 transition-colors"
                  onClick={() => { setSearchTerm(s); setShowSuggestions(false); }}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <select 
            className="flex-1 text-xs p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 outline-none border-none font-black min-w-[120px] text-slate-700 dark:text-slate-200"
            value={filterSector}
            onChange={e => setFilterSector(e.target.value as any)}
          >
            <option value="">كل القطاعات</option>
            <option value="المنزلي">المنزلي</option>
            <option value="التجاري">التجاري</option>
            <option value="مؤسسة شركات">مؤسسة شركات</option>
          </select>
          <select 
            className="flex-1 text-xs p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 outline-none border-none font-black min-w-[120px] text-slate-700 dark:text-slate-200"
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value as any)}
          >
            <option value="">كل الحالات</option>
            <option value="قيد الانتظار">قيد الانتظار</option>
            <option value="تم">تم</option>
            <option value="ملغى">ملغى</option>
          </select>
          
          <div className="flex-1 min-w-[140px] flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl overflow-hidden">
            <span className="text-[10px] font-black text-slate-400 px-3 whitespace-nowrap">من</span>
            <input 
              type="date" 
              className="w-full text-xs p-2.5 bg-transparent outline-none border-none font-black text-slate-700 dark:text-slate-200"
              value={filterDateFrom}
              onChange={e => setFilterDateFrom(e.target.value)}
            />
          </div>
          
          <div className="flex-1 min-w-[140px] flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl overflow-hidden">
            <span className="text-[10px] font-black text-slate-400 px-3 whitespace-nowrap">إلى</span>
            <input 
              type="date" 
              className="w-full text-xs p-2.5 bg-transparent outline-none border-none font-black text-slate-700 dark:text-slate-200"
              value={filterDateTo}
              onChange={e => setFilterDateTo(e.target.value)}
            />
          </div>
          
          <button 
            onClick={handleExportExcel}
            className="flex-none text-[10px] font-black bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 border border-emerald-100 dark:border-emerald-900/50"
          >
            <FileSpreadsheet size={14} strokeWidth={2.5} /> EXCEL
          </button>
          
          {currentUser.role !== 'driver' && (
            <button 
              onClick={() => setShowClearAllConfirm(true)}
              className="flex-none text-[10px] font-black bg-red-50 dark:bg-red-950/30 text-red-600 px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 border border-red-100 dark:border-red-900/50"
            >
              <Trash2 size={14} strokeWidth={2.5} /> مسح السجل
            </button>
          )}
        </div>

        {(searchTerm || filterSector || filterStatus || filterDateFrom || filterDateTo) && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-50 dark:border-slate-800/50">
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-tighter ml-1">الفلاتر النشطة:</span>
            
            {searchTerm && (
              <div className="flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded-lg text-[9px] font-black">
                <span>بحث: {searchTerm}</span>
                <button onClick={() => setSearchTerm('')}><X size={10} /></button>
              </div>
            )}
            
            {filterSector && (
              <div className="flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded-lg text-[9px] font-black">
                <span>القطاع: {filterSector}</span>
                <button onClick={() => setFilterSector('')}><X size={10} /></button>
              </div>
            )}
            
            {filterStatus && (
              <div className="flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded-lg text-[9px] font-black">
                <span>الحالة: {filterStatus}</span>
                <button onClick={() => setFilterStatus('')}><X size={10} /></button>
              </div>
            )}
            
            {filterDateFrom && (
              <div className="flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded-lg text-[9px] font-black">
                <span>من: {filterDateFrom}</span>
                <button onClick={() => setFilterDateFrom('')}><X size={10} /></button>
              </div>
            )}
            
            {filterDateTo && (
              <div className="flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded-lg text-[9px] font-black">
                <span>إلى: {filterDateTo}</span>
                <button onClick={() => setFilterDateTo('')}><X size={10} /></button>
              </div>
            )}

            <button 
              onClick={() => {
                setSearchTerm('');
                setFilterSector('');
                setFilterStatus('');
                setFilterDateFrom('');
                setFilterDateTo('');
              }}
              className="text-[9px] font-black text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 px-2 py-1 rounded-lg transition-colors border border-transparent hover:border-rose-100 dark:hover:border-rose-900/50"
            >
              تفريغ الكل
            </button>
          </div>
        )}
      </div>

      {/* Interactive View Mode & Sorting Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-[1.8rem] shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* View Mode Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 custom-scrollbar">
          {[
            { id: 'cards', label: 'بطاقات', icon: LayoutList },
            { id: 'table', label: 'جدول تفصيلي', icon: Table },
            { id: 'grid', label: 'شبكة كروت', icon: LayoutGrid },
            { id: 'compact', label: 'قائمة مدمجة', icon: List },
            { id: 'kanban', label: 'لوحة كانبان', icon: Columns3 },
            { id: 'timeline', label: 'الخط الزمني', icon: Clock },
            { id: 'stats', label: 'عروض إحصائية', icon: BarChart3 },
          ].map((m) => {
            const Icon = m.icon;
            const isActive = viewMode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => handleSetViewMode(m.id as OrdersViewMode)}
                className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-primary text-white shadow-md shadow-primary/20 scale-[1.02]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                }`}
              >
                <Icon size={15} />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Counter & Sorting Selector */}
        <div className="flex items-center justify-between md:justify-end gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800 shrink-0">
          <div className="text-[10px] font-black text-slate-500 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-xl whitespace-nowrap">
            النتائج: <span className="text-primary font-mono font-bold text-xs">{sortedAndFilteredOrders.length}</span> سجل
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 rounded-xl border border-slate-100 dark:border-slate-700">
            <ArrowUpDown size={14} className="text-slate-400 shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as OrdersSortBy)}
              className="bg-transparent text-xs font-black outline-none text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="date-desc">الأحدث أولاً</option>
              <option value="date-asc">الأقدم أولاً</option>
              <option value="price-desc">الأعلى سعراً</option>
              <option value="price-asc">الأقل سعراً</option>
              <option value="name-asc">اسم العميل (أ - ي)</option>
              <option value="progress-desc">الأكثر إنجازاً</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid gap-4 pb-24">
        {sortedAndFilteredOrders.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 p-20 rounded-[2rem] text-center border-2 border-dashed border-slate-100 dark:border-slate-800">
            <div className="bg-slate-50 dark:bg-slate-800 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300 dark:text-slate-600 font-black">
              <Search size={40} />
            </div>
            <p className="text-slate-400 dark:text-slate-500 font-black">لا توجد نتائج مطابقة لبحثك</p>
          </div>
        ) : (
          <div className="relative">
            {isSearching && (
              <div className="absolute inset-0 bg-white/20 dark:bg-slate-900/20 z-10 flex items-center justify-center backdrop-blur-[1px] rounded-[2rem]">
                <div className="bg-white/90 dark:bg-slate-800/90 p-4 rounded-3xl shadow-2xl flex flex-col items-center gap-3 border border-slate-100 dark:border-slate-700">
                  <RefreshCw className="animate-spin text-primary" size={24} />
                  <span className="text-[10px] font-black text-slate-600 dark:text-slate-300">جاري التحديث...</span>
                </div>
              </div>
            )}

            {/* View 1: Cards View (Default Virtualized) */}
            {viewMode === 'cards' && (
              <FixedSizeList
                height={(window?.innerHeight || 800) - 270}
                itemCount={sortedAndFilteredOrders.length}
                itemSize={itemSizeCalculated}
                width="100%"
                className="custom-scrollbar"
                onItemsRendered={onItemsRendered}
              >
                {({ index, style }) => {
                  const o = sortedAndFilteredOrders[index];
                  return (
                    <div style={{ ...style, padding: '8px' }}>
                      <motion.div 
                        layout
                        className={`bg-white dark:bg-slate-900 rounded-[2.5rem] p-4 sm:p-6 shadow-sm border-2 transition-all relative overflow-hidden h-full ${getStatusBorderClass(o.status)} ${o.status === 'تم' ? 'bg-emerald-50/30' : ''}`}
                      >
            {o.status === 'ملغى' && (
              <div className="absolute top-0 right-0 w-full h-full bg-red-500/5 pointer-events-none z-0"></div>
            )}
            <div className="absolute top-0 left-0 w-32 h-32 bg-slate-500/5 rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none"></div>
                        <div className="flex justify-between items-center mb-6 gap-4">
                          <div className="relative z-10 flex-1 min-w-0">
                            <h4 className="font-black text-lg sm:text-xl text-slate-800 dark:text-white leading-tight truncate flex items-center gap-2">
                              {o.name}
                              {o.status === 'تم' && <Check size={16} className="text-emerald-500" />}
                            </h4>
                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              <span className="text-[10px] font-black text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">{o.date}</span>
                              <span className="text-[10px] font-black text-primary bg-primary/5 px-2 py-1 rounded-md uppercase">{o.sector}</span>
                              {o.customerPhone && (
                                <div className="text-[10px] font-black text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 px-2 py-1 rounded-md flex items-center gap-1">
                                  <span dir="ltr">{o.customerPhone}</span>
                                </div>
                              )}
                              {o.customerLocation && (
                                <div className="text-[10px] font-black text-blue-600 bg-blue-50 dark:bg-blue-900/20 px-2 py-1 rounded-md flex items-center gap-1 max-w-[150px] truncate" title={o.customerLocation}>
                                  <span className="truncate">{o.customerLocation}</span>
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex-none flex flex-col items-end gap-2 relative z-10">
                            <div className={`text-[9px] sm:text-[10px] font-black px-3 py-1 rounded-full whitespace-nowrap ${
                              o.status === 'تم' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' :
                              o.status === 'قيد الانتظار' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                              o.status === 'ملغى' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' :
                              'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400'
                            }`}>
                              {o.status}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-6">
                          <div className="md:col-span-7 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-3xl flex items-center justify-between border border-slate-100 dark:border-slate-800">
                            <div>
                              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">الزفات المنجزة</div>
                              <div className="text-2xl font-black font-mono text-slate-800 dark:text-white">
                                {o.completedQty} <span className="text-sm text-slate-400 opacity-40">/ {o.quantity}</span>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <button 
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  if (o.completedQty > 0) {
                                    setQuantityConfirm({ order: o, delta: -1 });
                                  }
                                }}
                                className="w-12 h-12 flex items-center justify-center bg-white dark:bg-slate-700 rounded-2xl shadow-sm text-red-500 hover:bg-red-50 active:scale-90 transition-all font-black text-2xl border border-slate-100 dark:border-slate-600"
                              >
                                -
                              </button>
                              <button 
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  if (o.completedQty < o.quantity) {
                                    setQuantityConfirm({ order: o, delta: 1 });
                                  }
                                }}
                                className="w-12 h-12 flex items-center justify-center bg-white dark:bg-slate-700 rounded-2xl shadow-sm text-emerald-500 hover:bg-emerald-50 active:scale-95 transition-all font-black text-2xl border border-slate-100 dark:border-slate-600"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="md:col-span-5 flex items-center justify-center bg-slate-50 dark:bg-slate-800/40 p-3 rounded-3xl gap-2 border border-slate-100 dark:border-slate-800">
                            {(['قيد الانتظار', 'تم', 'ملغى'] as OrderStatus[]).map((s) => (
                                <button
                                    key={s}
                                    onClick={(e) => { e.stopPropagation(); handleStatusChange(o.id, s); }}
                                    className={`flex-1 py-3 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all ${
                                      o.status === s 
                                      ? 'bg-primary text-white shadow-lg scale-105' 
                                      : 'bg-white dark:bg-slate-700 text-slate-400 hover:text-slate-600 border border-slate-100 dark:border-slate-800'
                                    }`}
                                  >
                                    {s === 'قيد الانتظار' ? <RotateCw size={14} strokeWidth={2.5} /> : s === 'تم' ? <CircleCheck size={14} strokeWidth={2.5} /> : <CircleX size={14} strokeWidth={2.5} />}
                                    <span className="text-[8px] font-black">{s}</span>
                                  </button>
                            ))}
                          </div>
                        </div>

                        <div className="pt-4 border-t dark:border-slate-800 space-y-3">
                          {/* Modern Total Price Banner - Full Width Box */}
                          <div className="bg-slate-50/80 dark:bg-slate-800/60 p-3 sm:p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 min-w-0">
                            <div className="min-w-0 flex-1">
                              <div className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-0.5">القيمة الإجمالية</div>
                              <div className="flex items-baseline gap-2 flex-wrap">
                                <span className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white font-mono tracking-tight break-all">
                                  {formatNum(o.totalPrice)}
                                </span>
                                <span className="text-[10px] sm:text-[11px] font-extrabold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-700 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-600 shadow-2xs whitespace-nowrap">
                                  {CURRENCIES.find(c => c.code === currency)?.symbol || currency}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Action Buttons Toolbar - Dedicated Responsive Row */}
                          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                            <button 
                              onClick={() => { 
                                const text = `العميل: ${o.name}\nالجوال: ${o.customerPhone || 'غير متوفر'}\nالموقع: ${o.customerLocation || 'غير متوفر'}`;
                                safeCopyToClipboard(text).then(ok => {
                                  if (ok) addToast('تم نسخ تفاصيل العميل');
                                });
                              }} 
                              className="flex-1 py-2 sm:p-2 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors border border-slate-100 dark:border-slate-700 flex items-center justify-center gap-1" 
                              title="نسخ تفاصيل العميل"
                            >
                              <Copy size={16} />
                            </button>
                            <button 
                              onClick={() => { setEditId(o.id); setActivePage('addOrder'); }} 
                              className="flex-1 py-2 sm:p-2 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 rounded-xl hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors border border-indigo-100 dark:border-indigo-900/40 flex items-center justify-center gap-1" 
                              title="تعديل"
                            >
                              <FileEdit size={16} />
                            </button>
                            <button 
                              onClick={() => setCloneConfirm(o)} 
                              className="flex-1 py-2 sm:p-2 bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 rounded-xl hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors border border-amber-100 dark:border-amber-900/40 flex items-center justify-center gap-1" 
                              title="تكرار"
                            >
                              <Copy size={16} />
                            </button>
                            <button 
                              onClick={() => setShowShareOptions(o)} 
                              className="flex-1 py-2 sm:p-2 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors border border-emerald-100 dark:border-emerald-900/40 flex items-center justify-center gap-1" 
                              title="مشاركة السند"
                            >
                              <Share2 size={16} />
                            </button>
                            <button 
                              onClick={() => handlePrint(o)} 
                              className="flex-1 py-2 sm:p-2 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors border border-slate-100 dark:border-slate-700 flex items-center justify-center gap-1" 
                              title="طباعة"
                            >
                              <Printer size={16} />
                            </button>
                            <button 
                              onClick={() => setShowDeleteConfirm(o.id)} 
                              className="flex-1 py-2 sm:p-2 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 rounded-xl hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors border border-red-100 dark:border-red-900/40 flex items-center justify-center gap-1" 
                              title="حذف"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    </div>
                  );
                }}
              </FixedSizeList>
            )}

            {/* View 2: Table View */}
            {viewMode === 'table' && (
              <div className="bg-white dark:bg-slate-900 rounded-[2rem] shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs min-w-[800px]">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-100 dark:border-slate-800">
                      <tr>
                        <th className="p-4 text-center">#</th>
                        <th className="p-4">العميل والقطاع</th>
                        <th className="p-4">التاريخ</th>
                        <th className="p-4 text-center">التوريد والإنجاز</th>
                        <th className="p-4">المبلغ الإجمالي</th>
                        <th className="p-4 text-center">الحالة</th>
                        <th className="p-4 text-left">العمليات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {sortedAndFilteredOrders.map((o) => {
                        const pct = o.quantity > 0 ? Math.round((o.completedQty / o.quantity) * 100) : 0;
                        return (
                          <tr key={o.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="p-4 text-center font-mono font-bold text-slate-400">#{o.id}</td>
                            <td className="p-4">
                              <div className="font-black text-sm text-slate-800 dark:text-white">{o.name}</div>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-[10px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded">{o.sector}</span>
                                {o.customerPhone && <span className="text-[10px] font-mono text-slate-500" dir="ltr">{o.customerPhone}</span>}
                              </div>
                            </td>
                            <td className="p-4 font-mono font-bold text-slate-600 dark:text-slate-300">{o.date}</td>
                            <td className="p-4">
                              <div className="flex flex-col items-center gap-1">
                                <div className="flex items-center justify-between w-full max-w-[140px] text-[10px] font-black text-slate-600 dark:text-slate-300">
                                  <span>{o.completedQty} / {o.quantity}</span>
                                  <span className="text-primary">{pct}%</span>
                                </div>
                                <div className="w-full max-w-[140px] h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                  <div className="h-full bg-primary transition-all rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            </td>
                            <td className="p-4">
                              <span className="font-mono font-black text-sm text-slate-800 dark:text-white">
                                {formatNum(o.totalPrice, currency)}
                              </span>
                            </td>
                            <td className="p-4 text-center">
                              <span className={`inline-block text-[10px] font-black px-3 py-1 rounded-full ${getStatusBadgeClass(o.status)}`}>
                                {o.status}
                              </span>
                            </td>
                            <td className="p-4">
                              <div className="flex items-center justify-end gap-1.5">
                                <button onClick={() => { setEditId(o.id); setActivePage('addOrder'); }} className="p-2 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 rounded-xl hover:bg-indigo-100" title="تعديل"><FileEdit size={14} /></button>
                                <button onClick={() => setShowShareOptions(o)} className="p-2 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 rounded-xl hover:bg-emerald-100" title="مشاركة"><Share2 size={14} /></button>
                                <button onClick={() => handlePrint(o)} className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200" title="طباعة"><Printer size={14} /></button>
                                <button onClick={() => setShowDeleteConfirm(o.id)} className="p-2 bg-red-50 dark:bg-red-950/30 text-red-600 rounded-xl hover:bg-red-100" title="حذف"><Trash2 size={14} /></button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* View 3: Grid View (Bento Grid) */}
            {viewMode === 'grid' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sortedAndFilteredOrders.map((o) => {
                  const pct = o.quantity > 0 ? Math.round((o.completedQty / o.quantity) * 100) : 0;
                  return (
                    <motion.div
                      key={o.id}
                      layout
                      className={`bg-white dark:bg-slate-900 rounded-[2rem] p-5 shadow-sm border-2 flex flex-col justify-between transition-all ${getStatusBorderClass(o.status)}`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div>
                            <span className="text-[10px] font-mono text-slate-400 font-bold">#{o.id}</span>
                            <h4 className="font-black text-base text-slate-800 dark:text-white leading-tight mt-0.5">{o.name}</h4>
                          </div>
                          <span className={`text-[9px] font-black px-2.5 py-1 rounded-full shrink-0 ${getStatusBadgeClass(o.status)}`}>
                            {o.status}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 mb-4">
                          <span className="text-[10px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded">{o.sector}</span>
                          <span className="text-[10px] font-mono text-slate-400">{o.date}</span>
                        </div>

                        <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-2xl mb-4 border border-slate-100 dark:border-slate-800 space-y-2">
                          <div className="flex justify-between items-center text-xs font-black text-slate-600 dark:text-slate-300">
                            <span>التوريد: {o.completedQty} / {o.quantity}</span>
                            <span className="text-primary font-mono">{pct}%</span>
                          </div>
                          <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div className="h-full bg-primary transition-all rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>

                        <div className="flex items-center justify-between mb-4">
                          <span className="text-[10px] font-black text-slate-400">الإجمالي</span>
                          <span className="text-lg font-black font-mono text-slate-800 dark:text-white">
                            {formatNum(o.totalPrice, currency)}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                        <button onClick={() => { setEditId(o.id); setActivePage('addOrder'); }} className="p-2 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 rounded-xl hover:bg-indigo-100" title="تعديل"><FileEdit size={15} /></button>
                        <button onClick={() => setCloneConfirm(o)} className="p-2 bg-amber-50 dark:bg-amber-950/30 text-amber-600 rounded-xl hover:bg-amber-100" title="تكرار"><Copy size={15} /></button>
                        <button onClick={() => setShowShareOptions(o)} className="p-2 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 rounded-xl hover:bg-emerald-100" title="مشاركة"><Share2 size={15} /></button>
                        <button onClick={() => handlePrint(o)} className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200" title="طباعة"><Printer size={15} /></button>
                        <button onClick={() => setShowDeleteConfirm(o.id)} className="p-2 bg-red-50 dark:bg-red-950/30 text-red-600 rounded-xl hover:bg-red-100" title="حذف"><Trash2 size={15} /></button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {/* View 4: Compact Rows View */}
            {viewMode === 'compact' && (
              <div className="space-y-2">
                {sortedAndFilteredOrders.map((o) => {
                  const pct = o.quantity > 0 ? Math.round((o.completedQty / o.quantity) * 100) : 0;
                  return (
                    <div
                      key={o.id}
                      className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 hover:border-primary/40 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-[200px] flex-1">
                        <span className="font-mono text-xs font-black text-slate-400">#{o.id}</span>
                        <div>
                          <h5 className="font-black text-sm text-slate-800 dark:text-white leading-tight">{o.name}</h5>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[9px] font-black text-primary bg-primary/10 px-1.5 py-0.5 rounded">{o.sector}</span>
                            <span className="text-[10px] font-mono text-slate-400">{o.date}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="hidden sm:flex flex-col items-end">
                          <span className="text-[10px] font-black text-slate-400">التوريد</span>
                          <span className="text-xs font-black font-mono">{o.completedQty} / {o.quantity} ({pct}%)</span>
                        </div>

                        <div className="text-left">
                          <div className="font-black font-mono text-sm text-slate-800 dark:text-white">
                            {formatNum(o.totalPrice, currency)}
                          </div>
                          <span className={`inline-block text-[9px] font-black px-2 py-0.5 rounded-full mt-0.5 ${getStatusBadgeClass(o.status)}`}>
                            {o.status}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 border-r pr-2 border-slate-100 dark:border-slate-800">
                          <button onClick={() => { setEditId(o.id); setActivePage('addOrder'); }} className="p-1.5 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 rounded-lg" title="تعديل"><FileEdit size={14} /></button>
                          <button onClick={() => setShowShareOptions(o)} className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-lg" title="مشاركة"><Share2 size={14} /></button>
                          <button onClick={() => handlePrint(o)} className="p-1.5 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg" title="طباعة"><Printer size={14} /></button>
                          <button onClick={() => setShowDeleteConfirm(o.id)} className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg" title="حذف"><Trash2 size={14} /></button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* View 5: Kanban Board View */}
            {viewMode === 'kanban' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                {(['قيد الانتظار', 'تم', 'ملغى'] as OrderStatus[]).map((status) => {
                  const colOrders = sortedAndFilteredOrders.filter((o) => o.status === status);
                  const colTotal = colOrders.reduce((acc, curr) => acc + curr.totalPrice, 0);

                  const headerColor =
                    status === 'تم'
                      ? 'bg-emerald-500 text-white'
                      : status === 'قيد الانتظار'
                      ? 'bg-amber-500 text-white'
                      : 'bg-red-500 text-white';

                  return (
                    <div key={status} className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-[2rem] border border-slate-100 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          <span className={`px-3 py-1 rounded-full text-xs font-black ${headerColor}`}>
                            {status}
                          </span>
                          <span className="text-xs font-black text-slate-500 font-mono">({colOrders.length})</span>
                        </div>
                        <span className="text-xs font-black font-mono text-slate-700 dark:text-slate-300">
                          {formatNum(colTotal, currency)}
                        </span>
                      </div>

                      <div className="space-y-3 min-h-[200px]">
                        {colOrders.length === 0 ? (
                          <div className="text-center py-12 text-slate-400 text-xs font-bold border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                            لا توجد طلبات {status}
                          </div>
                        ) : (
                          colOrders.map((o) => (
                            <div key={o.id} className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 space-y-3">
                              <div className="flex justify-between items-start gap-2">
                                <h5 className="font-black text-sm text-slate-800 dark:text-white leading-snug">{o.name}</h5>
                                <span className="text-[10px] font-mono text-slate-400">#{o.id}</span>
                              </div>
                              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                                <span>{o.sector}</span>
                                <span className="font-mono text-slate-800 dark:text-white font-black">{formatNum(o.totalPrice, currency)}</span>
                              </div>
                              <div className="pt-2 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between">
                                <span className="text-[10px] font-mono text-slate-400">{o.date}</span>
                                <div className="flex items-center gap-1">
                                  {status !== 'تم' && (
                                    <button onClick={() => handleStatusChange(o.id, 'تم')} className="px-2 py-1 bg-emerald-50 text-emerald-600 rounded-lg text-[9px] font-black hover:bg-emerald-100">تحويل لتم</button>
                                  )}
                                  {status !== 'قيد الانتظار' && (
                                    <button onClick={() => handleStatusChange(o.id, 'قيد الانتظار')} className="px-2 py-1 bg-amber-50 text-amber-600 rounded-lg text-[9px] font-black hover:bg-amber-100">إرجاع لانتظار</button>
                                  )}
                                  <button onClick={() => setShowShareOptions(o)} className="p-1 text-slate-500 hover:text-primary"><Share2 size={14} /></button>
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* View 6: Timeline Feed View */}
            {viewMode === 'timeline' && (
              <div className="space-y-6">
                {Object.entries(
                  sortedAndFilteredOrders.reduce((acc, order) => {
                    const d = order.date || 'بدون تاريخ';
                    if (!acc[d]) acc[d] = [];
                    acc[d].push(order);
                    return acc;
                  }, {} as Record<string, Order[]>)
                ).map(([dateStr, items]) => {
                  const dayTotal = items.reduce((sum, item) => sum + item.totalPrice, 0);
                  return (
                    <div key={dateStr} className="relative pl-4 border-r-2 border-primary/20 space-y-3 mr-2 pr-4">
                      <div className="sticky top-0 z-10 flex items-center justify-between bg-slate-100 dark:bg-slate-800/90 backdrop-blur-md px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700">
                        <div className="flex items-center gap-2">
                          <CalendarDays size={16} className="text-primary" />
                          <span className="font-black font-mono text-xs text-slate-800 dark:text-white">{dateStr}</span>
                          <span className="bg-primary/10 text-primary text-[10px] font-black px-2 py-0.5 rounded-full">
                            {items.length} توريدة
                          </span>
                        </div>
                        <span className="font-mono font-black text-xs text-slate-700 dark:text-slate-300">
                          إجمالي اليوم: {formatNum(dayTotal, currency)}
                        </span>
                      </div>

                      <div className="grid gap-3 pt-1">
                        {items.map((o) => (
                          <div key={o.id} className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-3 h-3 rounded-full bg-primary shrink-0 -mr-6 border-2 border-white dark:border-slate-900" />
                              <div>
                                <h5 className="font-black text-sm text-slate-800 dark:text-white">{o.name}</h5>
                                <div className="flex items-center gap-2 mt-1">
                                  <span className="text-[9px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded">{o.sector}</span>
                                  <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${getStatusBadgeClass(o.status)}`}>{o.status}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-4">
                              <div className="text-left">
                                <div className="font-mono font-black text-sm">{formatNum(o.totalPrice, currency)}</div>
                                <div className="text-[10px] text-slate-400 font-black">إنجاز: {o.completedQty}/{o.quantity}</div>
                              </div>
                              <div className="flex items-center gap-1">
                                <button onClick={() => { setEditId(o.id); setActivePage('addOrder'); }} className="p-2 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 rounded-xl"><FileEdit size={15} /></button>
                                <button onClick={() => setShowShareOptions(o)} className="p-2 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-xl"><Share2 size={15} /></button>
                                <button onClick={() => handlePrint(o)} className="p-2 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"><Printer size={15} /></button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* View 7: Stats View */}
            {viewMode === 'stats' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {sortedAndFilteredOrders.map((o) => {
                  const pct = o.quantity > 0 ? Math.round((o.completedQty / o.quantity) * 100) : 0;
                  const unitPrice = o.quantity > 0 ? o.totalPrice / o.quantity : 0;
                  return (
                    <div key={o.id} className="bg-white dark:bg-slate-900 p-5 rounded-[2rem] shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono text-slate-400 font-black">#{o.id}</span>
                            <span className="text-[10px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded">{o.sector}</span>
                          </div>
                          <h4 className="font-black text-base text-slate-800 dark:text-white mt-1">{o.name}</h4>
                        </div>
                        <span className={`text-[10px] font-black px-3 py-1 rounded-full ${getStatusBadgeClass(o.status)}`}>
                          {o.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-2xl text-center border border-slate-100 dark:border-slate-800">
                        <div>
                          <div className="text-[9px] font-black text-slate-400">سعر الوحدة</div>
                          <div className="text-xs font-black font-mono text-slate-700 dark:text-slate-300">{formatNum(unitPrice)}</div>
                        </div>
                        <div>
                          <div className="text-[9px] font-black text-slate-400">نسبة الإنجاز</div>
                          <div className="text-xs font-black font-mono text-primary">{pct}%</div>
                        </div>
                        <div>
                          <div className="text-[9px] font-black text-slate-400">الإجمالي النهائي</div>
                          <div className="text-xs font-black font-mono text-emerald-600 dark:text-emerald-400">{formatNum(o.totalPrice, currency)}</div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between items-center text-xs font-black">
                          <span className="text-slate-500">مستوى إتمام التوريد ({o.completedQty} من أصل {o.quantity})</span>
                          <span className="text-primary font-mono">{pct}%</span>
                        </div>
                        <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-200 dark:border-slate-700">
                          <div className="h-full bg-gradient-to-r from-primary to-emerald-500 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              if (o.completedQty > 0) setQuantityConfirm({ order: o, delta: -1 });
                            }}
                            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-red-500 font-black text-lg flex items-center justify-center hover:bg-red-50"
                          >
                            -
                          </button>
                          <button
                            onClick={() => {
                              if (o.completedQty < o.quantity) setQuantityConfirm({ order: o, delta: 1 });
                            }}
                            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-emerald-500 font-black text-lg flex items-center justify-center hover:bg-emerald-50"
                          >
                            +
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button onClick={() => { setEditId(o.id); setActivePage('addOrder'); }} className="p-2 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 rounded-xl" title="تعديل"><FileEdit size={15} /></button>
                          <button onClick={() => setShowShareOptions(o)} className="p-2 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-xl" title="مشاركة"><Share2 size={15} /></button>
                          <button onClick={() => handlePrint(o)} className="p-2 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl" title="طباعة"><Printer size={15} /></button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Share Bank Selection Modal */}
      <AnimatePresence>
        {showShareBanks && (
          <div className="fixed inset-0 bg-black/60 z-[105] backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6" dir="rtl">
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="bg-white dark:bg-slate-900 w-full max-w-md rounded-t-[2.5rem] md:rounded-[2.5rem] p-8 shadow-2xl space-y-6"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black flex items-center gap-2">
                  <University size={24} className="text-emerald-500" /> اختار حسابات السداد
                </h3>
                <button onClick={() => setShowShareBanks(null)} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-full text-slate-400">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-3 max-h-60 overflow-y-auto no-scrollbar">
                {bankAccounts.length === 0 ? (
                  <div className="text-center py-10 text-slate-400 text-xs italic">
                    لا يوجد حسابات بنكية مضافة. اذهب للإعدادات لإضافتها أولاً.
                  </div>
                ) : (
                  bankAccounts.map(b => (
                    <button 
                      key={b.id}
                      onClick={() => toggleShareBank(b.id)}
                      className={`w-full p-4 rounded-2xl border-2 flex items-center gap-4 transition-all ${selectedShareBanks.includes(b.id) ? 'border-primary bg-primary/5' : 'border-slate-100 dark:border-slate-800'}`}
                    >
                      <div className={`w-5 h-5 rounded-md border flex items-center justify-center ${selectedShareBanks.includes(b.id) ? 'bg-primary border-primary text-white' : 'border-slate-300'}`}>
                        {selectedShareBanks.includes(b.id) && <Check size={12} />}
                      </div>
                      <div className="text-right flex-1">
                        <div className="text-xs font-black">{b.bankName}</div>
                        <div className="text-[10px] opacity-60 font-mono">{b.accNum}</div>
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="bg-emerald-50 dark:bg-emerald-950/20 p-4 rounded-2xl border border-emerald-100 dark:border-emerald-900/40">
                <div className="text-[10px] font-bold text-emerald-600 mb-1">المبلغ المطلوب من العميل:</div>
                <div className="flex items-baseline gap-1.5 whitespace-nowrap overflow-hidden">
                  <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono tracking-wider shrink-0">
                    {formatNum(showShareBanks.totalPrice)}
                  </span>
                  <span className="text-[10px] sm:text-xs font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/50 px-1.5 py-0.5 rounded-md border border-emerald-200/50 dark:border-emerald-800/50 whitespace-nowrap shrink-0">
                    {CURRENCIES.find(c => c.code === currency)?.symbol || currency}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button 
                  onClick={() => handleShareBanks('share')}
                  disabled={bankAccounts.length === 0 || selectedShareBanks.length === 0}
                  className="bg-primary text-white p-4 rounded-2xl font-black shadow-xl shadow-primary/20 flex flex-col items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Share2 size={20} /> 
                  <span className="text-[10px]">مشاركة عامة</span>
                </button>
                <button 
                  onClick={() => handleShareBanks('email')}
                  disabled={bankAccounts.length === 0 || selectedShareBanks.length === 0}
                  className="bg-blue-600 text-white p-4 rounded-2xl font-black shadow-xl shadow-blue-600/20 flex flex-col items-center justify-center gap-2 disabled:opacity-50 hover:bg-blue-700 transition-all"
                >
                  <Mail size={20} /> 
                  <span className="text-[10px]">إرسال بريد</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Share Options Modal */}
      <AnimatePresence>
        {showShareOptions && (
          <div className="fixed inset-0 bg-black/60 z-[200] backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6" dir="rtl">
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="bg-white dark:bg-slate-900 w-full max-w-md rounded-t-[2.5rem] md:rounded-[2.5rem] p-8 shadow-2xl space-y-6"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black flex items-center gap-2 text-slate-800 dark:text-white">
                  <Share2 size={24} className="text-primary" /> خيارات مشاركة السند
                </h3>
                <button onClick={() => setShowShareOptions(null)} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-full text-slate-400">
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <button 
                  onClick={() => handleSharePDF(showShareOptions)}
                  disabled={isGeneratingPDF}
                  className="flex items-center gap-4 p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 font-bold border border-indigo-100 dark:border-indigo-900/50 hover:bg-indigo-100 transition-all disabled:opacity-50"
                >
                  <div className="bg-white dark:bg-indigo-900/50 p-2 rounded-xl shadow-sm">
                    {isGeneratingPDF ? <RotateCw size={20} className="animate-spin" /> : <FileText size={20} />}
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-black">مشاركة كملف PDF</div>
                    <div className="text-[10px] opacity-70">إرسال سند رسمي بصيغة PDF</div>
                  </div>
                </button>

                <button 
                  onClick={() => handleShareWhatsApp(showShareOptions)}
                  className="flex items-center gap-4 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-100 dark:border-emerald-900/50 hover:bg-emerald-100 transition-all"
                >
                  <div className="bg-white dark:bg-emerald-900/50 p-2 rounded-xl shadow-sm">
                    <MessageSquare size={20} />
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-black">مشاركة عبر واتساب</div>
                    <div className="text-[10px] opacity-70">إرسال تفاصيل السند كرسالة واتساب</div>
                  </div>
                </button>

                <button 
                  onClick={() => handleShareSMS(showShareOptions)}
                  className="flex items-center gap-4 p-4 rounded-2xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-bold border border-blue-100 dark:border-blue-900/50 hover:bg-blue-100 transition-all"
                >
                  <div className="bg-white dark:bg-blue-900/50 p-2 rounded-xl shadow-sm">
                    <Mail size={20} />
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-black">إرسال رسالة نصية SMS</div>
                    <div className="text-[10px] opacity-70">إرسال السند عبر رسائل الجوال النصية</div>
                  </div>
                </button>

                <button 
                  onClick={() => handleShareUniversal(showShareOptions)}
                  className="flex items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold border border-slate-100 dark:border-slate-700 hover:bg-slate-100 transition-all"
                >
                  <div className="bg-white dark:bg-slate-700 p-2 rounded-xl shadow-sm">
                    <Share2 size={20} />
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-black">مشاركة عامة</div>
                    <div className="text-[10px] opacity-70">خيارات المشاركة المتوفرة في الجهاز</div>
                  </div>
                </button>
              </div>

              <div className="bg-primary/5 p-4 rounded-2xl border border-primary/10">
                <p className="text-[10px] text-primary font-bold text-center">سيتم استخدام بيانات العميل (الاسم، الجوال، التواريخ) بشكل آلي في السند</p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Deletion Confirmation Modals */}
      <DeleteReasonModal
        isOpen={!!showDeleteConfirm}
        title="تأكيد حذف التوريدة"
        itemName={orders.find(o => o.id === showDeleteConfirm)?.name}
        warningText="سيتم نقل هذه التوريدة إلى سلة المهملات. يرجى اختيار أو كتابة سبب الحذف لتوثيق العملية:"
        confirmButtonText="تأكيد النقل للسلة"
        onConfirm={(reason) => showDeleteConfirm && deleteOrder(showDeleteConfirm, reason)}
        onClose={() => setShowDeleteConfirm(null)}
      />

      <DeleteReasonModal
        isOpen={showClearAllConfirm}
        title="تصفير ومسح السجل كاملاً"
        warningText="هل أنت متأكد من مسح كافة سجلات التوريد؟ يرجى تحديد سبب التصفير والشطب لتوثيق العملية في السجل:"
        confirmButtonText="تأكيد مسح كافة السجلات"
        onConfirm={(reason) => clearAllOrders(reason)}
        onClose={() => setShowClearAllConfirm(false)}
      />

      {/* Status Change Confirmation Modal */}
      <AnimatePresence>
        {statusConfirm && (
          <div className="fixed inset-0 bg-black/60 z-[200] backdrop-blur-sm flex items-center justify-center p-6" dir="rtl">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl space-y-6"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black flex items-center gap-2">
                  {statusConfirm.nextStatus === 'تم' ? <CircleCheck size={24} className="text-emerald-500" /> : <OctagonAlert size={24} className="text-red-500" />}
                  تأكيد تغيير الحالة
                </h3>
                <button onClick={() => setStatusConfirm(null)} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-full text-slate-400">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4">
                <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-3xl border border-slate-100 dark:border-slate-800">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">الزفات المنجزة</div>
                  <div className="flex items-center justify-between">
                    <div className="text-3xl font-black font-mono text-slate-800 dark:text-white">
                      {tempQty} <span className="text-sm text-slate-400 opacity-40">/ {statusConfirm.order.quantity}</span>
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => setTempQty(prev => Math.max(0, prev - 1))}
                        className="w-12 h-12 flex items-center justify-center bg-white dark:bg-slate-700 rounded-2xl shadow-sm text-red-500 hover:bg-red-50 active:scale-90 transition-all font-black text-2xl border border-slate-100 dark:border-slate-600"
                      >
                        -
                      </button>
                      <button 
                        onClick={() => setTempQty(prev => Math.min(statusConfirm.order.quantity, prev + 1))}
                        className="w-12 h-12 flex items-center justify-center bg-white dark:bg-slate-700 rounded-2xl shadow-sm text-emerald-500 hover:bg-emerald-50 active:scale-95 transition-all font-black text-2xl border border-slate-100 dark:border-slate-600"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-2">
                    {statusConfirm.nextStatus === 'ملغى' ? 'ملاحظة الإلغاء (إجباري)' : 'ملاحظات إضافية'}
                  </label>
                  <textarea 
                    className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border-none outline-none focus:ring-2 focus:ring-primary/50 text-sm min-h-[100px] resize-none"
                    placeholder="اكتب ملاحظاتك هنا..."
                    value={tempNote}
                    onChange={(e) => setTempNote(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-3 pt-4">
                <button 
                  onClick={confirmStatusChange}
                  disabled={statusConfirm.nextStatus === 'ملغى' && !tempNote.trim()}
                  className={`w-full py-4 rounded-2xl font-black shadow-lg transition-all ${
                    statusConfirm.nextStatus === 'تم' 
                    ? 'bg-emerald-500 text-white shadow-emerald-500/20' 
                    : 'bg-red-500 text-white shadow-red-500/20 disabled:opacity-50'
                  }`}
                >
                  تأكيد واستمرار
                </button>
                <button 
                  onClick={() => setStatusConfirm(null)}
                  className="w-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 py-4 rounded-2xl font-black"
                >
                  تراجع
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {cloneConfirm && (
          <div className="fixed inset-0 bg-black/60 z-[101] backdrop-blur-sm flex items-center justify-center p-6" dir="rtl">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl text-center"
            >
              <div className="bg-amber-100 dark:bg-amber-950 p-5 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-6 text-amber-500">
                <Copy size={40} />
              </div>
              <h3 className="text-xl font-black mb-3 text-slate-800 dark:text-white">تأكيد الاستنساخ</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-8 leading-relaxed font-bold">
                هل أنت متأكد من استنساخ وتكرار توريدة العميل <span className="text-amber-500 font-bold">"{cloneConfirm.name}"</span>؟ سيتم إنشاء سجل جديد متطابق بحالة "قيد الانتظار".
              </p>
              <div className="grid gap-3">
                <button 
                  onClick={() => {
                    const toClone = cloneConfirm;
                    setCloneConfirm(null);
                    cloneOrder(toClone);
                  }}
                  className="w-full bg-amber-500 hover:bg-amber-600 text-white p-4 rounded-2xl font-black shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
                >
                  نعم، استنسخ التوريدة
                </button>
                <button 
                  onClick={() => setCloneConfirm(null)}
                  className="w-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 p-4 rounded-2xl font-black hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer"
                >
                  تراجع وإلغاء
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {quantityConfirm && (
          <div className="fixed inset-0 bg-black/60 z-[101] backdrop-blur-sm flex items-center justify-center p-6" dir="rtl">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl text-center"
            >
              <div className={`p-5 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-6 ${
                quantityConfirm.delta > 0 
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400' 
                  : 'bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400'
              }`}>
                {quantityConfirm.delta > 0 ? <Plus size={40} /> : <X size={40} />}
              </div>
              <h3 className="text-xl font-black mb-3 text-slate-800 dark:text-white">
                تأكيد تعديل عدد الزفات
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-8 leading-relaxed font-bold">
                هل أنت متأكد من {quantityConfirm.delta > 0 ? 'زيادة' : 'تقليل'} عدد الزفات المنجزة لطلب العميل <span className="text-primary font-bold">"{quantityConfirm.order.name}"</span> بمقدار زفة واحدة؟
              </p>
              <div className="grid gap-3">
                <button 
                  onClick={() => {
                    const { order, delta } = quantityConfirm;
                    setQuantityConfirm(null);
                    updateQuantity(order.id!, delta);
                  }}
                  className={`w-full text-white p-4 rounded-2xl font-black shadow-lg transition-all cursor-pointer ${
                    quantityConfirm.delta > 0 
                      ? 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20' 
                      : 'bg-red-500 hover:bg-red-600 shadow-red-500/20'
                  }`}
                >
                  نعم، قم بالتعديل والضبط
                </button>
                <button 
                  onClick={() => setQuantityConfirm(null)}
                  className="w-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 p-4 rounded-2xl font-black hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer"
                >
                  تراجع وإلغاء
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
