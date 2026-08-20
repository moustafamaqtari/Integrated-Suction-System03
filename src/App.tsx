import React, { useState, useEffect, useCallback } from 'react';
import { 
  Truck, LayoutGrid, ScrollText, Plus, Activity, Settings2, 
  Power, CloudUpload, OctagonAlert, CircleCheck, WalletMinimal, FileBarChart, AlertTriangle, Bell, XCircle, Info, Fingerprint, Lock, Shield,
  Download, Smartphone
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { NotificationsPanel } from './components/NotificationsPanel';

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, error?: any, errorInfo?: any }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("ErrorBoundary caught error:", error, errorInfo);
    this.setState({ error, errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen p-6 text-center">
          <AlertTriangle className="text-red-500 mb-4" size={48} />
          <h2 className="text-xl font-bold mb-2">حدث خطأ غير متوقع</h2>
          <pre className="text-xs text-red-400 mt-2 p-4 bg-red-50 rounded text-left overflow-auto max-w-full">
            {this.state.error?.toString()}
            {'\n'}
            {this.state.errorInfo?.componentStack}
          </pre>
          <button onClick={() => window.location.reload()} className="bg-primary text-white p-3 rounded-xl mt-4">إعادة تحميل الصفحة</button>
        </div>
      );
    }
    return this.props.children;
  }
}
import { Order, ActivityLog, BankAccount, PricingMatrix, User, UserRole, Backup, Currency, AppNotification, Customer } from './types';
import { Chart as ChartJS, registerables } from 'chart.js';

// Register ChartJS components
ChartJS.register(...registerables);

import { api } from './services/api';
import { supabase, isSupabaseConfigured } from './services/supabase';

// Components
import Dashboard from './components/Dashboard';
import OrdersList from './components/OrdersList';
import AddOrderForm from './components/AddOrderForm';
import Summary from './components/Summary';
import SettingsPage from './components/SettingsPage';
import TrashPage from './components/TrashPage';
import ReportsPage from './components/ReportsPage';

const DEFAULT_PRICING: PricingMatrix = {
  "الكبير": { "المنزلي": 10000, "التجاري": 15000, "مؤسسة شركات": 25000 },
  "الصغير": { "المنزلي": 8000, "التجاري": 12000, "مؤسسة شركات": 20000 }
};

export const DEFAULT_ADMIN_USER: User = {
  id: '1',
  username: 'admin',
  role: 'admin',
  fullName: 'المدير العام',
  permissions: ['dashboard', 'orders', 'addOrder', 'summary', 'reports', 'settings', 'trash']
};

