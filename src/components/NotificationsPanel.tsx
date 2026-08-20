import React, { useState, useEffect } from 'react';
import { Bell, Check, Trash, AlertCircle, Info, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { AppNotification } from '../types';
import { api } from '../services/api';

interface NotificationsPanelProps {
  notifications: AppNotification[];
  onRefresh: () => void;
  onClose: () => void;
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({ notifications, onRefresh, onClose }) => {
  const [loading, setLoading] = useState(false);

  const handleReadAll = async () => {
    setLoading(true);
    try {
      await api.markNotificationsRead();
      onRefresh();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'warning': return <AlertCircle className="text-amber-500" size={18} />;
      case 'error': return <XCircle className="text-red-500" size={18} />;
      case 'success': return <CheckCircle2 className="text-emerald-500" size={18} />;
      default: return <Info className="text-blue-500" size={18} />;
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      const now = new Date();
      const diff = now.getTime() - d.getTime();
      const minutes = Math.floor(diff / 60000);
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);

      if (minutes < 1) return 'الآن';
      if (minutes < 60) return `منذ ${minutes} دقيقة`;
      if (hours < 24) return `منذ ${hours} ساعة`;
      return `منذ ${days} يوم`;
    } catch {
      return dateStr;
    }
  };

  const groupedMap = new Map<string, AppNotification>();
  notifications.forEach(n => {
    // Grouping by title to merge updates for the same entity
    const key = n.title;
    if (!groupedMap.has(key) || new Date(n.time) > new Date(groupedMap.get(key)!.time)) {
      groupedMap.set(key, n);
    }
  });

  const sortedNotifications = Array.from(groupedMap.values()).sort((a, b) => {
    if (a.isRead !== b.isRead) return a.isRead - b.isRead;
    return new Date(b.time).getTime() - new Date(a.time).getTime();
  });

  return (
    <div className="fixed top-20 left-4 right-4 md:left-auto md:right-8 w-auto md:w-96 bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 z-[9999] overflow-hidden flex flex-col max-h-[80vh]">
      <div className="p-4 border-b border-slate-50 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
        <div className="flex items-center gap-2">
          <Bell size={18} className="text-primary" />
          <span className="font-black text-sm">مركز الإشعارات</span>
        </div>
        <button 
          onClick={handleReadAll}
          disabled={loading || notifications.every(n => n.isRead === 1)}
          className="text-[10px] bg-primary/10 text-primary px-3 py-1.5 rounded-full font-bold hover:bg-primary hover:text-white transition-colors disabled:opacity-50 disabled:pointer-events-none"
        >
          تحديد الكل كمقروء
        </button>
      </div>

      <div className="overflow-y-auto flex-1 custom-scrollbar">
        {notifications.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <Bell size={40} className="mx-auto mb-3 opacity-20" />
            <p className="text-xs font-bold">لا توجد إشعارات حالياً</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50 dark:divide-slate-800">
            {sortedNotifications.map((n) => (
              <div 
                key={n.id} 
                className={`p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex gap-3 ${n.isRead === 0 ? 'bg-primary/5 dark:bg-primary/5' : ''}`}
              >
                <div className="mt-1 flex-shrink-0">
                  {getIcon(n.type)}
                </div>
                <div className="flex-1">
                  <div className="flex justify-between items-start mb-1">
                    <h4 className="text-sm font-black text-slate-800 dark:text-slate-100 leading-tight">{n.title}</h4>
                    <div className="flex items-center gap-1 text-[10px] text-slate-400 font-mono">
                      <Clock size={10} />
                      {formatDate(n.time)}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold leading-relaxed">{n.message}</p>
                </div>
                {n.isRead === 0 && (
                  <div className="w-2 h-2 rounded-full bg-primary mt-2"></div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="p-3 border-t border-slate-50 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-center">
        <button 
          onClick={onClose}
          className="text-xs font-black text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
        >
          إغلاق
        </button>
      </div>
    </div>
  );
};
