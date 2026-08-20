
export type UserRole = 'admin' | 'accountant' | 'driver';

export interface User {
  id?: string;
  username: string;
  role: UserRole;
  fullName: string;
  permissions?: string[];
}

export type OrderStatus = 'تم' | 'قيد الانتظار' | 'ملغى';
export type Sector = 'المنزلي' | 'التجاري' | 'مؤسسة شركات';
export type WhiteType = 'الكبير' | 'الصغير';
export type DiscountType = 'percentage' | 'amount';
export type CustomerTier = 'permanent' | 'seasonal' | 'vip';

export type Currency = 'YER' | 'SAR' | 'USD' | 'EUR' | 'AED';

export interface CurrencyConfig {
  code: Currency;
  symbol: string;
  label: string;
  flag: string;
}

export const CURRENCIES: CurrencyConfig[] = [
  { code: 'YER', symbol: 'YER', label: 'ريال يمني', flag: '🇾🇪' },
  { code: 'SAR', symbol: 'ر.س', label: 'ريال سعودي', flag: '🇸🇦' },
  { code: 'USD', symbol: '$', label: 'دولار أمريكي', flag: '🇺🇸' },
  { code: 'EUR', symbol: '€', label: 'يورو', flag: '🇪🇺' },
  { code: 'AED', symbol: 'د.إ', label: 'درهم إماراتي', flag: '🇦🇪' },
];

export interface AppNotification {
  id: number;
  userId: string;
  title: string;
  message: string;
  time: string;
  isRead: number;
  type: 'info' | 'warning' | 'success' | 'error';
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  location: string;
  tier?: CustomerTier;
  customDiscount?: number;
  notes?: string;
  createdAt?: string;
  totalOrders?: number;
  totalSpent?: number;
  totalPaid?: number;
  totalDebt?: number;
  lastOrderDate?: string;
}

export interface Order {
  id?: number;
  name: string;
  customerId?: string;
  customerPhone?: string;
  customerLocation?: string;
  sector: Sector;
  quantity: number;
  completedQty: number;
  type: WhiteType;
  paymentMethod: string;
  totalPrice: number;
  discount: number;
  discountType: DiscountType;
  managerDiscount: number;
  managerDiscountType: DiscountType;
  netPrice: number;
  supplyPrice: number;
  status: OrderStatus;
  date: string;
  notes: string;
  tax?: number;
  taxRate?: number;
  totalBeforeTax?: number;
  profitRatioValue?: number;
  initialTotal?: number;
  adminDiscountValue?: number;
  managerDiscountValue?: number;
  isUpgrade?: boolean;
  parentOrderId?: number;
  deleteReason?: string;
  deletedAt?: string;
}

export interface ActivityLog {
  id: number;
  time: string;
  user: string;
  action: string;
  details: string;
  type: 'default' | 'delete' | 'edit';
  previousValue?: string;
  newValue?: string;
  affectedRecord?: string;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accName: string;
  accNum: string;
  iban?: string;
}

export interface PricingMatrix {
  [key: string]: {
    "المنزلي": number;
    "التجاري": number;
    "مؤسسة شركات": number;
  };
}

export interface Backup {
  id: string;
  timestamp: string;
  dateStr: string;
  timeStr: string;
  data: any;
  type: 'auto' | 'manual';
}

export interface TaxSettings {
  enabled: boolean;
  rate: number;
}

export interface PaymentMethodItem {
  id: string;
  name: string;
  enabled: boolean;
}

export interface DashboardWidgetsConfig {
  kpis: boolean;
  salesChart: boolean;
  profitChart: boolean;
  orderStatus: boolean;
  sectorProfitability: boolean;
  topCustomers: boolean;
  alerts: boolean;
  recentOrders: boolean;
}

export interface AlertSettings {
  pendingHoursThreshold: number;
}

export interface ImportAudit {
  id?: number;
  fileName: string;
  user: string;
  timestamp: string;
  totalRows: number;
  successRows: number;
  failedRows: number;
  errors?: string;
}

export interface CustomerStatementItem {
  date: string;
  orderId?: number | string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface AppConfig {
  pricingMatrix: PricingMatrix;
  profitRatio: number;
  bankAccounts: BankAccount[];
  appLogo: string | null;
  themeColor: string;
  backupHistory: Backup[];
  taxSettings?: TaxSettings;
  paymentMethods?: PaymentMethodItem[];
  dashboardWidgets?: DashboardWidgetsConfig;
  alertSettings?: AlertSettings;
  soundEnabled?: boolean;
  tierDiscounts?: {
    permanent: number;
    seasonal: number;
    vip: number;
  };
}