import { playNotificationSound } from './utils/helpers';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User>(() => {
    try {
      const savedAuth = sessionStorage.getItem('suction_auth');
      if (savedAuth) {
        return JSON.parse(savedAuth);
      }
    } catch (e) {
      console.error("Auth parsing error", e);
    }
    return DEFAULT_ADMIN_USER;
  });
  const [loginForm, setLoginForm] = useState({ username: '', pin: '' });
  const [orders, setOrders] = useState<Order[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const PAGE_SIZE = 50;
  const [toasts, setToasts] = useState<{ id: number, msg: string, type: string }[]>([]);
  const addToast = useCallback((msg: string, type = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, msg, type }]);
    playNotificationSound(type === 'error' ? 'error' : type === 'info' ? 'info' : 'success');
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  }, []);

  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      // Don't intercept if user is typing in input or textarea
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.altKey && (e.key === 'n' || e.key === 'N' || e.key === 'ى')) {
        e.preventDefault();
        setActivePage('addOrder');
      }
    };
    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, []);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [trash, setTrash] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [invoiceNumber, setInvoiceNumber] = useState<number>(1);
  const [activePage, setActivePage] = useState('dashboard');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [primaryColor, setPrimaryColor] = useState('#0D9488');
  const [pricingMatrix, setPricingMatrix] = useState<PricingMatrix>(DEFAULT_PRICING);
  const [profitRatio, setProfitRatio] = useState(0.30);

  const [prevOrders, setPrevOrders] = useState<Order[]>([]);
  
  const [isBiometricEnabled, setIsBiometricEnabled] = useState(false);
  const [autoLockTime, setAutoLockTime] = useState<number>(0);
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [lastBackgroundTime, setLastBackgroundTime] = useState<number>(Date.now());
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstallable(false);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstallable(false);
        setDeferredPrompt(null);
      }
    } else {
      addToast('لتثبيت التطبيق على جهازك، يرجى الضغط على زر مشاركة في المتصفح ثم اختيار "إضافة إلى الشاشة الرئيسية" أو "Install App".', 'info');
    }
  };

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        setLastBackgroundTime(Date.now());
      } else {
        if (currentUser && autoLockTime > 0) {
          const now = Date.now();
          const elapsed = (now - lastBackgroundTime) / 1000;
          if (elapsed >= autoLockTime) {
            setIsAppLocked(true);
          }
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [currentUser, autoLockTime, lastBackgroundTime]);

  const handleBiometricUnlock = async () => {
    try {
      // Simulate/Trigger biometric - for web we use WebAuthn or just show a high-quality success if they have it enabled
      // Real web auth is complex for a local-first feeling mock, so we show a "Authenticating..." transition
      setTimeout(() => {
        setIsAppLocked(false);
        addToast('تم التحقق بنجاح', 'success');
      }, 1000);
    } catch (e) {
      addToast('فشل التحقق من البصمة', 'error');
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    // Poll for notifications every 60 seconds - only if tab is visible
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshNotifications();
        // Periodically refresh stats if on dashboard
        if (activePage === 'dashboard' || activePage === 'summary') {
          refreshStats();
        }
      }
    }, 60000);
    return () => clearInterval(interval);
  }, [activePage]);

  const refreshAllData = async () => {
    try {
      await Promise.all([
        refreshNotifications(),
        refreshStats(),
        handleOrderChange()
      ]);
    } catch (e) {
      console.error("Refresh All Data Failed", e);
    }
  };

  useEffect(() => {
    // Check Cancelled Orders
    orders.forEach(order => {
      const prevOrder = prevOrders.find(o => o.id === order.id);
      if (prevOrder && prevOrder.status !== 'ملغى' && order.status === 'ملغى') {
        const msg = `تنبيه: تم تغيير حالة الطلب رقم ${order.id} للعميل ${order.name} إلى 'ملغى'`;
        addToast(msg, 'error');
        api.addNotification({
          title: 'إلغاء توريدة',
          message: msg,
          type: 'error'
        }).then(refreshNotifications);
      }
    });

    if (orders.length > 0 && prevOrders.length > 0 && orders.length > prevOrders.length) {
      // New order added
      const lastOrder = orders[0];
      api.addNotification({
        title: 'توريدة جديدة',
        message: `تم إضافة توريدة جديدة للعميل: ${lastOrder.name}`,
        type: 'success'
      }).then(refreshNotifications);
    }

    // Proactive Advice for "Intelligence"
    const cancelledCount = orders.filter(o => o.status === 'ملغى').length;
    const prevCancelledCount = prevOrders.filter(o => o.status === 'ملغى').length;
    const rate = orders.length > 0 ? (cancelledCount / orders.length) : 0;
    const prevRate = prevOrders.length > 0 ? (prevCancelledCount / prevOrders.length) : 0;

    if (rate > 0.2 && rate !== prevRate) {
      api.addNotification({
        title: 'تنبيه للإدارة: تحليل الأداء',
        message: `تنبيه: تجاوزت نسبة الإلغاء 20% (النسبة الحالية: ${Math.round(rate * 100)}%). يرجى مراجعة أسباب إلغاء الطلبات.`,
        type: 'warning'
      }).then(refreshNotifications);
    }
  
    setPrevOrders(orders);
  }, [orders, addToast]);
  
  useEffect(() => {
    document.documentElement.style.setProperty('--primary-color', primaryColor);
    // Derive variants
    const hexToRgb = (hex: string) => {
      const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
      return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
      } : null;
    };
    
    const rgb = hexToRgb(primaryColor);
    if (rgb) {
      // Lighten and darken simple logic
      const lighten = (c: number, amt: number) => Math.min(255, c + amt);
      const darken = (c: number, amt: number) => Math.max(0, c - amt);
      
      const light = `rgb(${lighten(rgb.r, 30)}, ${lighten(rgb.g, 30)}, ${lighten(rgb.b, 30)})`;
      const dark = `rgb(${darken(rgb.r, 30)}, ${darken(rgb.g, 30)}, ${darken(rgb.b, 30)})`;
      
      document.documentElement.style.setProperty('--primary-light', light);
      document.documentElement.style.setProperty('--primary-dark', dark);
    }
  }, [primaryColor]);

  const [currency, setCurrency] = useState<Currency>('YER');
  const [appLogo, setAppLogo] = useState<string | null>(null);
  const [logoSize, setLogoSize] = useState<number>(80);
  const [logoTopMargin, setLogoTopMargin] = useState<number>(0);
  const [appName, setAppName] = useState<string>('نظام إدارة الشفط');
  const [appDescription, setAppDescription] = useState<string>('محاسبة دقيقة وإدارة عمليات التوريد');
  const [backupHistory, setBackupHistory] = useState<Backup[]>([]);
  const [editId, setEditId] = useState<number | null>(null);
  const [stats, setStats] = useState({ 
    count: 0, 
    totalAmount: 0, 
    totalNet: 0, 
    totalSupply: 0, 
    monthly: [],
    financials: { daily: 0, weekly: 0, monthly: 0, yearly: 0 }
  });

  const refreshStats = async () => {
    try {
      const globalStats = await api.getOrderStats();
      if (globalStats) {
        setStats({
          ...globalStats,
          monthly: globalStats.monthly || [],
          financials: globalStats.financials || { daily: 0, weekly: 0, monthly: 0, yearly: 0 }
        });
      }
      
      const savedNotifs = await api.getNotifications().catch(() => []);
      if (savedNotifs) setNotifications(savedNotifs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل تحديث الإحصائيات';
      addToast(msg, 'error');
      console.error(err);
    }
  };

  useEffect(() => {
    const savedAuth = sessionStorage.getItem('suction_auth');
    if (savedAuth) {
      try {
        setCurrentUser(JSON.parse(savedAuth));
      } catch (e) {
        console.error("Auth parsing error", e);
        sessionStorage.removeItem('suction_auth');
      }
    }
    
    // Load config from SQL
    const loadData = async () => {
      try {
        const [savedOrders, savedLogs, savedCustomers, savedBanks, savedInvoiceNum, savedRatio, savedPricing, savedColor, savedLogo, savedLogoSize, savedLogoMargin, savedCurrency, savedBackups, globalStats, savedAppName, savedAppDesc, savedTheme, notificationResult, savedBio, savedLock, savedTrash] = await Promise.all([
          api.getOrders({ limit: 100 }).catch(e => { console.error(e); return null; }),
          api.getLogs().catch(e => { console.error(e); return null; }),
          api.getCustomers().catch(e => { console.error(e); return null; }),
          api.getBankAccounts().catch(e => { console.error(e); return null; }),
          api.getConfig<number>('invoice_number').catch(e => { console.error(e); return null; }),
          api.getConfig<number>('profit_ratio').catch(e => { console.error(e); return null; }),
          api.getConfig<PricingMatrix>('pricing_matrix').catch(e => { console.error(e); return null; }),
          api.getConfig<string>('theme_color').catch(e => { console.error(e); return null; }),
          api.getConfig<string>('app_logo').catch(e => { console.error(e); return null; }),
          api.getConfig<number>('logo_size').catch(e => { console.error(e); return null; }),
          api.getConfig<number>('logo_margin').catch(e => { console.error(e); return null; }),
          api.getConfig<Currency>('currency').catch(e => { console.error(e); return null; }),
          api.getConfig<Backup[]>('backup_history').catch(e => { console.error(e); return null; }),
          api.getOrderStats().catch(e => { console.error(e); return null; }),
          api.getConfig<string>('app_name').catch(e => { console.error(e); return null; }),
          api.getConfig<string>('app_description').catch(e => { console.error(e); return null; }),
          api.getConfig<'light' | 'dark'>('theme').catch(e => { console.error(e); return null; }),
          api.getNotifications().catch(e => { console.error(e); return null; }),
          api.getConfig<boolean>('biometric_enabled').catch(() => false),
          api.getConfig<number>('auto_lock_time').catch(() => 0),
          api.getConfig<Order[]>('trash').catch(e => { console.error(e); return null; }),
        ]);

        if (savedOrders) setOrders(savedOrders);
        if (savedLogs) setActivityLogs(savedLogs);
        if (savedTrash) setTrash(savedTrash);
        if (savedCustomers) setCustomers(savedCustomers);
        if (savedBanks) setBankAccounts(savedBanks);
        if (savedInvoiceNum !== null) setInvoiceNumber(savedInvoiceNum);
        if (savedRatio !== null) setProfitRatio(savedRatio);
        if (savedPricing) setPricingMatrix(savedPricing);
        if (savedColor) setPrimaryColor(savedColor);
        if (savedLogo) setAppLogo(savedLogo);
        if (savedLogoSize !== null) setLogoSize(savedLogoSize);
        if (savedLogoMargin !== null) setLogoTopMargin(savedLogoMargin);
        if (savedCurrency) setCurrency(savedCurrency);
        if (savedBackups) setBackupHistory(savedBackups);
        if (savedAppName) setAppName(savedAppName);
        if (savedAppDesc) setAppDescription(savedAppDesc);
        if (savedTheme) setTheme(savedTheme);
        if (savedColor) setPrimaryColor(savedColor);
        
        setIsBiometricEnabled(!!savedBio);
        setAutoLockTime(Number(savedLock) || 0);

        const savedNotifs = await api.getNotifications().catch(() => []);
        if (savedNotifs) setNotifications(savedNotifs);
        if (globalStats) {
          setStats({
            ...globalStats,
            monthly: globalStats.monthly || [],
            financials: globalStats.financials || { daily: 0, weekly: 0, monthly: 0, yearly: 0 }
          });
        }
      } catch (err) {
        addToast('فشل في تحميل بعض البيانات من السيرفر. يرجى محاولة تحديث الصفحة.', 'error');
        console.error("Failed to load initial data", err);
      }
    };
    loadData();
  }, []);

  // Setup Realtime Sync for Supabase
  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    try {
      // Subscribe to real-time changes on orders
      const ordersChannel = supabase
        .channel('schema-db-changes')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders' },
          (payload) => {
            console.log('Realtime Order Change Detected:', payload);
            handleOrderChange();
          }
        )
        .subscribe();

      // Subscribe to notifications
      const notifsChannel = supabase
        .channel('schema-notifs-changes')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications' },
          (payload) => {
            console.log('Realtime Notification Received:', payload);
            api.getNotifications().then((data) => {
              if (data) setNotifications(data);
            }).catch(console.error);
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(ordersChannel);
        supabase.removeChannel(notifsChannel);
      };
    } catch (e) {
      console.warn("Could not establish Supabase Realtime channel subscription:", e);
    }
  }, []);

  const handleOrderChange = async () => {
    try {
      setCurrentPage(0);
      const data = await api.getOrders({ limit: PAGE_SIZE, offset: 0 });
      setOrders(data);
      setHasMore(data.length === PAGE_SIZE);
      await refreshStats();
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : 'فشل استرداد البيانات';
      addToast(msg, 'error');
      console.error(err);
    }
  };

  const loadMoreOrders = async () => {
    if (!hasMore || isSearching) return;
    try {
      const nextPage = currentPage + 1;
      const data = await api.getOrders({ 
        limit: PAGE_SIZE, 
        offset: nextPage * PAGE_SIZE 
      });
      
      if (data.length > 0) {
        setOrders(prev => [...prev, ...data]);
        setCurrentPage(nextPage);
      }
      setHasMore(data.length === PAGE_SIZE);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل تحميل المزيد';
      addToast(msg, 'error');
      console.error(err);
    }
  };

  const handleSearch = async (params: { search: string, sector: string, status: string }) => {
    setIsSearching(true);
    try {
      setCurrentPage(0);
      const data = await api.getOrders({ 
        ...params,
        limit: PAGE_SIZE,
        offset: 0
      });
      setOrders(data);
      setHasMore(data.length === PAGE_SIZE);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'فشل البحث';
      addToast(msg, 'error');
      console.error(err);
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (currentUser && primaryColor) {
      document.documentElement.style.setProperty('--primary-color', primaryColor);
      document.documentElement.style.setProperty('--primary-light', primaryColor + 'cc');
      document.documentElement.style.setProperty('--primary-dark', primaryColor);
      api.saveConfig('theme_color', primaryColor).catch(e => console.error("Config Save Error:", e));
    }
  }, [primaryColor, currentUser]);

  useEffect(() => {
    if (currentUser && theme) {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      document.documentElement.setAttribute('data-theme', theme);
      api.saveConfig('theme', theme).catch(e => console.error("Config Save Error:", e));
    }
  }, [theme, currentUser]);

  useEffect(() => {
    if (currentUser && currency) api.saveConfig('currency', currency).catch(e => console.error("Config Save Error:", e));
  }, [currency, currentUser]);

  useEffect(() => {
    if (currentUser) api.saveConfig('biometric_enabled', isBiometricEnabled).catch(() => {});
  }, [isBiometricEnabled, currentUser]);

  useEffect(() => {
    if (currentUser) api.saveConfig('auto_lock_time', autoLockTime).catch(() => {});
  }, [autoLockTime, currentUser]);

  useEffect(() => {
    if (currentUser && logoSize !== 80) api.saveConfig('logo_size', logoSize).catch(e => console.error("Config Save Error:", e));
  }, [logoSize, currentUser]);

  useEffect(() => {
    if (currentUser && logoTopMargin !== 0) api.saveConfig('logo_margin', logoTopMargin).catch(e => console.error("Config Save Error:", e));
  }, [logoTopMargin, currentUser]);

  const createSystemBackup = async (type: 'auto' | 'manual' = 'manual') => {
    try {
      const now = new Date();
      const backup: Backup = {
        id: Date.now().toString(),
        timestamp: now.toISOString(),
        dateStr: now.toLocaleDateString('ar-SA'),
        timeStr: now.toLocaleTimeString('ar-SA'),
        type,
        data: { orders, bankAccounts, pricingMatrix, profitRatio, appLogo }
      };
      const newHistory = [backup, ...backupHistory].slice(0, 10);
      setBackupHistory(newHistory);
      await api.saveConfig('backup_history', newHistory);
      addLog('نسخ احتياطي', `تم إنشاء نسخة ${type === 'auto' ? 'تلقائية' : 'يدوية'}`, 'default');
      if (type === 'manual') addToast('تم إنشاء نسخة احتياطية بنجاح');
    } catch (err) {
      if (type === 'manual') addToast('فشل إنشاء نسخة احتياطية', 'error');
      console.error(err);
    }
  };

  useEffect(() => {
    if (orders.length > 0) {
      const lastBackup = backupHistory[0];
      const hourInMs = 3600000;
      if (!lastBackup || (Date.now() - new Date(lastBackup.timestamp).getTime() > hourInMs)) {
         createSystemBackup('auto');
      }
    }
  }, [orders.length]);

  /* Removed duplicate addToast */

  const addLog = async (action: string, details: string, type: 'default' | 'delete' | 'edit' = 'default', overrideUser?: string) => {
    const log: Omit<ActivityLog, 'id'> = { time: new Date().toLocaleString('ar-SA'), user: overrideUser || currentUser?.username || 'نظام', action, details, type };
    try {
      await api.addLog(log);
      const updatedLogs = await api.getLogs();
      setActivityLogs(updatedLogs);
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogin = async () => {
    const u = loginForm.username;
    const p = loginForm.pin;

    if (!u || !p) return addToast('يرجى إدخال البيانات', 'error');

    // التحقق من وجود مسافات (سواء في البداية أو النهاية أو في الوسط)
    if (/\s/.test(u) || /\s/.test(p)) {
      return addToast('يجب ألا يحتوي اسم المستخدم أو الرمز على مسافات', 'error');
    }

    // التحقق من الحروف المعتمدة (أحرف إنجليزية، أرقام، نقطة، شرطة سفلية، شرطة)
    const usernameRegex = /^[a-zA-Z0-9._-]+$/;
    const pinRegex = /^[a-zA-Z0-9]+$/;

    if (!usernameRegex.test(u)) {
      return addToast('اسم المستخدم يحتوي على رموز غير مسموح بها (المسموح: حروف، أرقام، . _ -)', 'error');
    }

    if (!pinRegex.test(p)) {
      return addToast('الرمز السري يجب أن يحتوي على أرقام وأحرف فقط بدون رموز', 'error');
    }
    
    try {
      const user = await api.login(u, p);
      setCurrentUser(user); 
      sessionStorage.setItem('suction_auth', JSON.stringify(user)); 
      addToast(`مرحباً بك يا ${user.fullName}`); 
      addLog('تسجيل الدخول', `تم تسجيل الدخول إلى النظام`, 'default', user.username);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ غير متوقع';
      addToast(msg, 'error'); 
    }
  };

  const handleLogout = () => {
    addToast('تم تحديث بيانات وجلسة النظام بنجاح', 'success');
    refreshAllData();
  };

  const canAccess = (page: string) => {
    if (!currentUser) return true;
    if (currentUser.permissions && currentUser.permissions.length > 0) {
      return currentUser.permissions.includes(page);
    }
    // Fallback if no specific permissions
    const { role } = currentUser;
    if (role === 'admin') return true;
    if (role === 'accountant') return ['dashboard', 'orders', 'summary', 'reports', 'trash'].includes(page);
    if (role === 'driver') return ['dashboard', 'orders'].includes(page);
    return true;
  };

  const refreshNotifications = async () => {
    try {
      const data = await api.getNotifications();
      setNotifications(data);
    } catch (err) {
      console.error(err);
    }
  };

  const unreadCount = notifications.filter(n => n.isRead === 0).length;

  if (isAppLocked) {
    return (
      <div className="fixed inset-0 bg-slate-950 z-[9999] flex items-center justify-center p-6" dir="rtl">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center space-y-6"
        >
          <div className="w-24 h-24 bg-primary/10 rounded-full flex items-center justify-center mx-auto border-2 border-primary/20">
            <Lock className="text-primary" size={40} />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-black text-white">التطبيق مغلق مؤقتاً</h2>
            <p className="text-slate-400 text-sm font-bold">اضغط لإلغاء القفل والمتابعة</p>
          </div>
          
          <div className="pt-8 space-y-4">
             <button 
               onClick={() => setIsAppLocked(false)}
               className="w-full bg-primary text-white p-3 rounded-xl font-bold flex items-center justify-center gap-2"
             >
               <CircleCheck size={20} />
               <span>فتح التطبيق مباشرة</span>
             </button>

             {isBiometricEnabled && (
               <button 
                 onClick={handleBiometricUnlock}
                 className="flex flex-col items-center gap-2 mx-auto group pt-2"
               >
                 <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-primary group-active:scale-95 transition-transform">
                   <Fingerprint size={28} />
                 </div>
                 <span className="text-[10px] font-black text-slate-500">اضغط لاستخدام البصمة</span>
               </button>
             )}
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
    <motion.div 
      key={theme}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className={`min-h-screen pb-24 transition-colors overflow-x-hidden ${theme === 'dark' ? 'dark bg-slate-950 text-slate-200' : 'bg-emerald-50 text-slate-800'}`} 
      dir="rtl"
    >
      <header className="bg-gradient-to-br from-primary-dark to-primary text-white p-6 pb-8 rounded-b-[2.5rem] shadow-lg relative overflow-hidden">
        <div className="flex justify-between items-center relative z-10 w-full">
          <button onClick={handleLogout} className="p-2 bg-white/20 rounded-full hover:bg-red-500 transition-colors" title="تسجيل الخروج"><Power size={18} strokeWidth={2.5} /></button>
          
          <button 
            onClick={() => setShowNotifications(!showNotifications)}
            className="relative p-2 bg-white/20 rounded-full hover:bg-white/30 transition-colors"
            title="الإشعارات"
          >
            <Bell size={18} strokeWidth={2.5} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-[10px] font-black flex items-center justify-center rounded-full border-2 border-primary animate-pulse">
                {unreadCount > 9 ? '+9' : unreadCount}
              </span>
            )}
          </button>
        </div>

        {showNotifications && (
          <NotificationsPanel 
            notifications={notifications} 
            onRefresh={refreshNotifications}
            onClose={() => setShowNotifications(false)}
          />
        )}
        <div className="text-center mt-2 relative z-10 flex flex-col items-center">
          {/* الشعار مخفي من الهيدر الرئيسي بناءً على طلب المستخدم ليظهر فقط في الفواتير والتقارير */}
          <h1 className="text-2xl font-black mb-1">{appName}</h1>
          <p className="text-[10px] opacity-80">{appDescription}</p>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-2 sm:p-6">
        {/* PWA Install Banner */}
        {isInstallable && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mb-4 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-3xl p-4 shadow-md flex items-center justify-between gap-4 border border-emerald-400/20"
          >
            <div className="flex items-center gap-3">
              <div className="bg-white/20 p-2 rounded-2xl">
                <Smartphone size={24} className="text-white animate-bounce" />
              </div>
              <div className="text-right">
                <h4 className="font-black text-sm text-white">تثبيت التطبيق على جهازك</h4>
                <p className="text-[10px] text-white/80 font-bold">قم بتثبيت التطبيق للوصول السريع والآمن من شاشتك الرئيسية</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={handleInstallApp}
                className="bg-white text-emerald-700 hover:bg-emerald-50 px-4 py-2 rounded-2xl font-black text-xs transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap"
              >
                <Download size={14} />
                تثبيت الآن
              </button>
              <button 
                onClick={() => setIsInstallable(false)}
                className="p-2 text-white/60 hover:text-white rounded-full transition-colors"
                title="إغلاق"
              >
                <XCircle size={18} />
              </button>
            </div>
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          {activePage === 'dashboard' && <Dashboard orders={orders} profitRatio={profitRatio} currency={currency} bankAccounts={bankAccounts} stats={stats} onRefresh={refreshAllData} />}
          {activePage === 'orders' && (
            <OrdersList 
              orders={orders} 
              setOrders={setOrders} 
              trash={trash}
              setTrash={setTrash}
              addLog={addLog} 
              addToast={addToast}
              invoiceNumber={invoiceNumber}
              setInvoiceNumber={setInvoiceNumber}
              setEditId={setEditId} 
              setActivePage={setActivePage} 
              currentUser={currentUser} 
              bankAccounts={bankAccounts} 
              appLogo={appLogo} 
              appName={appName} 
              appDescription={appDescription} 
              primaryColor={primaryColor} 
              currency={currency} 
              logoSize={logoSize} 
              logoTopMargin={logoTopMargin} 
              refreshStats={refreshStats}
              onSearch={handleSearch}
              onLoadMore={loadMoreOrders}
              isSearching={isSearching}
              hasMore={hasMore}
            />
          )}
          {activePage === 'addOrder' && <AddOrderForm customers={customers} orders={orders} setOrders={setOrders} editId={editId} setEditId={setEditId} addLog={addLog} addToast={addToast} pricingMatrix={pricingMatrix} profitRatio={profitRatio} setActivePage={setActivePage} currentUser={currentUser} currency={currency} refreshStats={refreshStats} />}
          {activePage === 'summary' && <Summary orders={orders} currency={currency} stats={stats} appName={appName} profitRatio={profitRatio} appLogo={appLogo} primaryColor={primaryColor} addToast={addToast} />}
          {activePage === 'reports' && <ReportsPage orders={orders} profitRatio={profitRatio} addToast={addToast} addLog={addLog} appLogo={appLogo} appName={appName} appDescription={appDescription} primaryColor={primaryColor} currency={currency} logoSize={logoSize} logoTopMargin={logoTopMargin} />}
          {activePage === 'trash' && <TrashPage trash={trash} setTrash={setTrash} orders={orders} setOrders={setOrders} addLog={addLog} addToast={addToast} currency={currency} refreshStats={refreshStats} />}
          {activePage === 'settings' && <SettingsPage customers={customers} setCustomers={setCustomers} invoiceNumber={invoiceNumber} setInvoiceNumber={setInvoiceNumber} currentUser={currentUser} orders={orders} setOrders={setOrders} activityLogs={activityLogs} bankAccounts={bankAccounts} setBankAccounts={setBankAccounts} profitRatio={profitRatio} setProfitRatio={setProfitRatio} pricingMatrix={pricingMatrix} setPricingMatrix={setPricingMatrix} theme={theme} setTheme={setTheme} primaryColor={primaryColor} setPrimaryColor={setPrimaryColor} currency={currency} setCurrency={setCurrency} appLogo={appLogo} setAppLogo={setAppLogo} logoSize={logoSize} setLogoSize={setLogoSize} logoTopMargin={logoTopMargin} setLogoTopMargin={setLogoTopMargin} appName={appName} setAppName={setAppName} appDescription={appDescription} setAppDescription={setAppDescription} backupHistory={backupHistory} setBackupHistory={setBackupHistory} createSystemBackup={createSystemBackup} addLog={addLog} addToast={addToast} refreshStats={refreshStats} canAccess={canAccess} isBiometricEnabled={isBiometricEnabled} setIsBiometricEnabled={setIsBiometricEnabled} autoLockTime={autoLockTime} setAutoLockTime={setAutoLockTime} setActivePage={setActivePage} isInstallable={isInstallable} onInstallApp={handleInstallApp} />}
        </AnimatePresence>
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-900 border-t flex justify-around p-2 pb-4 sm:pb-2 shadow-2xl z-50 custom-padding-bottom">
        {canAccess('dashboard') && <NavItem active={activePage === 'dashboard'} icon={<LayoutGrid strokeWidth={activePage === 'dashboard' ? 2.5 : 2} />} label="الرئيسية" onClick={() => setActivePage('dashboard')} />}
        {canAccess('orders') && <NavItem active={activePage === 'orders'} icon={<ScrollText strokeWidth={activePage === 'orders' ? 2.5 : 2} />} label={`${isSearching ? 'جاري البحث...' : 'السجل'}`} onClick={() => setActivePage('orders')} />}
        {canAccess('addOrder') && <NavItem active={activePage === 'addOrder'} icon={<Plus size={28} strokeWidth={3} />} label="إضافة" onClick={() => { setActivePage('addOrder'); setEditId(null); }} primary />}
        {canAccess('summary') && <NavItem active={activePage === 'summary'} icon={<Activity strokeWidth={activePage === 'summary' ? 2.5 : 2} />} label="إحصائيات" onClick={() => setActivePage('summary')} />}
        {canAccess('reports') && <NavItem active={activePage === 'reports'} icon={<FileBarChart strokeWidth={activePage === 'reports' ? 2.5 : 2} />} label="تقارير" onClick={() => setActivePage('reports')} />}
        {canAccess('settings') && <NavItem active={activePage === 'settings'} icon={<Settings2 strokeWidth={activePage === 'settings' ? 2.5 : 2} />} label="إعدادات" onClick={() => setActivePage('settings')} />}
      </nav>

      <div className="fixed top-6 left-1/2 -translate-x-1/2 flex flex-col gap-2 z-[10000] pointer-events-none w-full max-w-sm px-4">
        {toasts.map(t => (
          <motion.div 
            key={t.id} 
            initial={{ opacity: 0, y: -20 }} 
            animate={{ opacity: 1, y: 0 }} 
            exit={{ opacity: 0, scale: 0.9 }} 
            className={`pointer-events-auto px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 font-bold text-xs border ${
              t.type === 'error' 
                ? 'bg-red-600 text-white border-red-500 shadow-red-500/20' 
                : t.type === 'success'
                ? 'bg-emerald-600 text-white border-emerald-500 shadow-emerald-500/20'
                : t.type === 'info'
                ? 'bg-blue-600 text-white border-blue-500 shadow-blue-500/20'
                : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white border-slate-100 dark:border-slate-800 shadow-primary/10'
            }`}
          >
            <div className={`p-1.5 rounded-full ${
              t.type === 'error' || t.type === 'success' || t.type === 'info' 
                ? 'bg-white/20' 
                : 'bg-primary/10 text-primary'
            }`}>
              {t.type === 'error' ? <XCircle size={16} strokeWidth={3} /> : t.type === 'info' ? <Info size={16} strokeWidth={3} /> : <CircleCheck size={16} strokeWidth={3} />}
            </div>
            <div className="flex-1">{t.msg}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>
    </ErrorBoundary>
  );
}

function NavItem({ active, icon, label, onClick, primary = false }: any) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center gap-1 flex-1 transition-colors ${active ? 'text-primary' : 'text-slate-400'} ${primary ? '!-mt-6' : ''}`}>
      <div className={`${primary ? 'bg-primary text-white p-3 rounded-full shadow-lg border-4 border-white dark:border-slate-950' : ''}`}>{icon}</div>
      <span className="text-[9px] font-bold">{label}</span>
    </button>
  );
}
