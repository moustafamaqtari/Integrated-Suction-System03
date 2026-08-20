import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Get keys from env or localStorage
let currentUrl = import.meta.env.VITE_SUPABASE_URL || localStorage.getItem('suction_supabase_url') || '';
let currentKey = import.meta.env.VITE_SUPABASE_ANON_KEY || localStorage.getItem('suction_supabase_key') || '';

// Fallback host to prevent SDK errors
const defaultUrl = 'https://placeholder-project.supabase.co';
const defaultKey = 'placeholder-anon-key';

let internalClient = createClient(
  currentUrl || defaultUrl,
  currentKey || defaultKey
);

// We export a proxy so any static imports of 'supabase' always use the latest configured instance instantly
export const supabase = new Proxy({} as SupabaseClient, {
  get(target, prop, receiver) {
    return Reflect.get(internalClient, prop, receiver);
  }
}) as SupabaseClient;

// Update configuration dynamically without requiring service restarts!
export function updateSupabaseConfig(url: string, anonKey: string) {
  currentUrl = url;
  currentKey = anonKey;
  
  if (url) {
    localStorage.setItem('suction_supabase_url', url);
  } else {
    localStorage.removeItem('suction_supabase_url');
  }

  if (anonKey) {
    localStorage.setItem('suction_supabase_key', anonKey);
  } else {
    localStorage.removeItem('suction_supabase_key');
  }

  internalClient = createClient(
    url || defaultUrl,
    anonKey || defaultKey
  );
}

export function isSupabaseConfigured(): boolean {
  return !!currentUrl && 
         !!currentKey && 
         currentUrl !== 'your_supabase_project_url' && 
         currentKey !== 'your_supabase_anon_public_key' &&
         !currentUrl.includes('placeholder-project');
}

export function getActiveConfig() {
  return {
    url: currentUrl,
    anonKey: currentKey
  };
}

export async function checkSupabaseConnection(): Promise<{ success: boolean; message: string; details?: any }> {
  if (!currentUrl || !currentKey) {
    return {
      success: false,
      message: 'بيانات الاتصال بـ Supabase غير مكتملة. يرجى إدخال الرابط ومفتاح الوصول (Anon Key).'
    };
  }

  try {
    // Attempt a simple lightweight select query
    const { data, error } = await internalClient.from('config').select('key').limit(1);
    
    if (error) {
      // If table doesn't exist yet, but we authenticated, it counts as a success with warnings
      if (error.code === 'PGRST116' || error.message?.includes('relation') || error.message?.includes('does not exist')) {
        return {
          success: true,
          message: 'تم الاتصال بالخادم بنجاح! ولكن لم نجد بعض الجداول، يرجى تشغيل سكربت تهيئة قاعدة البيانات في Supabase.',
          details: error
        };
      }
      return {
        success: false,
        message: `خطأ في الاستعلام: ${error.message} (رمز الخطأ: ${error.code})`,
        details: error
      };
    }

    return {
      success: true,
      message: 'تم الاتصال بقاعدة بيانات Supabase السحابية بنجاح! جميع الجداول مهيأة وجاهزة للعمل.'
    };
  } catch (err: any) {
    return {
      success: false,
      message: `فشل الاتصال بالإنترنت أو الخادم: ${err?.message || err}`
    };
  }
}

