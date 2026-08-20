import React, { useMemo } from 'react';
import { Customer, Order, Currency } from '../types';
import { formatCurrency, formatSaudiDate } from '../utils/helpers';
import { PdfExportService } from '../services/pdfExportService';
import { X, Printer, Download, Share2, FileText, ArrowDownLeft, ArrowUpRight, DollarSign } from 'lucide-react';

interface CustomerLedgerModalProps {
  customer: Customer;
  orders: Order[];
  currency: Currency;
  appName?: string;
  onClose: () => void;
}

export const CustomerLedgerModal: React.FC<CustomerLedgerModalProps> = ({
  customer,
  orders,
  currency,
  appName = 'نظام إدارة مبيعات المياه',
  onClose
}) => {
  // Filter and sort customer orders chronologically for running ledger balance
  const customerOrders = useMemo(() => {
    return orders
      .filter(o => o.customerId === customer.id || o.name?.trim().toLowerCase() === customer.name?.trim().toLowerCase())
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [orders, customer]);

  // Build statement transactions
  const statementRows = useMemo(() => {
    let runningBalance = 0;
    return customerOrders.map(order => {
      const isCompleted = order.status === 'تم';
      const isCancelled = order.status === 'ملغى';
      const amount = order.netPrice || 0;

      // When an order is placed: Debit (العميل مدين بقيمة الفاتورة)
      const debit = isCancelled ? 0 : amount;
      // When an order is completed: Credit (سدد العميل الفاتورة)
      const credit = isCompleted ? amount : 0;

      runningBalance = runningBalance + debit - credit;

      return {
        id: order.id,
        date: order.date,
        description: `فاتورة طلب #${order.id} - ${order.sector} (${order.type} x ${order.quantity}) - ${order.paymentMethod}`,
        status: order.status,
        debit,
        credit,
        balance: runningBalance
      };
    });
  }, [customerOrders]);

  const totalDebit = statementRows.reduce((sum, r) => sum + r.debit, 0);
  const totalCredit = statementRows.reduce((sum, r) => sum + r.credit, 0);
  const finalBalance = totalDebit - totalCredit;

  const handlePrint = () => {
    window.print();
  };

  const handleExportPdf = async () => {
    try {
      await PdfExportService.generateTableReport({
        title: `كشف حساب معتمد: ${customer.name}`,
        filename: `كشف_حساب_${customer.name}_${new Date().toISOString().split('T')[0]}`,
        appName: appName,
        columns: [
          { header: 'التاريخ', dataKey: 'date' },
          { header: 'البيان والتفاصيل', dataKey: 'description' },
          { header: 'الحالة', dataKey: 'status' },
          { header: 'مدين (المستحق)', dataKey: 'debitFormatted' },
          { header: 'دائن (المدفوع)', dataKey: 'creditFormatted' },
          { header: 'الرصيد المتبقي', dataKey: 'balanceFormatted' }
        ],
        data: statementRows.map(r => ({
          date: formatSaudiDate(r.date),
          description: r.description,
          status: r.status,
          debitFormatted: r.debit > 0 ? formatCurrency(r.debit, currency) : '-',
          creditFormatted: r.credit > 0 ? formatCurrency(r.credit, currency) : '-',
          balanceFormatted: formatCurrency(r.balance, currency)
        })),
        exportDetails: [
          { label: 'اسم العميل', value: customer.name },
          { label: 'رقم الهاتف', value: customer.phone || 'غير مدخل' },
          { label: 'النطاق الزمني والمعاملات', value: 'كشف حساب كلي شمولية المعاملات' },
          { label: 'القطاع المنسوب', value: (customer as any).sector || 'قطاع عام' },
          { label: 'عدد المعاملات المسجلة', value: `${statementRows.length} معاملة` },
          { label: 'حالة الحساب المالية', value: finalBalance > 0 ? 'مستحق للدفع' : (finalBalance < 0 ? 'رصيد دائن' : 'مكتمل التسديد') }
        ],
        stats: [
          { label: 'إجمالي المطالبات (مدين)', value: formatCurrency(totalDebit, currency) },
          { label: 'إجمالي المسدد (دائن)', value: formatCurrency(totalCredit, currency) },
          { label: 'الرصيد المتبقي المستحق', value: formatCurrency(finalBalance, currency) }
        ],
        orientation: 'p'
      });
    } catch (err) {
      console.error('PDF export error:', err);
    }
  };

  const handleWhatsAppShare = () => {
    const cleanPhone = (customer.phone || '').replace(/[^0-9]/g, '');
    const message = `مرحباً ${customer.name}،\nإليك ملخص كشف الحساب الخاص بك لدى ${appName}:\n` +
      `- إجمالي الفواتير: ${formatCurrency(totalDebit, currency)}\n` +
      `- إجمالي المسدد: ${formatCurrency(totalCredit, currency)}\n` +
      `- الرصيد الحالي المستحق: ${formatCurrency(finalBalance, currency)}\n` +
      `تاريخ الكشف: ${formatSaudiDate(new Date().toISOString().split('T')[0])}\n` +
      `شكراً لتعاملكم معنا.`;
    
    const url = cleanPhone 
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    
    window.open(url, '_blank');
  };

  return (
    <div id="customer-ledger-modal-overlay" className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div id="customer-ledger-modal-container" className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-5xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-6 transition-all">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center font-bold">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-black text-slate-900 dark:text-white">كشف حساب العميل (Account Ledger)</h3>
              <p className="text-xs text-slate-500 font-medium">{customer.name} • {customer.phone || 'بدون هاتف'}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="ledger-print-btn"
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 text-xs font-bold transition-colors"
            >
              <Printer className="w-4 h-4" />
              طباعة
            </button>
            <button
              id="ledger-pdf-btn"
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-xs"
            >
              <Download className="w-4 h-4" />
              تصدير PDF
            </button>
            <button
              id="ledger-whatsapp-btn"
              type="button"
              onClick={handleWhatsAppShare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 text-xs font-bold transition-colors"
            >
              <Share2 className="w-4 h-4" />
              مشاركة واتساب
            </button>
            <button
              id="ledger-close-btn"
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Content Area */}
        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto print:max-h-none print:overflow-visible print:p-0">
          {/* Printable Header */}
          <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-4">
            <h1 className="text-2xl font-black text-slate-900 text-center mb-1">{appName}</h1>
            <h2 className="text-base font-bold text-slate-700 text-center">كشف حساب العميل: {customer.name}</h2>
            <div className="flex justify-between text-xs text-slate-600 mt-3 font-medium">
              <div>الهاتف: {customer.phone || '-'} | الموقع: {customer.location || '-'}</div>
              <div>تاريخ التقرير: {new Date().toLocaleDateString('ar-SA')}</div>
            </div>
          </div>

          {/* Balance Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
              <span className="text-xs text-slate-500 font-bold block mb-1">إجمالي الفواتير (مدين)</span>
              <span className="text-xl font-black text-slate-900 dark:text-white">
                {formatCurrency(totalDebit, currency)}
              </span>
            </div>

            <div className="bg-emerald-50/70 dark:bg-emerald-950/20 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/40">
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-bold block mb-1">إجمالي المدفوعات (دائن)</span>
              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                {formatCurrency(totalCredit, currency)}
              </span>
            </div>

            <div className={`p-4 rounded-xl border ${
              finalBalance > 0 
                ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-900/40' 
                : 'bg-blue-50/70 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/40'
            }`}>
              <span className={`text-xs font-bold block mb-1 ${finalBalance > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-blue-700 dark:text-blue-400'}`}>
                {finalBalance > 0 ? 'الرصيد المتبقي في ذمة العميل (مستحق)' : 'الرصيد الحالي (خالص)'}
              </span>
              <span className={`text-xl font-black ${finalBalance > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-blue-600 dark:text-blue-400'}`}>
                {formatCurrency(finalBalance, currency)}
              </span>
            </div>
          </div>

          {/* Statement Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="p-3">التاريخ</th>
                  <th className="p-3">البيان والعملية</th>
                  <th className="p-3">حالة الطلب</th>
                  <th className="p-3 text-red-600 dark:text-red-400 font-black">مدين (+)</th>
                  <th className="p-3 text-emerald-600 dark:text-emerald-400 font-black">دائن (-)</th>
                  <th className="p-3 text-slate-900 dark:text-white font-black">الرصيد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                {statementRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-slate-400">
                      لا توجد حركات مسجلة في كشف حساب العميل.
                    </td>
                  </tr>
                ) : (
                  statementRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="p-3 font-medium text-slate-600 dark:text-slate-300">{formatSaudiDate(row.date)}</td>
                      <td className="p-3 font-bold text-slate-800 dark:text-slate-200">{row.description}</td>
                      <td className="p-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          row.status === 'تم' 
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : row.status === 'قيد الانتظار'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            : 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
                        }`}>
                          {row.status}
                        </span>
                      </td>
                      <td className="p-3 font-bold text-red-600 dark:text-red-400">
                        {row.debit > 0 ? formatCurrency(row.debit, currency) : '-'}
                      </td>
                      <td className="p-3 font-bold text-emerald-600 dark:text-emerald-400">
                        {row.credit > 0 ? formatCurrency(row.credit, currency) : '-'}
                      </td>
                      <td className="p-3 font-black text-slate-900 dark:text-white">
                        {formatCurrency(row.balance, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {statementRows.length > 0 && (
                <tfoot className="bg-slate-50 dark:bg-slate-800/80 font-black border-t border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                  <tr>
                    <td colSpan={3} className="p-3 text-right">الإجماليات:</td>
                    <td className="p-3 text-red-600 dark:text-red-400">{formatCurrency(totalDebit, currency)}</td>
                    <td className="p-3 text-emerald-600 dark:text-emerald-400">{formatCurrency(totalCredit, currency)}</td>
                    <td className="p-3 text-blue-600 dark:text-blue-400">{formatCurrency(finalBalance, currency)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex justify-between items-center print:hidden">
          <div className="text-xs text-slate-400">
            عدد الحركات: {statementRows.length}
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
