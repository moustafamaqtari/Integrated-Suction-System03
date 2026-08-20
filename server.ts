import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import Database from "better-sqlite3";
import cors from "cors";

// Initialize Database
let db: Database.Database;
try {
  db = new Database("database.sqlite");
  console.log("[SERVER] Database connected successfully");
} catch (err) {
  console.error("[SERVER] Database connection failed:", err);
  // Create an in-memory fallback to prevent total crash if possible, or just rethrow
  throw err;
}

// Enable WAL mode for performance
try {
  db.pragma('journal_mode = WAL');
} catch (e) {
  console.warn("WAL mode failed:", e);
}

// Define Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    sector TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    completedQty INTEGER NOT NULL,
    type TEXT NOT NULL,
    paymentMethod TEXT NOT NULL,
    totalPrice REAL NOT NULL,
    discount REAL NOT NULL,
    discountType TEXT NOT NULL,
    netPrice REAL NOT NULL,
    supplyPrice REAL NOT NULL,
    status TEXT NOT NULL,
    date TEXT NOT NULL,
    month TEXT,
    notes TEXT,
    managerDiscount REAL DEFAULT 0,
    profitRatioValue REAL DEFAULT 0,
    initialTotal REAL DEFAULT 0,
    adminDiscountValue REAL DEFAULT 0,
    managerDiscountValue REAL DEFAULT 0,
    isUpgrade INTEGER DEFAULT 0,
    parentOrderId INTEGER
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL,
    permissions TEXT
  );

  CREATE TABLE IF NOT EXISTS logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    time TEXT NOT NULL,
    user TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT,
    type TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS bank_accounts (
    id TEXT PRIMARY KEY,
    bankName TEXT NOT NULL,
    accName TEXT NOT NULL,
    accNum TEXT NOT NULL,
    iban TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(date);
  CREATE INDEX IF NOT EXISTS idx_orders_name ON orders(name);
  CREATE INDEX IF NOT EXISTS idx_orders_status_date ON orders(status, date);
  CREATE INDEX IF NOT EXISTS idx_orders_month ON orders(month);

  CREATE TABLE IF NOT EXISTS config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    phone TEXT,
    location TEXT,
    notes TEXT,
    createdAt TEXT
  );

  CREATE TABLE IF NOT EXISTS import_audits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fileName TEXT NOT NULL,
    user TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    totalRows INTEGER NOT NULL,
    successRows INTEGER NOT NULL,
    failedRows INTEGER NOT NULL,
    errors TEXT
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    time TEXT NOT NULL,
    isRead INTEGER DEFAULT 0,
    type TEXT DEFAULT 'info'
  );
