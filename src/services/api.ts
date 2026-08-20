import { Order, ActivityLog, BankAccount, AppConfig, Currency, Customer } from "../types";
import { supabase, isSupabaseConfigured } from "./supabase";

const BASE_URL = "/api";

const getUserId = () => {
  const auth = sessionStorage.getItem('suction_auth');
  if (!auth) return '1';
  try {
    const parsed = JSON.parse(auth);
    return parsed?.id || '1';
  } catch (e) {
    return '1';
  }
};

const getUserIdHeader = () => {
  const userId = getUserId() || '1';
  return { "x-user-id": userId };
};

export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const handleResponse = async (res: Response) => {
  const contentType = res.headers.get("content-type");
  const isJson = contentType && contentType.includes("application/json");

  if (!res.ok) {
    let errorMessage = "حدث خطأ غير متوقع";
    if (isJson) {
        try {
        const data = await res.json();
        errorMessage = data.error || data.message || errorMessage;
        } catch {
        errorMessage = `خطأ ${res.status}: ${res.statusText}`;
        }
    } else {
        errorMessage = `خطأ ${res.status}: ${res.statusText}`;
    }

    if (res.status === 401) throw new ApiError("غير مصرح لك بالوصول. يرجى تسجيل الدخول.", 401);
    if (res.status === 403) throw new ApiError("ليس لديك صلاحية لإتمام هذه العملية.", 403);
    if (res.status === 404) throw new ApiError("المورد المطلوب غير موجود.", 404);
    if (res.status >= 500) throw new ApiError(`خطأ في الخادم: ${errorMessage}`, res.status);
    
    throw new ApiError(errorMessage, res.status);
  }
  return isJson ? await res.json() : null;
};

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const safeFetch = async (url: string, options?: RequestInit, retries = 2): Promise<any> => {
  try {
    const res = await fetch(url, options);
    return await handleResponse(res);
  } catch (err) {
    if (retries > 0 && (err instanceof TypeError || (err instanceof ApiError && err.status && err.status >= 500))) {
      await delay(350);
      return safeFetch(url, options, retries - 1);
    }
    console.error("fetch encountered error for URL:", url, err);
    if (err instanceof ApiError) throw err;
    if (err instanceof TypeError && (err.message.includes("fetch") || err.message.includes("Failed to fetch"))) {
      throw new ApiError("فشل الاتصال بالخادم. يرجى التأكد من اتصال الإنترنت.");
    }
    throw new ApiError(err instanceof Error ? err.message : "حدث خطأ أثناء الاتصال");
  }
};

