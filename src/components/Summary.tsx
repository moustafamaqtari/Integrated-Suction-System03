import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Activity, TrendingUp, Calendar, PieChart, Info, FileDown, Share2, FileSpreadsheet, RotateCw, BarChartHorizontal, FileText, X, Check, Save, ShieldCheck } from 'lucide-react';
import { Order, Currency, CURRENCIES } from '../types';
import { formatNum, withOklabCompatibility } from '../utils/helpers';
import { Bar, Doughnut } from 'react-chartjs-2';
import { ExportService } from '../services/exportService';
import { PdfExportService } from '../services/pdfExportService';
import SharePreparedModal from './SharePreparedModal';

interface SummaryProps {
  orders: Order[];
  currency: Currency;
  stats: { count: number, totalAmount: number, totalNet: number, totalSupply: number, monthly: any[] };
  appName: string;
  profitRatio: number;
  appLogo?: string;
  primaryColor?: string;
  addToast?: (msg: string, type?: string) => void;
}

export default function Summary({ orders, currency, stats, appName, profitRatio, appLogo, primaryColor = '#0D9488', addToast }: SummaryProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [exportModal, setExportModal] = useState<{ show: boolean, mode: 'save' | 'share' }>({ show: false, mode: 'save' });
  const [preparedShare, setPreparedShare] = useState<{ file: File; text: string; title: string; type: 'excel' | 'pdf' | 'csv' } | null>(null);
  const [isPreparedModalOpen, setIsPreparedModalOpen] = useState(false);
  const activeCurrency = CURRENCIES.find(c => c.code === currency) || CURRENCIES[0];

  const processedStats = useMemo(() => {
    let ordersCount = stats.count || 0;
    let total = stats.totalAmount || 0;
    let net = stats.totalNet || 0;
    let supply = stats.totalSupply || 0;
    
    let cancelledCount = 0;
    const sectors: { [key: string]: number } = {};
    const types: { [key: string]: number } = {};

    for (let i = 0; i < orders.length; i++) {
        const o = orders[i];
        if (!o) continue;
        sectors[o.sector] = (sectors[o.sector] || 0) + o.totalPrice;
        types[o.type] = (types[o.type] || 0) + o.totalPrice;
        if (o.status === 'ملغى') cancelledCount++;
    }

    const statsData = {
      total: total,
      net: net,
      supply: supply,
      sectors: sectors,
      types: types,
      count: ordersCount,
      cancelledCount: cancelledCount,
      averageOrder: ordersCount > 0 ? total / ordersCount : 0,
      paymentBreakdown: {
        cash: orders.filter(o => {
          const m = (o.paymentMethod || '').trim();
          return m === 'كاش' || m === 'نقدي' || m.includes('كاش') || m.includes('نقدي');
        }).reduce((acc, o) => acc + (o.totalPrice || 0), 0),
        credit: orders.filter(o => {
          const m = (o.paymentMethod || '').trim();
          return m === 'آجل' || m.includes('آجل');
        }).reduce((acc, o) => acc + (o.totalPrice || 0), 0),
        bank: orders.filter(o => {
          const m = (o.paymentMethod || '').trim();
          return m.includes('تحويل') || m.includes('شبكة') || m.includes('بنك');
        }).reduce((acc, o) => acc + (o.totalPrice || 0), 0)
      }
    };

    return statsData;
  }, [stats, orders]);

  const getSummaryTable = () => [
    { key: 'إجمالي قيمة التوريدات', value: processedStats.total, unit: activeCurrency.symbol },
    { key: `إجمالي الصافي (${Math.round(profitRatio * 100)}%)`, value: processedStats.net, unit: activeCurrency.symbol },
    { key: `مبلغ التوريد (${Math.round((1 - profitRatio) * 100)}%)`, value: processedStats.supply, unit: activeCurrency.symbol },
    { key: 'متوسط قيمة الطلب', value: processedStats.averageOrder, unit: activeCurrency.symbol },
    { key: 'إجمالي عدد العمليات', value: processedStats.count, unit: 'عملية' },
    { key: 'عدد العمليات الملغاة', value: processedStats.cancelledCount, unit: 'عملية' }
  ];

  const handleExcelExport = async (isShare: boolean) => {
    if (isShare) {
      setIsPreparedModalOpen(true);
      setPreparedShare(null);
    } else {
      setIsExporting(true);
    }
    setExportModal({ show: false, mode: 'save' });
    try {
      const summaryTable = getSummaryTable();
      const columns = [
        { header: 'البيان', key: 'key', width: 30 },
        { header: 'القيمة', key: 'value', width: 25, type: 'currency' as const },
        { header: 'الوحدة', key: 'unit', width: 15 }
      ];

      const config = {
        title: 'تقرير ملخص الأداء التنفيذي',
        filename: `ملخص_الأداء_${new Date().toISOString().split('T')[0]}`,
        appName,
        currency,
        isShare
      };

      const res = await ExportService.exportToExcel(summaryTable, columns, config);
      if (isShare) {
        setPreparedShare({
          file: res.file,
          text: res.text,
          title: 'تقرير ملخص الأداء التنفيذي',
          type: 'excel'
        });
      } else {
        addToast?.('تم تصدير ملف إكسل بنجاح');
      }
    } catch (err) {
      console.error(err);
      addToast?.('فشل تصدير التقرير', 'error');
      setIsPreparedModalOpen(false);
    } finally {
      setIsExporting(false);
    }
  };

  const handlePDFExport = async (isShare: boolean) => {
    if (isShare) {
      setIsPreparedModalOpen(true);
      setPreparedShare(null);
    } else {
      setIsExporting(true);
    }
    setExportModal({ show: false, mode: 'save' });
    
    try {
      const summaryTable = getSummaryTable();
      const pdfColumns = [
        { header: 'البيان', dataKey: 'key' },
        { header: 'القيمة', dataKey: 'value' },
        { header: 'الوحدة', dataKey: 'unit' },
      ];

      const data = summaryTable.map(row => ({
        ...row,
        value: typeof row.value === 'number' ? formatNum(row.value, currency) : row.value
      }));

      const res = await PdfExportService.generateTableReport({
        title: 'ملخص الأداء التنفيذي والمؤشرات المالية',
        filename: `ملخص_الأداء_${new Date().toISOString().split('T')[0]}`,
        appName,
        columns: pdfColumns,
        data,
        stats: [
          { label: 'إجمالي المبيعات', value: formatNum(processedStats.total, currency) },
          { label: 'صافي الربح', value: formatNum(processedStats.net, currency) },
          { label: 'عدد العمليات', value: processedStats.count },
        ],
        primaryColor,
        orientation: 'p',
        isShare
      });

      if (isShare) {
        setPreparedShare({
          file: res.file,
          text: res.text,
          title: 'ملخص الأداء التنفيذي والمؤشرات المالية',
          type: 'pdf'
        });
      } else {
        addToast?.('تم تصدير تقرير PDF بنجاح');
      }
    } catch (err) {
      console.error('PDF Summary Error:', err);
      addToast?.('فشل تصدير التقرير', 'error');
      setIsPreparedModalOpen(false);
    } finally {
      setIsExporting(false);
    }
  };

  const monthlyLabels = (stats.monthly || []).map(m => m.month);
  const barData = {
    labels: monthlyLabels.map(m => {
      if (!m) return '';
      const parts = m.split('-');
      const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
      return monthNames[parseInt(parts[1]) - 1] + ' ' + parts[0];
    }),
    datasets: [
      { label: 'إجمالي المبيعات', data: (stats.monthly || []).map(m => m.amount), backgroundColor: '#0D9488', borderRadius: 8 },
      { label: 'صافي الإيراد', data: (stats.monthly || []).map(m => m.net), backgroundColor: '#F59E0B', borderRadius: 8 }
    ]
  };

  const sectorData = {
    labels: Object.keys(processedStats.sectors),
    datasets: [{
      data: Object.values(processedStats.sectors),
      backgroundColor: ['#0D9488', '#2563EB', '#7C3AED'],
      borderWidth: 0,
    }]
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 w-full relative" dir="rtl">
      <AnimatePresence>
        {isExporting && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md z-[200] flex items-center justify-center p-6 text-center"
          >
            <div className="max-w-xs w-full space-y-6">
              <RotateCw className="w-16 h-16 text-primary animate-spin mx-auto opacity-50" strokeWidth={2.5} />
              <div>
                <h3 className="text-lg font-black mb-2">جاري استخراج الملخص...</h3>
                <p className="text-xs text-slate-500">جاري معالجة البيانات الإحصائية والمالية لموسم التوريد</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {exportModal.show && (
          <div className="fixed inset-0 bg-black/60 z-[300] backdrop-blur-sm flex items-center justify-center p-6" dir="rtl">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl relative overflow-hidden"
            >
              <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-3">
                  <div className="bg-primary/10 p-2 rounded-xl text-primary">
                    {exportModal.mode === 'save' ? <Save size={20} /> : <Share2 size={20} />}
                  </div>
                  <h3 className="text-lg font-black">{exportModal.mode === 'save' ? 'حفظ التقرير' : 'مشاركة التقرير'}</h3>
                </div>
                <button onClick={() => setExportModal({ show: false, mode: 'save' })} className="text-slate-400 hover:text-slate-600"><X size={24} /></button>
              </div>
              
              <p className="text-xs text-slate-500 font-bold mb-8">اختر نوع التقرير المطلوب لـ {exportModal.mode === 'save' ? 'الحفظ' : 'المشاركة'}:</p>

              <div className="grid grid-cols-2 gap-4">
                <button 
                  onClick={() => handlePDFExport(exportModal.mode === 'share')}
                  className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent hover:border-primary transition-all group"
                >
                  <div className="bg-red-50 dark:bg-red-950/30 p-4 rounded-2xl text-red-500 group-hover:scale-110 transition-transform">
                    <FileText size={28} />
                  </div>
                  <span className="text-sm font-black text-slate-800 dark:text-white">PDF</span>
                </button>

                <button 
                  onClick={() => handleExcelExport(exportModal.mode === 'share')}
                  className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-slate-50 dark:bg-slate-800 border-2 border-transparent hover:border-primary transition-all group"
                >
                  <div className="bg-emerald-50 dark:bg-emerald-950/30 p-4 rounded-2xl text-emerald-500 group-hover:scale-110 transition-transform">
                    <FileSpreadsheet size={28} />
                  </div>
                  <span className="text-sm font-black text-slate-800 dark:text-white">Excel</span>
                </button>
              </div>

              <button 
                onClick={() => setExportModal({ show: false, mode: 'save' })}
                className="w-full mt-6 py-4 text-xs font-black text-slate-400 hover:text-slate-600"
              >
                إلغاء
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <SharePreparedModal
        isOpen={isPreparedModalOpen}
        onClose={() => setIsPreparedModalOpen(false)}
        preparedData={preparedShare}
        addToast={addToast}
      />

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
           <h2 className="text-xl font-black mb-1 flex items-center gap-2 tracking-tight"><Activity className="text-primary flex-shrink-0" strokeWidth={2.5}/> إحصائيات الأداء </h2>
           <p className="text-[10px] text-slate-500 font-bold opacity-70 italic tracking-wider uppercase">Executive Analytics Dashboard v2.0</p>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <button 
             onClick={() => setExportModal({ show: true, mode: 'save' })}
             className="flex-1 sm:flex-none bg-primary/10 text-primary p-3 px-6 rounded-2xl font-black text-xs flex items-center justify-center gap-3 hover:bg-primary hover:text-white transition-all shadow-sm"
          >
            حفظ <Save size={16} strokeWidth={2.5} />
          </button>
          <button 
             onClick={() => setExportModal({ show: true, mode: 'share' })}
             className="flex-1 sm:flex-none bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 p-3 px-6 rounded-2xl font-black text-xs flex items-center justify-center gap-3 hover:bg-indigo-500 hover:text-white transition-all shadow-sm"
          >
            مشاركة <Share2 size={16} strokeWidth={2.5} />
          </button>
        </div>
      </div>

       <div id="summary-content" className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <ReportStatCard label="إجمالي العمليات" value={processedStats.count} icon={<BarChartHorizontal size={16} strokeWidth={2.5}/>} />
          <ReportStatCard label="إجمالي المبالغ" value={formatNum(processedStats.total, currency)} color="text-primary" />
          <ReportStatCard label="صافي الربح" value={formatNum(processedStats.net, currency)} color="text-amber-600" />
          <ReportStatCard label="مبلغ التوريد" value={formatNum(processedStats.supply, currency)} />
          <ReportStatCard label="العمليات الملغاة" value={processedStats.cancelledCount} color="text-red-500" />
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-[2rem] shadow-sm border">
          <h3 className="font-black mb-6 flex items-center gap-2"><Calendar size={20} className="text-primary" strokeWidth={2.5}/> التحليل الشهري للأداء</h3>
          <div className="h-64">
            <Bar data={barData} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { font: { family: 'Tajawal', weight: 'bold' } } } } }} />
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <div className="md:col-span-2 bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] shadow-sm border space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="font-black text-lg flex items-center gap-2 text-primary">
                <ShieldCheck className="text-primary" strokeWidth={2.5}/> تفاصيل الاستحقاقات الشاملة
              </h3>
              <div className="bg-primary/10 text-primary px-4 py-1.5 rounded-full text-[10px] font-black">
                سجل الاستحقاق المؤسسي ({Math.round(profitRatio * 100)}%)
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
               <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-3xl border border-slate-100 dark:border-slate-800">
                  <div className="text-[10px] font-bold text-slate-400 mb-1 italic">إجمالي الصافي (المؤسسة)</div>
                  <div className="text-lg font-black text-primary dark:text-white">{formatNum(processedStats.net, currency)}</div>
                  <div className="text-[9px] text-primary font-bold mt-1">نسبة الربحية: {Math.round(profitRatio * 100)}%</div>
               </div>
               <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-3xl border border-slate-100 dark:border-slate-800">
                  <div className="text-[10px] font-bold text-slate-400 mb-1 italic">مبلغ التوريد (المزودين)</div>
                  <div className="text-lg font-black text-primary dark:text-white">{formatNum(processedStats.supply, currency)}</div>
                  <div className="text-[9px] text-slate-400 font-bold mt-1">المبلغ المخصص للسائقين</div>
               </div>
               <div className="p-4 bg-primary/5 rounded-3xl border border-primary/20 text-center flex flex-col items-center justify-center">
                  <div className="text-[10px] font-bold text-primary mb-1">الكفاءة المالية</div>
                  <div className="text-xl font-black text-primary">+{Math.round(profitRatio * 100)}%</div>
               </div>
            </div>

            <div className="space-y-4">
               <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest border-b pb-2">تحليل الاستحقاق حسب القطاع</h4>
               <div className="space-y-4">
                  {Object.entries(processedStats.sectors).map(([sector, amount]) => {
                    const sectorNet = (amount as number) * profitRatio;
                    const percentage = processedStats.total > 0 ? ((amount as number) / processedStats.total) * 100 : 0;
                    return (
                      <div key={sector} className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
                          <TrendingUp size={18} />
                        </div>
                        <div className="flex-1">
                          <div className="flex justify-between items-end mb-1">
                            <span className="text-xs font-black text-primary dark:text-slate-300">{sector}</span>
                            <span className="text-[10px] font-black text-primary">صافي: {formatNum(sectorNet, currency)}</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                             <motion.div initial={{ width: 0 }} animate={{ width: `${percentage}%` }} className="h-full bg-primary" />
                          </div>
                        </div>
                        <div className="text-[10px] font-black text-slate-400">{Math.round(percentage)}%</div>
                      </div>
                    );
                  })}
               </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-[2rem] shadow-sm border">
               <h3 className="font-black mb-6 text-center text-xs opacity-50 uppercase tracking-widest leading-relaxed">توزيع التحصيل المالي<br/><span className="text-[8px] tracking-normal">Cash Flow Breakdown</span></h3>
               <div className="space-y-6">
                  <PaymentRow label="نقدي / كاش" value={processedStats.paymentBreakdown.cash} total={processedStats.total} color="bg-primary" currency={currency} />
                  <PaymentRow label="تحويلات بنكية" value={processedStats.paymentBreakdown.bank} total={processedStats.total} color="bg-primary/70" currency={currency} />
                  <PaymentRow label="مبيعات آجلة" value={processedStats.paymentBreakdown.credit} total={processedStats.total} color="bg-primary/40" currency={currency} />
               </div>
            </div>
            
            <div className="bg-primary/5 border border-primary/20 p-6 rounded-[2rem] space-y-3">
               <div className="flex items-center gap-2 text-primary">
                  <Info size={16} />
                  <span className="text-xs font-black">ملاحظة ذكية</span>
               </div>
               <p className="text-[10px] font-bold text-slate-500 leading-relaxed">
                  يتم احتساب الاستحقاقات بناءً على نسبة المؤسسة ({Math.round(profitRatio * 100)}%). الاستحقاقات تخص العمولات الإدارية ولا تشمل مبالغ التوريد المباشرة.
               </p>
            </div>
          </div>
      </div>
    </div>

  </motion.div>
);
}

function PaymentRow({ label, value, total, color, currency }: any) {
const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
return (
  <div className="space-y-1.5">
    <div className="flex justify-between items-end text-[9px] font-black">
      <span className="text-slate-500">{label}</span>
      <span className="text-primary dark:text-white">{formatNum(value, currency)} ({percentage}%)</span>
    </div>
    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
      <motion.div initial={{ width: 0 }} animate={{ width: `${percentage}%` }} className={`h-full ${color}`} />
    </div>
  </div>
);
}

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
