import React from 'react';

export function DetailItem({ icon, label, value }: { icon: React.ReactNode, label: string, value: string | number }) {
  return (
    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700">
      <div className="flex items-center gap-2 text-primary mb-1">
        {icon}
        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{label}</span>
      </div>
      <div className="text-sm font-black text-slate-800 dark:text-slate-100">{value || '---'}</div>
    </div>
  );
}