// Full Cloud Migration function
export async function migrateLocalDataToSupabase(localApi: any): Promise<{ 
  success: boolean; 
  summary: string;
  errors: string[];
}> {
  const errors: string[] = [];
  const stats = {
    users: 0,
    customers: 0,
    orders: 0,
    bankAccounts: 0,
    logs: 0,
    config: 0,
    notifications: 0
  };

  try {
    if (!isSupabaseConfigured()) {
      throw new Error('قاعدة بيانات Supabase غير مهيئة بعد.');
    }

    // 1. Migrate App Configs
    try {
      const keys = ['pricingMatrix', 'profitRatio'];
      for (const k of keys) {
        const val = await localApi.getConfig(k);
        if (val !== null) {
          const { error } = await internalClient.from('config').upsert({
            key: k,
            value: JSON.stringify(val)
          });
          if (error) errors.push(`لوحة التحكم - التهيئة (${k}): ${error.message}`);
          else stats.config++;
        }
      }
    } catch (e: any) {
      errors.push(`فشل قراءة لوحة التهيئة المحلية: ${e.message}`);
    }

    // 2. Migrate Users
    try {
      const localUsers = await localApi.getUsers();
      if (Array.isArray(localUsers) && localUsers.length > 0) {
        const payload = localUsers.map(u => ({
          id: String(u.id),
          username: u.username,
          passwordHash: u.passwordHash,
          role: u.role,
          permissions: u.permissions ? JSON.stringify(u.permissions) : null
        }));
        const { error } = await internalClient.from('users').upsert(payload);
        if (error) errors.push(`المستخدمون: ${error.message}`);
        else stats.users = localUsers.length;
      }
    } catch (e: any) {
      errors.push(`فشل قراءة المستخدمين محلياً: ${e.message}`);
    }

    // 3. Migrate Customers
    try {
      const localCustomers = await localApi.getCustomers();
      if (Array.isArray(localCustomers) && localCustomers.length > 0) {
        const payload = localCustomers.map(c => ({
          id: String(c.id),
          name: c.name,
          phone: c.phone || null,
          location: c.location || null,
          notes: c.notes || null,
          createdAt: c.createdAt || new Date().toISOString()
        }));
        const { error } = await internalClient.from('customers').upsert(payload);
        if (error) errors.push(`العملاء: ${error.message}`);
        else stats.customers = localCustomers.length;
      }
    } catch (e: any) {
      errors.push(`فشل قراءة العملاء محلياً: ${e.message}`);
    }

    // 4. Migrate Bank Accounts
    try {
      const localBanks = await localApi.getBankAccounts();
      if (Array.isArray(localBanks) && localBanks.length > 0) {
        const payload = localBanks.map(b => ({
          id: String(b.id),
          bankName: b.bankName,
          accName: b.accName,
          accNum: b.accNum,
          iban: b.iban || null
        }));
        const { error } = await internalClient.from('bank_accounts').upsert(payload);
        if (error) errors.push(`البنوك: ${error.message}`);
        else stats.bankAccounts = localBanks.length;
      }
    } catch (e: any) {
      errors.push(`فشل قراءة البنوك محلياً: ${e.message}`);
    }

    // 5. Migrate Orders
    try {
      // Get maximum up to 10000 orders
      const localOrders = await localApi.getOrders({ limit: 10000 });
      if (Array.isArray(localOrders) && localOrders.length > 0) {
        // Chunk orders migration to prevent Supabase payload limits
        const chunkSize = 200;
        let successCount = 0;
        for (let i = 0; i < localOrders.length; i += chunkSize) {
          const chunk = localOrders.slice(i, i + chunkSize);
          const payload = chunk.map(o => ({
            id: Number(o.id),
            name: o.name,
            sector: o.sector,
            quantity: Number(o.quantity),
            completedQty: Number(o.completedQty),
            type: o.type,
            paymentMethod: o.paymentMethod,
            totalPrice: Number(o.totalPrice),
            discount: Number(o.discount),
            discountType: o.discountType,
            netPrice: Number(o.netPrice),
            supplyPrice: Number(o.supplyPrice),
            status: o.status,
            date: o.date,
            month: o.month || null,
            notes: o.notes || null,
            managerDiscount: Number(o.managerDiscount || 0),
            profitRatioValue: Number(o.profitRatioValue || 0),
            initialTotal: Number(o.initialTotal || 0),
            adminDiscountValue: Number(o.adminDiscountValue || 0),
            managerDiscountValue: Number(o.managerDiscountValue || 0),
            isUpgrade: o.isUpgrade ? 1 : 0,
            parentOrderId: o.parentOrderId ? Number(o.parentOrderId) : null
          }));
          const { error } = await internalClient.from('orders').upsert(payload);
          if (error) {
            errors.push(`الطلبات دفعة ${i / chunkSize + 1}: ${error.message}`);
          } else {
            successCount += chunk.length;
          }
        }
        stats.orders = successCount;
      }
    } catch (e: any) {
      errors.push(`فشل قراءة الطلبات محلياً: ${e.message}`);
    }

    // 6. Migrate Logs
    try {
      const localLogs = await localApi.getLogs();
      if (Array.isArray(localLogs) && localLogs.length > 0) {
        const payload = localLogs.map(l => ({
          id: l.id ? Number(l.id) : undefined,
          time: l.time,
          user: l.user,
          action: l.action,
          details: l.details || null,
          type: l.type
        }));
        const { error } = await internalClient.from('logs').upsert(payload);
        if (error) errors.push(`السجلات والتقارير: ${error.message}`);
        else stats.logs = localLogs.length;
      }
    } catch (e: any) {
      errors.push(`فشل قراءة السجلات محلياً: ${e.message}`);
    }

    // 7. Migrate Notifications
    try {
      const localNotifs = await localApi.getNotifications();
      if (Array.isArray(localNotifs) && localNotifs.length > 0) {
        const payload = localNotifs.map(n => ({
          id: n.id ? Number(n.id) : undefined,
          userId: n.userId || 'all',
          title: n.title,
          message: n.message,
          time: n.time || new Date().toISOString(),
          isRead: n.isRead ? 1 : 0,
          type: n.type || 'info'
        }));
        const { error } = await internalClient.from('notifications').upsert(payload);
        if (error) errors.push(`الإشعارات: ${error.message}`);
        else stats.notifications = localNotifs.length;
      }
    } catch (e: any) {
      errors.push(`فشل قراءة الإشعارات محلياً: ${e.message}`);
    }

  } catch (err: any) {
    errors.push(`مات المهاجر بأكمله: ${err.message || err}`);
  }

  const summary = `تم نقل: ${stats.orders} طلباً، ${stats.customers} عميلاً، ${stats.bankAccounts} حساباً بنكياً، ${stats.config} إعدادات، ${stats.users} مستخدمين، ${stats.logs} سجل نشاط، و ${stats.notifications} إشعارات.`;

  return {
    success: errors.length === 0,
    summary,
    errors
  };
}
