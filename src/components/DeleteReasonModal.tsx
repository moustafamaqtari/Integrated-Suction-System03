import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Trash2, Check, MessageSquareText, X } from 'lucide-react';

export interface DeleteReasonModalProps {
  isOpen: boolean;
  title?: string;
  itemName?: string;
  warningText?: string;
  confirmButtonText?: string;
  presetReasons?: string[];
  onConfirm: (reason: string) => void | Promise<void>;
  onClose: () => void;
}

export const DEFAULT_DELETE_REASONS = [
  'خطأ في إدخال البيانات',
  'إلغاء بناءً على طلب العميل',
  'تكرار السند / سجل مكرر',
  'تعديل في الشروط أو الاتفاق',
  'تسوية أو تصفير حساب',
  'أخرى (سبب مخصص)'
];

export const DeleteReasonModal: React.FC<DeleteReasonModalProps> = ({
  isOpen,
  title = 'تأكيد الحذف',
  itemName,
  warningText = 'هل أنت متأكد من إتمام عملية الحذف؟ لا يمكن التراجع عن هذا الإجراء.',
  confirmButtonText = 'تأكيد الحذف',
  presetReasons = DEFAULT_DELETE_REASONS,
  onConfirm,
  onClose,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<string>(presetReasons[0] || 'خطأ في إدخال البيانات');
  const [customReason, setCustomReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    let finalReason = selectedPreset;
    if (selectedPreset === 'أخرى (سبب مخصص)') {
      finalReason = customReason.trim() || 'سبب مخصص غير محدد';
    } else if (customReason.trim()) {
      finalReason = `${selectedPreset} (${customReason.trim()})`;
    }

    setIsSubmitting(true);
    try {
      await onConfirm(finalReason);
    } catch (error) {
      console.error('Delete action failed:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/60 z-[120] backdrop-blur-sm flex items-center justify-center p-4 sm:p-6" dir="rtl">
        <motion.div 
          initial={{ scale: 0.92, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0, y: 10 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-[2.5rem] p-6 sm:p-8 shadow-2xl border border-slate-100 dark:border-slate-800 relative overflow-hidden"
        >
          {/* Close button */}
          <button 
            onClick={onClose}
            disabled={isSubmitting}
            className="absolute left-5 top-5 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>

          {/* Alert Header Icon */}
          <div className="bg-red-50 dark:bg-red-950/40 p-4 rounded-2xl w-16 h-16 flex items-center justify-center mx-auto mb-4 text-red-600 dark:text-red-400 border border-red-100 dark:border-red-900/50 shadow-inner">
            <Trash2 size={32} />
          </div>

          <div className="text-center mb-6">
            <h3 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white mb-2">{title}</h3>
            {itemName && (
              <div className="inline-block bg-red-100/60 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-bold px-3 py-1 rounded-lg text-sm mb-2 border border-red-200/50 dark:border-red-800/50">
                "{itemName}"
              </div>
            )}
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
              {warningText}
            </p>
          </div>

          {/* Reason Selection Container */}
          <div className="space-y-4 mb-6 text-right">
            <div className="flex items-center gap-2 text-xs font-black text-slate-700 dark:text-slate-300">
              <MessageSquareText size={16} className="text-red-500" />
              <span>يرجى اختيار أو تحديد سبب الحذف (إجباري للتوثيق):</span>
            </div>

            {/* Preset Reason Chips */}
            <div className="grid grid-cols-2 gap-2">
              {presetReasons.map((reason) => {
                const isSelected = selectedPreset === reason;
                return (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setSelectedPreset(reason)}
                    className={`p-2.5 rounded-xl text-xs font-bold transition-all text-right flex items-center justify-between border ${
                      isSelected
                        ? 'bg-red-50 dark:bg-red-950/50 border-red-500 text-red-700 dark:text-red-300 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate">{reason}</span>
                    {isSelected && <Check size={14} className="text-red-600 dark:text-red-400 shrink-0 mr-1" />}
                  </button>
                );
              })}
            </div>

            {/* Custom Reason Text Area */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                {selectedPreset === 'أخرى (سبب مخصص)' ? 'اكتب سبب الحذف المخصص:' : 'توضيح إضافي (اختياري):'}
              </label>
              <textarea
                rows={2}
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder={selectedPreset === 'أخرى (سبب مخصص)' ? 'اكتب سبب الحذف بالتفصيل هنا...' : 'أضف ملاحظات إضافية بخصوص الحذف إن وجدت...'}
                className="w-full text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/50 resize-none"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button 
              onClick={handleConfirm}
              disabled={isSubmitting || (selectedPreset === 'أخرى (سبب مخصص)' && !customReason.trim())}
              className="w-full bg-red-600 hover:bg-red-700 text-white py-3.5 px-4 rounded-2xl font-black text-sm shadow-lg shadow-red-600/25 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <span className="animate-pulse">جاري الحذف...</span>
              ) : (
                <>
                  <Trash2 size={16} />
                  <span>{confirmButtonText}</span>
                </>
              )}
            </button>
            <button 
              onClick={onClose}
              disabled={isSubmitting}
              className="w-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 py-3.5 px-4 rounded-2xl font-black text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              تراجع
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
