import React, { useState } from 'react';
import { Customer, Order, Currency, CustomerTier } from '../types';
import { formatCurrency, formatSaudiDate, getStatusBadgeClass } from '../utils/helpers';
import { 
  X, User, Phone, MapPin, Tag, Percent, Calendar, 
  FileText, DollarSign, CheckCircle2, Clock, 
  AlertCircle, ExternalLink, MessageSquare, Edit2, 
  Save, Eye
} from 'lucide-react';

interface CustomerProfileModalProps {
  customer: Customer;
  orders: Order[];
  currency: Currency;
  onClose: () => void;
  onUpdateCustomer: (customer: Customer) => Promise<void>;
  onOpenLedger: (customer: Customer) => void;
  onViewOrder?: (order: Order) => void;
}

export const CustomerProfileModal: React.FC<CustomerProfileModalProps> = ({
  customer,
  orders,
  currency,
  onClose,
  onUpdateCustomer,
  onOpenLedger,
  onViewOrder
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: customer.name || '',
    phone: customer.phone || '',
    location: customer.location || '',
    tier: (customer.tier || 'permanent') as CustomerTier,
    customDiscount: customer.customDiscount || 0,
    notes: customer.notes || ''
  });
  const [saving, setSaving] = useState(false);

  // Filter customer orders
  const customerOrders = orders.filter(
    o => o.customerId === customer.id || o.name?.trim().toLowerCase() === customer.name?.trim().toLowerCase()
  ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Financial Stats
  const totalOrders = customerOrders.length;
  const totalSpent = customerOrders.reduce((sum, o) => sum + (o.netPrice || 0), 0);
  const completedOrders = customerOrders.filter(o => o.status === 'تم');
  const totalPaid = completedOrders.reduce((sum, o) => sum + (o.netPrice || 0), 0);
  const pendingOrders = customerOrders.filter(o => o.status === 'قيد الانتظار');
  const totalDebt = pendingOrders.reduce((sum, o) => sum + (o.netPrice || 0), 0);
  const avgOrderValue = totalOrders > 0 ? totalSpent / totalOrders : 0;
  const lastOrderDate = customerOrders[0]?.date;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateCustomer({
        ...customer,
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        location: formData.location.trim(),
        tier: formData.tier,
        customDiscount: Number(formData.customDiscount) || 0,
        notes: formData.notes.trim()
      });
      setIsEditing(false);
    } catch (error) {
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  const getTierBadge = (tier?: CustomerTier) => {
    switch (tier) {
      case 'vip':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-800 border border-amber-300">⭐ عميل مميز (VIP)</span>;
      case 'seasonal':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">🌱 عميل موسمي</span>;
      case 'permanent':
      default:
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">🛡️ عميل دائم</span>;
    }
  };

  const cleanPhone = (customer.phone || '').replace(/[^0-9]/g, '');

  return (
    <div id="customer-profile-modal-overlay" className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div id="customer-profile-modal-container" className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-4xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-6 transition-all">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-600/10 text-emerald-600 flex items-center justify-center font-bold text-xl border border-emerald-500/20">
              <User className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-black text-slate-900 dark:text-white">{customer.name}</h3>
                {getTierBadge(customer.tier)}
              </div>
              <p className="text-xs text-slate-500 font-medium">الملف التعريفي الشامل للعميل (Customer 360°)</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="open-ledger-btn"
              type="button"
              onClick={() => onOpenLedger(customer)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-900/50 text-xs font-bold transition-all border border-blue-200 dark:border-blue-800"
            >
              <FileText className="w-4 h-4" />
              كشف الحساب
            </button>
            <button
              id="edit-customer-btn"
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 text-xs font-bold transition-all"
            >
              <Edit2 className="w-4 h-4" />
              {isEditing ? 'إلغاء التعديل' : 'تعديل البيانات'}
            </button>
            <button
              id="close-profile-modal-btn"
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {/* Quick Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800">
              <span className="text-xs text-slate-500 font-bold block mb-1">إجمالي المبيعات</span>
              <span className="text-lg font-black text-slate-900 dark:text-white">
                {formatCurrency(totalSpent, currency)}
              </span>
              <span className="text-[11px] text-slate-400 block mt-0.5">{totalOrders} طلبات مسجلة</span>
            </div>

            <div className="bg-emerald-50/60 dark:bg-emerald-950/20 p-4 rounded-xl border border-emerald-200/70 dark:border-emerald-900/40">
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bold block mb-1">إجمالي المدفوع</span>
              <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                {formatCurrency(totalPaid, currency)}
              </span>
              <span className="text-[11px] text-emerald-600/70 block mt-0.5">{completedOrders.length} طلب مكتمل</span>
            </div>

            <div className="bg-amber-50/60 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-200/70 dark:border-amber-900/40">
              <span className="text-xs text-amber-700 dark:text-amber-400 font-bold block mb-1">الرصيد المتبقي (المعلق)</span>
              <span className="text-lg font-black text-amber-600 dark:text-amber-400">
                {formatCurrency(totalDebt, currency)}
              </span>
              <span className="text-[11px] text-amber-600/70 block mt-0.5">{pendingOrders.length} طلب معلق</span>
            </div>

            <div className="bg-blue-50/60 dark:bg-blue-950/20 p-4 rounded-xl border border-blue-200/70 dark:border-blue-900/40">
              <span className="text-xs text-blue-700 dark:text-blue-400 font-bold block mb-1">متوسط قيمة الطلب</span>
              <span className="text-lg font-black text-blue-600 dark:text-blue-400">
                {formatCurrency(avgOrderValue, currency)}
              </span>
              <span className="text-[11px] text-blue-600/70 block mt-0.5">
                {lastOrderDate ? `آخر طلب: ${formatSaudiDate(lastOrderDate)}` : 'لا يوجد'}
              </span>
            </div>
          </div>

          {/* Edit Form or Details View */}
          {isEditing ? (
            <form onSubmit={handleSave} className="bg-slate-50 dark:bg-slate-800/40 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-emerald-600" />
                تعديل وتصنيف العميل
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم العميل</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-emerald-500"
                    placeholder="مثال: 966500000000"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">تصنيف العميل (Tier)</label>
                  <select
                    value={formData.tier}
                    onChange={(e) => setFormData({ ...formData, tier: e.target.value as CustomerTier })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="permanent">🛡️ عميل دائم</option>
                    <option value="seasonal">🌱 عميل موسمي</option>
                    <option value="vip">⭐ عميل مميز (VIP)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">خصم مخصص ثابت (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={formData.customDiscount}
                    onChange={(e) => setFormData({ ...formData, customDiscount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الموقع / العنوان</label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-emerald-500"
                    placeholder="الحي، الشارع، المعلم المميز..."
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">ملاحظات العميل</label>
                  <textarea
                    rows={2}
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-emerald-500"
                    placeholder="أي تفضيلات أو شروط خاصة..."
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'جار الحفظ...' : 'حفظ التعديلات'}
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-slate-50 dark:bg-slate-800/40 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 font-bold block">رقم الهاتف</span>
                    {customer.phone ? (
                      <div className="flex items-center gap-2">
                        <a href={`tel:${customer.phone}`} className="text-sm font-black text-slate-900 dark:text-white hover:text-emerald-600" dir="ltr">
                          {customer.phone}
                        </a>
                        {cleanPhone && (
                          <a
                            href={`https://wa.me/${cleanPhone}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center text-xs font-bold text-emerald-600 hover:underline gap-1"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            واتساب
                          </a>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 font-medium">غير مسجل</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 font-bold block">الموقع / العنوان</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {customer.location || 'غير محدد'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 flex items-center justify-center">
                    <Percent className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 font-bold block">خصم مخصص</span>
                    <span className="text-sm font-black text-amber-600">
                      {customer.customDiscount ? `${customer.customDiscount}%` : 'لا يوجد خصم خاص'}
                    </span>
                  </div>
                </div>
              </div>

              {customer.notes && (
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-bold text-slate-800 dark:text-slate-200 block mb-1">ملاحظات:</span>
                  {customer.notes}
                </div>
              )}
            </div>
          )}

          {/* Orders History List */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-600" />
                سجل طلبات العميل ({customerOrders.length})
              </h4>
            </div>

            {customerOrders.length === 0 ? (
              <div className="text-center py-8 text-slate-400 bg-slate-50 dark:bg-slate-800/30 rounded-xl border border-slate-200 dark:border-slate-800">
                لا توجد طلبات مسجلة لهذا العميل حتى الآن.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="p-3">#</th>
                      <th className="p-3">التاريخ</th>
                      <th className="p-3">القطاع</th>
                      <th className="p-3">النوع / الكمية</th>
                      <th className="p-3">طريقة الدفع</th>
                      <th className="p-3">المبلغ الصافي</th>
                      <th className="p-3">الحالة</th>
                      <th className="p-3 text-center">الإجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {customerOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="p-3 font-bold text-slate-400">#{order.id}</td>
                        <td className="p-3 font-medium text-slate-700 dark:text-slate-300">{formatSaudiDate(order.date)}</td>
                        <td className="p-3 font-bold text-slate-800 dark:text-slate-200">{order.sector}</td>
                        <td className="p-3 font-medium text-slate-600 dark:text-slate-400">{order.type} ({order.quantity})</td>
                        <td className="p-3 font-medium text-slate-600 dark:text-slate-400">{order.paymentMethod}</td>
                        <td className="p-3 font-black text-slate-900 dark:text-white">{formatCurrency(order.netPrice, currency)}</td>
                        <td className="p-3">
                          <span className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold ${getStatusBadgeClass(order.status)}`}>
                            {order.status}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          {onViewOrder && (
                            <button
                              type="button"
                              onClick={() => onViewOrder(order)}
                              className="p-1 text-slate-400 hover:text-emerald-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="عرض تفاصيل الطلب"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex justify-between items-center">
          <div className="text-xs text-slate-400">
            معرف العميل: <span className="font-mono">{customer.id}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-bold transition-colors"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
