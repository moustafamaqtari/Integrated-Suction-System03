import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { 
  FileStack, FileDown, Filter, Calendar, Search, 
  ChevronDown, ArrowLeftRight, CircleCheck, XCircle, Clock, Boxes, FileSpreadsheet,
  X, Info, Hash, CreditCard, OctagonAlert, RotateCw, FileBarChart, Truck, FileText, ShieldCheck, Share2
} from 'lucide-react';
import { Order, OrderStatus, Sector, Currency, CURRENCIES } from '../types';
import { formatNum, getStatusBadgeClass, withOklabCompatibility } from '../utils/helpers';
import { AnimatePresence } from 'framer-motion';
import { Doughnut, Bar } from 'react-chartjs-2';
import { ExportService } from '../services/exportService';
import { PdfExportService } from '../services/pdfExportService';
import SharePreparedModal from './SharePreparedModal';
import { api } from '../services/api';

import { FixedSizeList } from 'react-window';
import { DetailItem } from './ReportComponents';

interface ReportsPageProps {
  orders: Order[]; 
  profitRatio: number;
  addToast: (msg: string, type?: string) => void;
  addLog: (action: string, details: string, type?: 'default' | 'delete' | 'edit') => void | Promise<void>;
  appLogo: string | null;
  appName: string;
  appDescription: string;
  primaryColor: string;
  currency: Currency;
  logoSize: number;
  logoTopMargin: number;
}

// Helper Components for Professional Table UI
const HeaderCell = ({ 
  label, 
  sortKey, 
  sortConfig, 
  onSort, 
  icon, 
  isFirst, 
  isLast 
}: { 
  label: string; 
  sortKey?: keyof Order; 
  sortConfig?: { key: keyof Order | ''; direction: 'asc' | 'desc' }; 
  onSort?: (key: keyof Order) => void;
  icon?: React.ReactNode;
  isFirst?: boolean;
  isLast?: boolean;
}) => {
  const isActive = sortKey && sortConfig?.key === sortKey;
  
  return (
    <th 
      onClick={() => sortKey && onSort?.(sortKey)}
      className={`px-4 py-4 text-right transition-all group ${sortKey ? 'cursor-pointer hover:bg-slate-50/50 dark:hover:bg-slate-800/50' : ''} ${isFirst ? 'pr-6' : ''} ${isLast ? 'pl-6' : ''}`}
    >
      <div className="flex items-center gap-2">
        {icon && <span className="text-slate-400 opacity-50">{icon}</span>}
        <span className={`text-[10px] font-black uppercase tracking-tighter whitespace-nowrap transition-colors ${isActive ? 'text-primary' : 'text-slate-500'}`}>
          {label}
        </span>
        {sortKey && (
          <div className="flex flex-col gap-0.5 opacity-100 transition-opacity">
            <ChevronDown size={10} className={`transition-all ${isActive ? (sortConfig?.direction === 'desc' ? 'rotate-180 text-primary scale-125' : 'text-primary scale-125') : 'text-slate-300 opacity-20'}`} />
          </div>
        )}
      </div>
    </th>
  );
};

const ReportStatCard = ({ label, value, icon, color = "text-slate-900 dark:text-slate-100" }: { label: string; value: string | number; icon?: React.ReactNode; color?: string }) => (
  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-5 rounded-[2rem] shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
    <div className="absolute -right-4 -top-4 w-12 h-12 bg-slate-50 dark:bg-slate-800/50 rounded-full group-hover:scale-150 transition-transform duration-500"></div>
    <div className="relative z-10">
      <div className="flex items-center gap-2 mb-2">
        {icon && <div className="text-slate-400">{icon}</div>}
        <div className="text-[10px] font-black text-slate-400 uppercase tracking-tight">{label}</div>
      </div>
      <div className={`text-xl font-black ${color}`}>{value}</div>
    </div>
  </div>
);

