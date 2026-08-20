import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Share2, FileSpreadsheet, FileText, CheckCircle2, Copy, Send } from 'lucide-react';
import { safeCopyToClipboard } from '../utils/helpers';

interface PreparedShareData {
  file: File;
  text: string;
  title: string;
  type: 'excel' | 'pdf' | 'csv';
}

interface SharePreparedModalProps {
  isOpen: boolean;
  onClose: () => void;
  preparedData: PreparedShareData | null;
  addToast?: (msg: string, type?: string) => void;
}

export default function SharePreparedModal({ isOpen, onClose, preparedData, addToast }: SharePreparedModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleNativeShare = async () => {
    if (!preparedData) return;

    try {
      if (navigator.share) {
        // Prepare files array
        const filesArray = [preparedData.file];
        
        // Check if browser can share files
        if (navigator.canShare && navigator.canShare({ files: filesArray })) {
          await navigator.share({
            files: filesArray,
            title: preparedData.title,
            text: preparedData.text
          });
          addToast?.('تمت المشاركة بنجاح');
          onClose();
        } else {
          // If browser doesn't support file sharing, try sharing text
          await navigator.share({
            title: preparedData.title,
            text: preparedData.text
          });
          addToast?.('تمت مشاركة الملخص النصي');
          onClose();
        }
      } else {
        // Fallback for desktops: copy text and open WhatsApp Web
        handleCopyFallback();
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        addToast?.('تم إلغاء المشاركة', 'info');
        return; // User cancelled
      }
      console.error('Error sharing:', err);
      // Fallback copy
      handleCopyFallback();
    }
  };

  const handleCopyFallback = () => {
    if (!preparedData) return;
    const ok = safeCopyToClipboard(preparedData.text);
    if (ok) {
      setCopied(true);
      addToast?.('تم نسخ النص وتجهيز رابط واتساب');
      setTimeout(() => setCopied(false), 2000);
      
      // Open WhatsApp web with encoded message
      const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(preparedData.text)}`;
      window.open(whatsappUrl, '_blank');
    } else {
      addToast?.('فشل نسخ النص', 'error');
    }
  };

  const getFileIcon = () => {
    if (!preparedData) return null;
    switch (preparedData.type) {
      case 'excel':
        return <FileSpreadsheet className="w-12 h-12 text-emerald-500" />;
      case 'pdf':
        return <FileText className="w-12 h-12 text-rose-500" />;
      case 'csv':
        return <FileSpreadsheet className="w-12 h-12 text-slate-600" />;
    }
  };

  const getFormatName = () => {
    if (!preparedData) return '';
    switch (preparedData.type) {
      case 'excel': return 'إكسل (Excel)';
      case 'pdf': return 'PDF';
      case 'csv': return 'CSV';
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/60 z-[400] backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 font-sans" dir="rtl">
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 10 }}
          className="bg-white dark:bg-slate-900 w-full max-w-md rounded-[2rem] p-6 sm:p-8 shadow-2xl relative overflow-hidden border border-slate-100 dark:border-slate-800"
        >
          {/* Accent decoration */}
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-2xl -mr-16 -mt-16"></div>

          <div className="flex justify-between items-center mb-6 relative z-10">
            <div className="flex items-center gap-3">
              <div className="bg-primary/10 p-2.5 rounded-xl text-primary">
                <Share2 size={20} strokeWidth={2.5} />
              </div>
              <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">جاهز للمشاركة الفورية</h3>
            </div>
            <button 
              onClick={onClose} 
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
              id="close-share-prepared"
            >
              <X size={24} />
            </button>
          </div>

          {!preparedData ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <div className="relative">
                <div className="w-16 h-16 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <Share2 className="w-6 h-6 text-primary animate-pulse" />
                </div>
              </div>
              <div className="text-center space-y-2">
                <p className="text-sm font-black text-slate-700 dark:text-slate-200">جاري تجهيز وتشفير ملف المشاركة...</p>
                <p className="text-xs text-slate-400">تأمين حزمة البيانات للمشاركة الآمنة</p>
              </div>
            </div>
          ) : (
            <div className="space-y-6 relative z-10">
              <div className="bg-slate-50 dark:bg-slate-800/50 p-6 rounded-3xl border border-slate-100 dark:border-slate-800 flex flex-col items-center text-center">
                <div className="mb-4 bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700">
                  {getFileIcon()}
                </div>
                <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 mb-1 leading-tight break-all">
                  {preparedData.file.name}
                </h4>
                <div className="flex items-center gap-2 mt-2">
                  <span className="px-2.5 py-0.5 bg-primary/10 text-primary text-[10px] font-black rounded-full">
                    {getFormatName()}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400">
                    الحجم: {formatFileSize(preparedData.file.size)}
                  </span>
                </div>
              </div>

              <div className="text-center space-y-2 px-2">
                <p className="text-xs text-slate-500 font-bold leading-relaxed">
                  تم إعداد وتجهيز الملف بالكامل بنجاح. اضغط على الزر أدناه لتفعيل نافذة نظام التشغيل ومشاركته مباشرة مع عملائك.
                </p>
              </div>

              <div className="flex flex-col gap-3">
                <button
                  onClick={handleNativeShare}
                  className="w-full bg-primary hover:bg-primary-dark text-white p-4 rounded-2xl font-black text-sm flex items-center justify-center gap-2.5 transition-all shadow-lg shadow-primary/25 hover:shadow-primary/40 animate-pulse active:scale-95"
                  id="action-native-share"
                >
                  <Send size={18} strokeWidth={2.5} /> مشاركة الآن عبر التطبيقات
                </button>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={handleCopyFallback}
                    className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 p-3.5 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    {copied ? <CheckCircle2 size={16} className="text-emerald-500" /> : <Copy size={16} />}
                    {copied ? 'تم النسخ!' : 'نسخ النص البديل'}
                  </button>
                  <button
                    onClick={onClose}
                    className="bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/40 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-400 p-3.5 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    إلغاء الأمر
                  </button>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