export const api = {
  // Orders
  getOrders: async (params: { search?: string, status?: string, sector?: string, startDate?: string, endDate?: string, limit?: number, offset?: number } = {}) => {
    if (isSupabaseConfigured()) {
      try {
        console.log("[API] Attempting Supabase getOrders...");
        let query = supabase.from('orders').select('*');
        if (params.status && params.status !== 'all') {
          query = query.eq('status', params.status);
        }
        if (params.sector && params.sector !== 'all') {
          query = query.eq('sector', params.sector);
        }
        if (params.startDate) {
          query = query.gte('date', params.startDate);
        }
        if (params.endDate) {
          query = query.lte('date', params.endDate);
        }
        if (params.search) {
          const searchVal = params.search.trim();
          query = query.or(`name.ilike.%${searchVal}%,notes.ilike.%${searchVal}%,paymentMethod.ilike.%${searchVal}%`);
        }
        
        query = query.order('date', { ascending: false }).order('id', { ascending: false });
        
        if (params.limit) {
          query = query.limit(params.limit);
        }
        if (params.offset) {
          query = query.range(params.offset, params.offset + (params.limit || 10) - 1);
        }
        
        const { data, error } = await query;
        if (error) throw new ApiError(error.message);
        
        console.log(`[API] Supabase getOrders returned ${data?.length || 0} records`);
        
        if (data && data.length > 0) {
          return (data || []).map(o => ({
            ...o,
            id: Number(o.id),
            quantity: Number(o.quantity),
            completedQty: Number(o.completedQty || 0),
            totalPrice: Number(o.totalPrice || 0),
            discount: Number(o.discount || 0),
            netPrice: Number(o.netPrice || 0),
            supplyPrice: Number(o.supplyPrice || 0),
            managerDiscount: Number(o.managerDiscount || 0),
            profitRatioValue: Number(o.profitRatioValue || 0),
            initialTotal: Number(o.initialTotal || 0),
            adminDiscountValue: Number(o.adminDiscountValue || 0),
            managerDiscountValue: Number(o.managerDiscountValue || 0),
            isUpgrade: (o.isUpgrade as any) === 1 || o.isUpgrade === true,
            parentOrderId: o.parentOrderId ? Number(o.parentOrderId) : null
          })) as Order[];
        }
        console.log("[API] Supabase empty, falling back to local SQLite...");
      } catch (err: any) {
        console.warn("[API] Supabase query failed, falling back to local SQLite server:", err);
      }
    }

    // SQLite Fallback
    console.log("[API] Fetching orders from local SQLite...");
    const query = new URLSearchParams(params as any).toString();
    const records = await safeFetch(`${BASE_URL}/orders?${query}`, {
      headers: getUserIdHeader()
    }) as Order[];
    
    return records.map(o => ({
      ...o,
      isUpgrade: (o.isUpgrade as any) === 1 || o.isUpgrade === true
    }));
  },
  
  getOrderStats: async () => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('orders').select('*');
        if (error) throw new ApiError(error.message);
        
        const orders = data || [];
        const totalOrders = orders.length;
        const totalQty = orders.reduce((sum, o) => sum + (Number(o.quantity) || 0), 0);
        const totalCompletedQty = orders.reduce((sum, o) => sum + (Number(o.completedQty) || 0), 0);
        const totalNetPrice = orders.reduce((sum, o) => sum + (Number(o.netPrice) || 0), 0);
        const totalProfit = orders.reduce((sum, o) => sum + (Number(o.profitRatioValue) || 0), 0);
        
        const statusCounts = orders.reduce((acc, o) => {
          acc[o.status] = (acc[o.status] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);

        return {
          totalOrders,
          totalQty,
          totalCompletedQty,
          totalNetPrice,
          totalProfit,
          statusCounts
        };
      } catch (err: any) {
         console.warn("Supabase Stats call failed, falling back to SQLite API:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/orders/stats`, {
      headers: getUserIdHeader()
    });
  },
  
  addOrder: async (order: Order) => {
    if (isSupabaseConfigured()) {
      try {
        const payload = {
          id: order.id ? Number(order.id) : undefined,
          name: order.name,
          sector: order.sector,
          quantity: Number(order.quantity),
          completedQty: Number(order.completedQty || 0),
          type: order.type,
          paymentMethod: order.paymentMethod,
          totalPrice: Number(order.totalPrice || 0),
          discount: Number(order.discount || 0),
          discountType: order.discountType,
          netPrice: Number(order.netPrice || 0),
          supplyPrice: Number(order.supplyPrice || 0),
          status: order.status,
          date: order.date,
          month: (order as any).month || order.date.substring(0, 7),
          notes: order.notes || null,
          managerDiscount: Number(order.managerDiscount || 0),
          profitRatioValue: Number(order.profitRatioValue || 0),
          initialTotal: Number(order.initialTotal || 0),
          adminDiscountValue: Number(order.adminDiscountValue || 0),
          managerDiscountValue: Number(order.managerDiscountValue || 0),
          isUpgrade: order.isUpgrade ? 1 : 0,
          parentOrderId: order.parentOrderId ? Number(order.parentOrderId) : null
        };
        const { data, error } = await supabase.from('orders').insert([payload]).select();
        if (error) throw new ApiError(error.message);
        return data?.[0];
      } catch (err: any) {
        console.warn("Supabase insert order failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/orders`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify({ order }),
    });
  },

  updateOrder: async (id: number, order: Partial<Order>) => {
    if (isSupabaseConfigured()) {
      try {
        const payload: any = { ...order };
        if ('isUpgrade' in payload) payload.isUpgrade = payload.isUpgrade ? 1 : 0;
        const { data, error } = await supabase.from('orders').update(payload).eq('id', id).select();
        if (error) throw new ApiError(error.message);
        return data?.[0];
      } catch (err: any) {
        console.warn("Supabase update order failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/orders/${id}`, {
      method: "PUT",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify(order),
    });
  },

  deleteOrder: async (id: number) => {
    if (isSupabaseConfigured()) {
      try {
        const { error } = await supabase.from('orders').delete().eq('id', id);
        if (error) throw new ApiError(error.message);
        return { success: true };
      } catch (err: any) {
        console.warn("Supabase delete order failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/orders/${id}`, {
      method: "DELETE",
      headers: getUserIdHeader()
    });
  },

  deleteAllOrders: async () => {
    if (isSupabaseConfigured()) {
      try {
        const { error } = await supabase.from('orders').delete().gt('id', 0);
        if (error) throw new ApiError(error.message);
        return { success: true };
      } catch (err: any) {
        console.warn("Supabase clear failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/orders`, {
      method: "DELETE",
      headers: getUserIdHeader()
    });
  },

  batchAddOrders: async (orders: Order[]) => {
    if (isSupabaseConfigured()) {
      try {
        const payload = orders.map(order => ({
          id: order.id ? Number(order.id) : undefined,
          name: order.name,
          sector: order.sector,
          quantity: Number(order.quantity),
          completedQty: Number(order.completedQty || 0),
          type: order.type,
          paymentMethod: order.paymentMethod,
          totalPrice: Number(order.totalPrice || 0),
          discount: Number(order.discount || 0),
          discountType: order.discountType,
          netPrice: Number(order.netPrice || 0),
          supplyPrice: Number(order.supplyPrice || 0),
          status: order.status,
          date: order.date,
          month: (order as any).month || order.date.substring(0, 7),
          notes: order.notes || null,
          managerDiscount: Number(order.managerDiscount || 0),
          profitRatioValue: Number(order.profitRatioValue || 0),
          initialTotal: Number(order.initialTotal || 0),
          adminDiscountValue: Number(order.adminDiscountValue || 0),
          managerDiscountValue: Number(order.managerDiscountValue || 0),
          isUpgrade: order.isUpgrade ? 1 : 0,
          parentOrderId: order.parentOrderId ? Number(order.parentOrderId) : null
        }));
        const { data, error } = await supabase.from('orders').insert(payload).select();
        if (error) throw new ApiError(error.message);
        return data;
      } catch (err: any) {
        console.warn("Supabase batchAdd failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/orders/batch`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify(orders),
    });
  },

  // Logs
  getLogs: async () => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('logs').select('*').order('id', { ascending: false }).limit(500);
        if (error) throw new ApiError(error.message);
        return data as ActivityLog[];
      } catch (err: any) {
        console.warn("Supabase logs failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/logs`, {
      headers: getUserIdHeader()
    }) as ActivityLog[];
  },

  addLog: async (log: Omit<ActivityLog, 'id'>) => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('logs').insert([{
          time: log.time,
          user: log.user,
          action: log.action,
          details: log.details || null,
          type: log.type
        }]).select();
        if (error) throw new ApiError(error.message);
        return data?.[0];
      } catch (err: any) {
        console.warn("Supabase add log failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/logs`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify(log),
    });
  },

  // Users
  getUsers: async () => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('users').select('*');
        if (error) throw new ApiError(error.message);
        return (data || []).map(u => ({
          ...u,
          permissions: typeof u.permissions === 'string' ? JSON.parse(u.permissions) : u.permissions
        }));
      } catch (err: any) {
        console.warn("Supabase getUsers failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/users`, {
      headers: getUserIdHeader()
    });
  },

  addUser: async (user: any) => {
    if (isSupabaseConfigured()) {
      try {
        const payload = {
          id: user.id || String(Date.now()),
          username: user.username,
          passwordHash: user.passwordHash,
          role: user.role,
          permissions: user.permissions ? JSON.stringify(user.permissions) : null
        };
        const { data, error } = await supabase.from('users').insert([payload]).select();
        if (error) throw new ApiError(error.message);
        return data?.[0];
      } catch (err: any) {
        console.warn("Supabase addUser failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/users`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader() 
      },
      body: JSON.stringify(user),
    });
  },

  updateUser: async (id: string, user: any) => {
    if (isSupabaseConfigured()) {
      try {
        const payload: any = { ...user };
        if (payload.permissions) payload.permissions = JSON.stringify(payload.permissions);
        const { data, error } = await supabase.from('users').update(payload).eq('id', id).select();
        if (error) throw new ApiError(error.message);
        return data?.[0];
      } catch (err: any) {
        console.warn("Supabase updateUser failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/users/${id}`, {
      method: "PUT",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader() 
      },
      body: JSON.stringify(user),
    });
  },

  deleteUser: async (id: string) => {
    if (isSupabaseConfigured()) {
      try {
        const { error } = await supabase.from('users').delete().eq('id', id);
        if (error) throw new ApiError(error.message);
        return { success: true };
      } catch (err: any) {
        console.warn("Supabase deleteUser failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/users/${id}`, {
      method: "DELETE",
      headers: getUserIdHeader()
    });
  },

  // Bank Accounts
  getBankAccounts: async () => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('bank_accounts').select('*');
        if (error) throw new ApiError(error.message);
        return data as BankAccount[];
      } catch (err: any) {
        console.warn("Supabase getBankAccounts failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/bank-accounts`, {
      headers: getUserIdHeader()
    }) as BankAccount[];
  },

  saveBankAccount: async (bank: BankAccount) => {
    if (isSupabaseConfigured()) {
      try {
        const payload = {
          id: String(bank.id),
          bankName: bank.bankName,
          accName: bank.accName,
          accNum: bank.accNum,
          iban: bank.iban || null
        };
        const { data, error } = await supabase.from('bank_accounts').upsert(payload).select();
        if (error) throw new ApiError(error.message);
        return data?.[0];
      } catch (err: any) {
        console.warn("Supabase saveBankAccount failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/bank-accounts`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify(bank),
    });
  },

  deleteBankAccount: async (id: string) => {
    if (isSupabaseConfigured()) {
      try {
        const { error } = await supabase.from('bank_accounts').delete().eq('id', id);
        if (error) throw new ApiError(error.message);
        return { success: true };
      } catch (err: any) {
        console.warn("Supabase deleteBankAccount failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/bank-accounts/${id}`, {
      method: "DELETE",
      headers: getUserIdHeader()
    });
  },

  // Customers
  getCustomers: async () => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('customers').select('*').order('createdAt', { ascending: false });
        if (error) throw new ApiError(error.message);
        return data as Customer[];
      } catch (err: any) {
        console.warn("Supabase getCustomers failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/customers`, {
      headers: getUserIdHeader()
    }) as Customer[];
  },

  addCustomer: async (customer: Omit<Customer, 'id'>) => {
    if (isSupabaseConfigured()) {
      try {
        const payload = {
          id: String(Date.now()),
          name: customer.name,
          phone: customer.phone || null,
          location: customer.location || null,
          notes: (customer as any).notes || null,
          createdAt: new Date().toISOString()
        };
        const { data, error } = await supabase.from('customers').insert([payload]).select();
        if (error) throw new ApiError(error.message);
        return data?.[0];
      } catch (err: any) {
        console.warn("Supabase addCustomer failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/customers`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify(customer),
    });
  },

  batchAddCustomers: async (customers: any[]) => {
    if (isSupabaseConfigured()) {
      try {
        const payload = customers.map(c => ({
          id: c.id || String(Date.now() + Math.random()),
          name: c.name,
          phone: c.phone || null,
          location: c.location || null,
          notes: c.notes || null,
          createdAt: new Date().toISOString()
        }));
        const { data, error } = await supabase.from('customers').upsert(payload).select();
        if (error) throw new ApiError(error.message);
        return data;
      } catch (err: any) {
        console.warn("Supabase batchAddCustomers failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/customers/batch`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify(customers),
    });
  },

  updateCustomer: async (id: string, customer: Customer) => {
    if (isSupabaseConfigured()) {
      try {
        const payload = {
          name: customer.name,
          phone: customer.phone || null,
          location: customer.location || null,
          notes: (customer as any).notes || null
        };
        const { data, error } = await supabase.from('customers').update(payload).eq('id', id).select();
        if (error) throw new ApiError(error.message);
        return data?.[0];
      } catch (err: any) {
        console.warn("Supabase updateCustomer failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/customers/${id}`, {
      method: "PUT",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify(customer),
    });
  },

  deleteCustomer: async (id: string) => {
    if (isSupabaseConfigured()) {
      try {
        const { error } = await supabase.from('customers').delete().eq('id', id);
        if (error) throw new ApiError(error.message);
        return { success: true };
      } catch (err: any) {
        console.warn("Supabase deleteCustomer failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/customers/${id}`, {
      method: "DELETE",
      headers: getUserIdHeader()
    });
  },

  // Config
  getConfig: async <T>(key: string): Promise<T | null> => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('config').select('value').eq('key', key).maybeSingle();
        if (error) throw new ApiError(error.message);
        if (data && data.value) {
          try {
            return JSON.parse(data.value) as T;
          } catch {
            return data.value as any as T;
          }
        }
        return null;
      } catch (err: any) {
        console.warn("Supabase getConfig failed, using local fallback:", err);
      }
    }

    try {
      const data = await safeFetch(`${BASE_URL}/config/${key}`, {
        headers: getUserIdHeader()
      });
      if (data && typeof data === 'object' && 'value' in data) return data.value as T;
      return data as T;
    } catch {
      return null;
    }
  },

  saveConfig: async (key: string, value: any) => {
    if (isSupabaseConfigured()) {
      try {
        const stringVal = typeof value === 'object' ? JSON.stringify(value) : String(value);
        const { error } = await supabase.from('config').upsert({ key, value: stringVal });
        if (error) throw new ApiError(error.message);
        return { success: true };
      } catch (err: any) {
        console.warn("Supabase saveConfig failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/config/${key}`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify({ value }),
    });
  },

  login: async (username: string, pin: string) => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('users').select('*').eq('username', username).eq('passwordHash', pin).maybeSingle();
        if (error) throw new ApiError(error.message);
        if (!data) {
          throw new ApiError("اسم المستخدم أو رمز PIN الخاص بك غير صحيح.", 401);
        }
        let permissions = [];
        try {
          if (data.permissions) {
            permissions = typeof data.permissions === 'string' ? JSON.parse(data.permissions) : data.permissions;
          } else if (data.role === 'admin') {
            permissions = ["dashboard", "orders", "addOrder", "summary", "reports", "settings", "manage_users"];
          }
        } catch (e) {}
        
        const loginData = { 
          id: data.id, 
          username: data.username, 
          role: data.role, 
          fullName: data.username === 'admin' ? 'المدير العام' : (data.username === 'acc' ? 'المحاسب المالي' : 'سائق شاحنة'), 
          permissions 
        };
        sessionStorage.setItem('suction_auth', JSON.stringify(loginData));
        return loginData;
      } catch (err: any) {
        console.warn("Supabase login checked, falling back to local SQLite credentials:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password: pin }),
    });
  },

  // Notifications
  getNotifications: async () => {
    if (isSupabaseConfigured()) {
      try {
        const userId = getUserId() || 'all';
        const { data, error } = await supabase.from('notifications')
          .select('*')
          .or(`userId.eq.${userId},userId.eq.all`)
          .order('time', { ascending: false })
          .limit(50);
        if (error) throw new ApiError(error.message);
        return (data || []).map(n => ({
          ...n,
          isRead: n.isRead === 1 || n.isRead === true
        }));
      } catch (err: any) {
        console.warn("Supabase getNotifications failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/notifications`, {
      headers: getUserIdHeader()
    });
  },

  addNotification: async (notif: { userId?: string, title: string, message: string, type?: string }) => {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('notifications').insert([{
          userId: notif.userId || 'all',
          title: notif.title,
          message: notif.message,
          time: new Date().toISOString(),
          isRead: 0,
          type: notif.type || 'info'
        }]).select();
        if (error) throw new ApiError(error.message);
        return data?.[0];
      } catch (err: any) {
        console.warn("Supabase addNotification failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/notifications`, {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        ...getUserIdHeader() 
      },
      body: JSON.stringify(notif),
    });
  },

  markNotificationsRead: async () => {
    if (isSupabaseConfigured()) {
      try {
        const userId = getUserId() || 'all';
        const { error } = await supabase.from('notifications')
          .update({ isRead: 1 })
          .or(`userId.eq.${userId},userId.eq.all`);
        if (error) throw new ApiError(error.message);
        return { success: true };
      } catch (err: any) {
        console.warn("Supabase markNotificationsRead failed, using local fallback:", err);
      }
    }

    return await safeFetch(`${BASE_URL}/notifications/read-all`, {
      method: "POST",
      headers: getUserIdHeader()
    });
  },

  // Bulk Operations
  bulkUpdateOrderStatus: async (ids: number[], status: string) => {
    return await safeFetch(`${BASE_URL}/orders/bulk-status`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify({ ids, status }),
    });
  },

  bulkDeleteOrders: async (ids: number[]) => {
    return await safeFetch(`${BASE_URL}/orders/bulk-delete`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify({ ids }),
    });
  },

  // Import Audits
  getImportAudits: async () => {
    return await safeFetch(`${BASE_URL}/import-audits`, {
      headers: getUserIdHeader()
    });
  },

  addImportAudit: async (audit: any) => {
    return await safeFetch(`${BASE_URL}/import-audits`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify(audit),
    });
  },

  // Full Unified Backup & Restore
  getFullBackup: async () => {
    return await safeFetch(`${BASE_URL}/backup/full`, {
      headers: getUserIdHeader()
    });
  },

  restoreFullBackup: async (data: any) => {
    return await safeFetch(`${BASE_URL}/backup/restore`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getUserIdHeader()
      },
      body: JSON.stringify({ data }),
    });
  }
};

