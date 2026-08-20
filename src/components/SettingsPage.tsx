import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Settings2, Database, ShieldCheck, Landmark, History, Trash2, CloudUpload, Save, Plus, X, Laptop, RotateCw, FileJson, Share2, Palette, OctagonAlert, Trash, Copy, Check, ExternalLink, Clock, FileDown, Layers, TrendingDown, TrendingUp, WalletMinimal, Download, RefreshCw, AlertTriangle, Fingerprint, AlertCircle, Smartphone
} from 'lucide-react';
import { Order, ActivityLog, BankAccount, PricingMatrix, Sector, Backup, WhiteType, Currency, CURRENCIES, User, Customer } from '../types';
import { DeleteReasonModal } from './DeleteReasonModal';
import { formatNum, safeCopyToClipboard } from '../utils/helpers';
import { Line, Doughnut } from 'react-chartjs-2';

interface SettingsPageProps {
  currentUser: User | null;
  canAccess: (page: string) => boolean;
  orders: Order[];
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  invoiceNumber: number;
  setInvoiceNumber: (num: number) => void;
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  activityLogs: ActivityLog[];
  setBankAccounts: (accounts: BankAccount[]) => void;
  bankAccounts: BankAccount[];
  profitRatio: number;
  setProfitRatio: (ratio: number) => void;
  pricingMatrix: PricingMatrix;
  setPricingMatrix: (matrix: PricingMatrix) => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  primaryColor: string;
  setPrimaryColor: (color: string) => void;
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  appLogo: string | null;
  setAppLogo: (logo: string | null) => void;
  logoSize: number;
  setLogoSize: (size: number) => void;
  logoTopMargin: number;
  setLogoTopMargin: (margin: number) => void;
  appName: string;
  setAppName: (name: string) => void;
  appDescription: string;
  setAppDescription: (desc: string) => void;
  backupHistory: Backup[];
  setBackupHistory: (backups: Backup[]) => void;
  createSystemBackup: (type?: 'auto' | 'manual') => void;
  addLog: (action: string, details: string, type?: 'default' | 'delete' | 'edit') => void;
  addToast: (msg: string, type?: string) => void;
  refreshStats?: () => void;
  setActivePage: (page: string) => void;
  isBiometricEnabled: boolean;
  setIsBiometricEnabled: (enabled: boolean) => void;
  autoLockTime: number;
  setAutoLockTime: (time: number) => void;
  isInstallable?: boolean;
  onInstallApp?: () => void;
}

const THEME_COLORS = [
  { name: 'emerald', value: '#0D9488' },
  { name: 'blue', value: '#2563EB' },
  { name: 'indigo', value: '#4F46E5' },
  { name: 'violet', value: '#7C3AED' },
  { name: 'purple', value: '#9333EA' },
  { name: 'pink', value: '#DB2777' },
  { name: 'rose', value: '#E11D48' },
  { name: 'orange', value: '#EA580C' },
  { name: 'amber', value: '#D97706' },
  { name: 'slate', value: '#475569' },
];

import { api } from '../services/api';
import { checkSupabaseConnection, updateSupabaseConfig, getActiveConfig, migrateLocalDataToSupabase } from '../services/supabase';
import SmartImportExcel from './SmartImportExcel';

