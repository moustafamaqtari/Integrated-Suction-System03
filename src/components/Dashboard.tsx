import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Boxes, TrendingUp, WalletMinimal, ShoppingCart, Banknote, 
  ClipboardList, AlertCircle, University, X, Check, Share2, 
  RotateCw, Activity, Info, ShieldCheck, Landmark, Filter,
  Calendar, CheckCircle2, Clock, XCircle, Sliders, ChevronDown, 
  DollarSign, ArrowUpRight, ArrowDownRight, Layers
} from 'lucide-react';
import { formatNum, formatCurrency, formatSaudiDate, getStatusBadgeClass } from '../utils/helpers';
import { Order, Currency, BankAccount, UserRole, DashboardWidgetsConfig } from '../types';
import { Doughnut, Line, Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface DashboardProps {
  orders: Order[];
  profitRatio: number;
  currency: Currency;
  bankAccounts: BankAccount[];
  userRole?: UserRole;
  stats: { 
    count: number; 
    totalAmount: number; 
    totalNet: number; 
    totalSupply: number;
    financials: { daily: number; weekly: number; monthly: number; yearly: number };
  };
  onRefresh?: () => void;
  onUpdateOrderStatus?: (orderId: number, status: any) => Promise<void>;
  onNavigateToOrders?: (filter?: string) => void;
}

type PeriodFilter = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom';

export default function Dashboard({ 
  orders, 
  profitRatio, 
  currency, 
  bankAccounts, 
  userRole = 'admin',
  stats, 
  onRefresh,
  onUpdateOrderStatus,
  onNavigateToOrders
}: DashboardProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showShareBanks, setShowShareBanks] = useState(false);
  const [showWidgetModal, setShowWidgetModal] = useState(false);
  const [selectedShareBanks, setSelectedShareBanks] = useState<string[]>([]);
  
  // Date period state
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  // Widget visibility preferences (stored in localStorage)
  const [widgets, setWidgets] = useState<DashboardWidgetsConfig>(() => {
    const saved = localStorage.getItem('water_dashboard_widgets');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return {
      kpis: true,
      salesChart: true,
      profitChart: true,
      orderStatus: true,
      sectorProfitability: true,
      topCustomers: true,
      alerts: true,
      recentOrders: true
    };
  });

  const saveWidgetConfig = (newConfig: DashboardWidgetsConfig) => {
    setWidgets(newConfig);
    localStorage.setItem('water_dashboard_widgets', JSON.stringify(newConfig));
  };

  const isDriver = userRole === 'driver';

  // Filter orders based on active period
  const filteredOrders = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    return orders.filter(order => {
      if (!order.date) return false;
      const orderDate = order.date;

      if (period === 'today') {
        return orderDate === todayStr;
      }
      if (period === 'week') {
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        return new Date(orderDate) >= weekAgo;
      }
      if (period === 'month') {
        const currentMonth = todayStr.substring(0, 7);
        return orderDate.startsWith(currentMonth);
      }
      if (period === 'year') {
        const currentYear = todayStr.substring(0, 4);
        return orderDate.startsWith(currentYear);
      }
      if (period === 'custom') {
        if (customStartDate && orderDate < customStartDate) return false;
        if (customEndDate && orderDate > customEndDate) return false;
        return true;
      }
      return true;
    });
  }, [orders, period, customStartDate, customEndDate]);

  // Compute Period Analytics
  const analytics = useMemo(() => {
    const totalCount = filteredOrders.length;
    const completedOrders = filteredOrders.filter(o => o.status === 'تم');
    const pendingOrders = filteredOrders.filter(o => o.status === 'قيد الانتظار');
    const cancelledOrders = filteredOrders.filter(o => o.status === 'ملغى');

    const totalSales = filteredOrders.reduce((sum, o) => sum + (o.netPrice || 0), 0);
    const totalSupply = filteredOrders.reduce((sum, o) => sum + (o.supplyPrice || 0), 0);
    const totalProfit = filteredOrders.reduce((sum, o) => sum + Math.max(0, (o.netPrice || 0) - (o.supplyPrice || 0)), 0);
    
    const completionRate = totalCount > 0 ? Math.round((completedOrders.length / totalCount) * 100) : 0;
    const avgOrderValue = totalCount > 0 ? totalSales / totalCount : 0;

    return {
      totalCount,
      completedCount: completedOrders.length,
      pendingCount: pendingOrders.length,
      cancelledCount: cancelledOrders.length,
      totalSales,
      totalSupply,
      totalProfit,
      completionRate,
      avgOrderValue
    };
  }, [filteredOrders]);

  // Overdue / Pending Alert check (orders pending for more than 48 hours)
  const pendingAlertOrders = useMemo(() => {
    const now = new Date().getTime();
    const thresholdMs = 48 * 60 * 60 * 1000; // 48 hours
    return orders.filter(o => {
      if (o.status !== 'قيد الانتظار' || !o.date) return false;
      const orderTime = new Date(o.date).getTime();
      return (now - orderTime) > thresholdMs;
    });
  }, [orders]);

  // Status Doughnut Data
  const statusChartData = useMemo(() => {
    return {
      labels: ['مكتمل (تم)', 'قيد الانتظار', 'ملغى'],
      datasets: [{
        data: [
          analytics.completedCount,
          analytics.pendingCount,
          analytics.cancelledCount
        ],
        backgroundColor: ['#10B981', '#F59E0B', '#EF4444'],
        borderWidth: 2,
        borderColor: '#ffffff'
      }]
    };
  }, [analytics]);

  // Sector Profitability Data
  const sectorData = useMemo(() => {
    const sectors = ['المنزلي', 'التجاري', 'مؤسسة شركات'];
    const salesBySector: Record<string, number> = { 'المنزلي': 0, 'التجاري': 0, 'مؤسسة شركات': 0 };
    const profitBySector: Record<string, number> = { 'المنزلي': 0, 'التجاري': 0, 'مؤسسة شركات': 0 };

    filteredOrders.forEach(o => {
      const s = o.sector || 'المنزلي';
      if (salesBySector[s] !== undefined) {
        salesBySector[s] += o.netPrice || 0;
        profitBySector[s] += Math.max(0, (o.netPrice || 0) - (o.supplyPrice || 0));
      }
    });

    return {
      labels: sectors,
      datasets: [
        {
          label: 'المبيعات',
          data: sectors.map(s => salesBySector[s]),
          backgroundColor: '#3B82F6',
          borderRadius: 8
        },
        ...(!isDriver ? [{
          label: 'الأرباح',
          data: sectors.map(s => profitBySector[s]),
          backgroundColor: '#10B981',
          borderRadius: 8
        }] : [])
      ]
    };
  }, [filteredOrders, isDriver]);

  // Sales Trend Line Chart Data (grouped by day)
  const salesTrendData = useMemo(() => {
    const dateMap: Record<string, { sales: number; profit: number }> = {};
    
    // Sort orders ascending for trend line
    const sorted = [...filteredOrders].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    sorted.forEach(o => {
      if (!o.date) return;
      if (!dateMap[o.date]) {
        dateMap[o.date] = { sales: 0, profit: 0 };
      }
      dateMap[o.date].sales += o.netPrice || 0;
      dateMap[o.date].profit += Math.max(0, (o.netPrice || 0) - (o.supplyPrice || 0));
    });

    const labels = Object.keys(dateMap);
    const salesData = labels.map(d => dateMap[d].sales);
    const profitData = labels.map(d => dateMap[d].profit);

    return {
      labels: labels.map(d => d.substring(5)), // MM-DD
      datasets: [
        {
          label: 'إجمالي المبيعات',
          data: salesData,
          borderColor: '#3B82F6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          fill: true,
          tension: 0.35,
          pointRadius: 4
        },
        ...(!isDriver ? [{
          label: 'صافي الأرباح',
          data: profitData,
          borderColor: '#10B981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          fill: true,
          tension: 0.35,
          pointRadius: 4
        }] : [])
      ]
    };
  }, [filteredOrders, isDriver]);

  const handleShareBanks = async () => {
    if (selectedShareBanks.length === 0) return;
    
    let text = '*حسابات السداد المعتمدة:*\n\n';
    selectedShareBanks.forEach(id => {
      const b = bankAccounts.find(bk => bk.id === id);
      if (b) {
        text += `🏛️ *${b.bankName}*\n`;
        text += `رقم الحساب: ${b.accNum}\n`;
        if (b.iban) text += `الآيبان: ${b.iban}\n`;
        if (b.accName) text += `الاسم: ${b.accName}\n`;
        text += `\n`;
      }
    });

    if (navigator.share) {
      try {
        await navigator.share({ title: 'حسابات السداد', text });
      } catch (err) {}
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
    }
  };

  const toggleShareBank = (id: string) => {
    setSelectedShareBanks(prev => 
      prev.includes(id) ? prev.filter(bId => bId !== id) : [...prev, id]
    );
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 pb-20">
      {/* Dynamic Header & Period Controls */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-black text-slate-900 dark:text-white">لوحة التحكم والمؤشرات</h2>
            <button 
              id="dashboard-refresh-btn"
              onClick={async () => {
                setIsRefreshing(true);
                try {
                  await onRefresh?.();
                } catch (e) {
                  console.error(e);
                } finally {
                  setTimeout(() => setIsRefreshing(false), 500);
                }
              }}
              className={`p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all ${isRefreshing ? 'animate-spin text-emerald-600' : 'text-slate-400'}`}
              title="تحديث البيانات"
            >
              <RotateCw size={16} />
            </button>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            متابعة فورية للمبيعات، الأرباح، ونسب إنجاز التوريدات
          </p>
        </div>

        {/* Period Selector Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
          <button
            id="period-today-btn"
            type="button"
            onClick={() => setPeriod('today')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${period === 'today' ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'}`}
          >
            اليوم
          </button>
          <button
            id="period-week-btn"
            type="button"
            onClick={() => setPeriod('week')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${period === 'week' ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'}`}
          >
            هذا الأسبوع
          </button>
          <button
            id="period-month-btn"
            type="button"
            onClick={() => setPeriod('month')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${period === 'month' ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'}`}
          >
            هذا الشهر
          </button>
          <button
            id="period-year-btn"
            type="button"
            onClick={() => setPeriod('year')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${period === 'year' ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'}`}
          >
            هذا العام
          </button>
          <button
            id="period-all-btn"
            type="button"
            onClick={() => setPeriod('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${period === 'all' ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'}`}
          >
            الكل
          </button>
          <button
            id="period-custom-btn"
            type="button"
            onClick={() => setPeriod('custom')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${period === 'custom' ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'}`}
          >
            فترة مخصصة
          </button>

          <button
            id="customize-widgets-btn"
            type="button"
            onClick={() => setShowWidgetModal(true)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            title="تخصيص البطاقات"
          >
            <Sliders size={16} />
          </button>
        </div>
      </div>

      {/* Custom Date Range Picker */}
      {period === 'custom' && (
        <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-4 text-xs font-bold">
          <div className="flex items-center gap-2">
            <span>من تاريخ:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
            />
          </div>
          <div className="flex items-center gap-2">
            <span>إلى تاريخ:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900"
            />
          </div>
        </div>
      )}

      {/* Pending Overdue Orders Alert Banner */}
      {widgets.alerts && pendingAlertOrders.length > 0 && (
        <div id="pending-orders-alert" className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800/60 rounded-2xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-black text-amber-900 dark:text-amber-300">
                يوجد {pendingAlertOrders.length} طلبات معلقة تجاوزت 48 ساعة!
              </h4>
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                يرجى مراجعة وتحديث حالة الطلبات المعلقة لضمان دقة التقارير والتحصيل.
              </p>
            </div>
          </div>
          {onNavigateToOrders && (
            <button
              id="view-pending-alert-orders-btn"
              type="button"
              onClick={() => onNavigateToOrders('قيد الانتظار')}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs whitespace-nowrap transition-colors"
            >
              عرض الطلبات المعلقة
            </button>
          )}
        </div>
      )}

      {/* KPI Cards Grid */}
      {widgets.kpis && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4">
          <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-bold text-slate-500">إجمالي المبيعات</span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center">
                <Banknote size={18} />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {formatCurrency(analytics.totalSales, currency)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-medium">
              {analytics.totalCount} طلبات مسجلة
            </div>
          </div>

          {!isDriver && (
            <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-slate-500">صافي الأرباح</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center">
                  <TrendingUp size={18} />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {formatCurrency(analytics.totalProfit, currency)}
              </div>
              <div className="text-[11px] text-emerald-600/70 mt-1 font-medium">
                هامش ربح: {analytics.totalSales > 0 ? Math.round((analytics.totalProfit / analytics.totalSales) * 100) : 0}%
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-bold text-slate-500">معدل الإنجاز</span>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 flex items-center justify-center">
                <CheckCircle2 size={18} />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-indigo-600 dark:text-indigo-400">
              {analytics.completionRate}%
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-medium">
              {analytics.completedCount} مكتمل من {analytics.totalCount}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-bold text-slate-500">الطلبات المعلقة</span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-600 flex items-center justify-center">
                <Clock size={18} />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400">
              {analytics.pendingCount}
            </div>
            <div className="text-[11px] text-amber-600/70 mt-1 font-medium">
              تتطلب متابعة وتوريد
            </div>
          </div>
        </div>
      )}

      {/* Main Charts & Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Trend Line Chart */}
        {widgets.salesChart && (
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity size={18} className="text-emerald-600" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">منحنى المبيعات والنمو المالي</h3>
              </div>
              <span className="text-xs font-bold text-slate-400">حسب الفترة المحددة</span>
            </div>
            <div className="h-64 w-full">
              <Line 
                data={salesTrendData} 
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: {
                      position: 'top',
                      labels: { font: { family: 'Tajawal', weight: 'bold' } }
                    }
                  },
                  scales: {
                    y: {
                      beginAtZero: true,
                      grid: { color: 'rgba(226, 232, 240, 0.5)' }
                    },
                    x: {
                      grid: { display: false }
                    }
                  }
                }}
              />
            </div>
          </div>
        )}

        {/* Status Doughnut */}
        {widgets.orderStatus && (
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col items-center justify-between">
            <div className="w-full flex items-center justify-between mb-4">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Boxes size={18} className="text-blue-600" />
                توزيع حالات الطلبات
              </h3>
              <span className="text-xs font-bold text-slate-400">{analytics.totalCount} طلب</span>
            </div>
            <div className="w-full h-52">
              <Doughnut 
                data={statusChartData} 
                options={{
                  maintainAspectRatio: false,
                  plugins: {
                    legend: {
                      position: 'bottom',
                      labels: { font: { family: 'Tajawal', weight: 'bold' }, usePointStyle: true }
                    }
                  }
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Sector Profitability & Bank Quick Share */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {widgets.sectorProfitability && (
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers size={18} className="text-indigo-600" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">أداء وربحية القطاعات</h3>
              </div>
              <span className="text-xs font-bold text-slate-400">مقارنة القطاعات الثلاثة</span>
            </div>
            <div className="h-60 w-full">
              <Bar 
                data={sectorData}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: {
                      position: 'top',
                      labels: { font: { family: 'Tajawal', weight: 'bold' } }
                    }
                  },
                  scales: {
                    y: { beginAtZero: true }
                  }
                }}
              />
            </div>
          </div>
        )}

        {/* Quick Bank Accounts Card */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <University size={18} className="text-emerald-600" />
              <h3 className="text-sm font-black text-slate-900 dark:text-white">حسابات السداد البنكية</h3>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              يمكنك مشاركة الحسابات البنكية مع العملاء مباشرة بنقرة واحدة عبر الواتساب.
            </p>

            <div className="space-y-2 max-h-40 overflow-y-auto">
              {bankAccounts.length === 0 ? (
                <div className="text-center py-6 text-slate-400 text-xs font-medium">
                  لا توجد حسابات مضافة. يمكنك إضافتها من الإعدادات.
                </div>
              ) : (
                bankAccounts.map(b => (
                  <div key={b.id} className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/60 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">{b.bankName}</div>
                    <div className="font-mono text-slate-500 text-[11px]">{b.accNum}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <button
            id="share-bank-accounts-btn"
            type="button"
            onClick={() => setShowShareBanks(true)}
            disabled={bankAccounts.length === 0}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors"
          >
            <Share2 size={16} />
            مشاركة الحسابات للعملاء
          </button>
        </div>
      </div>

      {/* Widget Customizer Modal */}
      <AnimatePresence>
        {showWidgetModal && (
          <div className="fixed inset-0 bg-black/60 z-50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5"
            >
              <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sliders size={18} className="text-emerald-600" />
                  تخصيص عناصر لوحة التحكم
                </h3>
                <button onClick={() => setShowWidgetModal(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3 text-xs font-bold text-slate-700 dark:text-slate-300">
                {[
                  { key: 'kpis', label: 'بطاقات المؤشرات الرئيسية (KPIs)' },
                  { key: 'alerts', label: 'شريط تنبيهات الطلبات المعلقة' },
                  { key: 'salesChart', label: 'منحنى المبيعات والنمو المالي' },
                  { key: 'orderStatus', label: 'مخطط توزيع حالات الطلبات' },
                  { key: 'sectorProfitability', label: 'مخطط أداء وربحية القطاعات' }
                ].map(item => (
                  <label key={item.key} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={(widgets as any)[item.key]}
                      onChange={(e) => saveWidgetConfig({ ...widgets, [item.key]: e.target.checked })}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                  </label>
                ))}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowWidgetModal(false)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  تم
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Share Bank Modal */}
      <AnimatePresence>
        {showShareBanks && (
          <div className="fixed inset-0 bg-black/60 z-50 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5"
            >
              <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <University size={20} className="text-emerald-600" />
                  مشاركة حسابات السداد
                </h3>
                <button onClick={() => setShowShareBanks(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {bankAccounts.map(b => (
                  <button 
                    key={b.id}
                    onClick={() => toggleShareBank(b.id)}
                    className={`w-full p-3 rounded-xl border flex items-center gap-3 transition-all text-right ${selectedShareBanks.includes(b.id) ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-800'}`}
                  >
                    <div className={`w-4 h-4 rounded border flex items-center justify-center ${selectedShareBanks.includes(b.id) ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300'}`}>
                      {selectedShareBanks.includes(b.id) && <Check size={10} />}
                    </div>
                    <div className="flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{b.bankName}</div>
                      <div className="text-[10px] text-slate-500 font-mono">{b.accNum}</div>
                    </div>
                  </button>
                ))}
              </div>

              <button 
                onClick={handleShareBanks}
                disabled={selectedShareBanks.length === 0}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white p-3 rounded-xl font-bold shadow-xs flex items-center justify-center gap-2 disabled:opacity-50 text-xs transition-colors"
              >
                <Share2 size={16} /> مشاركة المحدد ({selectedShareBanks.length})
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
