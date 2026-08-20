import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Trash, RefreshCw, XCircle, MessageSquareText, Trash2 } from 'lucide-react';
import { Order } from '../types';
import { formatNum } from '../utils/helpers';
import { api } from '../services/api';
import { DeleteReasonModal } from './DeleteReasonModal';

interface TrashPageProps {
  trash: Order[];
  setTrash: React.Dispatch<React.SetStateAction<Order[]>>;
  orders: Order[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  addLog: (action: string, details: string, type?: 'default' | 'delete' | 'edit') => void;
  addToast: (msg: string, type?: string) => void;
  currency: string;
  refreshStats?: () => void;
}

export default function TrashPage({ trash, setTrash, orders, setOrders, addLog, addToast, currency, refreshStats }: TrashPageProps) {

  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [showEmptyTrashModal, setShowEmptyTrashModal] = useState(false);

  const restoreOrder = async (order: Order) => {
    try {
      const restoredOrder = { ...order, status: 'قيد الانتظار' as const };
      const response = await api.addOrder(restoredOrder);
      const savedOrder = { ...restoredOrder, id: response.id || order.id };
      
      setOrders(prev => [savedOrder, ...prev.filter(o => o.id !== savedOrder.id)]);
      const newTrash = trash.filter(o => o.id !== order.id);
      setTrash(newTrash);
      await api.saveConfig('trash', newTrash);
      
      addLog('استرجاع', `استرجاع توريدة العميل: ${order.name} (رقم #${savedOrder.id})`);
      addToast('تم استرجاع التوريدة بنجاح');
      refreshStats?.();
    } catch (err) {
      console.error(err);
      addToast('فشل استرجاع التوريدة', 'error');
    }
  };

  const deleteForever = async (orderId: number, reason: string) => {
    try {
      const targetOrder = trash.find(o => o.id === orderId);
      const newTrash = trash.filter(o => o.id !== orderId);
      setTrash(newTrash);
      await api.saveConfig('trash', newTrash);
      addLog('حذف نهائي', `حذف توريدة نهائياً للعميل (${targetOrder?.name || '#' + orderId}) | السبب: ${reason}`, 'delete');
      addToast('تم الحذف نهائياً');
      setConfirmDelete(null);
    } catch (err) {
      console.error(err);
      addToast('فشل الحذف النهائي', 'error');
    }
  };

  const emptyTrash = async (reason: string) => {
    try {
      setTrash([]);
      await api.saveConfig('trash', []);
      addLog('إفراغ السلة', `إفراغ سلة المهملات بالكامل (${trash.length} عنصر) | السبب: ${reason}`, 'delete');
      addToast('تم إفراغ سلة المهملات بنجاح');
      setShowEmptyTrashModal(false);
    } catch (err) {
      console.error(err);
      addToast('فشل إفراغ السلة', 'error');
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-2xl font-black flex items-center gap-2">
          <Trash className="text-red-500" /> سلة المهملات ({trash.length})
        </h2>
        {trash.length > 0 && (
          <button
            onClick={() => setShowEmptyTrashModal(true)}
            className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 px-4 py-2 rounded-xl text-xs font-black hover:bg-red-100 transition-colors border border-red-100 dark:border-red-900/40 flex items-center gap-1.5"
          >
            <Trash2 size={15} />
            <span>إفراغ السلة كاملاً</span>
          </button>
        )}
      </div>

      {trash.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 p-20 rounded-[2rem] text-center border-2 border-dashed border-slate-100 dark:border-slate-800">
          <p className="text-slate-400 dark:text-slate-500 font-black">السلة فارغة</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-[2rem] shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm min-w-[600px]">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                <tr>
                  <th className="p-4">العميل</th>
                  <th className="p-4">المبلغ</th>
                  <th className="p-4">سبب الحذف</th>
                  <th className="p-4">التاريخ</th>
                  <th className="p-4 text-left">العمليات</th>
                </tr>
              </thead>
              <tbody>
                {trash.map(t => (
                  <tr key={t.id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="p-4 font-bold text-slate-800 dark:text-white">{t.name}</td>
                    <td className="p-4 font-mono font-bold text-slate-700 dark:text-slate-200">{formatNum(t.totalPrice, currency as any)}</td>
                    <td className="p-4">
                      <div className="inline-flex items-center gap-1.5 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 px-2.5 py-1 rounded-lg text-xs font-bold border border-red-100 dark:border-red-900/50">
                        <MessageSquareText size={13} className="shrink-0" />
                        <span>{t.deleteReason || 'غير محدد'}</span>
                      </div>
                    </td>
                    <td className="p-4 font-mono text-xs text-slate-500">{t.date}</td>
                    <td className="p-4">
                      <div className="flex items-center justify-end gap-2">
                        <button 
                          onClick={() => restoreOrder(t)} 
                          className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-bold flex items-center gap-1 transition-colors" 
                          title="استرجاع التوريدة"
                        >
                          <RefreshCw size={14} />
                          <span>استرجاع</span>
                        </button>
                        <button 
                          onClick={() => setConfirmDelete(t.id!)} 
                          className="px-3 py-1.5 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded-xl hover:bg-red-100 dark:hover:bg-red-900/50 text-xs font-bold flex items-center gap-1 transition-colors" 
                          title="حذف نهائي"
                        >
                          <XCircle size={14} />
                          <span>حذف نهائي</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete Single Item Permanently Modal */}
      <DeleteReasonModal
        isOpen={!!confirmDelete}
        title="حذف نهائي"
        itemName={trash.find(t => t.id === confirmDelete)?.name}
        warningText="سيتم حذف هذه التوريدة نهائياً من سلة المهملات ولا يمكن التراجع مطلقاً. حدد سبب الشطب النهائي للتوثيق:"
        confirmButtonText="تأكيد الحذف النهائي"
        presetReasons={[
          'سجل مكرر تم حذفه نهائياً',
          'بيانات غير صحيحة تم إلغاؤها',
          'بناءً على تعليمات الإدارة',
          'أخرى (سبب مخصص)'
        ]}
        onConfirm={(reason) => confirmDelete && deleteForever(confirmDelete, reason)}
        onClose={() => setConfirmDelete(null)}
      />

      {/* Empty All Trash Modal */}
      <DeleteReasonModal
        isOpen={showEmptyTrashModal}
        title="إفراغ سلة المهملات بالكامل"
        warningText={`أنت على وشك مسح كل العناصر الساقطة بالسلة (${trash.length} عنصر). حدد سبب الإفراغ الكامل للتوثيق:`}
        confirmButtonText="تأكيد إفراغ السلة بالكامل"
        presetReasons={[
          'تأكيد تنظيف وتصفير السلة دورياً',
          'تفريغ البيانات القديمة الملتغاة',
          'بناءً على طلب الإدارة / صيانة',
          'أخرى (سبب مخصص)'
        ]}
        onConfirm={(reason) => emptyTrash(reason)}
        onClose={() => setShowEmptyTrashModal(false)}
      />
    </motion.div>
  );
}