export default function SettingsPage({
  currentUser, canAccess, orders, setOrders, customers, setCustomers, invoiceNumber, setInvoiceNumber, activityLogs, bankAccounts, setBankAccounts, profitRatio, setProfitRatio, 
  pricingMatrix, setPricingMatrix, theme, setTheme, primaryColor, setPrimaryColor, 
  currency, setCurrency, appLogo, setAppLogo, logoSize, setLogoSize, logoTopMargin, setLogoTopMargin,
  appName, setAppName, appDescription, setAppDescription,
  backupHistory, setBackupHistory, createSystemBackup, addLog, addToast,
  refreshStats, setActivePage, isBiometricEnabled, setIsBiometricEnabled, autoLockTime, setAutoLockTime,
  isInstallable, onInstallApp
}: SettingsPageProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [newUser, setNewUser] = useState<{ id?: string, username: string, passwordHash: string, role: string, permissions: string[] }>({ username: '', passwordHash: '', role: 'accountant', permissions: [] });
  
  React.useEffect(() => {
    // We fetch users here.
    api.getUsers().then(setUsers).catch(() => {});
  }, []);

  const [localPricing, setLocalPricing] = useState<PricingMatrix>(pricingMatrix);
  const [localRatio, setLocalRatio] = useState(profitRatio * 100);
  const [localAppName, setLocalAppName] = useState(appName);
  const [localAppDesc, setLocalAppDesc] = useState(appDescription);
  const [confirmAction, setConfirmAction] = useState<{ type: 'reset_system' | 'restore_backup' | 'delete_bank' | 'delete_bulk_banks' | 'backup' | 'manual_backup', backupId?: string, bankId?: string } | null>(null);
  const [showBankForm, setShowBankForm] = useState(false);
  const [newBank, setNewBank] = useState({ bankName: '', accName: '', accNum: '', iban: '' });
  const [selectedBanks, setSelectedBanks] = useState<string[]>([]);
  const [resetOptions, setResetOptions] = useState({ settings: false, records: false });
  const [backupOptions, setBackupOptions] = useState({ settings: false, records: false });
  const [lastCopied, setLastCopied] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genQuantity, setGenQuantity] = useState(1000);
  const [activeTab, setActiveTab] = useState<'identity' | 'pricing' | 'banks' | 'security' | 'system'>('system');
  const [showAbout, setShowAbout] = useState(false);
  const [supabaseTestStatus, setSupabaseTestStatus] = useState<{ status: 'idle' | 'testing' | 'success' | 'error', message: string }>({ status: 'idle', message: '' });

  const configKeys = getActiveConfig();
  const [supabaseUrlInput, setSupabaseUrlInput] = useState(configKeys.url);
  const [supabaseKeyInput, setSupabaseKeyInput] = useState(configKeys.anonKey);
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationStatus, setMigrationStatus] = useState<{ success?: boolean; summary?: string; errors?: string[] } | null>(null);
  const [showSqlSetup, setShowSqlSetup] = useState(false);

  const handleSaveSupabaseConfig = async () => {
    updateSupabaseConfig(supabaseUrlInput.trim(), supabaseKeyInput.trim());
    addToast('تم حفظ إعدادات الاتصال بـ Supabase!', 'success');
    handleTestSupabase();
  };

  const handleMigrateData = async () => {
    if (!supabaseUrlInput || !supabaseKeyInput) {
      addToast('يرجى تحديد وضبط إعدادات Supabase والاتصال بها أولاً!', 'error');
      return;
    }
    
    setIsMigrating(true);
    setMigrationStatus(null);
    addToast('بدأت عملية المزامنة السحابية الشاملة...', 'info');
    
    try {
      const result = await migrateLocalDataToSupabase(api);
      setMigrationStatus(result);
      if (result.success) {
        addToast('اكتملت مزامنة كافة البيانات السحابية بنجاح تام!', 'success');
        addLog('تعديل نظام', 'مزامنة وتصدير كامل قاعدة البيانات المحلية إلى Supabase', 'edit');
        if (refreshStats) refreshStats();
      } else {
        addToast('حدثت بعض الأخطاء أثناء المزامنة السحابية', 'error');
      }
    } catch (err: any) {
      setMigrationStatus({
        success: false,
        summary: 'حدث خطأ استثنائي أثناء محاولة المزامنة.',
        errors: [err?.message || String(err)]
      });
      addToast('فشلت المزامنة السحابية', 'error');
    } finally {
      setIsMigrating(false);
    }
  };

  const handleTestSupabase = async () => {
    setSupabaseTestStatus({ status: 'testing', message: 'يجري الاتصال بقاعدة بيانات Supabase...' });
    const res = await checkSupabaseConnection();
    if (res.success) {
      setSupabaseTestStatus({ status: 'success', message: res.message });
      addToast('نجح الاتصال بـ Supabase!', 'success');
    } else {
      setSupabaseTestStatus({ status: 'error', message: res.message });
      addToast('فشل اتصال قاعدة البيانات', 'error');
    }
  };

  const handleSaveRatio = async () => {
    const ratio = localRatio / 100;
    setProfitRatio(ratio);
    try {
      await api.saveConfig('profit_ratio', ratio);
      addLog('تعديل نظام', `تغيير نسبة التوزيع إلى ${localRatio}%`, 'edit');
      addToast('تم حفظ النسبة');
    } catch (err) {
      addToast('فشل حفظ النسبة في قاعدة البيانات', 'error');
    }
  };

  const handleSaveAppDetails = async () => {
    try {
      setAppName(localAppName);
      setAppDescription(localAppDesc);
      await api.saveConfig('app_name', localAppName);
      await api.saveConfig('app_description', localAppDesc);
      addLog('تعديل هوية التطبيق', `تغيير الاسم إلى ${localAppName}`, 'edit');
      addToast('تم حفظ بيانات هوية التطبيق');
    } catch (err) {
      addToast('فشل حفظ البيانات', 'error');
    }
  };

  const handleRestoreBackup = async (backupId: string) => {
    const backup = backupHistory.find(b => b.id === backupId);
    if (backup) {
      try {
        setOrders(backup.data.orders);
        await api.batchAddOrders(backup.data.orders);
        
        setBankAccounts(backup.data.bankAccounts);
        for (const b of backup.data.bankAccounts) await api.saveBankAccount(b);
        
        setPricingMatrix(backup.data.pricingMatrix);
        await api.saveConfig('pricing_matrix', backup.data.pricingMatrix);
        
        setProfitRatio(backup.data.profitRatio);
        await api.saveConfig('profit_ratio', backup.data.profitRatio);
        
        addLog('استرجاع بيانات', `استرجاع نسخة احتياطية من ${backup.dateStr}`, 'edit');
        addToast('تم استرجاع البيانات بنجاح');
      } catch (err) {
        addToast('فشل استرجاع بعض البيانات من قاعدة البيانات', 'error');
      }
    }
    setConfirmAction(null);
  };

  const handleConfirmBackup = (options: { settings: boolean; records: boolean }) => {
    const data: any = { date: new Date().toISOString() };
    if (options.records) {
      data.orders = orders;
    }
    if (options.settings) {
      data.pricingMatrix = pricingMatrix;
      data.profitRatio = profitRatio;
      data.bankAccounts = bankAccounts;
    }
    
    // If both are false, maybe fallback to all? Let's assume all if both false for now or handle explicitly
    if (!options.records && !options.settings) {
      // Default all
      Object.assign(data, { orders, pricingMatrix, profitRatio, bankAccounts });
    }

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suction_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    addToast('تم تصدير النسخة الاحتياطية');
    setConfirmAction(null);
  };

  const [userToDelete, setUserToDelete] = useState<User | null>(null);

  const executeReset = async (options?: { settings: boolean; records: boolean }, reason: string = 'تصفير النظام') => {
    if (!confirmAction) return;
    try {
      if (confirmAction.type === 'reset_system' && options) {
        if (options.records) {
          setOrders([]);
          await api.deleteAllOrders();
          addLog('تصفير', `مسح كافة سجلات التوريد | السبب: ${reason}`, 'delete');
        }
        if (options.settings) {
          await Promise.all(bankAccounts.map(b => api.deleteBankAccount(b.id)));
          setBankAccounts([]);
          setBackupHistory([]);
          setProfitRatio(0.1); 
          await api.saveConfig('profit_ratio', 0.1);
          addLog('تصفير', `إعادة ضبط إعدادات النظام | السبب: ${reason}`, 'delete');
        }
        addToast('تمت إعادة ضبط النظام بناءً على اختياراتك');
      } else if (confirmAction.type === 'restore_backup' && confirmAction.backupId) {
        await handleRestoreBackup(confirmAction.backupId);
      }
      refreshStats?.();
    } catch (err) {
      addToast('فشل في تنفيذ العملية في قاعدة البيانات', 'error');
    }
    setConfirmAction(null);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2000000) {
        addToast('حجم الصورة كبير جداً (الأقصى 2MB)', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = async () => {
        const logo = reader.result as string;
        setAppLogo(logo);
        await api.saveConfig('app_logo', logo);
        addToast('تم رفع الشعار بنجاح');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSavePricing = async () => {
    setPricingMatrix(localPricing);
    try {
      await api.saveConfig('pricing_matrix', localPricing);
      addLog('تعديل نظام', 'تحديث أسعار التوريد', 'edit');
      addToast('تم حفظ الأسعار');
    } catch (err) {
      addToast('فشل حفظ الأسعار في قاعدة البيانات', 'error');
    }
  };

  const handleAddBank = async () => {
    if (!newBank.bankName || !newBank.accNum) return addToast('يرجى ملء البيانات الأساسية', 'error');
    const account: BankAccount = { ...newBank, id: Date.now().toString() };
    try {
      await api.saveBankAccount(account);
      setBankAccounts([...bankAccounts, account]);
      setNewBank({ bankName: '', accName: '', accNum: '', iban: '' });
      setShowBankForm(false);
      addLog('إعدادات البنوك', `إضافة حساب جديد: ${newBank.bankName}`, 'default');
      addToast('تم إضافة الحساب بنجاح');
    } catch (err) {
      addToast('فشل إضافة الحساب البنكي', 'error');
    }
  };

  const handleDeleteBank = async (id: string, reason: string = 'إزالة حساب بنكي') => {
    try {
      const bank = bankAccounts.find(b => b.id === id);
      await api.deleteBankAccount(id);
      setBankAccounts(bankAccounts.filter(b => b.id !== id));
      addLog('إعدادات البنوك', `حذف حساب بنكي (${bank?.bankName || id}) | السبب: ${reason}`, 'delete');
      addToast('تم حذف الحساب');
    } catch (err) {
      addToast('فشل حذف الحساب البنكي', 'error');
    }
    setConfirmAction(null);
  };

  const handleDeleteBulkBanks = async (reason: string = 'حذف جماعي') => {
    try {
      for (const id of selectedBanks) {
        await api.deleteBankAccount(id);
      }
      setBankAccounts(bankAccounts.filter(b => !selectedBanks.includes(b.id)));
      setSelectedBanks([]);
      addLog('إعدادات البنوك', `حذف ${selectedBanks.length} حساب بنكي | السبب: ${reason}`, 'delete');
      addToast('تم حذف الحسابات المحددة');
    } catch (err) {
      addToast('فشل حذف بعض الحسابات', 'error');
    }
    setConfirmAction(null);
  };

  const handleThemeChange = async (newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
    await api.saveConfig('theme', newTheme);
  };

  const handleColorChange = async (color: string) => {
    setPrimaryColor(color);
    await api.saveConfig('theme_color', color);
  };

  const handleSaveUser = async () => {
    try {
       if (editingUser) {
         await api.updateUser(editingUser.id!, newUser);
       } else {
         await api.addUser(newUser);
       }
       const updatedUsers = await api.getUsers();
       setUsers(updatedUsers);
       addToast("تم حفظ بيانات المستخدم بنجاح");
       setShowUserForm(false);
    } catch (e: any) {
       addToast(e.message || "حدث خطأ أثناء حفظ المستخدم", "error");
    }
  };

  const handleDeleteUser = async (id: string, reason: string = 'إلغاء حساب مستخدم') => {
    try {
      const targetUser = users.find(u => u.id === id);
      await api.deleteUser(id);
      const updatedUsers = await api.getUsers();
      setUsers(updatedUsers);
      addLog('إدارة المستخدمين', `حذف المستخدم (${targetUser?.username || id}) | السبب: ${reason}`, 'delete');
      addToast("تم حذف المستخدم بنجاح", "success");
      setUserToDelete(null);
    } catch (e: any) {
      addToast(e.message || "فشل حذف المستخدم", "error");
    }
  };

  const handleCurrencyChange = async (currCode: Currency) => {
    setCurrency(currCode);
    try {
      await api.saveConfig('currency', currCode);
      addToast(`تم تغيير العملة`);
      addLog('تغيير العملة', `تغيير العملة إلى ${currCode}`, 'edit');
    } catch (err) {
      console.error(err);
    }
  };

  const handleGenerateBatch = async () => {
    if (genQuantity <= 0) return addToast('يرجى إدخال عدد صحيح', 'error');
    setIsGenerating(true);
    addToast(`بدء توليد ${genQuantity} سجل...`);
    
    // We'll generate in chunks and use the batch API
    const CHUNK_SIZE = 5000;
    const sectors: Sector[] = ['المنزلي', 'التجاري', 'مؤسسة شركات'];
    const types: WhiteType[] = ['الكبير', 'الصغير'];
    
    let totalAdded = 0;
    const startTime = Date.now();

    while (totalAdded < genQuantity) {
      const currentBatchSize = Math.min(CHUNK_SIZE, genQuantity - totalAdded);
      const batchOrders: Order[] = [];
      const batchTimeBase = Date.now();

    for(let i = 0; i < currentBatchSize; i++) {
        const sector = sectors[Math.floor(Math.random() * sectors.length)];
        const type = types[Math.floor(Math.random() * types.length)];
        const qty = Math.floor(Math.random() * 5) + 1;
        const price = pricingMatrix[type][sector];
        const subTotal = price * qty;
        
        // Random manager discount (occasionally)
        const managerDiscount = Math.random() > 0.8 ? Math.floor(Math.random() * (subTotal * 0.1)) : 0;
        const total = subTotal - managerDiscount;
        
        // Random corporate discount
        const discountType = Math.random() > 0.5 ? 'percentage' : 'amount';
        const discountVal = discountType === 'percentage' ? (Math.random() > 0.7 ? 5 : 0) : 0;
        
        let discounted = discountType === 'percentage' ? total * (1 - discountVal / 100) : total - discountVal;
        if (discounted < 0) discounted = 0;

        const profitRatioValue = Math.round(discounted * profitRatio);
        const netPrice = profitRatioValue;
        const finalSupply = discounted - netPrice;

        batchOrders.push({
          id: batchTimeBase + totalAdded + i,
          name: `عميل محاكاة #${totalAdded + i + orders.length}`,
          date: new Date(Date.now() - Math.floor(Math.random() * 60 * 24 * 60 * 60 * 1000)).toISOString().split('T')[0], // Last 2 months
          sector,
          type,
          quantity: qty,
          completedQty: qty,
          totalPrice: total,
          supplyPrice: finalSupply,
          netPrice: netPrice,
          discount: discountVal,
          discountType,
          paymentMethod: Math.random() > 0.5 ? 'نقدي' : 'تحويل بنكي',
          notes: 'بيانات اختبار أداء النظام',
          status: 'تم',
          managerDiscount,
          managerDiscountType: 'amount',
          profitRatioValue
        });
      }

      try {
        await api.batchAddOrders(batchOrders);
        totalAdded += currentBatchSize;
        if (totalAdded < 500) { // Only update local state for the first few to keep UI responsive
           setOrders(prev => [...batchOrders, ...prev].slice(0, 500));
        }
      } catch (err) {
        addToast('فشل في توليد بعض السجلات', 'error');
        break;
      }
    }

    addLog('اختبار أداء', `توليد ${totalAdded} سجل تجريبي`, 'default');
    addToast(`تمت إضافة ${totalAdded.toLocaleString()} سجل بنجاح!`);
    setIsGenerating(false);
    refreshStats?.();
  };

  const copyToClipboard = (text: string, id: string) => {
    safeCopyToClipboard(text).then(ok => {
      if (ok) {
        setLastCopied(id);
        addToast('تم النسخ للحافظة');
        setTimeout(() => setLastCopied(null), 2000);
      }
    });
  };

  const shareSelectedBanks = () => {
    const selectedList = bankAccounts.filter(b => selectedBanks.includes(b.id));
    if (selectedList.length === 0) return addToast('يرجى تحديد حساب واحد على الأقل', 'error');

    let shareText = "*بيانات الحسابات البنكية للمؤسسة:*\n\n";
    selectedList.forEach((b, i) => {
      shareText += `${i + 1}. *بنك ${b.bankName}*\n`;
      shareText += `   الاسم: ${b.accName}\n`;
      shareText += `   الحساب: ${b.accNum}\n`;
      if (b.iban) shareText += `   IBAN: ${b.iban}\n`;
      shareText += `------------------\n`;
    });

    if (navigator.share) {
      navigator.share({ title: 'بيانات حسابات البنك', text: shareText }).catch(() => {
        safeCopyToClipboard(shareText).then(ok => {
          if (ok) addToast('تم نسخ جميع الحسابات المحددة');
        });
      });
    } else {
      safeCopyToClipboard(shareText).then(ok => {
        if (ok) addToast('تم نسخ الحسابات المحددة');
      });
    }
  };

  const toggleBankSelection = (id: string) => {
    setSelectedBanks(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleExportBackup = () => {
    const data = { orders, pricingMatrix, profitRatio, bankAccounts, date: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suction_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    addToast('تم تصدير النسخة الاحتياطية');
  };

  const tabs = [
    { id: 'system' as const, label: 'النظام', icon: Database },
    { id: 'identity' as const, label: 'الهوية', icon: Palette },
    { id: 'pricing' as const, label: 'الأسعار', icon: Settings2 },
    { id: 'banks' as const, label: 'البنوك', icon: Landmark },
    { id: 'security' as const, label: 'الأمان', icon: ShieldCheck },
  ];

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="pb-24 px-2 sm:px-4 min-h-screen">
      
      {/* شريط التنقل العلوي الفاخر */}
      <div className="sticky top-0 z-40 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md pt-2 pb-3 mb-6 border-b border-slate-100 dark:border-slate-800 -mx-2 px-2 sm:mx-0 sm:px-0">
        <div className="grid grid-cols-5 gap-1 sm:gap-2 py-1 w-full">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 py-2 sm:py-2.5 rounded-xl text-[10px] sm:text-xs font-black transition-all duration-300 outline-none w-full text-center ${
                  isActive 
                    ? 'text-white scale-[1.03]' 
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/40 dark:hover:bg-slate-800'
                }`}
                style={{
                  backgroundColor: isActive ? primaryColor : undefined,
                  boxShadow: isActive ? `0 4px 14px 0 ${primaryColor}40` : undefined
                }}
              >
                <Icon size={14} strokeWidth={2.5} className="flex-shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -15 }}
          transition={{ duration: 0.2 }}
          className="space-y-6"
        >
          {activeTab === 'identity' && (
            <>
              {/* هوية التطبيق والمظهر */}
              <section className="bg-white dark:bg-slate-900 rounded-[2rem] p-6 shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
                <h3 className="font-black flex items-center gap-2 pb-2 border-b dark:border-slate-800"><Palette size={18} className="text-primary"/> هوية التطبيق والمظهر</h3>
                
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div className="text-[10px] font-bold text-slate-400">بيانات المؤسسة (تظهر في الفواتير)</div>
                    <div className="space-y-3">
                      <input 
                        type="number"
                        placeholder="رقم الفاتورة القادم"
                        className="w-full bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border-none text-xs font-black text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        value={invoiceNumber}
                        onChange={async (e) => {
                          const val = parseInt(e.target.value) || 1;
                          setInvoiceNumber(val);
                          await api.saveConfig('invoice_number', val);
                        }}
                      />
                      <input 
                        type="text" 
                        placeholder="وصف المؤسسة / الرقم الضريبي" 
                        className="w-full bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border-none text-xs font-black text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        value={localAppDesc}
                        onChange={e => setLocalAppDesc(e.target.value)}
                      />
                      <button 
                        onClick={handleSaveAppDetails}
                        className="bg-primary text-white text-[10px] font-black px-4 py-2 rounded-xl"
                      >
                        تحديث بيانات الهوية
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="text-[10px] font-bold text-slate-400">شعار المؤسسة (يظهر في التقارير)</div>
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                      <div className="w-24 h-24 flex-shrink-0 rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden relative group">
                        {appLogo ? (
                          <>
                            <img src={appLogo} alt="Logo" className="w-full h-full object-contain" />
                            <div className="absolute inset-0 bg-black/40 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <Trash size={16} strokeWidth={2.5} />
                            </div>
                          </>
                        ) : (
                          <CloudUpload size={24} strokeWidth={2.5} className="text-slate-300" />
                        )}
                      </div>
                      <div className="flex-1 space-y-2">
                        <label className="block">
                          <span className="sr-only">Choose logo</span>
                          <input type="file" accept="image/*" onChange={handleLogoUpload} className="block w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-[10px] file:font-black file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer" />
                        </label>
                        <div className="space-y-3 pt-2">
                          <div className="flex justify-between items-center text-[9px] font-black">
                            <span>حجم الشعار ({logoSize}%)</span>
                            <input type="range" min="20" max="200" value={logoSize} onChange={e => setLogoSize(parseInt(e.target.value))} className="w-24 h-1 bg-primary/20 rounded-full appearance-none accent-primary" />
                          </div>
                          <div className="flex justify-between items-center text-[9px] font-black">
                            <span>التحكم للأعلى/للأسفل ({logoTopMargin}px)</span>
                            <input type="range" min="-50" max="100" value={logoTopMargin} onChange={e => setLogoTopMargin(parseInt(e.target.value))} className="w-24 h-1 bg-primary/20 rounded-full appearance-none accent-primary" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="text-[10px] font-bold text-slate-400">اختر اللون الأساسي للنظام</div>
                    <div className="flex flex-wrap gap-2">
                      {THEME_COLORS.map(c => (
                        <button
                          key={c.name}
                          onClick={() => handleColorChange(c.value)}
                          className={`w-10 h-10 rounded-full transition-all flex items-center justify-center ${primaryColor === c.value ? 'scale-125 ring-4 ring-slate-100 dark:ring-slate-800' : 'hover:scale-110'}`}
                          style={{ backgroundColor: c.value }}
                        >
                          {primaryColor === c.value && <Check size={20} className="text-white" />}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                  <div className="pt-2 grid sm:grid-cols-2 gap-3">
                    <button 
                      onClick={() => handleThemeChange(theme === 'light' ? 'dark' : 'light')} 
                      className="w-full flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-white dark:bg-slate-800 rounded-xl shadow-sm">
                          {theme === 'light' ? <Palette size={18} /> : <Palette size={18} className="text-indigo-400" />}
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-black">نمط المظهر</div>
                          <div className="text-[10px] opacity-50">{theme === 'light' ? 'الوضع المضيء' : 'الوضع الليلي'}</div>
                        </div>
                      </div>
                      <div className={`w-12 h-6 flex items-center rounded-full px-1 transition-colors ${theme === 'dark' ? 'bg-primary' : 'bg-slate-300'}`}>
                        <div className={`bg-white w-4 h-4 rounded-full shadow-md transition-transform ${theme === 'dark' ? '-translate-x-6' : 'translate-x-0'}`} />
                      </div>
                    </button>

                    <button 
                      onClick={() => setShowAbout(true)} 
                      className="w-full flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all text-right group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary/10 text-primary rounded-xl shadow-sm group-hover:scale-110 transition-transform">
                          <AlertCircle size={18} strokeWidth={2.5} />
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-black text-slate-800 dark:text-white">معلومات وحول التطبيق</div>
                          <div className="text-[10px] text-slate-400">الإصدار، المطور، وحقوق النظام</div>
                        </div>
                      </div>
                      <span className="text-xs font-black text-primary bg-primary/10 px-3 py-1 rounded-xl">عرض التفاصيل</span>
                    </button>
                  </div>
                </section>
            </>
          )}

          {activeTab === 'pricing' && (
            <>
              {/* اختيار العملة الافتراضية */}
              <section className="bg-white dark:bg-slate-900 rounded-[2rem] p-6 shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
                <h3 className="font-black flex items-center gap-2 pb-2 border-b dark:border-slate-800"><RotateCw size={18} strokeWidth={2.5} className="text-primary"/> اختيار العملة الافتراضية</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {CURRENCIES.map(curr => (
                    <button
                      key={curr.code}
                      onClick={() => handleCurrencyChange(curr.code)}
                      className={`p-3 rounded-2xl border-2 transition-all flex flex-col items-center gap-1 ${currency === curr.code ? 'border-primary bg-primary/5' : 'border-slate-50 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'}`}
                    >
                      <span className="text-2xl">{curr.flag}</span>
                      <span className="text-[10px] font-black">{curr.label}</span>
                      <span className="text-[9px] opacity-50 font-mono">{curr.symbol} ({curr.code})</span>
                    </button>
                  ))}
                </div>
              </section>

              {/* الأسعار الافتراضية للقطاعات */}
              <section className="bg-white dark:bg-slate-900 rounded-[2rem] p-6 shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
                <h3 className="font-black flex items-center gap-2 pb-2 border-b dark:border-slate-800"><Settings2 size={18} strokeWidth={2.5} className="text-primary"/> الأسعار الافتراضية للقطاعات</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {["الكبير", "الصغير"].map(type => (
                    <div key={type} className="p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl space-y-2">
                      <div className="text-xs font-black text-primary mb-2">ويت {type}</div>
                      {["المنزلي", "التجاري", "مؤسسة شركات"].map(sector => (
                        <div key={sector} className="flex justify-between items-center gap-2">
                          <span className="text-[10px] font-bold opacity-60">{sector}</span>
                          <input type="number" className="w-20 p-1 border dark:border-slate-700 bg-white dark:bg-slate-900 rounded text-center text-xs font-bold" value={localPricing[type][sector as Sector]} onChange={e => setLocalPricing({...localPricing, [type]: {...localPricing[type], [sector]: parseInt(e.target.value) || 0}})} />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <button onClick={handleSavePricing} className="w-full bg-primary text-white p-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2"><Save size={16}/> حفظ الأسعار</button>
              </section>

              {/* نسبة الصافي */}
              <section className="bg-white dark:bg-slate-900 rounded-[2rem] p-6 shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
                <h3 className="font-black flex items-center gap-2 pb-2 border-b dark:border-slate-800"><ShieldCheck size={18} strokeWidth={2.5} className="text-indigo-500"/> نسبة الصافي من التوريد ({localRatio}%)</h3>
                <input type="range" className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-primary" value={localRatio} onChange={e => setLocalRatio(parseInt(e.target.value))} />
                <button onClick={handleSaveRatio} className="w-full bg-indigo-600 text-white p-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2"><Save size={16}/> حفظ النسبة</button>
              </section>
            </>
          )}

          {activeTab === 'banks' && (
            <>
              {/* الحسابات البنكية */}
              <section className="bg-white dark:bg-slate-900 rounded-[2rem] p-6 shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
                <div className="flex justify-between items-center pb-2 border-b dark:border-slate-800">
                  <h3 className="font-black flex items-center gap-2"><Landmark size={18} strokeWidth={2.5} className="text-emerald-500"/> الحسابات البنكية</h3>
                  <button 
                    onClick={() => setShowBankForm(!showBankForm)}
                    className="p-2 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 rounded-xl hover:scale-110 transition-transform"
                  >
                    {showBankForm ? <X size={16} strokeWidth={2.5}/> : <Plus size={16} strokeWidth={2.5}/>}
                  </button>
                </div>

                {showBankForm && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="space-y-4 pt-2 overflow-hidden"
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <input 
                        placeholder="اسم البنك" 
                        className="w-full bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border-none text-xs font-black text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        value={newBank.bankName}
                        onChange={e => setNewBank({...newBank, bankName: e.target.value})}
                      />
                      <input 
                        placeholder="اسم صاحب الحساب" 
                        className="w-full bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border-none text-xs font-black text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        value={newBank.accName}
                        onChange={e => setNewBank({...newBank, accName: e.target.value})}
                      />
                    </div>
                    <input 
                      placeholder="رقم الحساب" 
                      className="w-full bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border-none text-xs font-black text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      value={newBank.accNum}
                      onChange={e => setNewBank({...newBank, accNum: e.target.value})}
                    />
                    <input 
                      placeholder="رقم الآيبان (IBAN)" 
                      className="w-full bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border-none text-xs font-black text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      value={newBank.iban}
                      onChange={e => setNewBank({...newBank, iban: e.target.value})}
                    />
                    <button 
                      onClick={handleAddBank}
                      className="w-full bg-emerald-600 text-white p-3 rounded-xl font-black text-xs flex items-center justify-center gap-2"
                    >
                      <Save size={14}/> حفظ الحساب
                    </button>
                  </motion.div>
                )}

                <div className="space-y-3">
                  {bankAccounts.length === 0 ? (
                    <div className="text-center py-6 opacity-30 italic text-[10px]">لا يوجد حسابات مضافة حالياً</div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-[10px] font-bold opacity-40">قائمة الحسابات ({bankAccounts.length})</span>
                        {selectedBanks.length > 0 && (
                          <div className="flex items-center gap-2">
                            <button 
                              onClick={() => setConfirmAction({ type: 'delete_bulk_banks' })}
                              className="flex items-center gap-1.5 text-red-500 text-[10px] font-black bg-red-50 dark:bg-red-900/20 px-3 py-1.5 rounded-full hover:bg-red-100 transition-colors"
                            >
                              <Trash2 size={12}/> سلة المحذوفات ({selectedBanks.length})
                            </button>
                            <button 
                              onClick={shareSelectedBanks}
                              className="flex items-center gap-1.5 text-primary text-[10px] font-black bg-primary/10 px-3 py-1.5 rounded-full"
                            >
                              <Share2 size={12}/> مشاركة ({selectedBanks.length})
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="grid gap-3">
                        {bankAccounts.map(b => (
                          <div key={b.id} className={`p-4 rounded-2xl border-2 transition-all flex justify-between items-center group relative overflow-hidden ${selectedBanks.includes(b.id) ? 'border-primary bg-primary/5 shadow-sm' : 'border-slate-50 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'}`}>
                            <div className="flex items-center gap-4 flex-1">
                              <button 
                                onClick={() => toggleBankSelection(b.id)}
                                className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors flex-shrink-0 ${selectedBanks.includes(b.id) ? 'bg-primary border-primary text-white' : 'border-slate-300 dark:border-slate-600'}`}
                              >
                                {selectedBanks.includes(b.id) && <Check size={12}/>}
                              </button>
                              <div className="overflow-hidden">
                                <div className="text-xs font-black text-slate-800 dark:text-slate-200 truncate">{b.bankName} - {b.accName}</div>
                                <div className="text-[10px] font-mono opacity-50 truncate mt-0.5">{b.accNum}</div>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-2">
                              <button 
                                onClick={() => copyToClipboard(`بنك: ${b.bankName}\nالحساب: ${b.accNum}${b.iban ? `\nIBAN: ${b.iban}` : ''}`, b.id)}
                                className={`p-2 rounded-xl transition-all flex-shrink-0 ${lastCopied === b.id ? 'bg-emerald-500 text-white' : 'bg-white dark:bg-slate-800 text-slate-400 group-hover:text-primary'}`}
                              >
                                {lastCopied === b.id ? <Check size={14}/> : <Copy size={14}/>}
                              </button>
                              {/* hidden individual delete button when selecting */}
                              {selectedBanks.length === 0 && (
                                <button 
                                  onClick={() => setConfirmAction({ type: 'delete_bank', bankId: b.id })}
                                  className="p-2 rounded-xl bg-white dark:bg-slate-800 text-slate-300 hover:text-red-500 flex-shrink-0 transition-colors"
                                >
                                  <Trash2 size={14}/>
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          {activeTab === 'security' && (
            <>
              {/* إعدادات الأمان والحماية */}
              <section className="bg-white dark:bg-slate-900 rounded-[2rem] p-6 shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
                <h3 className="font-black flex items-center gap-2 pb-2 border-b dark:border-slate-800">
                  <ShieldCheck size={18} strokeWidth={2.5} className="text-emerald-500"/> إعدادات الأمان والحماية
                </h3>
                
                <div className="space-y-4">
                  <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 rounded-xl">
                        <Fingerprint size={18} />
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-black">تفعيل بصمة الإصبع</div>
                        <div className="text-[10px] opacity-50 font-bold">المطالبة بالبصمة عند فتح التطبيق</div>
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        const nextVal = !isBiometricEnabled;
                        setIsBiometricEnabled(nextVal);
                        api.saveConfig('biometric_enabled', nextVal).catch(console.error);
                        addLog('تعديل أمان', `${nextVal ? 'تفعيل' : 'إلغاء'} بصمة الإصبع`, 'edit');
                        addToast(nextVal ? 'تم تفعيل حماية البصمة' : 'تم إيقاف حماية البصمة');
                      }}
                      className={`w-12 h-6 flex items-center rounded-full px-1 transition-colors ${isBiometricEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'}`}
                    >
                      <div className={`bg-white w-4 h-4 rounded-full shadow-md transition-transform ${isBiometricEnabled ? 'translate-x-[22px]' : 'translate-x-0'}`} />
                    </button>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 rounded-xl">
                        <Clock size={18} />
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-black">قفل التطبيق تلقائياً</div>
                        <div className="text-[10px] opacity-50 font-bold">عند وضع التطبيق في الخلفية</div>
                      </div>
                    </div>
                    
                    <select 
                      value={autoLockTime}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        setAutoLockTime(val);
                        api.saveConfig('auto_lock_time', val).catch(console.error);
                        addLog('تعديل أمان', `تغيير زمن القفل التلقائي إلى ${e.target.selectedOptions[0].text}`, 'edit');
                        addToast('تم تحديث إعدادات القفل التلقائي');
                      }}
                      className="w-full bg-white dark:bg-slate-900 p-3 rounded-xl border-none text-xs font-black text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-primary outline-none"
                    >
                      <option value={0}>إيقاف القفل التلقائي</option>
                      <option value={1}>فوراً</option>
                      <option value={60}>بعد دقيقة</option>
                      <option value={300}>بعد خمس دقائق</option>
                      <option value={1800}>بعد نصف ساعة</option>
                      <option value={3600}>بعد ساعة</option>
                    </select>
                  </div>
                </div>
              </section>


            </>
          )}

          {activeTab === 'system' && (
            <>
              {/* تثبيت التطبيق كـ تطبيق جوال مستقل */}
              <section className="bg-gradient-to-r from-emerald-500/10 to-teal-500/5 dark:from-emerald-950/20 dark:to-teal-950/10 rounded-[2rem] p-6 shadow-sm border border-emerald-500/20 dark:border-emerald-500/10 space-y-4">
                <div className="flex justify-between items-center pb-2 border-b border-emerald-500/10">
                  <h3 className="font-black flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                    <Smartphone size={20} strokeWidth={2.5} className="text-emerald-600 dark:text-emerald-400" />
                    تثبيت التطبيق على الجوال والكمبيوتر (PWA)
                  </h3>
                  <span className="text-[9px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-3 py-1 rounded-full font-black">مفعل ويعمل</span>
                </div>

                <div className="space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-bold leading-relaxed">
                    من خلال تثبيت التطبيق، سيظهر كأيقونة على شاشتك الرئيسية ويعمل بملء الشاشة مع تحميل فوري وسرعة فائقة حتى بدون وجود شبكة إنترنت!
                  </p>

                  <button 
                    onClick={onInstallApp}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white p-4 rounded-2xl font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-500/10 transition-colors"
                  >
                    <Download size={16} />
                    تثبيت التطبيق الآن على جهازك
                  </button>

                  <div className="pt-2 border-t border-emerald-500/10 space-y-2">
                    <div className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">دليل التثبيت السريع حسب نوع جهازك:</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-black leading-relaxed">
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl space-y-1">
                        <span className="text-emerald-600 dark:text-emerald-400">🤖 هواتف الأندرويد ومتصفح Chrome:</span>
                        <p className="text-slate-500 dark:text-slate-400 text-[10px] font-medium">اضغط على النقاط الثلاث في زاوية المتصفح العليا ثم اختر <b className="text-slate-700 dark:text-slate-200">"تثبيت التطبيق" (Install)</b>.</p>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl space-y-1">
                        <span className="text-indigo-600 dark:text-indigo-400">🍎 هواتف الآيفون ومتصفح Safari:</span>
                        <p className="text-slate-500 dark:text-slate-400 text-[10px] font-medium">اضغط على زر <b className="text-slate-700 dark:text-slate-200">"مشاركة" (Share)</b> في الأسفل ثم اختر <b className="text-slate-700 dark:text-slate-200">"إضافة إلى الشاشة الرئيسية" (Add to Home)</b>.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* أدوات إضافية */}
              <section className="bg-white dark:bg-slate-900 rounded-[2rem] p-6 shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
                <h3 className="font-black flex items-center gap-2 pb-2 border-b dark:border-slate-800"><Settings2 size={18} strokeWidth={2.5} className="text-primary"/> أدوات إضافية</h3>
                
                <button 
                  onClick={() => setActivePage('trash')}
                  className="w-full flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-xl shadow-sm">
                      <Trash size={18} />
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-black">سلة المهملات</div>
                      <div className="text-[10px] opacity-50">استرجاع الملفات والمحذوفات</div>
                    </div>
                  </div>
                  <ExternalLink size={16} className="text-slate-400"/>
                </button>
              </section>



              {/* إدارة النظام والبيانات */}
              <section className="bg-white dark:bg-slate-900 rounded-[2rem] p-6 shadow-sm border border-slate-100 dark:border-slate-800 space-y-4">
                <div className="flex justify-between items-center pb-2 border-b dark:border-slate-800">
                  <h3 className="font-black flex items-center gap-2"><Database size={18} strokeWidth={2.5} className="text-indigo-500"/> إدارة النظام والبيانات</h3>
                  <button 
                    onClick={() => setConfirmAction({ type: 'manual_backup' })}
                    className="p-2 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 rounded-xl hover:scale-110 transition-transform flex items-center gap-2 text-[10px] font-black"
                  >
                    <FileDown size={14} strokeWidth={2.5}/> نسخة يدوية
                  </button>
                </div>

                <div className="space-y-4">
                  <div className="bg-slate-50 dark:bg-slate-800/30 p-4 rounded-2xl border border-slate-100 dark:border-slate-800/50">
                    <div className="flex items-center gap-3 mb-3">
                      <Clock size={16} className="text-slate-400" />
                      <div className="text-xs font-black">سجل النسخ الاحتياطي التلقائي</div>
                    </div>
                    
                    <div className="space-y-2">
                      {backupHistory.length === 0 ? (
                        <div className="text-center py-4 text-[10px] opacity-40 italic">لا يوجد نسخ محفوظة حالياً</div>
                      ) : (
                        backupHistory.map(b => (
                          <div key={b.id} className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex justify-between items-center shadow-sm">
                            <div className="flex items-center gap-3">
                              <div className={`p-2 rounded-lg ${b.type === 'auto' ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600' : 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600'}`}>
                                {b.type === 'auto' ? <Layers size={14} /> : <Download size={14} />}
                              </div>
                              <div>
                                <div className="text-[10px] font-black">{b.dateStr}</div>
                                <div className="text-[8px] opacity-50 font-mono italic">{b.timeStr}</div>
                              </div>
                            </div>
                            <button 
                              onClick={() => setConfirmAction({ type: 'restore_backup', backupId: b.id })}
                              className="text-[9px] font-black text-primary px-3 py-1.5 bg-primary/5 rounded-lg hover:bg-primary hover:text-white transition-all"
                            >
                              استرجاع
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <button 
                      onClick={() => setConfirmAction({ type: 'backup' })} 
                      className="flex items-center justify-center gap-2 bg-slate-50 dark:bg-slate-800 p-4 rounded-3xl font-black text-xs border border-slate-100 dark:border-slate-800 hover:bg-primary hover:text-white transition-all shadow-sm"
                    >
                      <FileJson size={18}/> تصدير خارجي
                    </button>
                    <button 
                      onClick={() => setConfirmAction({ type: 'reset_system' })}
                      className="flex items-center justify-center gap-2 bg-red-50 dark:bg-red-950/20 text-red-600 p-4 rounded-3xl font-black text-xs border border-red-100 dark:border-red-900/30 hover:bg-red-600 hover:text-white transition-all shadow-sm"
                    >
                      <Trash2 size={18}/> التهيئة الكاملة
                    </button>
                  </div>

                  {/* استيراد البيانات الذكي */}
                  <div className="pt-4 border-t dark:border-slate-800">
                    <h4 className="text-[11px] font-black text-slate-400 mb-4 flex items-center gap-2 uppercase tracking-wider">
                      <CloudUpload size={14}/> استيراد بيانات Excel الذكي
                    </h4>
                    <SmartImportExcel 
                       onImportComplete={async () => {
                         try {
                           const updatedOrders = await api.getOrders({ limit: 5000 });
                           setOrders(updatedOrders);
                           const updatedCust = await api.getCustomers();
                           setCustomers(updatedCust);
                         } catch (e) {
                           console.error('Refresh after import failed:', e);
                         }
                         refreshStats?.();
                         addLog('استيراد بيانات', 'استيراد سجلات من ملف Excel خارجي', 'default');
                       }}
                       addToast={addToast}
                       pricingMatrix={pricingMatrix}
                       profitRatio={profitRatio}
                    />
                  </div>

                  <div className="pt-2 space-y-3">
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
                      <input 
                        type="number" 
                        className="w-full sm:w-24 p-3 bg-slate-100 dark:bg-slate-800 rounded-2xl font-black text-center text-xs"
                        value={genQuantity}
                        onChange={e => setGenQuantity(parseInt(e.target.value) || 0)}
                        placeholder="العدد"
                      />
                      <button 
                        disabled={isGenerating}
                        onClick={handleGenerateBatch}
                        className={`w-full sm:flex-1 text-white p-4 rounded-3xl font-black text-xs flex items-center justify-center gap-2 transition-all border-2 ${isGenerating ? 'bg-slate-500 border-slate-400 opacity-50' : 'bg-primary border-primary hover:opacity-90 shadow-lg shadow-primary/20'}`}
                      >
                        {isGenerating ? <RotateCw size={16} className="animate-spin" strokeWidth={2.5} /> : <RotateCw size={16} strokeWidth={2.5} />}
                        {isGenerating ? 'جاري التوليد...' : `توليد ${genQuantity.toLocaleString()} سجل (اختبار الضغط)`}
                      </button>
                    </div>
                    <p className="text-[10px] text-slate-400 text-center italic">يتم التوليد على كميات (Batches) لتجنب تعليق التطبيق</p>
                  </div>
                </div>
              </section>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Modal التأكيد */}
      <AnimatePresence>
        {confirmAction && (
          <div className="fixed inset-0 bg-black/60 z-[1000] backdrop-blur-sm flex items-center justify-center p-6" dir="rtl">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl text-center border-4 border-slate-50 dark:border-slate-800"
            >
              <div className={`p-5 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-6 ${['reset_system', 'delete_bank', 'delete_bulk_banks'].includes(confirmAction.type) ? 'bg-red-100 text-red-600' : confirmAction.type === 'restore_backup' ? 'bg-indigo-100 text-indigo-600' : 'bg-orange-100 text-orange-600'}`}>
                {confirmAction.type === 'restore_backup' ? <RefreshCw size={40} /> : <AlertTriangle size={40} />}
              </div>
              <h3 className="text-xl font-black mb-3 text-slate-800 dark:text-white">
                {confirmAction.type === 'reset_system' ? 'تصفير شامل' : confirmAction.type === 'backup' || confirmAction.type === 'manual_backup' ? 'تصدير نسخة احتياطية' : confirmAction.type === 'restore_backup' ? 'استرجاع النسخة' : confirmAction.type === 'delete_bank' ? 'حذف الحساب البنكي' : confirmAction.type === 'delete_bulk_banks' ? 'حذف الحسابات المحددة' : 'تصفير العجز'}
              </h3>
              <p className="text-sm text-slate-500 mb-8 leading-relaxed font-bold">
                {confirmAction.type === 'reset_system' 
                  ? 'اختر البيانات التي تريد مسحها وتصفيرها:'
                  : confirmAction.type === 'backup' || confirmAction.type === 'manual_backup'
                  ? 'هل تريد إنشاء نسخة احتياطية للنظام الآن؟ سيتم حفظ النسخة محلياً في السجل.'
                  : confirmAction.type === 'restore_backup'
                  ? 'سيتم استبدال البيانات الحالية بالكامل ببيانات هذه النسخة. هل تريد المتابعة؟'
                  : confirmAction.type === 'delete_bank'
                  ? `هل أنت متأكد من حذف حساب بنك ${bankAccounts.find(b => b.id === confirmAction.bankId)?.bankName}؟`
                  : confirmAction.type === 'delete_bulk_banks'
                  ? `هل أنت متأكد من حذف (${selectedBanks.length}) حساب بنكي؟`
                  : 'هل أنت متأكد من تصفير رصيد العجز الحالي؟'}
              </p>
              {(confirmAction.type === 'reset_system' || confirmAction.type === 'backup') && (
                <div className="space-y-3 text-right mb-8">
                  <label className="flex items-center gap-3 text-xs font-black cursor-pointer">
                    <input type="checkbox" checked={confirmAction.type === 'reset_system' ? resetOptions.settings : backupOptions.settings} onChange={e => confirmAction.type === 'reset_system' ? setResetOptions(prev => ({...prev, settings: e.target.checked})) : setBackupOptions(prev => ({...prev, settings: e.target.checked}))} className="rounded text-primary"/>
                    {confirmAction.type === 'reset_system' ? 'تصفير الإعدادات' : 'تضمين الإعدادات'}
                  </label>
                  <label className="flex items-center gap-3 text-xs font-black cursor-pointer">
                    <input type="checkbox" checked={confirmAction.type === 'reset_system' ? resetOptions.records : backupOptions.records} onChange={e => confirmAction.type === 'reset_system' ? setResetOptions(prev => ({...prev, records: e.target.checked})) : setBackupOptions(prev => ({...prev, records: e.target.checked}))} className="rounded text-primary"/>
                    {confirmAction.type === 'reset_system' ? 'مسح سجلات التوريد' : 'تضمين السجلات'}
                  </label>
                </div>
              )}
              <div className="grid gap-3">
                <button 
                  onClick={() => {
                    if (confirmAction.type === 'delete_bank' && confirmAction.bankId) {
                      handleDeleteBank(confirmAction.bankId);
                    } else if (confirmAction.type === 'delete_bulk_banks') {
                      handleDeleteBulkBanks();
                    } else if (confirmAction.type === 'backup') {
                      handleConfirmBackup(backupOptions);
                    } else if (confirmAction.type === 'manual_backup') {
                      createSystemBackup('manual');
                      setConfirmAction(null);
                    } else if (confirmAction.type === 'reset_system') {
                      executeReset(resetOptions);
                    } else {
                      executeReset();
                    }
                  }}
                  className={`w-full text-white p-4 rounded-2xl font-black shadow-lg ${['reset_system', 'delete_bank', 'delete_bulk_banks'].includes(confirmAction.type) ? 'bg-red-500 shadow-red-500/20' : confirmAction.type === 'restore_backup' ? 'bg-indigo-600 shadow-indigo-600/20' : 'bg-orange-500 shadow-orange-500/20'}`}
                >
                  نعم، متأكد
                </button>
                <button 
                  onClick={() => setConfirmAction(null)}
                  className="w-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 p-4 rounded-2xl font-black"
                >
                  تراجع
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete User Modal */}
      <DeleteReasonModal
        isOpen={!!userToDelete}
        title="حذف حساب مستخدم"
        itemName={userToDelete?.username}
        warningText="هل أنت متأكد من إلغاء وحذف حساب هذا المستخدم؟ يرجى إدخال أو تحديد سبب الحذف لتوثيق العملية:"
        confirmButtonText="تأكيد حذف المستخدم"
        presetReasons={[
          'استقالة / إنهاء خدمة',
          'إعادة هيكلة الصلاحيات',
          'إنشاء حساب مكرر',
          'أخرى (سبب مخصص)'
        ]}
        onConfirm={(reason) => userToDelete?.id && handleDeleteUser(userToDelete.id, reason)}
        onClose={() => setUserToDelete(null)}
      />

      {/* Delete Single Bank Account Modal */}
      <DeleteReasonModal
        isOpen={confirmAction?.type === 'delete_bank'}
        title="حذف حساب بنكي"
        itemName={bankAccounts.find(b => b.id === confirmAction?.bankId)?.bankName}
        warningText="هل أنت متأكد من حذف الحساب البنكي؟ يرجى اختيار أو كتابة سبب الحذف لتوثيقه في السجل:"
        confirmButtonText="تأكيد حذف الحساب البنكي"
        presetReasons={[
          'إغلاق الحساب البنكي',
          'تغيير بيانات البنك',
          'حساب مكرر / مدخل بالخطأ',
          'أخرى (سبب مخصص)'
        ]}
        onConfirm={(reason) => confirmAction?.bankId && handleDeleteBank(confirmAction.bankId, reason)}
        onClose={() => setConfirmAction(null)}
      />

      {/* Delete Bulk Bank Accounts Modal */}
      <DeleteReasonModal
        isOpen={confirmAction?.type === 'delete_bulk_banks'}
        title="حذف الحسابات البنكية المحددة"
        warningText={`أنت على وشك حذف (${selectedBanks.length}) حسابات بنكية دفعة واحدة. يرجى تحديد سبب الحذف لتوثيق العملية:`}
        confirmButtonText="تأكيد الحذف الجماعي"
        presetReasons={[
          'تصفية الحسابات القديمة',
          'تحديث وتنظيف قائمة البنوك',
          'إعادة ضبط إعدادات البنوك',
          'أخرى (سبب مخصص)'
        ]}
        onConfirm={(reason) => handleDeleteBulkBanks(reason)}
        onClose={() => setConfirmAction(null)}
      />



      {/* نافذة معلومات التطبيق */}
      <AnimatePresence>
        {showAbout && (
          <div className="fixed inset-0 bg-black/60 z-[1000] backdrop-blur-sm flex items-center justify-center p-6" dir="rtl" onClick={() => setShowAbout(false)}>
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2rem] p-8 shadow-2xl space-y-4"
              onClick={e => e.stopPropagation()}
            >
              <h3 className="text-xl font-black text-center text-primary flex items-center justify-center gap-2 mb-4">
                <AlertCircle size={22} strokeWidth={2.5} /> معلومات التطبيق
              </h3>
              <div className="space-y-4">
                <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl">
                   <div className="text-[10px] font-bold text-slate-400 mb-1">اسم التطبيق</div>
                   <div className="font-black text-sm text-slate-800 dark:text-white">نظام إدارة التوريدات والمحاسبة الذكي</div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl">
                   <div className="text-[10px] font-bold text-slate-400 mb-1">الإصدار</div>
                   <div className="font-black text-sm text-slate-800 dark:text-white">v1.2.0</div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl">
                   <div className="text-[10px] font-bold text-slate-400 mb-1">المطور / Developer</div>
                   <div className="font-black text-sm text-slate-800 dark:text-white">Powered by MouStaFa MaQtari</div>
                </div>
              </div>
              <p className="text-xs text-center text-slate-500 dark:text-slate-400 font-bold leading-relaxed pt-2">
                جميع الحقوق محفوظة © 2026
              </p>
              <button 
                onClick={() => setShowAbout(false)}
                className="w-full bg-primary text-white p-3 rounded-2xl font-black text-sm hover:bg-primary/90 transition-colors"
              >
                إغلاق
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