`);

// Migration: Add month column if not exists
try {
  const stmt = db.prepare("PRAGMA table_info(orders)");
  const columns = stmt.all() as { name: string }[];
  if (columns.length > 0 && !columns.find(c => c.name === 'month')) {
    db.prepare('ALTER TABLE orders ADD COLUMN month TEXT').run();
    db.prepare('UPDATE orders SET month = SUBSTR(date, 1, 7)').run();
  }
  if (columns.length > 0 && !columns.find(c => c.name === 'managerDiscount')) {
    db.prepare('ALTER TABLE orders ADD COLUMN managerDiscount REAL DEFAULT 0').run();
  }
  if (columns.length > 0 && !columns.find(c => c.name === 'profitRatioValue')) {
    db.prepare('ALTER TABLE orders ADD COLUMN profitRatioValue REAL DEFAULT 0').run();
  }
  if (columns.length > 0 && !columns.find(c => c.name === 'isUpgrade')) {
    db.prepare('ALTER TABLE orders ADD COLUMN isUpgrade INTEGER DEFAULT 0').run();
  }
  if (columns.length > 0 && !columns.find(c => c.name === 'parentOrderId')) {
    db.prepare('ALTER TABLE orders ADD COLUMN parentOrderId INTEGER').run();
  }
  if (columns.length > 0 && !columns.find(c => c.name === 'initialTotal')) {
    db.prepare('ALTER TABLE orders ADD COLUMN initialTotal REAL DEFAULT 0').run();
  }
  if (columns.length > 0 && !columns.find(c => c.name === 'adminDiscountValue')) {
    db.prepare('ALTER TABLE orders ADD COLUMN adminDiscountValue REAL DEFAULT 0').run();
  }
  if (columns.length > 0 && !columns.find(c => c.name === 'managerDiscountValue')) {
    db.prepare('ALTER TABLE orders ADD COLUMN managerDiscountValue REAL DEFAULT 0').run();
  }
  if (columns.length > 0 && !columns.find(c => c.name === 'tax')) {
    db.prepare('ALTER TABLE orders ADD COLUMN tax REAL DEFAULT 0').run();
  }
  if (columns.length > 0 && !columns.find(c => c.name === 'taxRate')) {
    db.prepare('ALTER TABLE orders ADD COLUMN taxRate REAL DEFAULT 0').run();
  }
  if (columns.length > 0 && !columns.find(c => c.name === 'totalBeforeTax')) {
    db.prepare('ALTER TABLE orders ADD COLUMN totalBeforeTax REAL DEFAULT 0').run();
  }

  const custStmt = db.prepare("PRAGMA table_info(customers)");
  const custColumns = custStmt.all() as { name: string }[];
  if (custColumns.length > 0 && !custColumns.find(c => c.name === 'tier')) {
    db.prepare("ALTER TABLE customers ADD COLUMN tier TEXT DEFAULT 'permanent'").run();
  }
  if (custColumns.length > 0 && !custColumns.find(c => c.name === 'customDiscount')) {
    db.prepare("ALTER TABLE customers ADD COLUMN customDiscount REAL DEFAULT 0").run();
  }

  const userStmt = db.prepare("PRAGMA table_info(users)");
  const userColumns = userStmt.all() as { name: string }[];
  if (userColumns.length > 0 && !userColumns.find(c => c.name === 'permissions')) {
    db.prepare('ALTER TABLE users ADD COLUMN permissions TEXT').run();
  }
} catch (e) {
  console.warn("Migration check skipped or failed:", e);
}

// Seed basic users if empty
const userCount = db.prepare('SELECT count(*) as count FROM users').get() as { count: number };
if (userCount.count === 0) {
  const allPermissions = '["dashboard", "orders", "addOrder", "summary", "reports", "settings", "manage_users"]';
  db.prepare('INSERT INTO users (id, username, passwordHash, role, permissions) VALUES (?, ?, ?, ?, ?)').run('1', 'admin', '1234', 'admin', allPermissions);
  db.prepare('INSERT INTO users (id, username, passwordHash, role) VALUES (?, ?, ?, ?)').run('2', 'acc', '2222', 'accountant');
  db.prepare('INSERT INTO users (id, username, passwordHash, role) VALUES (?, ?, ?, ?)').run('3', 'driver', '3333', 'driver');
}

async function startServer() {
  console.log("Server starting...");
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json({ limit: '50mb', strict: false }));

  // Middleware to check for "auth" header (allows direct access with admin user fallback)
  const authMiddleware = (req: any, res: any, next: any) => {
    // Basic Request Logging
    console.log(`[REQUEST] ${req.method} ${req.path}`);

    // Exempt login, health, and static assets
    if (req.path === '/api/login' || req.path === '/api/health' || !req.path.startsWith('/api')) {
      return next();
    }
    
    // Exempt all GET config requests for unblocking UI initialization
    if (req.method === 'GET' && req.path.startsWith('/api/config/')) {
      return next();
    }
    
    // Default to admin user '1' if x-user-id header is not provided
    const userId = req.headers['x-user-id'] || '1';
    req.headers['x-user-id'] = userId;
    
    try {
      const userExists = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
      if (!userExists) {
        // Ensure default admin user '1' exists
        const adminExists = db.prepare("SELECT id FROM users WHERE id = '1'").get();
        if (!adminExists) {
          const allPermissions = '["dashboard", "orders", "addOrder", "summary", "reports", "settings", "manage_users"]';
          db.prepare('INSERT INTO users (id, username, passwordHash, role, permissions) VALUES (?, ?, ?, ?, ?)').run('1', 'admin', '1234', 'admin', allPermissions);
        }
      }
    } catch (e) {
      console.error("[AUTH] Database check failed:", e);
    }
    
    next();
  };

  app.use(authMiddleware);

  // --- API ROUTES ---

  app.get("/api/health", (req, res) => {
    try {
      const dbStatus = db ? "connected" : "disconnected";
      const counts: any = {};
      if (db) {
        counts.orders = db.prepare("SELECT count(*) as count FROM orders").get();
        counts.users = db.prepare("SELECT count(*) as count FROM users").get();
        counts.config = db.prepare("SELECT count(*) as count FROM config").get();
        counts.customers = db.prepare("SELECT count(*) as count FROM customers").get();
      }
      res.json({ 
        status: "ok", 
        time: new Date().toISOString(),
        db: dbStatus,
        counts,
        env: process.env.NODE_ENV || 'development'
      });
    } catch (e) {
      res.status(500).json({ status: "error", error: (e as Error).message });
    }
  });

  // Notifications API
  app.get("/api/notifications", (req, res) => {
    try {
      const userId = req.headers['x-user-id'];
      // Get notifications for this user OR for all users
      const notifs = db.prepare(`
        SELECT * FROM notifications 
        WHERE userId = ? OR userId = 'all' 
        ORDER BY time DESC 
        LIMIT 50
      `).all(userId);
      res.json(notifs);
    } catch (err) {
      console.error("Fetch Notifications Error:", err);
      res.status(500).json({ error: "فشل استرداد الإشعارات" });
    }
  });

  app.post("/api/notifications", (req, res) => {
    try {
      const { userId, title, message, type } = req.body;
      const stmt = db.prepare("INSERT INTO notifications (userId, title, message, time, type) VALUES (?, ?, ?, ?, ?)");
      stmt.run(userId || 'all', title, message, new Date().toISOString(), type || 'info');
      res.json({ success: true });
    } catch (err) {
      console.error("Add Notification Error:", err);
      res.status(500).json({ error: "فشل إضافة الإشعار" });
    }
  });

  app.post("/api/notifications/read-all", (req, res) => {
    try {
      const userId = req.headers['x-user-id'];
      db.prepare("UPDATE notifications SET isRead = 1 WHERE userId = ? OR userId = 'all'").run(userId);
      res.json({ success: true });
    } catch (err) {
      console.error("Read All Notifications Error:", err);
      res.status(500).json({ error: "فشل تحديث الإشعارات" });
    }
  });

  app.post("/api/login", (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) return res.status(400).json({ error: "اسم المستخدم وكلمة المرور مطلوبة" });

      const user = db.prepare("SELECT * FROM users WHERE username = ? AND passwordHash = ?").get(username, password) as any;
      
      if (!user) {
        return res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" });
      }

      let permissions = [];
      try {
        if (user.permissions) {
          permissions = JSON.parse(user.permissions);
        } else if (user.role === 'admin') {
           permissions = ["dashboard", "orders", "addOrder", "summary", "reports", "settings", "manage_users"];
        }
      } catch (e) {}

      res.json({ id: user.id, username: user.username, role: user.role, fullName: user.username === 'admin' ? 'المدير العام' : (user.username === 'acc' ? 'المحاسب المالي' : 'سائق شاحنة'), permissions });
    } catch (err) {
      console.error("Login Error:", err);
      res.status(500).json({ error: "حدث خطأ في نظام الدخول. يرجى المحاولة لاحقاً." });
    }
  });

  // User Management API
  app.get("/api/users", (req, res) => {
    try {
      const users = db.prepare("SELECT id, username, role, permissions FROM users").all() as any[];
      const parsedUsers = users.map(u => {
        let permissions = [];
        try {
          if (u.permissions) {
            permissions = JSON.parse(u.permissions);
          }
        } catch (e) {
          console.error("Failed to parse permissions for user:", u.username);
        }
        return { ...u, permissions };
      });
      res.json(parsedUsers);
    } catch (err) {
      res.status(500).json({ error: "فشل استرداد المستخدمين" });
    }
  });

  app.post("/api/users", (req, res) => {
    try {
      const { id, username, password, role, permissions } = req.body;
      db.prepare("INSERT INTO users (id, username, passwordHash, role, permissions) VALUES (?, ?, ?, ?, ?)").run(
        id || Date.now().toString(), username, password, role || 'accountant', JSON.stringify(permissions || [])
      );
      res.json({ success: true });
    } catch (err: any) {
      if (err.message.includes('UNIQUE')) {
        return res.status(400).json({ error: "اسم المستخدم موجود مسبقاً" });
      }
      res.status(500).json({ error: "فشل إضافة المستخدم" });
    }
  });

  app.put("/api/users/:id", (req, res) => {
    try {
      const { username, password, role, permissions } = req.body;
      const id = req.params.id;
      if (password) {
        db.prepare("UPDATE users SET username = ?, passwordHash = ?, role = ?, permissions = ? WHERE id = ?").run(
          username, password, role, JSON.stringify(permissions || []), id
        );
      } else {
        db.prepare("UPDATE users SET username = ?, role = ?, permissions = ? WHERE id = ?").run(
          username, role, JSON.stringify(permissions || []), id
        );
      }
      res.json({ success: true });
    } catch (err: any) {
       if (err.message.includes('UNIQUE')) {
        return res.status(400).json({ error: "اسم المستخدم موجود مسبقاً" });
      }
      res.status(500).json({ error: "فشل تحديث المستخدم" });
    }
  });

  app.delete("/api/users/:id", (req, res) => {
    try {
      if (req.params.id === '1') {
        return res.status(400).json({ error: "لا يمكن حذف المدير الرئيسي" });
      }
      db.prepare("DELETE FROM users WHERE id = ?").run(req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: "فشل حذف المستخدم" });
    }
  });

  // Orders API
  app.get("/api/orders", (req, res) => {
    try {
      const { limit = 1000, offset = 0, search = "", status = "", sector = "", startDate = "", endDate = "" } = req.query;
      let query = "SELECT * FROM orders WHERE (name LIKE ? OR notes LIKE ?)";
      const params: any[] = [`%${search}%`, `%${search}%`];

      if (status) {
        query += " AND status = ?";
        params.push(status);
      }
      if (sector) {
        query += " AND sector = ?";
        params.push(sector);
      }
      if (startDate) {
        query += " AND date >= ?";
        params.push(startDate);
      }
      if (endDate) {
        query += " AND date <= ?";
        params.push(endDate);
      }

      query += " ORDER BY id DESC LIMIT ? OFFSET ?";
      params.push(Number(limit), Number(offset));

      const orders = db.prepare(query).all(...params);
      res.json(orders);
    } catch (err) {
      console.error("Fetch Orders Error:", err);
      res.status(500).json({ error: "فشل استرداد الطلبات. يرجى المحاولة لاحقاً." });
    }
  });

  app.get("/api/orders/stats", (req, res) => {
    try {
      const stats = db.prepare(`
        SELECT 
          SUM(quantity) as count,
          SUM(totalPrice) as totalAmount,
          SUM(netPrice) as totalNet,
          SUM(supplyPrice) as totalSupply
        FROM orders
      `).get() as any;

      const monthly = db.prepare(`
        SELECT 
          month,
          SUM(totalPrice) as amount,
          SUM(netPrice) as net,
          SUM(quantity) as count
        FROM orders
        GROUP BY month
        ORDER BY month ASC
      `).all();

      const today = new Date().toISOString().split('T')[0];
      const dailyProfit = db.prepare("SELECT SUM(netPrice) as profit FROM orders WHERE date = ?").get(today) as any;
      
      const currentMonth = today.substring(0, 7);
      const monthlyProfit = db.prepare("SELECT SUM(netPrice) as profit FROM orders WHERE date LIKE ?").get(`${currentMonth}%`) as any;

      const currentYear = today.substring(0, 4);
      const yearlyProfit = db.prepare("SELECT SUM(netPrice) as profit FROM orders WHERE date LIKE ?").get(`${currentYear}%`) as any;

      const weeklyProfit = db.prepare("SELECT SUM(netPrice) as profit FROM orders WHERE date >= date('now', '-7 days')").get() as any;

      res.json({ 
        ...stats, 
        monthly,
        financials: {
          daily: dailyProfit?.profit || 0,
          weekly: weeklyProfit?.profit || 0,
          monthly: monthlyProfit?.profit || 0,
          yearly: yearlyProfit?.profit || 0
        }
      });
    } catch (err) {
      console.error("Stats Error:", err);
      res.status(500).json({ error: "فشل استرداد الإحصائيات." });
    }
  });

  app.post("/api/orders", (req, res) => {
    const { order } = req.body;
    if (!order) return res.status(400).json({ error: "بيانات الطلب مطلوبة" });

    const insertOrderWithId = db.prepare(`
      INSERT OR REPLACE INTO orders (id, name, sector, quantity, completedQty, type, paymentMethod, totalPrice, discount, discountType, netPrice, supplyPrice, status, date, month, notes, managerDiscount, profitRatioValue, initialTotal, adminDiscountValue, managerDiscountValue, isUpgrade, parentOrderId, tax, taxRate, totalBeforeTax)
      VALUES (:id, :name, :sector, :quantity, :completedQty, :type, :paymentMethod, :totalPrice, :discount, :discountType, :netPrice, :supplyPrice, :status, :date, :month, :notes, :managerDiscount, :profitRatioValue, :initialTotal, :adminDiscountValue, :managerDiscountValue, :isUpgrade, :parentOrderId, :tax, :taxRate, :totalBeforeTax)
    `);

    const insertOrderWithoutId = db.prepare(`
      INSERT INTO orders (name, sector, quantity, completedQty, type, paymentMethod, totalPrice, discount, discountType, netPrice, supplyPrice, status, date, month, notes, managerDiscount, profitRatioValue, initialTotal, adminDiscountValue, managerDiscountValue, isUpgrade, parentOrderId, tax, taxRate, totalBeforeTax)
      VALUES (:name, :sector, :quantity, :completedQty, :type, :paymentMethod, :totalPrice, :discount, :discountType, :netPrice, :supplyPrice, :status, :date, :month, :notes, :managerDiscount, :profitRatioValue, :initialTotal, :adminDiscountValue, :managerDiscountValue, :isUpgrade, :parentOrderId, :tax, :taxRate, :totalBeforeTax)
    `);

    const runTransaction = db.transaction((o: any) => {
      const payload = {
        name: o.name,
        sector: o.sector,
        quantity: o.quantity,
        completedQty: o.completedQty || 0,
        type: o.type,
        paymentMethod: o.paymentMethod,
        totalPrice: o.totalPrice,
        discount: o.discount || 0,
        discountType: o.discountType || 'none',
        netPrice: o.netPrice || 0,
        supplyPrice: o.supplyPrice || 0,
        status: o.status || 'قيد الانتظار',
        date: o.date || new Date().toISOString().split('T')[0],
        month: (o.date || '').substring(0, 7) || new Date().toISOString().substring(0, 7),
        notes: o.notes || '',
        managerDiscount: o.managerDiscount || 0,
        profitRatioValue: o.profitRatioValue || 0,
        initialTotal: o.initialTotal || 0,
        adminDiscountValue: o.adminDiscountValue || 0,
        managerDiscountValue: o.managerDiscountValue || 0,
        isUpgrade: o.isUpgrade ? 1 : 0,
        parentOrderId: o.parentOrderId || null,
        tax: o.tax || 0,
        taxRate: o.taxRate || 0,
        totalBeforeTax: o.totalBeforeTax || o.totalPrice || 0
      };

      if (o.id) {
        insertOrderWithId.run({ ...payload, id: o.id });
        return o.id;
      } else {
        const info = insertOrderWithoutId.run(payload);
        return info.lastInsertRowid;
      }
    });

    try {
      const lastId = runTransaction(order);
      res.status(201).json({ success: true, id: lastId });
    } catch (err) {
      console.error("Add Order Transaction Error:", err);
      if ((err as Error).message.includes("UNIQUE")) {
        return res.status(400).json({ error: "هذا الطلب موجود بالفعل أو هناك تكرار في البيانات." });
      }
      res.status(500).json({ error: "فشل إضافة الطلب. يرجى التحقق من البيانات والمحاولة مرة أخرى." });
    }
  });

  app.post("/api/orders/batch", (req, res) => {
    const orders = Array.isArray(req.body) ? req.body : req.body.orders;
    if (!orders || !Array.isArray(orders)) {
      return res.status(400).json({ error: "قائمة الطلبات مطلوبة بصيغة صحيحة" });
    }

    const insertOrderWithoutId = db.prepare(`
      INSERT INTO orders (name, sector, quantity, completedQty, type, paymentMethod, totalPrice, discount, discountType, netPrice, supplyPrice, status, date, month, notes, managerDiscount, profitRatioValue, initialTotal, adminDiscountValue, managerDiscountValue, isUpgrade, parentOrderId)
      VALUES (:name, :sector, :quantity, :completedQty, :type, :paymentMethod, :totalPrice, :discount, :discountType, :netPrice, :supplyPrice, :status, :date, :month, :notes, :managerDiscount, :profitRatioValue, :initialTotal, :adminDiscountValue, :managerDiscountValue, :isUpgrade, :parentOrderId)
    `);

    const batchTransaction = db.transaction((items: any[]) => {
      let count = 0;
      for (const o of items) {
        if (!o || !o.name) continue;
        const payload = {
          name: o.name,
          sector: o.sector || 'المنزلي',
          quantity: Number(o.quantity) || 1,
          completedQty: Number(o.completedQty) || (o.status === 'تم' ? Number(o.quantity) || 1 : 0),
          type: o.type || 'الكبير',
          paymentMethod: o.paymentMethod || 'نقدي',
          totalPrice: Number(o.totalPrice) || 0,
          discount: Number(o.discount) || 0,
          discountType: o.discountType || 'none',
          netPrice: Number(o.netPrice) || 0,
          supplyPrice: Number(o.supplyPrice) || 0,
          status: o.status || 'تم',
          date: o.date || new Date().toISOString().split('T')[0],
          month: (o.date || '').substring(0, 7) || new Date().toISOString().substring(0, 7),
          notes: o.notes || '',
          managerDiscount: Number(o.managerDiscount) || 0,
          profitRatioValue: Number(o.profitRatioValue) || 0,
          initialTotal: Number(o.initialTotal) || Number(o.totalPrice) || 0,
          adminDiscountValue: Number(o.adminDiscountValue) || 0,
          managerDiscountValue: Number(o.managerDiscountValue) || 0,
          isUpgrade: o.isUpgrade ? 1 : 0,
          parentOrderId: o.parentOrderId || null
        };
        insertOrderWithoutId.run(payload);
        count++;
      }
      return count;
    });

    try {
      const inserted = batchTransaction(orders);
      res.status(201).json({ success: true, count: inserted });
    } catch (err) {
      console.error("Batch Add Orders Error:", err);
      res.status(500).json({ error: "فشل استيراد دفعة الطلبات." });
    }
  });

  app.put("/api/orders/:id", (req, res) => {
    try {
      const o = req.body;
      const { id } = req.params;
      const stmt = db.prepare(`
        UPDATE orders SET 
          name = :name, sector = :sector, quantity = :quantity, completedQty = :completedQty, type = :type, 
          paymentMethod = :paymentMethod, totalPrice = :totalPrice, discount = :discount, discountType = :discountType, 
          netPrice = :netPrice, supplyPrice = :supplyPrice, status = :status, date = :date, month = :month, notes = :notes, 
          managerDiscount = :managerDiscount, profitRatioValue = :profitRatioValue, initialTotal = :initialTotal, 
          adminDiscountValue = :adminDiscountValue, managerDiscountValue = :managerDiscountValue, isUpgrade = :isUpgrade, 
          parentOrderId = :parentOrderId, tax = :tax, taxRate = :taxRate, totalBeforeTax = :totalBeforeTax
        WHERE id = :id
      `);
      const info = stmt.run({
        name: o.name,
        sector: o.sector,
        quantity: o.quantity,
        completedQty: o.completedQty,
        type: o.type,
        paymentMethod: o.paymentMethod,
        totalPrice: o.totalPrice,
        discount: o.discount,
        discountType: o.discountType,
        netPrice: o.netPrice,
        supplyPrice: o.supplyPrice,
        status: o.status,
        date: o.date,
        month: o.date.substring(0, 7),
        notes: o.notes,
        managerDiscount: o.managerDiscount || 0,
        profitRatioValue: o.profitRatioValue || 0,
        initialTotal: o.initialTotal || 0,
        adminDiscountValue: o.adminDiscountValue || 0,
        managerDiscountValue: o.managerDiscountValue || 0,
        isUpgrade: o.isUpgrade ? 1 : 0,
        parentOrderId: o.parentOrderId || null,
        tax: o.tax || 0,
        taxRate: o.taxRate || 0,
        totalBeforeTax: o.totalBeforeTax || o.totalPrice || 0,
        id: id
      });
      
      if (info.changes === 0) {
        return res.status(404).json({ error: "الطلب غير موجود." });
      }
      
      res.json({ success: true });
    } catch (err) {
      console.error("Update Order Error:", err);
      res.status(500).json({ error: "فشل تحديث الطلب." });
    }
  });

  // Bulk Status Update
  app.post("/api/orders/bulk-status", (req, res) => {
    try {
      const { ids, status } = req.body;
      if (!Array.isArray(ids) || ids.length === 0 || !status) {
        return res.status(400).json({ error: "معرفات الطلبات والحالة مطلوبة" });
      }

      const stmt = db.prepare("UPDATE orders SET status = ?, completedQty = CASE WHEN ? = 'تم' THEN quantity ELSE completedQty END WHERE id = ?");
      const updateMany = db.transaction((orderIds: number[]) => {
        let count = 0;
        for (const id of orderIds) {
          const info = stmt.run(status, status, id);
          count += info.changes;
        }
        return count;
      });

      const updatedCount = updateMany(ids);
      res.json({ success: true, count: updatedCount });
    } catch (err) {
      console.error("Bulk Status Update Error:", err);
      res.status(500).json({ error: "فشل تحديث حالة الطلبات المحددة" });
    }
  });

  // Bulk Delete
  app.post("/api/orders/bulk-delete", (req, res) => {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: "معرفات الطلبات مطلوبة" });
      }

      const stmt = db.prepare("DELETE FROM orders WHERE id = ?");
      const deleteMany = db.transaction((orderIds: number[]) => {
        let count = 0;
        for (const id of orderIds) {
          const info = stmt.run(id);
          count += info.changes;
        }
        return count;
      });

      const deletedCount = deleteMany(ids);
      res.json({ success: true, count: deletedCount });
    } catch (err) {
      console.error("Bulk Delete Orders Error:", err);
      res.status(500).json({ error: "فشل حذف الطلبات المحددة" });
    }
  });

  // Import Audits API
  app.get("/api/import-audits", (req, res) => {
    try {
      const audits = db.prepare("SELECT * FROM import_audits ORDER BY id DESC LIMIT 50").all();
      res.json(audits);
    } catch (err) {
      res.status(500).json({ error: "فشل استرداد سجلات الاستيراد" });
    }
  });

  app.post("/api/import-audits", (req, res) => {
    try {
      const body = req.body || {};
      const fileName = body.fileName || body.filename || 'imported_file.xlsx';
      const user = body.user || (req.headers['x-user-id'] ? String(req.headers['x-user-id']) : 'admin');
      const timestamp = body.timestamp || new Date().toISOString();
      const totalRows = Number(body.totalRows ?? body.records_count ?? 0);
      const successRows = Number(body.successRows ?? body.records_count ?? 0);
      const failedRows = Number(body.failedRows ?? 0);
      const errors = body.errors ? (typeof body.errors === 'string' ? body.errors : JSON.stringify(body.errors)) : null;

      db.prepare(`
        INSERT INTO import_audits (fileName, user, timestamp, totalRows, successRows, failedRows, errors)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(fileName, user, timestamp, totalRows, successRows, failedRows, errors);
      res.json({ success: true });
    } catch (err) {
      console.error("Save Import Audit Error:", err);
      res.status(500).json({ error: "فشل حفظ سجل الاستيراد" });
    }
  });

  // Full Unified Backup and Restore API
  app.get("/api/backup/full", (req, res) => {
    try {
      const orders = db.prepare("SELECT * FROM orders").all();
      const customers = db.prepare("SELECT * FROM customers").all();
      const bankAccounts = db.prepare("SELECT * FROM bank_accounts").all();
      const logs = db.prepare("SELECT * FROM logs ORDER BY id DESC LIMIT 1000").all();
      const configRows = db.prepare("SELECT * FROM config").all() as any[];
      const configObj: Record<string, any> = {};
      for (const row of configRows) {
        try {
          configObj[row.key] = JSON.parse(row.value);
        } catch {
          configObj[row.key] = row.value;
        }
      }

      const backup = {
        version: "2.0.0",
        timestamp: new Date().toISOString(),
        data: {
          orders,
          customers,
          bankAccounts,
          logs,
          config: configObj
        }
      };

      res.json(backup);
    } catch (err) {
      console.error("Full Backup Error:", err);
      res.status(500).json({ error: "فشل استخراج النسخة الاحتياطية الكاملة" });
    }
  });

  app.post("/api/backup/restore", (req, res) => {
    try {
      const { data } = req.body;
      if (!data) return res.status(400).json({ error: "بيانات الاستعادة غير صحيحة" });

      const restoreTransaction = db.transaction((backupData: any) => {
        if (Array.isArray(backupData.orders)) {
          db.prepare("DELETE FROM orders").run();
          const insertOrder = db.prepare(`
            INSERT INTO orders (id, name, sector, quantity, completedQty, type, paymentMethod, totalPrice, discount, discountType, netPrice, supplyPrice, status, date, month, notes, managerDiscount, profitRatioValue, initialTotal, adminDiscountValue, managerDiscountValue, isUpgrade, parentOrderId, tax, taxRate, totalBeforeTax)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const o of backupData.orders) {
            insertOrder.run(
              o.id, o.name, o.sector, o.quantity, o.completedQty, o.type, o.paymentMethod, o.totalPrice,
              o.discount, o.discountType, o.netPrice, o.supplyPrice, o.status, o.date, o.month || (o.date || '').substring(0, 7),
              o.notes, o.managerDiscount || 0, o.profitRatioValue || 0, o.initialTotal || 0,
              o.adminDiscountValue || 0, o.managerDiscountValue || 0, o.isUpgrade ? 1 : 0, o.parentOrderId || null,
              o.tax || 0, o.taxRate || 0, o.totalBeforeTax || o.totalPrice || 0
            );
          }
        }

        if (Array.isArray(backupData.customers)) {
          db.prepare("DELETE FROM customers").run();
          const insertCustomer = db.prepare(`
            INSERT INTO customers (id, name, phone, location, notes, createdAt, tier, customDiscount)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const c of backupData.customers) {
            insertCustomer.run(
              c.id || String(Date.now() + Math.random()), c.name, c.phone || '', c.location || '',
              c.notes || '', c.createdAt || new Date().toISOString(), c.tier || 'permanent', c.customDiscount || 0
            );
          }
        }

        if (Array.isArray(backupData.bankAccounts)) {
          db.prepare("DELETE FROM bank_accounts").run();
          const insertBank = db.prepare("INSERT INTO bank_accounts (id, bankName, accName, accNum, iban) VALUES (?, ?, ?, ?, ?)");
          for (const b of backupData.bankAccounts) {
            insertBank.run(b.id, b.bankName, b.accName, b.accNum, b.iban || '');
          }
        }

        if (backupData.config && typeof backupData.config === 'object') {
          for (const [k, v] of Object.entries(backupData.config)) {
            db.prepare("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)").run(k, JSON.stringify(v));
          }
        }
      });

      restoreTransaction(data);
      res.json({ success: true, message: "تمت استعادة البيانات بنجاح" });
    } catch (err) {
      console.error("Restore Backup Error:", err);
      res.status(500).json({ error: "فشل استعادة النسخة الاحتياطية" });
    }
  });

  app.delete("/api/orders/:id", (req, res) => {
    try {
      const info = db.prepare("DELETE FROM orders WHERE id = ?").run(req.params.id);
      if (info.changes === 0) {
        return res.status(404).json({ error: "الطلب غير موجود بالفعل." });
      }
      res.json({ success: true });
    } catch (err) {
      console.error("Delete Order Error:", err);
      res.status(500).json({ error: "فشل حذف الطلب." });
    }
  });

  app.delete("/api/orders", (req, res) => {
    try {
      db.prepare("DELETE FROM orders").run();
      res.json({ success: true });
    } catch (err) {
      console.error("Delete All Orders Error:", err);
      res.status(500).json({ error: "فشل حذف الطلبات." });
    }
  });

  // Logs API
  app.get("/api/logs", (req, res) => {
    const logs = db.prepare("SELECT * FROM logs ORDER BY id DESC LIMIT 500").all();
    res.json(logs);
  });

  app.post("/api/logs", (req, res) => {
    const { time, user, action, details, type } = req.body;
    db.prepare("INSERT INTO logs (time, user, action, details, type) VALUES (?, ?, ?, ?, ?)").run(time, user, action, details, type);
    res.json({ success: true });
  });

  // Bank Accounts API
  app.get("/api/bank-accounts", (req, res) => {
    res.json(db.prepare("SELECT * FROM bank_accounts").all());
  });

  app.post("/api/bank-accounts", (req, res) => {
    const { id, bankName, accName, accNum, iban } = req.body;
    db.prepare("INSERT OR REPLACE INTO bank_accounts (id, bankName, accName, accNum, iban) VALUES (?, ?, ?, ?, ?)").run(id, bankName, accName, accNum, iban);
    res.json({ success: true });
  });

  app.delete("/api/bank-accounts/:id", (req, res) => {
    db.prepare("DELETE FROM bank_accounts WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Customers API
  app.get("/api/customers", (req, res) => {
    try {
      const customers = db.prepare("SELECT * FROM customers ORDER BY name ASC").all();
      res.json(customers);
    } catch (err) {
      res.status(500).json({ error: "فشل استرداد قائمة العملاء" });
    }
  });

  app.post("/api/customers", (req, res) => {
    try {
      const { name, phone, location, notes, tier, customDiscount } = req.body;
      const id = Date.now().toString();
      db.prepare("INSERT INTO customers (id, name, phone, location, notes, createdAt, tier, customDiscount) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
        id, name, phone || '', location || '', notes || '', new Date().toISOString(), tier || 'permanent', Number(customDiscount) || 0
      );
      res.json({ success: true, id });
    } catch (err: any) {
      if (err.message.includes('UNIQUE')) {
        return res.status(400).json({ error: "اسم العميل موجود مسبقاً" });
      }
      res.status(500).json({ error: "فشل إضافة العميل" });
    }
  });

  app.post("/api/customers/batch", (req, res) => {
    try {
      const customers = Array.isArray(req.body) ? req.body : [];
      if (customers.length === 0) return res.json({ success: true, count: 0 });

      const stmt = db.prepare(`
        INSERT OR IGNORE INTO customers (id, name, phone, location, notes, createdAt, tier, customDiscount)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const insertMany = db.transaction((data) => {
        let count = 0;
        for (const c of data) {
          if (!c.name) continue;
          const id = c.id || String(Date.now() + Math.random());
          stmt.run(id, c.name.trim(), c.phone || '', c.location || '', c.notes || 'مستورد من Excel', new Date().toISOString(), c.tier || 'permanent', Number(c.customDiscount) || 0);
          count++;
        }
        return count;
      });

      const inserted = insertMany(customers);
      res.json({ success: true, count: inserted });
    } catch (err) {
      console.error("Batch Add Customers Error:", err);
      res.status(500).json({ error: "فشل إضافة دفعة العملاء" });
    }
  });

  app.put("/api/customers/:id", (req, res) => {
    try {
      const { name, phone, location, notes, tier, customDiscount } = req.body;
      db.prepare("UPDATE customers SET name = ?, phone = ?, location = ?, notes = ?, tier = ?, customDiscount = ? WHERE id = ?").run(
        name, phone || '', location || '', notes || '', tier || 'permanent', Number(customDiscount) || 0, req.params.id
      );
      res.json({ success: true });
    } catch (err: any) {
      if (err.message.includes('UNIQUE')) {
        return res.status(400).json({ error: "اسم العميل الجديد موجود مسبقاً لمستفيد آخر" });
      }
      res.status(500).json({ error: "فشل تحديث بيانات العميل" });
    }
  });

  app.delete("/api/customers/:id", (req, res) => {
    try {
      db.prepare("DELETE FROM customers WHERE id = ?").run(req.params.id);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: "فشل حذف العميل" });
    }
  });

  // Config/Settings API
  app.get("/api/config/:key", (req, res) => {
    try {
      const row = db.prepare("SELECT value FROM config WHERE key = ?").get(req.params.key) as any;
      if (!row) return res.json(null);
      
      try {
        const parsed = JSON.parse(row.value);
        // Deeply unwrap { value: ... } if it exists
        if (parsed && typeof parsed === 'object' && 'value' in parsed) {
          return res.json(parsed.value);
        }
        return res.json(parsed);
      } catch (e) {
        console.warn(`Value for key ${req.params.key} is not valid JSON, returning raw string:`, row.value);
        // Fallback for raw strings not stored as JSON
        return res.json(row.value);
      }
    } catch (err) {
      console.error(`Config Error for ${req.params.key}:`, err);
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post("/api/config/:key", (req, res) => {
    db.prepare("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)").run(req.params.key, JSON.stringify(req.body));
    res.json({ success: true });
  });

  // Performance: Batch insertion for bulk records
  app.post("/api/orders/batch", (req, res) => {
    const orders = Array.isArray(req.body) ? req.body : [];
    if (orders.length === 0) return res.json({ success: true, count: 0 });

    const insertWithId = db.prepare(`
      INSERT OR REPLACE INTO orders (id, name, sector, quantity, completedQty, type, paymentMethod, totalPrice, discount, discountType, netPrice, supplyPrice, status, date, month, notes, managerDiscount, profitRatioValue, initialTotal, adminDiscountValue, managerDiscountValue, isUpgrade, parentOrderId)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    const insertWithoutId = db.prepare(`
      INSERT INTO orders (name, sector, quantity, completedQty, type, paymentMethod, totalPrice, discount, discountType, netPrice, supplyPrice, status, date, month, notes, managerDiscount, profitRatioValue, initialTotal, adminDiscountValue, managerDiscountValue, isUpgrade, parentOrderId)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMany = db.transaction((data) => {
      for (const o of data) {
        const month = (o.date || '').substring(0, 7) || new Date().toISOString().substring(0, 7);
        if (o.id) {
          insertWithId.run(
            o.id, o.name, o.sector, o.quantity, o.completedQty || 0, o.type, o.paymentMethod, o.totalPrice, 
            o.discount || 0, o.discountType || 'none', o.netPrice || 0, o.supplyPrice || 0, o.status || 'قيد الانتظار', 
            o.date, month, o.notes || '', o.managerDiscount || 0, o.profitRatioValue || 0, o.initialTotal || 0, 
            o.adminDiscountValue || 0, o.managerDiscountValue || 0, o.isUpgrade ? 1 : 0, o.parentOrderId || null
          );
        } else {
          insertWithoutId.run(
            o.name, o.sector, o.quantity, o.completedQty || 0, o.type, o.paymentMethod, o.totalPrice, 
            o.discount || 0, o.discountType || 'none', o.netPrice || 0, o.supplyPrice || 0, o.status || 'قيد الانتظار', 
            o.date, month, o.notes || '', o.managerDiscount || 0, o.profitRatioValue || 0, o.initialTotal || 0, 
            o.adminDiscountValue || 0, o.managerDiscountValue || 0, o.isUpgrade ? 1 : 0, o.parentOrderId || null
          );
        }
      }
    });

    try {
      insertMany(orders);
      res.json({ success: true, count: orders.length });
    } catch (err) {
      console.error("Batch Insertion Error:", err);
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[SERVER] Success: Running on port ${PORT}`);
    console.log(`[SERVER] Mode: ${process.env.NODE_ENV || 'development'}`);
  });

  // Global Error Handler
  app.use((err: any, req: any, res: any, next: any) => {
    console.error("[SERVER] Unhandled Error:", err);
    res.status(500).json({ error: "INTERNAL_SERVER_ERROR", message: err.message });
  });
}

process.on('unhandledRejection', (reason, promise) => {
    console.error('[SERVER] Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
    console.error('[SERVER] Uncaught Exception:', err);
});

startServer().catch(err => {
    console.error("[SERVER] Failed to start:", err);
});