export default function ReportsPage({ orders, profitRatio, addToast, addLog, appLogo, appName, appDescription, primaryColor, currency, logoSize, logoTopMargin }: ReportsPageProps) {
  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024);

  React.useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const itemSizeCalculated = windowWidth < 768 ? 140 : 60;

  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [filterStatus, setFilterStatus] = useState<OrderStatus | ''>('');
  const [filterSector, setFilterSector] = useState<Sector | ''>('');
  const [filterCustomer, setFilterCustomer] = useState<string>('');
  const [filterPhone, setFilterPhone] = useState<string>('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [activePreset, setActivePreset] = useState<'today' | 'week' | 'month' | 'year' | 'custom'>('month');
  const [filteredOrders, setFilteredOrders] = useState<Order[]>(orders);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [preparedShare, setPreparedShare] = useState<{ file: File; text: string; title: string; type: 'excel' | 'pdf' | 'csv' } | null>(null);
  const [isPreparedModalOpen, setIsPreparedModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'financial' | 'charts' | 'records'>('financial');

  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);
  const fetchFilteredData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getOrders({
        startDate: dateRange.start,
        endDate: dateRange.end,
        status: filterStatus,
        sector: filterSector,
        limit: 5000 
      });
      setFilteredOrders(data || []);
    } catch (err) {
      addToast('فشل تحميل بيانات التقرير', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  React.useEffect(() => {
    fetchFilteredData();
  }, [orders, dateRange, filterStatus, filterSector]);

  React.useEffect(() => {
    applyPreset('month');
  }, []);

  const applyPreset = (preset: 'today' | 'week' | 'month' | 'year' | 'custom') => {
    setActivePreset(preset);
    const now = new Date();
    const start = new Date();
    
    if (preset === 'today') {
      const dateStr = now.toISOString().split('T')[0];
      setDateRange({ start: dateStr, end: dateStr });
    } else if (preset === 'week') {
      start.setDate(now.getDate() - 6);
      setDateRange({ start: start.toISOString().split('T')[0], end: now.toISOString().split('T')[0] });
    } else if (preset === 'month') {
      start.setDate(1);
      setDateRange({ start: start.toISOString().split('T')[0], end: now.toISOString().split('T')[0] });
    } else if (preset === 'year') {
      start.setMonth(0, 1);
      setDateRange({ start: start.toISOString().split('T')[0], end: now.toISOString().split('T')[0] });
    }
  };

  const activeCurrency = CURRENCIES.find(c => c.code === currency) || CURRENCIES[0];

  const [sortConfig, setSortConfig] = useState<{ key: keyof Order | ''; direction: 'asc' | 'desc' }>({ key: 'date', direction: 'desc' });

  const handleSort = (key: keyof Order) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const uniqueCustomers = useMemo(() => Array.from(new Set(orders.map(o => o.name))), [orders]);

  const sortedOrders = useMemo(() => {
    let base = searchTerm ? filteredOrders.filter(o => 
      o.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      (o.notes && o.notes.toLowerCase().includes(searchTerm.toLowerCase())) ||
      o.id.toString().includes(searchTerm.toLowerCase())
    ) : filteredOrders;

    if (filterCustomer) {
      base = base.filter(o => o.name === filterCustomer);
    }

    if (filterPhone) {
      base = base.filter(o => o.customerPhone && o.customerPhone.includes(filterPhone));
    }

    if (sortConfig.key) {
      base = [...base].sort((a, b) => {
        const aVal = a[sortConfig.key as keyof Order];
        const bVal = b[sortConfig.key as keyof Order];
        if (aVal === undefined || bVal === undefined) return 0;
        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return base;
  }, [filteredOrders, searchTerm, sortConfig, filterCustomer, filterPhone]);

  const reportStats = useMemo(() => {
    let total = 0;
    let net = 0;
    let totalSupply = 0;
    let totalProfitValue = 0;
    let totalZafat = 0;
    let completed = 0;
    let cancelled = 0;
    const sectorBreakdown: Record<string, number> = {};
    const typeBreakdown: Record<string, number> = {};
    const paymentBreakdown: Record<string, number> = {};
    
    for (let i = 0; i < sortedOrders.length; i++) {
      const o = sortedOrders[i];
      total += o.totalPrice;
      net += (o.netPrice || 0);
      totalSupply += (o.supplyPrice || 0);
      totalProfitValue += (o.profitRatioValue || 0);
      totalZafat += (o.quantity || 0);
      if (o.status === 'تم') completed++;
      if (o.status === 'ملغى') cancelled++;
      
      sectorBreakdown[o.sector] = (sectorBreakdown[o.sector] || 0) + o.totalPrice;
      typeBreakdown[o.type] = (typeBreakdown[o.type] || 0) + o.totalPrice;
      paymentBreakdown[o.paymentMethod] = (paymentBreakdown[o.paymentMethod] || 0) + o.totalPrice;
    }
    
    return { total, net, totalSupply, totalProfitValue, totalZafat, count: sortedOrders.length, completed, cancelled, sectorBreakdown, typeBreakdown, paymentBreakdown };
  }, [sortedOrders]);

  const topCustomersAnalytics = useMemo(() => {
    const map: Record<string, { name: string; count: number; revenue: number; profit: number }> = {};
    orders.forEach(o => {
      if (!o.name) return;
      if (!map[o.name]) {
        map[o.name] = { name: o.name, count: 0, revenue: 0, profit: 0 };
      }
      map[o.name].count += 1;
      map[o.name].revenue += o.totalPrice || 0;
      map[o.name].profit += o.netPrice || 0;
    });
    const list = Object.values(map);
    const byOrders = [...list].sort((a, b) => b.count - a.count).slice(0, 10);
    const byRevenue = [...list].sort((a, b) => b.revenue - a.revenue).slice(0, 10);
    const byProfit = [...list].sort((a, b) => b.profit - a.profit).slice(0, 10);
    return { byOrders, byRevenue, byProfit };
  }, [orders]);

  const comparisons = useMemo(() => {
    const now = new Date();
    const currentMonthStr = now.toISOString().substring(0, 7);
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthStr = prevMonthDate.toISOString().substring(0, 7);
    
    const sameMonthLastYearDate = new Date(now.getFullYear() - 1, now.getMonth(), 1);
    const sameMonthLastYearStr = sameMonthLastYearDate.toISOString().substring(0, 7);

    const currentYearStr = String(now.getFullYear());
    const prevYearStr = String(now.getFullYear() - 1);

    let currentMonthSales = 0;
    let prevMonthSales = 0;
    let sameMonthLastYearSales = 0;
    let currentYearSales = 0;
    let prevYearSales = 0;

    orders.forEach(o => {
      if (!o.date) return;
      const dateMonth = o.date.substring(0, 7);
      const dateYear = o.date.substring(0, 4);

      if (dateMonth === currentMonthStr) currentMonthSales += o.totalPrice || 0;
      if (dateMonth === prevMonthStr) prevMonthSales += o.totalPrice || 0;
      if (dateMonth === sameMonthLastYearStr) sameMonthLastYearSales += o.totalPrice || 0;

      if (dateYear === currentYearStr) currentYearSales += o.totalPrice || 0;
      if (dateYear === prevYearStr) prevYearSales += o.totalPrice || 0;
    });

    const monthVsPrevMonthGrowth = prevMonthSales > 0 ? ((currentMonthSales - prevMonthSales) / prevMonthSales) * 100 : null;
    const monthVsLastYearGrowth = sameMonthLastYearSales > 0 ? ((currentMonthSales - sameMonthLastYearSales) / sameMonthLastYearSales) * 100 : null;
    const yearVsPrevYearGrowth = prevYearSales > 0 ? ((currentYearSales - prevYearSales) / prevYearSales) * 100 : null;

    return {
      currentMonthSales,
      prevMonthSales,
      sameMonthLastYearSales,
      currentYearSales,
      prevYearSales,
      monthVsPrevMonthGrowth,
      monthVsLastYearGrowth,
      yearVsPrevYearGrowth
    };
  }, [orders]);

  const getExportMetadata = () => {
    const details: { label: string; value: string | number }[] = [];

    // Date Range / Preset Period
    let dateRangeText = 'شامل (جميع الفترات)';
    if (dateRange.start && dateRange.end) {
      if (dateRange.start === dateRange.end) {
        dateRangeText = dateRange.start;
      } else {
        dateRangeText = `من ${dateRange.start} إلى ${dateRange.end}`;
      }
    }
    const presetLabelMap: Record<string, string> = {
      today: 'اليوم',
      week: 'آخر 7 أيام',
      month: 'الشهر الحالي',
      year: 'السنة الحالية',
      custom: 'فترة مخصصة'
    };
    details.push({
      label: 'النطاق الزمني',
      value: `${presetLabelMap[activePreset] || 'مخصص'} (${dateRangeText})`
    });

    // Sector Filter
    details.push({
      label: 'القطاع المستهدف',
      value: filterSector || 'جميع القطاعات'
    });

    // Status Filter
    const statusMap: Record<string, string> = {
      pending: 'قيد الانتظار',
      completed: 'مكتمل والتوريد تم',
      cancelled: 'ملغي'
    };
    details.push({
      label: 'حالة الطلبات',
      value: filterStatus ? (statusMap[filterStatus] || filterStatus) : 'جميع الحالات'
    });

    // Customer Filter
    if (filterCustomer) {
      details.push({
        label: 'العميل المحدد',
        value: filterCustomer
      });
    }

    // Search Term Filter
    if (searchTerm) {
      details.push({
        label: 'كلمة البحث',
        value: `"${searchTerm}"`
      });
    }

    // Count
    details.push({
      label: 'السجلات المصدرة',
      value: `${sortedOrders.length} سجل`
    });

    return details;
  };

  const exportExcel = async (isShare: boolean = false) => {
    if (filteredOrders.length === 0) return addToast('لا توجد بيانات للتصدير', 'error');
    if (isShare) {
      setIsPreparedModalOpen(true);
      setPreparedShare(null);
    } else {
      setIsExporting(true);
      setExportProgress(0);
    }
    
    try {
      const columns = [
        { header: 'القطاع', key: 'sector', width: 15, type: 'string' as const },
        { header: 'اسم العميل', key: 'name', width: 25, type: 'string' as const },
        { header: 'رقم الجوال', key: 'customerPhone', width: 15, type: 'string' as const },
        { header: 'الموقع', key: 'customerLocation', width: 25, type: 'string' as const },
        { header: 'النتيجة/ملاحظات', key: 'notes', width: 20, type: 'string' as const },
        { header: 'عدد الزفات', key: 'quantity', width: 10, type: 'number' as const },
        { header: 'نوع الوايت', key: 'type', width: 15, type: 'string' as const },
        { header: 'إجمالي المبلغ', key: 'totalPrice', width: 18, type: 'currency' as const },
        { header: 'خصم المدير', key: 'managerDiscount', width: 15, type: 'currency' as const },
        { header: `النسبة الربحية (${profitRatio * 100}%)`, key: 'profitRatioValue', width: 18, type: 'currency' as const },
        { header: 'صافي الربح', key: 'netPrice', width: 18, type: 'currency' as const },
        { header: `مبلغ التوريد (${(1 - profitRatio) * 100}%)`, key: 'supplyPrice', width: 18, type: 'currency' as const },
        { header: 'التاريخ', key: 'date', width: 15, type: 'string' as const },
        { header: 'رقم التوريد', key: 'id', width: 12, type: 'string' as const }
      ];

      const res = await ExportService.exportToExcel(
        filteredOrders,
        columns,
        {
          title: 'تقرير التوريدات التفصيلي (نموذج معتمد)',
          filename: `تقرير_توريدات_${new Date().toISOString().split('T')[0]}`,
          appName,
          currency,
          exportDetails: getExportMetadata(),
          isShare,
          onProgress: (p) => setExportProgress(p)
        }
      );

      addLog('تصدير تقرير', `تصدير تقرير إكسل احترافي لعدد ${filteredOrders.length} طلب`);
      if (isShare) {
        setPreparedShare({
          file: res.file,
          text: res.text,
          title: 'تقرير التوريدات التفصيلي (نموذج معتمد)',
          type: 'excel'
        });
      } else {
        addToast('تم تصدير ملف إكسل الاحترافي بنجاح');
      }
    } catch (err) {
      addToast('فشل تصدير التقرير', 'error');
      setIsPreparedModalOpen(false);
    } finally {
      setIsExporting(false);
    }
  };

  const exportCSV = async (isShare: boolean = false) => {
    if (filteredOrders.length === 0) return addToast('لا توجد بيانات للتصدير', 'error');
    if (isShare) {
      setIsPreparedModalOpen(true);
      setPreparedShare(null);
    } else {
      setIsExporting(true);
    }
    
    try {
      const columns = [
        { header: 'العميل', key: 'name' },
        { header: 'رقم الجوال', key: 'customerPhone' },
        { header: 'الموقع', key: 'customerLocation' },
        { header: 'التاريخ', key: 'date' },
        { header: 'القطاع', key: 'sector' },
        { header: 'النوع', key: 'type' },
        { header: 'الكمية (الزفات)', key: 'quantity' },
        { header: 'المنجز', key: 'completedQty' },
        { header: 'الإجمالي', key: 'totalPrice' },
        { header: 'خصم المدير', key: 'managerDiscount' },
        { header: `قيمة النسبة الربحية (${profitRatio * 100}%)`, key: 'profitRatioValue' },
        { header: 'الصافي', key: 'netPrice' },
        { header: 'الحالة', key: 'status' }
      ];

      const res = await ExportService.exportToCSV(filteredOrders, columns, `report_${new Date().toISOString().split('T')[0]}`, isShare, appName);
      addLog('تصدير تقرير', `تصدير تقرير CSV لعدد ${filteredOrders.length} طلب`);
      if (isShare) {
        setPreparedShare({
          file: res.file,
          text: res.text,
          title: `report_${new Date().toISOString().split('T')[0]}`,
          type: 'csv'
        });
      } else {
        addToast('تم تصدير ملف CSV بنجاح');
      }
    } catch (err) {
      addToast('فشل تصدير CSV', 'error');
      setIsPreparedModalOpen(false);
    } finally {
      setIsExporting(false);
    }
  };

  const exportPDF = async (isShare: boolean = false) => {
    addToast('بدء التصدير...');
    if (sortedOrders.length === 0) return addToast('لا توجد بيانات للتصدير', 'error');
    if (isShare) {
      setIsPreparedModalOpen(true);
      setPreparedShare(null);
    } else {
      setIsExporting(true);
    }
    
    try {
      const pdfColumns = [
        { header: 'الاسم', dataKey: 'name' },
        { header: 'القطاع', dataKey: 'sector' },
        { header: 'زفات', dataKey: 'quantity' },
        { header: 'إجمالي', dataKey: 'totalPrice' },
        { header: 'الصافي', dataKey: 'netPrice' },
        { header: 'الحالة', dataKey: 'status' },
        { header: 'التاريخ', dataKey: 'date' },
      ];

      const data = sortedOrders.map(o => ({
        ...o,
        totalPrice: formatNum(o.totalPrice, currency),
        netPrice: formatNum(o.netPrice || 0, currency),
      }));

      const res = await PdfExportService.generateTableReport({
        title: 'تقرير التوريدات والحلول المالية المعتمد',
        filename: `تقرير_توريدات_${new Date().toISOString().split('T')[0]}`,
        appName,
        columns: pdfColumns,
        data,
        exportDetails: getExportMetadata(),
        stats: [
          { label: 'إجمالي المبيعات', value: formatNum(reportStats.total, currency) },
          { label: 'الصافي المالي', value: formatNum(reportStats.net, currency) },
          { label: 'إجمالي الزفات', value: reportStats.totalZafat },
          { label: 'عدد الطلبات', value: reportStats.count },
        ],
        primaryColor,
        orientation: 'l',
        isShare
      });

      addLog('تصدير تقرير', `تصدير تقرير PDF لعدد ${sortedOrders.length} طلب`);
      if (isShare) {
        setPreparedShare({
          file: res.file,
          text: res.text,
          title: 'تقرير التوريدات والحلول المالية المعتمد',
          type: 'pdf'
        });
      } else {
        addToast('تم تصدير التقرير بنجاح');
      }
    } catch (err: any) {
      console.error('PDF Export Error:', err);
      addToast('فشل تصدير PDF', 'error');
      setIsPreparedModalOpen(false);
    } finally {
      setIsExporting(false);
    }
  };

  const exportSummaryPDF = async (isShare: boolean = false) => {
    addToast('بدء التصدير...');
    if (sortedOrders.length === 0) return addToast('لا توجد بيانات للتصدير', 'error');
    if (isShare) {
      setIsPreparedModalOpen(true);
      setPreparedShare(null);
    } else {
      setIsExporting(true);
    }
    
    try {
      const summaryStats = [
        { label: 'إجمالي المبيعات', value: formatNum(reportStats.total, currency) },
        { label: 'الصافي المالي', value: formatNum(reportStats.net, currency) },
        { label: 'التوريد', value: formatNum(reportStats.totalSupply, currency) },
        { label: 'إجمالي الزفات', value: reportStats.totalZafat },
        { label: 'عدد الطلبات', value: reportStats.count },
        { label: 'نسبة النجاح', value: `${Math.round((reportStats.completed / (reportStats.count || 1)) * 100)}%` },
      ];

      const res = await PdfExportService.generateTableReport({
        title: 'ملخص التقرير المالي والأداء',
        filename: `تقرير_ملخص_${new Date().toISOString().split('T')[0]}`,
        appName,
        columns: [
          { header: 'القطاع', dataKey: 'sector' },
          { header: 'إجمالي المبيعات', dataKey: 'total' },
        ],
        data: Object.entries(reportStats.sectorBreakdown).map(([sector, total]) => ({
          sector,
          total: formatNum(total, currency)
        })),
        exportDetails: getExportMetadata(),
        stats: summaryStats,
        primaryColor,
        orientation: 'p',
        isShare
      });

      addLog('تصدير ملخص', `تصدير تقرير ملخص مالي لعدد ${sortedOrders.length} طلب`);
      if (isShare) {
        setPreparedShare({
          file: res.file,
          text: res.text,
          title: 'ملخص التقرير المالي والأداء',
          type: 'pdf'
        });
      } else {
        addToast('تم تصدير ملخص التقرير بنجاح');
      }
    } catch (err: any) {
      console.error('PDF Summary Error:', err);
      addToast('فشل تصدير الملخص', 'error');
      setIsPreparedModalOpen(false);
    } finally {
      setIsExporting(false);
    }
  };

  const exportSummaryExcel = async (isShare: boolean = false) => {
    if (sortedOrders.length === 0) return addToast('لا توجد بيانات للتصدير', 'error');
    if (isShare) {
      setIsPreparedModalOpen(true);
      setPreparedShare(null);
    } else {
      setIsExporting(true);
    }
    
    try {
      const summaryData = [
        { key: 'إجمالي المبيعات', value: reportStats.total, unit: activeCurrency.symbol },
        { key: 'صافي الربح المتوقع', value: reportStats.net, unit: activeCurrency.symbol },
        { key: 'عدد العمليات الإجمالي', value: reportStats.count, unit: 'طلب' },
        { key: 'عدد الطلبات المكتملة', value: reportStats.completed, unit: 'طلب' },
        { key: 'نسبة الإنجاز', value: reportStats.count > 0 ? (reportStats.completed / reportStats.count * 100).toFixed(2) : 0, unit: '%' },
      ];

      const columns = [
        { header: 'البيان الإحصائي', key: 'key', width: 30 },
        { header: 'القيمة', key: 'value', width: 20, type: 'currency' as const },
        { header: 'الوحدة', key: 'unit', width: 15 }
      ];

      const res = await ExportService.exportToExcel(
        summaryData,
        columns,
        {
          title: 'الملخص المالي العام',
          filename: `ملخص_مالي_${new Date().toISOString().split('T')[0]}`,
          appName,
          currency,
          isShare
        }
      );

      addLog('تصدير ملخص Excel', `تصدير ملخص مالي إكسل احترافي لعدد ${sortedOrders.length} طلب`);
      if (isShare) {
        setPreparedShare({
          file: res.file,
          text: res.text,
          title: 'الملخص المالي العام',
          type: 'excel'
        });
      } else {
        addToast('تم تصدير ملخص Excel مع التنسيق المتقدم بنجاح');
      }
    } catch (err) {
      addToast('فشل تصدير الملخص المالي', 'error');
      setIsPreparedModalOpen(false);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-28 sm:pb-32">
      {/* 1. Global Header with Title & Quick Report Date Presets */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-[2rem] border border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-black mb-1 flex items-center gap-2 text-slate-800 dark:text-white">
            <FileBarChart className="text-primary" strokeWidth={2.5} /> التقارير المخصصة والتحليلات
          </h2>
          <p className="text-[10px] text-slate-500 font-bold">توليد ومطابقة التقارير، وتتبع كشوفات الاستحقاق والتسوية المعتمدة</p>
        </div>
        
        {/* Quick presets in global header */}
        <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/40 p-1.5 rounded-2xl border dark:border-slate-800 w-full md:w-auto overflow-x-auto">
          <span className="text-[9px] font-black text-slate-400 px-2 whitespace-nowrap">النطاق الزمني:</span>
          {(['today', 'week', 'month', 'year'] as const).map((p) => (
            <button
              key={p}
              onClick={() => applyPreset(p)}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-black transition-all ${
                activePreset === p 
                ? 'text-white shadow-sm' 
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              style={{
                backgroundColor: activePreset === p ? primaryColor : undefined,
                boxShadow: activePreset === p ? `0 2px 6px 0 ${primaryColor}20` : undefined,
              }}
            >
              {p === 'today' ? 'يومي' : p === 'week' ? 'أسبوعي' : p === 'month' ? 'شهري' : 'سنوي'}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Unified Luxury Tab Navigation */}
      <div className="sticky top-0 z-40 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md pt-2 pb-3 mb-6 border-b border-slate-100 dark:border-slate-800 -mx-2 px-2 sm:mx-0 sm:px-0">
        <div className="grid grid-cols-3 gap-1 sm:gap-2 py-1 w-full">
          {[
            { id: 'financial' as const, label: 'الاستحقاق المالي', icon: CreditCard, subtitle: 'التسويات والمناقلات' },
            { id: 'charts' as const, label: 'الرسوم والتحليلات', icon: FileBarChart, subtitle: 'الأداء والقطاعات' },
            { id: 'records' as const, label: 'سجلات التوريد التفصيلية', icon: FileSpreadsheet, subtitle: 'الفلاتر والجدول الذكي' }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-2 sm:py-2.5 rounded-2xl text-[10px] sm:text-xs font-black transition-all duration-300 outline-none w-full text-center ${
                  isActive 
                    ? 'text-white scale-[1.03]' 
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/40 dark:hover:bg-slate-800'
                }`}
                style={{
                  backgroundColor: isActive ? primaryColor : undefined,
                  boxShadow: isActive ? `0 4px 14px 0 ${primaryColor}40` : undefined
                }}
              >
                <Icon size={16} strokeWidth={2.5} className="flex-shrink-0" />
                <span className="truncate">{tab.label}</span>
                <span className={`hidden md:inline text-[8px] font-bold opacity-80 ${isActive ? 'text-white' : 'text-slate-400 dark:text-slate-500'}`}>{tab.subtitle}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Export Loader Overlay */}
      <AnimatePresence>
        {isExporting && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md z-[200] flex items-center justify-center p-6 text-center"
          >
            <div className="max-w-xs w-full space-y-6">
              <div className="relative w-24 h-24 mx-auto">
                 <RotateCw className="w-full h-full text-primary animate-spin opacity-20" />
                 <div className="absolute inset-0 flex items-center justify-center">
                    <FileDown className="text-primary animate-bounce" size={32} />
                 </div>
              </div>
              <div>
                <h3 className="text-lg font-black mb-2">جاري تجهيز التقرير...</h3>
                <p className="text-xs text-slate-500">نقوم بتنسيق البيانات وتطبيق القواعد المالية الاحترافية</p>
              </div>
              
              {exportProgress > 0 && (
                <div className="space-y-2">
                  <div className="flex justify-between text-[10px] font-black uppercase tracking-tighter">
                    <span>نسبة الإنجاز</span>
                    <span>{exportProgress}%</span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <motion.div 
                      className="h-full bg-primary"
                      initial={{ width: 0 }}
                      animate={{ width: `${exportProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. Render Content Based on Active Tab with Transitions */}
      <AnimatePresence mode="wait">
        {activeTab === 'financial' && (
          <motion.div
            key="financial"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-6"
          >
            {/* Financial Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
              <div className="bg-primary/10 p-4 rounded-3xl border border-primary/20 text-center">
                <div className="text-[10px] text-primary font-bold mb-1">إجمالي القيمة</div>
                <div className="text-xl font-black text-primary">{formatNum(reportStats.total, currency)}</div>
              </div>
              <div className="bg-amber-500/10 p-4 rounded-3xl border border-amber-500/20 text-center">
                <div className="text-[10px] text-amber-600 font-bold mb-1">إجمالي الاستحقاق</div>
                <div className="text-xl font-black text-amber-600">{formatNum(reportStats.net, currency)}</div>
              </div>
              <div className="bg-indigo-500/10 p-4 rounded-3xl border border-indigo-500/20 text-center">
                <div className="text-[10px] text-indigo-600 font-bold mb-1">صافي التوريد</div>
                <div className="text-xl font-black text-indigo-600">{formatNum(reportStats.totalSupply, currency)}</div>
              </div>
              <div className="bg-blue-500/10 p-4 rounded-3xl border border-blue-500/20 text-center">
                <div className="text-[10px] text-blue-600 font-bold mb-1">عدد العمليات</div>
                <div className="text-xl font-black text-blue-600">{reportStats.count}</div>
              </div>
              <div className="bg-purple-500/10 p-4 rounded-3xl border border-purple-500/20 text-center">
                <div className="text-[10px] text-purple-600 font-bold mb-1">المكتملة</div>
                <div className="text-xl font-black text-purple-600">{reportStats.completed}</div>
              </div>
              <div className="bg-rose-500/10 p-4 rounded-3xl border border-rose-500/20 text-center">
                <div className="text-[10px] text-rose-600 font-bold mb-1">الملغاة</div>
                <div className="text-xl font-black text-rose-600">{reportStats.cancelled}</div>
              </div>
            </div>

            {/* Financial Breakdown / Entitlement Analysis Section */}
            <div className="bg-white dark:bg-slate-900 p-8 rounded-[3rem] shadow-sm border border-slate-100 dark:border-slate-800 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 rounded-full blur-3xl -mr-32 -mt-32"></div>
              
              <div className="relative z-10 space-y-8">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                  <div>
                    <h3 className="text-xl font-black flex items-center gap-3 text-slate-900 dark:text-white">
                      <FileBarChart className="text-primary" /> كشف الاستحقاق المتكامل (Integrated Entitlement Statement)
                    </h3>
                    <p className="text-[10px] text-slate-500 mt-1 font-bold">تقرير تفصيلي لصافي العمولات والاستحقاقات الإدارية والتشغيلية</p>
                  </div>
                  <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700">
                    <span className="text-[10px] font-black text-slate-500 uppercase block mb-1">كود المراجعة</span>
                    <span className="text-xs font-mono font-bold tracking-widest text-primary">ENT-{new Date().getFullYear()}-{Math.floor(Math.random()*10000)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="lg:col-span-2 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-6 bg-slate-50 dark:bg-slate-800 rounded-[2rem] border border-slate-100 dark:border-slate-700">
                        <div className="text-[9px] font-black text-slate-500 uppercase mb-2">إجمالي المطالبات المحاسبية</div>
                        <div className="text-2xl font-black text-slate-900 dark:text-white">{formatNum(reportStats.total, currency)}</div>
                        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700 text-[9px] text-slate-500">
                          تمثل 100% من سيولة العمليات قبل الاستقطاع.
                        </div>
                      </div>
                      <div className="p-6 bg-slate-50 dark:bg-slate-800 rounded-[2rem] border border-slate-100 dark:border-slate-700">
                        <div className="text-[9px] font-black text-slate-500 uppercase mb-2">الاستحقاق الإداري النظري</div>
                        <div className="text-2xl font-black text-amber-600 dark:text-amber-500">{formatNum(reportStats.totalProfitValue, currency)}</div>
                        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700 text-[9px] text-slate-500">
                          بناءً على النسبة المعيارية ({Math.round(profitRatio * 100)}%).
                        </div>
                      </div>
                    </div>

                    <div className="p-6 bg-slate-100 dark:bg-slate-800 rounded-[2rem] border border-slate-200 dark:border-slate-700 space-y-4">
                      <div className="flex justify-between items-center text-xs font-bold">
                        <span className="text-slate-500 dark:text-slate-400">تحليل الخصومات والمناقلات:</span>
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between text-xs text-slate-900 dark:text-slate-100">
                          <span className="text-slate-500">إجمالي خصومات المدير:</span>
                          <span className="text-rose-600 dark:text-rose-400 font-black">-{formatNum(reportStats.total - reportStats.totalSupply - reportStats.totalProfitValue, currency)}</span>
                        </div>
                        <div className="flex justify-between text-xs text-slate-900 dark:text-slate-100">
                          <span className="text-slate-500">تكلفة التوريد والزفات:</span>
                          <span className="text-indigo-600 dark:text-indigo-400 font-black">-{formatNum(reportStats.totalSupply, currency)}</span>
                        </div>
                      </div>
                      <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                        <span className="text-sm font-black text-primary uppercase">الاستحقاق الصافي النهائي:</span>
                        <span className="text-2xl font-black text-primary underline decoration-primary/30 decoration-4 underline-offset-8">{formatNum(reportStats.net, currency)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-primary/10 rounded-[2rem] p-8 border border-primary/20 flex flex-col justify-between relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-5">
                      <ShieldCheck size={120} />
                    </div>
                    <div className="relative z-10">
                      <h4 className="text-xs font-black text-primary uppercase mb-6 flex items-center gap-2 italic">
                        <Info size={14} /> حالة النزاهة المالية
                      </h4>
                      <div className="space-y-6">
                        <div>
                          <div className="text-[10px] font-bold text-slate-500 mb-2">معدل الاستحقاق الفعلي</div>
                          <div className="text-3xl font-black text-slate-900 dark:text-white">{Math.round((reportStats.net / (reportStats.total || 1)) * 100)}%</div>
                        </div>
                        <div className="space-y-2">
                          <div className="flex justify-between text-[10px] font-bold">
                            <span className="text-slate-400">تطابق الحسابات</span>
                            <span className="text-primary">مؤمنة</span>
                          </div>
                          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: '100%' }}
                              className="h-full bg-primary"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-700 relative z-10">
                      <p className="text-[9px] text-slate-500 leading-relaxed italic">
                        هذا الكشف يعتبر مستند استحقاق داخلي يوضح المبالغ المستحقة للإدارة بعد تصفية الخصومات وتكاليف التوريد.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Space reservation for floating bar */}
            <div className="h-4" />
          </motion.div>
        )}

        {activeTab === 'charts' && (
          <motion.div
            key="charts"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-6"
          >
            {/* Stats Summary Panel */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <ReportStatCard label="إجمالي الفواتير الصادرة" value={reportStats.count} icon={<Hash size={16} strokeWidth={2.5}/>} />
              <ReportStatCard label="قيمة المبيعات المحققة" value={formatNum(reportStats.total, currency)} color="text-primary" />
              <ReportStatCard label="صافي الربح التقديري" value={formatNum(reportStats.net, currency)} color="text-amber-600" />
              <ReportStatCard label="طلبات التوريد المنجزة" value={reportStats.completed} icon={<CircleCheck size={16} strokeWidth={2.5}/>} color="text-emerald-600" />
            </div>

            {/* Visual Analytics Charts Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white dark:bg-slate-900 p-6 rounded-[2rem] border shadow-sm flex flex-col h-full">
                  <h4 className="text-xs font-black mb-4 text-center text-slate-800 dark:text-slate-100">توزيع المبيعات حسب القطاعات</h4>
                  <div className="flex-1 min-h-[220px]">
                    <Doughnut 
                      data={{
                        labels: Object.keys(reportStats.sectorBreakdown),
                        datasets: [{
                          data: Object.values(reportStats.sectorBreakdown),
                          backgroundColor: ['#0D9488', '#2563EB', '#4F46E5', '#7C3AED'],
                          borderWidth: 0
                        }]
                      }}
                      options={{ maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { font: { family: 'Tajawal', size: 10 } } } } }}
                    />
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-6 rounded-[2rem] border shadow-sm flex flex-col h-full">
                  <h4 className="text-xs font-black mb-4 text-center text-slate-800 dark:text-slate-100">أداء الأنواع (صغير/كبير)</h4>
                  <div className="flex-1 min-h-[220px]">
                    <Bar 
                      data={{
                        labels: Object.keys(reportStats.typeBreakdown),
                        datasets: [{
                          label: 'المبيعات',
                          data: Object.values(reportStats.typeBreakdown),
                          backgroundColor: primaryColor,
                          borderRadius: 8
                        }]
                      }}
                      options={{ maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { font: { size: 8 } } }, x: { ticks: { font: { size: 10 } } } } }}
                    />
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-6 rounded-[2rem] border shadow-sm flex flex-col h-full">
                  <h4 className="text-xs font-black mb-4 text-center text-slate-800 dark:text-slate-100">طرق الدفع المفضلة</h4>
                  <div className="flex-1 min-h-[220px]">
                    <Doughnut 
                      data={{
                        labels: Object.keys(reportStats.paymentBreakdown),
                        datasets: [{
                          data: Object.values(reportStats.paymentBreakdown),
                          backgroundColor: ['#F59E0B', '#10B981', '#3B82F6'],
                          borderWidth: 0
                        }]
                      }}
                      options={{ maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { font: { family: 'Tajawal', size: 10 } } } } }}
                    />
                  </div>
                </div>
            </div>

            {/* Top 10 Customers & Period Comparison Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Top 10 Customers Box */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
                <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                  <Boxes className="text-primary" size={18} /> كبار العملاء (Top 10 Customers)
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-black">
                        <th className="p-2.5">العميل</th>
                        <th className="p-2.5">الطلبات</th>
                        <th className="p-2.5">الإيرادات</th>
                        <th className="p-2.5">صافي الربح</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {topCustomersAnalytics.byRevenue.map((c, i) => (
                        <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-2.5 font-black text-slate-800 dark:text-slate-100">{i + 1}. {c.name}</td>
                          <td className="p-2.5 font-bold text-slate-500">{c.count} طلبات</td>
                          <td className="p-2.5 font-black text-primary">{formatNum(c.revenue, currency)}</td>
                          <td className="p-2.5 font-black text-emerald-600">{formatNum(c.profit, currency)}</td>
                        </tr>
                      ))}
                      {topCustomersAnalytics.byRevenue.length === 0 && (
                        <tr><td colSpan={4} className="p-4 text-center text-slate-400">لا توجد بيانات عملاء كافية</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Comparative Analytics Box */}
              <div className="bg-white dark:bg-slate-900 p-6 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
                <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                  <ArrowLeftRight className="text-primary" size={18} /> التحليل المقارن للفترات (Period Comparisons)
                </h4>
                
                <div className="space-y-3 text-xs">
                  {/* Current Month vs Previous Month */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex justify-between items-center">
                    <div>
                      <div className="font-black text-slate-800 dark:text-slate-100">الشهر الحالي مقارنة بالشهر السابق</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        الحالي: {formatNum(comparisons.currentMonthSales, currency)} | السابق: {formatNum(comparisons.prevMonthSales, currency)}
                      </div>
                    </div>
                    <div className={`font-black text-sm px-3 py-1 rounded-xl ${
                      comparisons.monthVsPrevMonthGrowth === null ? 'bg-slate-100 text-slate-500' :
                      comparisons.monthVsPrevMonthGrowth >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                    }`}>
                      {comparisons.monthVsPrevMonthGrowth === null ? 'لا توجد مقارنة' : `${comparisons.monthVsPrevMonthGrowth >= 0 ? '+' : ''}${comparisons.monthVsPrevMonthGrowth.toFixed(1)}%`}
                    </div>
                  </div>

                  {/* Current Month vs Same Month Last Year */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex justify-between items-center">
                    <div>
                      <div className="font-black text-slate-800 dark:text-slate-100">الشهر الحالي مقارنة بنفس الشهر العام الماضي</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        الحالي: {formatNum(comparisons.currentMonthSales, currency)} | الماضي: {formatNum(comparisons.sameMonthLastYearSales, currency)}
                      </div>
                    </div>
                    <div className={`font-black text-sm px-3 py-1 rounded-xl ${
                      comparisons.monthVsLastYearGrowth === null ? 'bg-slate-100 text-slate-500' :
                      comparisons.monthVsLastYearGrowth >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                    }`}>
                      {comparisons.monthVsLastYearGrowth === null ? 'لا توجد بيانات سنة سابقة' : `${comparisons.monthVsLastYearGrowth >= 0 ? '+' : ''}${comparisons.monthVsLastYearGrowth.toFixed(1)}%`}
                    </div>
                  </div>

                  {/* Current Year vs Previous Year */}
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex justify-between items-center">
                    <div>
                      <div className="font-black text-slate-800 dark:text-slate-100">السنة الحالية مقارنة بالسنة السابقة</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        الحالي: {formatNum(comparisons.currentYearSales, currency)} | السابق: {formatNum(comparisons.prevYearSales, currency)}
                      </div>
                    </div>
                    <div className={`font-black text-sm px-3 py-1 rounded-xl ${
                      comparisons.yearVsPrevYearGrowth === null ? 'bg-slate-100 text-slate-500' :
                      comparisons.yearVsPrevYearGrowth >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                    }`}>
                      {comparisons.yearVsPrevYearGrowth === null ? 'لا توجد بيانات سنة سابقة' : `${comparisons.yearVsPrevYearGrowth >= 0 ? '+' : ''}${comparisons.yearVsPrevYearGrowth.toFixed(1)}%`}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeTab === 'records' && (
          <motion.div
            key="records"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-6"
          >
            {/* Advanced Filters Card */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-[2rem] shadow-sm border border-slate-150 dark:border-slate-800 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="lg:col-span-2">
                  <label className="block text-[10px] font-bold mb-2 text-slate-500">بحث سريع (الاسم، رقم الطلب، ملاحظات)</label>
                  <div className="relative group">
                    <Search className={`absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${searchTerm ? 'text-primary' : 'text-slate-400'}`} size={16} />
                    <input 
                      type="text" 
                      placeholder="ابحث هنا..."
                      className={`w-full p-3 bg-slate-50 dark:bg-slate-800 border rounded-2xl outline-none transition-all text-sm pr-10 ${searchTerm ? 'border-primary ring-2 ring-primary/10' : 'focus:border-primary'}`}
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                    />
                    {searchTerm && (
                      <button 
                        onClick={() => setSearchTerm('')}
                        className="absolute right-10 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors text-slate-400"
                      >
                        <X size={14} />
                      </button>
                    )}
                    {searchTerm && (
                      <div className="absolute -top-2 -right-2 bg-primary text-white text-[8px] px-2 py-0.5 rounded-full font-black animate-bounce">
                        نشط
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold mb-2 text-slate-500">من تاريخ</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input 
                      type="date" 
                      className="w-full p-3 bg-slate-50 dark:bg-slate-800 border rounded-2xl outline-none focus:border-primary text-sm pr-10"
                      value={dateRange.start}
                      onChange={e => { setDateRange({ ...dateRange, start: e.target.value }); setActivePreset('custom'); }}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold mb-2 text-slate-500">إلى تاريخ</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input 
                      type="date" 
                      className="w-full p-3 bg-slate-50 dark:bg-slate-800 border rounded-2xl outline-none focus:border-primary text-sm pr-10"
                      value={dateRange.end}
                      onChange={e => { setDateRange({ ...dateRange, end: e.target.value }); setActivePreset('custom'); }}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold mb-2 text-slate-500">العميل المحدد</label>
                  <select 
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border rounded-2xl outline-none focus:border-primary text-sm appearance-none cursor-pointer"
                    value={filterCustomer}
                    onChange={e => setFilterCustomer(e.target.value)}
                  >
                    <option value="">جميع العملاء</option>
                    {uniqueCustomers.map(name => <option key={name} value={name}>{name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold mb-2 text-slate-500">رقم الجوال للعميل</label>
                  <input 
                    type="text"
                    placeholder="بحث برقم الجوال..."
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border rounded-2xl outline-none focus:border-primary text-sm"
                    value={filterPhone}
                    onChange={e => setFilterPhone(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold mb-2 text-slate-500">قطاع التوريد</label>
                  <select 
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border rounded-2xl outline-none focus:border-primary text-sm appearance-none cursor-pointer"
                    value={filterSector}
                    onChange={e => setFilterSector(e.target.value as Sector | '')}
                  >
                    <option value="">جميع القطاعات</option>
                    <option value="المنزلي">المنزلي</option>
                    <option value="التجاري">التجاري</option>
                    <option value="مؤسسة شركات">مؤسسة شركات</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold mb-2 text-slate-500">حالة التوريد</label>
                  <select 
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border rounded-2xl outline-none focus:border-primary text-sm appearance-none cursor-pointer"
                    value={filterStatus}
                    onChange={e => setFilterStatus(e.target.value as OrderStatus | '')}
                  >
                    <option value="">جميع الحالات</option>
                    <option value="مكتمل">مكتمل</option>
                    <option value="قيد الانتظار">قيد الانتظار</option>
                    <option value="ملغى">ملغى</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Warning Message */}
            {sortedOrders.length > 200 && (
              <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 p-4 rounded-2xl flex items-start gap-3">
                <div className="p-2 bg-amber-100 dark:bg-amber-900/50 rounded-xl text-amber-600">
                  <OctagonAlert size={20} strokeWidth={2.5} />
                </div>
                <div>
                  <div className="text-sm font-black text-amber-800 dark:text-amber-200 mb-1">تنبيه: حجم بيانات كبير</div>
                  <p className="text-[10px] text-amber-700 dark:text-amber-400">لقد اخترت {filteredOrders.length} سجل. تصدير PDF لعدد كبير من السجلات قد يستغرق وقتاً طويلاً أو يسبب ثقلاً في المتصفح. يفضل استخدام تصدير EXCEL للبيانات الضخمة.</p>
                </div>
              </div>
            )}

            {/* Advanced Data Grid Table */}
            <div className="bg-white dark:bg-slate-900 rounded-[2rem] shadow-sm border border-slate-100 dark:border-slate-800/50 overflow-hidden relative">
              <div className="max-h-[600px] overflow-auto scroll-smooth custom-scrollbar">
                <table className="w-full border-collapse text-right text-xs">
                  <thead className="sticky top-0 z-30 bg-slate-50 dark:bg-slate-800">
                    <tr className="border-b border-slate-100 dark:border-slate-700">
                      <HeaderCell label="#" icon={<Hash size={12}/>} isFirst />
                      <HeaderCell label="الاسم / العميل" sortKey="name" sortConfig={sortConfig} onSort={handleSort} />
                      <HeaderCell label="القطاع" sortKey="sector" sortConfig={sortConfig} onSort={handleSort} />
                      <HeaderCell label="النوع" sortKey="type" sortConfig={sortConfig} onSort={handleSort} />
                      <HeaderCell label="عدد الزفات" sortKey="quantity" sortConfig={sortConfig} onSort={handleSort} />
                      <HeaderCell label="إجمالي المبلغ" sortKey="totalPrice" sortConfig={sortConfig} onSort={handleSort} />
                      <HeaderCell label="الصافي" sortKey="netPrice" sortConfig={sortConfig} onSort={handleSort} />
                      <HeaderCell label="الرسوم" sortKey="supplyPrice" sortConfig={sortConfig} onSort={handleSort} />
                      <HeaderCell label="الحالة" sortKey="status" sortConfig={sortConfig} onSort={handleSort} />
                      <HeaderCell label="التاريخ" sortKey="date" sortConfig={sortConfig} onSort={handleSort} />
                      <HeaderCell label="الملاحظات" isLast />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sortedOrders.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-24 text-center">
                          <div className="flex flex-col items-center gap-4 text-slate-400">
                            <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-full">
                              <Search size={32} strokeWidth={1.5} />
                            </div>
                            <p className="text-sm font-bold">لا توجد سجلات مطابقة</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      sortedOrders.map((o, idx) => (
                        <motion.tr 
                          key={o.id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="group hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
                          onClick={() => setSelectedOrder(o)}
                        >
                          <td className="p-4 text-[10px] text-slate-300 font-mono">#{o.id}</td>
                          <td className="p-4">
                            <div className="font-black text-slate-800 dark:text-slate-100 text-sm group-hover:text-primary transition-colors whitespace-nowrap">{o.name}</div>
                            {o.customerPhone && <div className="text-[10px] text-slate-500 font-mono mt-1" dir="ltr">{o.customerPhone}</div>}
                          </td>
                          <td className="p-4 text-xs font-bold text-slate-500">
                            <div>{o.sector}</div>
                            {o.customerLocation && <div className="text-[9px] text-blue-500 mt-1 max-w-[100px] truncate" title={o.customerLocation}>{o.customerLocation}</div>}
                          </td>
                          <td className="p-4">
                             <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full text-[10px] font-black">{o.type}</span>
                          </td>
                          <td className="p-4 text-sm font-black text-center">{o.quantity}</td>
                          <td className="p-4 font-black text-sm">{formatNum(o.totalPrice, currency)}</td>
                          <td className="p-4 font-bold text-xs text-rose-500">
                             {o.managerDiscount ? formatNum(o.managerDiscount, currency) : '-'}
                          </td>
                          <td className="p-4 font-black text-sm text-emerald-600">
                             {formatNum(o.netPrice || 0, currency)}
                          </td>
                          <td className="p-4 font-black text-sm text-primary">
                             {formatNum(o.supplyPrice || 0, currency)}
                          </td>
                          <td className="p-4 whitespace-nowrap">
                             <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-tighter ${getStatusBadgeClass(o.status)}`}>
                               {o.status}
                             </span>
                          </td>
                          <td className="p-4 text-[10px] font-bold text-slate-400 whitespace-nowrap">{o.date}</td>
                          <td className="p-4 text-[10px] text-slate-400 max-w-[150px] truncate">{o.notes || '-'}</td>
                        </motion.tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Dynamic Action Footer */}
              <div className="p-4 bg-slate-50/50 dark:bg-slate-800/30 border-t flex flex-col sm:flex-row items-center justify-between gap-4">
                 <div className="text-[10px] font-black text-slate-400 flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></div>
                    تم عرض {sortedOrders.length} سجل مالي معتمد
                 </div>
                 <div className="flex flex-wrap justify-end gap-x-6 gap-y-2 w-full sm:w-auto">
                    <div className="flex flex-col items-end">
                      <span className="text-[8px] text-slate-400 uppercase font-black tracking-widest">إجمالي الزفات</span>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200">{reportStats.totalZafat}</span>
                    </div>
                    <div className="flex flex-col items-end border-r dark:border-slate-800 pr-4">
                      <span className="text-[8px] text-slate-400 uppercase font-black tracking-widest">إجمالي المبيعات</span>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200">{formatNum(reportStats.total, currency)}</span>
                    </div>
                    <div className="flex flex-col items-end border-r dark:border-slate-800 pr-4">
                      <span className="text-[8px] text-emerald-600 uppercase font-black tracking-widest">الصافي ({profitRatio * 100}%)</span>
                      <span className="text-xs font-black text-emerald-600">{formatNum(reportStats.net, currency)}</span>
                    </div>
                    <div className="flex flex-col items-end border-r dark:border-slate-800 pr-4">
                      <span className="text-[8px] text-primary uppercase font-black tracking-widest">التوريد ({(1 - profitRatio) * 100}%)</span>
                      <span className="text-xs font-black text-primary">{formatNum(reportStats.totalSupply, currency)}</span>
                    </div>
                 </div>
              </div>
            </div>

            {/* Space reservation for floating bar */}
            <div className="h-4" />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {selectedOrder && (
          <div className="fixed inset-0 bg-black/60 z-[100] backdrop-blur-sm flex items-center justify-center p-6" dir="rtl">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-[2.5rem] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              {/* Header */}
              <div className="bg-primary p-6 text-white flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="bg-white/20 p-2 rounded-xl">
                    <FileText size={24} />
                  </div>
                  <div>
                    <h3 className="font-black text-lg">تفاصيل الطلب</h3>
                    <p className="text-[10px] opacity-80">رقم المرجع: #{selectedOrder.id}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedOrder(null)}
                  className="bg-white/20 p-2 rounded-full hover:bg-white/30 transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Content */}
              <div className="p-8 overflow-y-auto space-y-6 custom-scrollbar">
                <div className="grid grid-cols-2 gap-4">
                  <DetailItem icon={<Info size={16} />} label="اسم العميل" value={selectedOrder.name} />
                  <DetailItem icon={<Calendar size={16} />} label="التاريخ" value={selectedOrder.date} />
                  {selectedOrder.customerPhone && <DetailItem icon={<Info size={16} />} label="الجوال" value={selectedOrder.customerPhone} />}
                  {selectedOrder.customerLocation && <DetailItem icon={<Info size={16} />} label="الموقع" value={selectedOrder.customerLocation} />}
                  <DetailItem icon={<Truck size={16} />} label="القطاع" value={selectedOrder.sector} />
                  <DetailItem icon={<FileText size={16} />} label="نوع الصهريج" value={selectedOrder.type} />
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/50 p-6 rounded-[2rem] space-y-4">
                  <div className="flex justify-between items-center pb-4 border-b border-slate-200 dark:border-slate-700">
                    <span className="text-xs text-slate-500 font-bold">حالة الطلب</span>
                    <span className={`px-3 py-1 rounded-full text-xs font-black ${getStatusBadgeClass(selectedOrder.status)}`}>
                      {selectedOrder.status}
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">الكمية المطلوبة</span>
                      <span className="font-bold">{selectedOrder.quantity || 1}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">الكمية المنجزة</span>
                      <span className="font-bold text-emerald-500">{selectedOrder.completedQty || 0}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-500">طريقة الدفع</span>
                      <div className="flex items-center gap-1 font-bold">
                        <CreditCard size={14} className="text-slate-400" />
                        {selectedOrder.paymentMethod || 'نقداً'}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                    <span className="text-sm font-black">إجمالي القيمة</span>
                    <span className="text-xl font-black text-primary">{formatNum(selectedOrder.totalPrice, currency)}</span>
                  </div>
                </div>

                {selectedOrder.notes && (
                  <div className="bg-blue-50 dark:bg-blue-900/20 p-5 rounded-3xl">
                    <div className="flex items-center gap-2 mb-2 text-blue-600 dark:text-blue-400 font-black text-xs">
                      <Info size={16} /> ملاحظات إضافية
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 italic">
                      "{selectedOrder.notes}"
                    </p>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-6 bg-slate-50 dark:bg-slate-800 flex gap-3">
                <button 
                  onClick={() => setSelectedOrder(null)}
                  className="flex-1 bg-white dark:bg-slate-900 border text-slate-600 dark:text-slate-400 py-4 rounded-2xl font-black shadow-sm"
                >
                  إغلاق النافذة
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Action Bar Docked Above Bottom Navigation */}
      <div className="fixed bottom-16 left-0 right-0 z-40 px-4 py-2 pointer-events-none" dir="rtl">
        <div className="max-w-4xl mx-auto w-full pointer-events-auto">
          {activeTab === 'financial' && (
            <div className="flex flex-wrap gap-4">
              <div className="flex-1 min-w-[240px] flex gap-1">
                <button 
                  onClick={() => exportSummaryPDF(false)}
                  disabled={isExporting}
                  className="flex-1 bg-primary text-white p-4 rounded-r-[2rem] font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-all shadow-xl shadow-primary/25 disabled:opacity-50 text-xs sm:text-sm"
                >
                  <FileBarChart size={18} className="text-white/80" strokeWidth={2.5} /> ملخص مالي (PDF)
                </button>
                <button 
                  onClick={() => exportSummaryPDF(true)}
                  disabled={isExporting}
                  className="bg-primary/90 text-white p-4 rounded-l-[2rem] hover:bg-primary transition-all shadow-xl shadow-primary/25 disabled:opacity-50"
                  title="مشاركة الملخص"
                >
                  <Share2 size={16} />
                </button>
              </div>
              <div className="flex-1 min-w-[240px] flex gap-1">
                <button 
                  onClick={() => exportSummaryExcel(false)}
                  disabled={isExporting}
                  className="flex-1 bg-indigo-500 text-white p-4 rounded-r-[2rem] font-bold flex items-center justify-center gap-2 hover:bg-indigo-600 transition-all shadow-xl shadow-indigo-500/25 disabled:opacity-50 text-xs sm:text-sm"
                >
                  <FileSpreadsheet size={18} className="text-white" strokeWidth={2.5} /> ملخص الحسابات (Excel)
                </button>
                <button 
                  onClick={() => exportSummaryExcel(true)}
                  disabled={isExporting}
                  className="bg-indigo-500/90 text-white p-4 rounded-l-[2rem] hover:bg-indigo-600 transition-all shadow-xl shadow-indigo-500/25 disabled:opacity-50"
                  title="مشاركة ملخص Excel"
                >
                  <Share2 size={16} />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'records' && (
            <div className="flex flex-wrap gap-4">
              <div className="flex-1 min-w-[240px] flex gap-1">
                <button 
                  onClick={() => exportPDF(false)}
                  disabled={isExporting}
                  className="flex-1 bg-rose-500 text-white p-4 rounded-r-[2rem] font-bold flex items-center justify-center gap-2 hover:bg-rose-600 transition-all shadow-xl shadow-rose-500/25 disabled:opacity-50 text-xs sm:text-sm"
                >
                  <FileText size={18} className="text-white" strokeWidth={2.5} /> تقرير تفصيلي (PDF)
                </button>
                <button 
                  onClick={() => exportPDF(true)}
                  disabled={isExporting}
                  className="bg-rose-500/90 text-white p-4 rounded-l-[2rem] hover:bg-rose-600 transition-all shadow-xl shadow-rose-500/25 disabled:opacity-50"
                  title="مشاركة التقرير"
                >
                  <Share2 size={16} />
                </button>
              </div>
              <div className="flex-1 min-w-[180px] flex gap-1">
                <button 
                  onClick={() => exportExcel(false)}
                  disabled={isExporting}
                  className="flex-1 bg-emerald-500 text-white p-4 rounded-r-[2rem] font-bold flex items-center justify-center gap-2 hover:bg-emerald-600 transition-all shadow-xl shadow-emerald-500/25 disabled:opacity-50 text-xs sm:text-sm"
                >
                  <FileDown size={18} strokeWidth={2.5} /> تفصيلي Excel
                </button>
                <button 
                  onClick={() => exportExcel(true)}
                  disabled={isExporting}
                  className="bg-emerald-500/90 text-white p-4 rounded-l-[2rem] hover:bg-emerald-600 transition-all shadow-xl shadow-emerald-500/25 disabled:opacity-50"
                  title="مشاركة تفصيلي Excel"
                >
                  <Share2 size={16} />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'charts' && (
            <div className="flex flex-wrap gap-4">
              <div className="flex-1 min-w-[240px] flex gap-1">
                <button 
                  onClick={() => exportSummaryPDF(false)}
                  disabled={isExporting}
                  className="flex-1 bg-primary text-white p-4 rounded-r-[2rem] font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-all shadow-xl shadow-primary/25 disabled:opacity-50 text-xs sm:text-sm"
                >
                  <FileBarChart size={18} className="text-white/80" strokeWidth={2.5} /> ملخص مالي (PDF)
                </button>
                <button 
                  onClick={() => exportSummaryPDF(true)}
                  disabled={isExporting}
                  className="bg-primary/90 text-white p-4 rounded-l-[2rem] hover:bg-primary transition-all shadow-xl shadow-primary/25 disabled:opacity-50"
                  title="مشاركة الملخص"
                >
                  <Share2 size={16} />
                </button>
              </div>
              <div className="flex-1 min-w-[240px] flex gap-1">
                <button 
                  onClick={() => exportSummaryExcel(false)}
                  disabled={isExporting}
                  className="flex-1 bg-indigo-500 text-white p-4 rounded-r-[2rem] font-bold flex items-center justify-center gap-2 hover:bg-indigo-600 transition-all shadow-xl shadow-indigo-500/25 disabled:opacity-50 text-xs sm:text-sm"
                >
                  <FileSpreadsheet size={18} className="text-white" strokeWidth={2.5} /> ملخص الحسابات (Excel)
                </button>
                <button 
                  onClick={() => exportSummaryExcel(true)}
                  disabled={isExporting}
                  className="bg-indigo-500/90 text-white p-4 rounded-l-[2rem] hover:bg-indigo-600 transition-all shadow-xl shadow-indigo-500/25 disabled:opacity-50"
                  title="مشاركة ملخص Excel"
                >
                  <Share2 size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <SharePreparedModal
        isOpen={isPreparedModalOpen}
        onClose={() => setIsPreparedModalOpen(false)}
        preparedData={preparedShare}
        addToast={addToast}
      />
    </div>
  );
}


