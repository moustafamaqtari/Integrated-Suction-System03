import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  CloudUpload, X, Check, AlertCircle, FileSpreadsheet, Loader2, Info, 
  ChevronRight, BarChart3, Users, ClipboardList, Search, Eye, Filter, RefreshCw, Layers
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Order, OrderStatus, Sector, WhiteType, PricingMatrix } from '../types';
import { api } from '../services/api';

interface SmartImportExcelProps {
  onImportComplete: () => void;
  addToast: (msg: string, type?: string) => void;
  pricingMatrix: PricingMatrix;
  profitRatio: number;
}

interface ImportStat {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  color: string;
}

export default function SmartImportExcel({ onImportComplete, addToast, pricingMatrix, profitRatio }: SmartImportExcelProps) {
  const [file, setFile] = useState<File | null>(null);
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [allRawOrders, setAllRawOrders] = useState<Order[]>([]);
  const [previewData, setPreviewData] = useState<Order[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  const [mergeDuplicates, setMergeDuplicates] = useState(false); // Default false: import all individual rows
  const [previewSearch, setPreviewSearch] = useState('');
  const [stats, setStats] = useState<{
    total: number;
    completed: number;
    pending: number;
    cancelled: number;
    totalAmount: number;
    totalQty: number;
    mergedCount: number;
    customerCount: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const normalizeStatus = (val: any): OrderStatus => {
    const s = String(val || '').trim();
    if (s.includes('تم') || s.toLowerCase().includes('done') || s.toLowerCase().includes('success') || s.toLowerCase().includes('complete') || s === '1' || s.includes('منجز') || s.includes('مكتمل')) return 'تم';
    if (s.includes('ملغ') || s.toLowerCase().includes('cancel') || s === '0' || s.includes('مرفوض')) return 'ملغى';
    return 'قيد الانتظار';
  };

  const normalizeSector = (val: any): Sector => {
    const s = String(val || '').trim();
    if (s.includes('منزل') || s.includes('سكني') || s.includes('اهالي')) return 'المنزلي';
    if (s.includes('تجار') || s.includes('محل') || s.includes('سوق') || s.includes('مطعم') || s.includes('فندق')) return 'التجاري';
    if (s.includes('شرك') || s.includes('مؤسس') || s.includes('مصنع') || s.includes('مشروع') || s.includes('حكوم')) return 'مؤسسة شركات';
    return 'المنزلي';
  };

  const normalizeType = (val: any): WhiteType => {
    const s = String(val || '').trim();
    if (s.includes('كبير') || s.includes('30') || s.includes('جامبو') || s.includes('تريلا')) return 'الكبير';
    if (s.includes('صغير') || s.includes('15') || s.includes('عادي') || s.includes('دينا')) return 'الصغير';
    return 'الكبير';
  };

  const normalizeDate = (val: any): string => {
    if (!val) return new Date().toISOString().split('T')[0];
    
    // Handle Excel numeric serial dates
    if (typeof val === 'number') {
      try {
        const date = new Date(Math.round((val - 25569) * 864e5));
        if (!isNaN(date.getTime())) {
          return date.toISOString().split('T')[0];
        }
      } catch(e) {}
    }

    let s = String(val).trim();
    // Convert Arabic numerals
    const arabicNums = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    arabicNums.forEach((a, i) => {
      s = s.replace(new RegExp(a, 'g'), String(i));
    });

    // Try split by slash or dash or dot
    const parts = s.split(/[/\-.]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
      }
      if (parts[2].length === 4) {
        // DD-MM-YYYY or MM-DD-YYYY
        const p0 = parseInt(parts[0]);
        const p1 = parseInt(parts[1]);
        if (p0 > 12) {
          // Definitely DD-MM-YYYY
          return `${parts[2]}-${String(p1).padStart(2, '0')}-${String(p0).padStart(2, '0')}`;
        } else {
          return `${parts[2]}-${String(p1).padStart(2, '0')}-${String(p0).padStart(2, '0')}`;
        }
      }
    }

    try {
      const d = new Date(s);
      if (!isNaN(d.getTime())) return d.toISOString().split('T')[0];
    } catch(e) {}

    return new Date().toISOString().split('T')[0];
  };

  const parseNum = (val: any): number => {
    if (val === null || val === undefined) return 0;
    let s = String(val).trim();
    const arabicNums = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    arabicNums.forEach((a, i) => {
      s = s.replace(new RegExp(a, 'g'), String(i));
    });
    return parseFloat(s.replace(/[^0-9.]/g, '')) || 0;
  };

  const processSheetData = (wb: XLSX.WorkBook, sheetName: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;

    const data = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as any[][];
    if (data.length < 1) {
      addToast('ورقة العمل المحددة فارغة', 'error');
      return;
    }

    // Dynamic header row detection (scan first 15 rows)
    let headerRowIdx = 0;
    let maxMatchCount = -1;

    for (let r = 0; r < Math.min(15, data.length); r++) {
      const row = data[r];
      if (!row || !Array.isArray(row)) continue;
      
      const rowStr = row.map(c => String(c || '').trim().toLowerCase()).join(' ');
      let score = 0;
      if (rowStr.includes('اسم') || rowStr.includes('عميل') || rowStr.includes('name') || rowStr.includes('customer') || rowStr.includes('مستفيد')) score += 3;
      if (rowStr.includes('تاريخ') || rowStr.includes('date') || rowStr.includes('يوم')) score += 2;
      if (rowStr.includes('كمية') || rowStr.includes('عدد') || rowStr.includes('زف') || rowStr.includes('qty')) score += 2;
      if (rowStr.includes('مبلغ') || rowStr.includes('إجمالي') || rowStr.includes('قيمة') || rowStr.includes('سعر') || rowStr.includes('total') || rowStr.includes('amount')) score += 2;
      if (rowStr.includes('هاتف') || rowStr.includes('جوال') || rowStr.includes('phone') || rowStr.includes('mobile')) score += 1;
      if (rowStr.includes('منطق') || rowStr.includes('عنو') || rowStr.includes('مكان') || rowStr.includes('حي') || rowStr.includes('location')) score += 1;
      if (rowStr.includes('قطاع') || rowStr.includes('خدمة') || rowStr.includes('نوع') || rowStr.includes('حالة')) score += 1;

      if (score > maxMatchCount) {
        maxMatchCount = score;
        headerRowIdx = r;
      }
    }

    const headers = (data[headerRowIdx] || []).map(h => String(h || '').trim().toLowerCase());
    const rows = data.slice(headerRowIdx + 1);

    if (rows.length === 0) {
      addToast('لم يتم العثور على صفوف بيانات أسفل العناوين', 'error');
      return;
    }

    // Map column indices with expanded synonyms
    const mapping = {
      name: headers.findIndex(h => h.includes('اسم') || h.includes('عميل') || h.includes('مستفيد') || h.includes('جهة') || h.includes('name') || h.includes('customer') || h.includes('client')),
      phone: headers.findIndex(h => h.includes('جوال') || h.includes('هاتف') || h.includes('تلفون') || h.includes('اتصال') || h.includes('phone') || h.includes('mobile') || h.includes('tel')),
      date: headers.findIndex(h => h.includes('تاريخ') || h.includes('date') || h.includes('يوم') || h.includes('وقت') || h.includes('time')),
      location: headers.findIndex(h => h.includes('منطق') || h.includes('عنو') || h.includes('مكان') || h.includes('حي') || h.includes('موقع') || h.includes('شارع') || h.includes('location') || h.includes('area') || h.includes('address')),
      sector: headers.findIndex(h => h.includes('قطاع') || h.includes('خدمة') || h.includes('تصنيف') || h.includes('sector') || h.includes('service') || h.includes('category')),
      type: headers.findIndex(h => h.includes('نوع') || h.includes('ويت') || h.includes('صنف') || h.includes('حجم') || h.includes('type') || h.includes('size')),
      quantity: headers.findIndex(h => h.includes('عدد') || h.includes('كمية') || h.includes('زف') || h.includes('رد') || h.includes('qty') || h.includes('quantity') || h.includes('count')),
      completedQty: headers.findIndex(h => h.includes('منجز') || h.includes('مكتمل') || h.includes('مسلم') || h.includes('completed') || h.includes('delivered')),
      status: headers.findIndex(h => h.includes('حالة') || h.includes('وضع') || h.includes('status') || h.includes('state')),
      amount: headers.findIndex(h => h.includes('إجمالي') || h.includes('اجمالي') || h.includes('مبلغ') || h.includes('قيمة') || h.includes('سعر') || h.includes('صافي') || h.includes('مستحق') || h.includes('حساب') || h.includes('total') || h.includes('amount') || h.includes('price') || h.includes('cost')),
      unitPrice: headers.findIndex(h => h.includes('سعر الوحدة') || h.includes('سعر الزفة') || h.includes('سعر الرد') || h.includes('unit')),
      discount: headers.findIndex(h => h.includes('خصم') || h.includes('تخفيض') || h.includes('discount')),
      paymentMethod: headers.findIndex(h => h.includes('دفع') || h.includes('سداد') || h.includes('طريقة') || h.includes('payment') || h.includes('method')),
      notes: headers.findIndex(h => h.includes('ملاحظ') || h.includes('بيان') || h.includes('تفاصيل') || h.includes('وصف') || h.includes('notes') || h.includes('details') || h.includes('description') || h.includes('memo'))
    };

    const rawExtractedOrders: Order[] = [];
    const timestampNow = Date.now();

    rows.forEach((row, idx) => {
      if (!row || !Array.isArray(row) || row.length === 0) return;

      // Extract Name or fallback to generic
      let rawName = mapping.name > -1 ? String(row[mapping.name] || '').trim() : '';
      
      // If no name found from mapping, check first non-empty string column
      if (!rawName) {
        for (let col = 0; col < row.length; col++) {
          const val = String(row[col] || '').trim();
          if (val && isNaN(Number(val)) && val.length > 2 && !val.includes('/') && !val.includes('-')) {
            rawName = val;
            break;
          }
        }
      }

      if (!rawName) return; // Skip completely empty rows

      const date = normalizeDate(mapping.date > -1 ? row[mapping.date] : null);
      let quantity = parseNum(mapping.quantity > -1 ? row[mapping.quantity] : 1);
      if (quantity <= 0) quantity = 1;

      let amount = parseNum(mapping.amount > -1 ? row[mapping.amount] : 0);
      const unitPrice = parseNum(mapping.unitPrice > -1 ? row[mapping.unitPrice] : 0);
      
      if (amount <= 0 && unitPrice > 0) {
        amount = unitPrice * quantity;
      }

      const status = normalizeStatus(mapping.status > -1 ? row[mapping.status] : 'تم');
      const sector = normalizeSector(mapping.sector > -1 ? row[mapping.sector] : 'المنزلي');
      const type = normalizeType(mapping.type > -1 ? row[mapping.type] : 'الكبير');
      const phone = mapping.phone > -1 ? String(row[mapping.phone] || '').trim() : '';
      const location = mapping.location > -1 ? String(row[mapping.location] || '').trim() : '';
      const notes = mapping.notes > -1 ? String(row[mapping.notes] || '').trim() : '';
      const paymentMethod = mapping.paymentMethod > -1 ? String(row[mapping.paymentMethod] || 'نقدي').trim() : 'نقدي';
      const discount = parseNum(mapping.discount > -1 ? row[mapping.discount] : 0);
      const completedQty = mapping.completedQty > -1 ? parseNum(row[mapping.completedQty]) : (status === 'تم' ? quantity : 0);

      // Pricing matrix auto fallback if amount is 0
      if (amount <= 0 && pricingMatrix && pricingMatrix[sector] && pricingMatrix[sector][type]) {
        amount = pricingMatrix[sector][type] * quantity;
      }

      const netPrice = Math.round(amount * (profitRatio || 0.15));
      const supplyPrice = Math.max(0, amount - netPrice);

      rawExtractedOrders.push({
        id: timestampNow + idx + 1,
        name: rawName,
        customerPhone: phone,
        customerLocation: location,
        sector,
        type,
        quantity,
        completedQty,
        totalPrice: amount,
        paymentMethod: paymentMethod || 'نقدي',
        discount,
        discountType: 'amount',
        managerDiscount: 0,
        managerDiscountType: 'amount',
        netPrice,
        supplyPrice,
        status,
        date,
        notes,
        profitRatioValue: netPrice
      });
    });

    setAllRawOrders(rawExtractedOrders);
    computeFinalData(rawExtractedOrders, mergeDuplicates);
    setShowPreview(true);
  };

  const computeFinalData = (rawList: Order[], shouldMerge: boolean) => {
    let finalOrders: Order[] = [];
    let mergedCount = 0;
    const uniqueCustomers = new Set<string>();

    if (shouldMerge) {
      const groupedData: { [key: string]: Order } = {};
      rawList.forEach((order, idx) => {
        const mergeKey = `${order.name.trim()}_${order.date}`;
        if (groupedData[mergeKey]) {
          const existing = groupedData[mergeKey];
          existing.quantity += order.quantity;
          existing.completedQty += order.completedQty;
          existing.totalPrice += order.totalPrice;
          existing.netPrice += order.netPrice;
          existing.supplyPrice += order.supplyPrice;
          existing.profitRatioValue = (existing.profitRatioValue || 0) + (order.profitRatioValue || 0);
          if (order.notes) {
            existing.notes = (existing.notes ? existing.notes + ' | ' : '') + order.notes;
          }
          if (order.customerPhone && !existing.customerPhone) existing.customerPhone = order.customerPhone;
          if (order.customerLocation && !existing.customerLocation) existing.customerLocation = order.customerLocation;
          mergedCount++;
        } else {
          groupedData[mergeKey] = { ...order, id: Date.now() + idx };
          uniqueCustomers.add(order.name.trim());
        }
      });
      finalOrders = Object.values(groupedData);
    } else {
      // Keep 100% of rows separately
      finalOrders = rawList.map((o, i) => ({ ...o, id: Date.now() + i }));
      rawList.forEach(o => uniqueCustomers.add(o.name.trim()));
      mergedCount = 0;
    }

    setPreviewData(finalOrders);
    setStats({
      total: finalOrders.length,
      completed: finalOrders.filter(o => o.status === 'تم').length,
      pending: finalOrders.filter(o => o.status === 'قيد الانتظار').length,
      cancelled: finalOrders.filter(o => o.status === 'ملغى').length,
      totalAmount: finalOrders.reduce((s, o) => s + (o.totalPrice || 0), 0),
      totalQty: finalOrders.reduce((s, o) => s + (o.quantity || 0), 0),
      mergedCount,
      customerCount: uniqueCustomers.size
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (uploadedFile) {
      processFile(uploadedFile);
    }
  };

  const processFile = (uploadedFile: File) => {
    setFile(uploadedFile);
    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary', cellDates: true });
        setWorkbook(wb);
        setSheetNames(wb.SheetNames);
        
        // Pick first sheet with data
        const initialSheet = wb.SheetNames[0];
        setActiveSheet(initialSheet);
        processSheetData(wb, initialSheet);
      } catch (err) {
        console.error('Excel processing error:', err);
        addToast('حدث خطأ أثناء قراءة ملف Excel. تأكد من أن الملف سليم وغير تالف.', 'error');
      }
    };

    reader.readAsBinaryString(uploadedFile);
  };

  const handleSheetChange = (newSheet: string) => {
    setActiveSheet(newSheet);
    if (workbook) {
      processSheetData(workbook, newSheet);
    }
  };

  const handleMergeToggle = (val: boolean) => {
    setMergeDuplicates(val);
    computeFinalData(allRawOrders, val);
  };

  const handleConfirmImport = async () => {
    if (previewData.length === 0) {
      addToast('لا توجد بيانات للاستيراد', 'error');
      return;
    }

    setImporting(true);
    try {
      // Chunk imports for optimum performance
      const CHUNK_SIZE = 500;
      let successCount = 0;

      for (let i = 0; i < previewData.length; i += CHUNK_SIZE) {
        const chunk = previewData.slice(i, i + CHUNK_SIZE);
        await api.batchAddOrders(chunk);
        successCount += chunk.length;
      }

      // Auto-register customers in background
      const customerMap = new Map<string, { phone: string, location: string, sector: Sector }>();
      previewData.forEach(o => {
        if (o.name && !customerMap.has(o.name.trim())) {
          customerMap.set(o.name.trim(), {
            phone: o.customerPhone || '',
            location: o.customerLocation || '',
            sector: o.sector
          });
        }
      });

      // Save extracted customers
      const customersToAdd = Array.from(customerMap.entries()).map(([name, val]) => ({
        name,
        phone: val.phone,
        location: val.location,
        sector: val.sector,
        type: 'الكبير' as WhiteType,
        totalOrders: 1,
        totalAmount: 0,
        notes: 'مستورد تلقائياً من Excel'
      }));

      if (customersToAdd.length > 0) {
        try {
          await api.batchAddCustomers(customersToAdd);
        } catch(e) {
          console.warn('Customer batch addition warning:', e);
        }
      }

      try {
        await api.addImportAudit({
          fileName: file?.name || 'imported_file.xlsx',
          user: 'admin',
          timestamp: new Date().toISOString(),
          totalRows: previewData.length,
          successRows: successCount,
          failedRows: Math.max(0, previewData.length - successCount),
          errors: null
        });
      } catch(e) {
        console.warn('Import audit log error:', e);
      }

      addToast(`تم استيراد ${successCount} سجل بنجاح إلى النظام وتحديث جميع الشاشات!`, 'success');
      onImportComplete();
      setShowPreview(false);
      setFile(null);
      setPreviewData([]);
      setAllRawOrders([]);
    } catch (err) {
      console.error('Import failed:', err);
      addToast('فشل الاستيراد في المرحلة النهائية. يرجى المحاولة لاحقاً.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const filteredPreview = previewData.filter(o => {
    if (!previewSearch) return true;
    const term = previewSearch.toLowerCase();
    return o.name.toLowerCase().includes(term) ||
      (o.customerPhone && o.customerPhone.includes(term)) ||
      (o.customerLocation && o.customerLocation.toLowerCase().includes(term)) ||
      o.date.includes(term) ||
      o.sector.includes(term) ||
      (o.notes && o.notes.toLowerCase().includes(term));
  });

  const importStats: ImportStat[] = stats ? [
    { label: 'إجمالي السجلات', value: stats.total.toLocaleString(), icon: <ClipboardList size={18} />, color: 'text-primary' },
    { label: 'إجمالي الكمية (زفة)', value: stats.totalQty.toLocaleString(), icon: <BarChart3 size={18} />, color: 'text-indigo-500' },
    { label: 'إجمالي المبالغ', value: `${stats.totalAmount.toLocaleString()} ريال`, icon: <Check size={18} />, color: 'text-emerald-600' },
    { label: 'عدد العملاء', value: stats.customerCount.toLocaleString(), icon: <Users size={18} />, color: 'text-blue-500' },
    { label: 'مكتمل (تم)', value: stats.completed.toLocaleString(), icon: <Check size={18} />, color: 'text-emerald-500' },
    { label: 'قيد الانتظار', value: stats.pending.toLocaleString(), icon: <Loader2 size={18} />, color: 'text-amber-500' },
  ] : [];

  return (
    <div className="space-y-4">
      {/* Upload Trigger Card */}
      <div 
        onClick={() => fileInputRef.current?.click()}
        className="group relative cursor-pointer overflow-hidden rounded-[2rem] border-2 border-dashed border-slate-200 dark:border-slate-800 p-8 text-center transition-all hover:border-primary/50 hover:bg-primary/5 dark:hover:bg-primary/5 bg-white dark:bg-slate-900 shadow-sm"
      >
        <div className="flex flex-col items-center justify-center space-y-3">
          <div className="rounded-2xl bg-primary/10 p-4 text-primary transition-transform group-hover:scale-110 shadow-sm">
            <CloudUpload size={36} strokeWidth={2.5} />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-800 dark:text-white">استيراد بيانات Excel الشامل</h3>
            <p className="mt-1 text-xs font-bold text-slate-500">انقر هنا لاختيار ملف Excel (.xlsx, .xls, .csv)</p>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[10px] font-black text-slate-600 dark:text-slate-300">
              <Check size={12} className="text-emerald-500" /> قراءة ذكية لجميع الأعمدة والصفوف
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[10px] font-black text-slate-600 dark:text-slate-300">
              <Layers size={12} className="text-blue-500" /> دعم الأوراق المتعددة (Sheets)
            </span>
          </div>
        </div>
        <input 
          ref={fileInputRef}
          type="file" 
          accept=".xlsx, .xls, .csv" 
          className="hidden" 
          onChange={handleFileUpload} 
        />
      </div>

      {/* Preview and Confirmation Modal */}
      <AnimatePresence>
        {showPreview && (
          <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 p-3 sm:p-6 backdrop-blur-sm" dir="rtl">
            <motion.div 
              initial={{ scale: 0.92, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 20 }}
              className="flex max-h-[92vh] w-full max-w-4xl flex-col bg-white overflow-hidden rounded-[2.5rem] border-4 border-slate-100 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b p-5 sm:p-6 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                <div className="flex items-center gap-3">
                  <div className="rounded-2xl bg-primary/10 p-3 text-primary shadow-sm">
                    <FileSpreadsheet size={24} strokeWidth={2.5} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-white">معاينة وتأكيد استيراد Excel</h3>
                    <p className="text-xs font-bold text-slate-400">
                      ملف: <span className="text-primary font-mono font-bold">{file?.name}</span> ({stats?.total.toLocaleString()} سجل جاهز للاستيراد)
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowPreview(false)}
                  className="rounded-full bg-slate-100 p-2.5 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Modal Content */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                
                {/* Multi-Sheet Selector */}
                {sheetNames.length > 1 && (
                  <div className="bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black text-slate-500 flex items-center gap-1.5">
                      <Layers size={14} className="text-primary" /> اختيار ورقة العمل:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {sheetNames.map(name => (
                        <button
                          key={name}
                          onClick={() => handleSheetChange(name)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
                            activeSheet === name 
                              ? 'bg-primary text-white shadow-sm' 
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Import Mode Settings Toggle */}
                <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-black text-slate-800 dark:text-white">طريقة معالجة السجلات</div>
                    <div className="text-[11px] font-bold text-slate-400">
                      {mergeDuplicates ? 'يتم دمج السجلات المتطابقة لنفس العميل في نفس التاريخ' : 'استيراد كافة الصفوف كما هي (100% من بيانات الملف كطلبات مستقلة)'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-white dark:bg-slate-800 p-1.5 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700">
                    <button
                      onClick={() => handleMergeToggle(false)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${!mergeDuplicates ? 'bg-primary text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                    >
                      كافة الصفوف منفصلة (موصى به)
                    </button>
                    <button
                      onClick={() => handleMergeToggle(true)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${mergeDuplicates ? 'bg-primary text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                    >
                      دمج المتطابق
                    </button>
                  </div>
                </div>

                {/* Stats Summary Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {importStats.map((stat, i) => (
                    <div key={i} className="flex flex-col items-center justify-center rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-3 text-center border border-slate-100 dark:border-slate-800">
                      <div className={`mb-1.5 rounded-xl bg-white dark:bg-slate-800 p-2 shadow-xs ${stat.color}`}>
                        {stat.icon}
                      </div>
                      <div className="text-[10px] font-bold text-slate-400">{stat.label}</div>
                      <div className="text-xs font-black text-slate-800 dark:text-white mt-0.5">{stat.value}</div>
                    </div>
                  ))}
                </div>

                {/* Search & Data Highlights */}
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="text-xs font-black text-slate-700 dark:text-slate-300 flex items-center gap-2">
                      <Eye size={16} className="text-primary" /> جدول معاينة البيانات ({filteredPreview.length} من {previewData.length})
                    </h4>
                    <div className="relative w-full sm:w-64">
                      <Search size={14} className="absolute right-3 top-3 text-slate-400" />
                      <input 
                        type="text"
                        placeholder="بحث في المعاينة..."
                        value={previewSearch}
                        onChange={e => setPreviewSearch(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 pr-9 pl-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>

                  {/* Scrollable Table View */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-100 dark:border-slate-800 max-h-72">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black sticky top-0">
                        <tr>
                          <th className="p-3">#</th>
                          <th className="p-3">العميل</th>
                          <th className="p-3">التاريخ</th>
                          <th className="p-3">القطاع</th>
                          <th className="p-3">النوع</th>
                          <th className="p-3">الكمية</th>
                          <th className="p-3">الإجمالي</th>
                          <th className="p-3">الحالة</th>
                          <th className="p-3">الهاتف/الموقع</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredPreview.slice(0, 100).map((order, i) => (
                          <tr key={i} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="p-3 text-slate-400 font-mono text-[11px]">{i + 1}</td>
                            <td className="p-3 font-black text-slate-800 dark:text-white">{order.name}</td>
                            <td className="p-3 font-mono text-slate-500 text-[11px]">{order.date}</td>
                            <td className="p-3">
                              <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-[10px] font-bold">
                                {order.sector}
                              </span>
                            </td>
                            <td className="p-3 text-slate-600 dark:text-slate-300 text-[11px]">{order.type}</td>
                            <td className="p-3 font-black text-primary">{order.quantity}</td>
                            <td className="p-3 font-black text-emerald-600">{order.totalPrice.toLocaleString()}</td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                order.status === 'تم' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40' :
                                order.status === 'ملغى' ? 'bg-red-50 text-red-600 dark:bg-red-950/40' :
                                'bg-amber-50 text-amber-600 dark:bg-amber-950/40'
                              }`}>
                                {order.status}
                              </span>
                            </td>
                            <td className="p-3 text-slate-400 text-[10px]">
                              {order.customerPhone || order.customerLocation || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {filteredPreview.length > 100 && (
                      <div className="p-3 text-center text-xs font-bold text-slate-400 bg-slate-50 dark:bg-slate-800/50">
                        يتم عرض أول 100 سجل من أصل {filteredPreview.length} سجل. سيتم استيراد كافة السجلات بالكامل عند التأكيد.
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* Modal Footer */}
              <div className="border-t p-5 sm:p-6 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                <div className="flex flex-col sm:flex-row gap-3">
                  <button 
                    disabled={importing || previewData.length === 0}
                    onClick={handleConfirmImport}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-primary p-4 text-xs font-black text-white shadow-xl shadow-primary/25 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                  >
                    {importing ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} strokeWidth={2.5} />}
                    {importing ? 'جاري حفظ ومعالجة السجلات في قاعدة البيانات...' : `تأكيد استيراد وحفظ (${previewData.length.toLocaleString()}) سجل إلى التطبيق`}
                  </button>
                  <button 
                    onClick={() => setShowPreview(false)}
                    disabled={importing}
                    className="rounded-2xl bg-slate-200 dark:bg-slate-800 p-4 text-xs font-black text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

