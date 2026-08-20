import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, CircleCheck, Calculator, Info, WalletMinimal, Boxes, RotateCw, X, ChevronDown, Check, ScrollText, Banknote } from 'lucide-react';
import { Order, OrderStatus, Sector, WhiteType, DiscountType, PricingMatrix, User, Currency, CURRENCIES, Customer } from '../types';
import { formatNum } from '../utils/helpers';

import { api } from '../services/api';

import { FinancialService } from '../services/financialService';
import { playSuccessSound, playAlertSound } from '../utils/audio';

interface AddOrderFormProps {
  orders: Order[];
  customers: Customer[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  editId: number | null;
  setEditId: (id: number | null) => void;
  addLog: (action: string, details: string, type?: 'default' | 'delete' | 'edit') => void;
  addToast: (msg: string, type?: string) => void;
  pricingMatrix: PricingMatrix;
  profitRatio: number;
  setActivePage: (page: string) => void;
  currentUser: User;
  currency: Currency;
  refreshStats?: () => void;
}

export default function AddOrderForm({ 
  orders, customers, setOrders, editId, setEditId, addLog, addToast, pricingMatrix, profitRatio, setActivePage, currentUser, currency, refreshStats 
}: AddOrderFormProps) {
  const editingOrder = useMemo(() => {
    return editId ? orders.find(x => x.id === editId) : null;
  }, [editId, orders]);

  const [form, setForm] = useState<Partial<Order>>(() => {
    if (editingOrder) {
      return { ...editingOrder, managerDiscountType: editingOrder.managerDiscountType || 'percentage' };
    }
    return {
      name: '', sector: 'المنزلي', quantity: 0, completedQty: 0, type: 'الكبير',
      paymentMethod: 'كاش', discount: 0, discountType: 'percentage', 
      managerDiscount: 0, managerDiscountType: 'percentage',
      status: 'قيد الانتظار',
      date: new Date().toISOString().split('T')[0], notes: ''
    };
  });

  const [inputValue, setInputValue] = useState(() => editingOrder?.name || '');

  useEffect(() => {
    const handler = setTimeout(() => {
      const customer = customers.find(c => c.name === inputValue);
      setForm(prev => {
        if (prev.name === inputValue) return prev;
        return {
          ...prev,
          name: inputValue,
          customerId: customer?.id,
          customerPhone: customer?.phone || '',
          customerLocation: customer?.location || ''
        };
      });
    }, 300);

    return () => clearTimeout(handler);
  }, [inputValue, customers]);

  useEffect(() => {
    if (editId) {
      const o = orders.find(x => x.id === editId);
      // Ensure backward compatibility
      if (o) {
        setForm({ ...o, managerDiscountType: o.managerDiscountType || 'percentage' });
        setInputValue(o.name || '');
      }
    }
  }, [editId, orders]);

  const [isUpgradeMode, setIsUpgradeMode] = useState(false);
  const [selectedOrderToUpgrade, setSelectedOrderToUpgrade] = useState<Order | null>(null);

  const calc = useMemo(() => {
    return FinancialService.calculateOrderFinancials({
      quantity: form.quantity || 0,
      sector: form.sector!,
      type: form.type!,
      pricingMatrix,
      profitRatio,
      managerDiscount: form.managerDiscount || 0,
      managerDiscountType: form.managerDiscountType!,
      isUpgrade: isUpgradeMode,
      selectedOrderToUpgrade
    });
  }, [form, pricingMatrix, profitRatio, isUpgradeMode, selectedOrderToUpgrade]);
  useEffect(() => {
    if (!editId) {
      const savedDraft = localStorage.getItem('order_form_draft');
      if (savedDraft) {
        try {
          const parsed = JSON.parse(savedDraft);
          setForm(prev => ({ ...prev, ...parsed }));
          if (parsed.name) setInputValue(parsed.name);
        } catch (e) {
          console.error("Draft parse error", e);
        }
      }
    }
  }, [editId]);

  // Save draft to localStorage on form changes
  useEffect(() => {
    if (!editId) {
      const draftData = { ...form };
      delete draftData.id;
      localStorage.setItem('order_form_draft', JSON.stringify(draftData));
    }
  }, [form, editId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSave();
      } else if (e.key === 'Escape') {
        if (editId) {
          setEditId(null);
        }
        setActivePage('orders');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [form, calc, editId]);

  const handleSave = async () => {
    if (!form.name || !form.name.trim()) {
      playAlertSound();
      return addToast('يرجى إدخال اسم العميل', 'error');
    }
    if (!form.quantity || form.quantity <= 0) {
      playAlertSound();
      return addToast('يرجى إدخال كمية صحيحة (أكبر من صفر)', 'error');
    }

     const orderData: Order = {
      ...(form as Order),
      totalPrice: calc.totalPrice,
      netPrice: calc.netPrice,
      supplyPrice: calc.supplyPrice,
      profitRatioValue: calc.profitRatioValue,
      initialTotal: calc.initialTotal,
      adminDiscountValue: calc.adminDiscountValue,
      managerDiscountValue: calc.managerDiscountValue,
      totalBeforeTax: calc.totalBeforeTax,
      tax: calc.taxAmount,
      taxRate: calc.taxRate,
      date: form.date || new Date().toISOString().split('T')[0],
      completedQty: form.completedQty || 0,
      notes: form.notes || '',
      isUpgrade: isUpgradeMode,
      parentOrderId: isUpgradeMode ? selectedOrderToUpgrade?.id : undefined
    };

    // If it's an upgrade, the new record should only reflect the ADDED quantity
    if (isUpgradeMode && selectedOrderToUpgrade) {
      orderData.quantity = Math.max(0, (form.quantity || 0) - (selectedOrderToUpgrade.quantity || 0));
    }

    try {
      if (editId) {
        await api.updateOrder(editId, orderData);
        setOrders(orders.map(o => o.id === editId ? { ...orderData, id: editId } : o));
        addLog('تعديل', `تعديل توريدة العميل: ${form.name}`, 'edit');
        playSuccessSound();
        addToast('تم تحديث التوريدة بنجاح');
      } else {
        const response = await api.addOrder(orderData);
        const savedId = response.id;
        
        setOrders([{ ...orderData, id: savedId }, ...orders].slice(0, 500));
        
        addLog('إضافة', `إضافة توريدة جديدة لـ: ${form.name}`);
        playSuccessSound();
        addToast('تمت إضافة التوريدة بنجاح');
        
        // Clear draft after successful save
        localStorage.removeItem('order_form_draft');
      }
      refreshStats?.();
      setEditId(null);
      setActivePage('orders');
    } catch (err) {
      playAlertSound();
      const msg = err instanceof Error ? err.message : 'فشل الاتصال بالقاعدة';
      addToast(`فشل الحفظ: ${msg}`, 'error');
      console.error(err);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="bg-white dark:bg-slate-900 rounded-[3rem] p-6 md:p-10 shadow-2xl border border-slate-100 dark:border-slate-800 relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex justify-between items-center mb-10">
            <h2 className="text-2xl font-black flex items-center gap-3">
              <div className="bg-primary/10 p-3 rounded-2xl text-primary shadow-inner">
                <ScrollText size={24} strokeWidth={2.5}/>
              </div>
              <div className="flex flex-col">
                <span className="leading-none text-slate-800 dark:text-white">
                  {editId ? 'تعديل بيانات التوريدة' : 'إضافة توريدة جديدة'}
                </span>
                <span className="text-[9px] text-slate-400 font-bold mt-1.5 uppercase tracking-[0.2em] italic">يرجى تعبئة الحقول أدناه</span>
              </div>
            </h2>
          </div>

          <div className="space-y-8">
            {/* Tab Selector for Mode */}
            {!editId && (
              <div className="flex bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl mb-2">
                <button 
                  onClick={() => { setIsUpgradeMode(false); setSelectedOrderToUpgrade(null); }}
                  className={`flex-1 py-3 rounded-[1.25rem] text-xs font-black transition-all ${!isUpgradeMode ? 'bg-white dark:bg-slate-700 shadow-sm text-primary' : 'text-slate-400'}`}
                >
                  إضافة توريدة جديدة
                </button>
                <button 
                  onClick={() => setIsUpgradeMode(true)}
                  className={`flex-1 py-3 rounded-[1.25rem] text-xs font-black transition-all ${isUpgradeMode ? 'bg-white dark:bg-slate-700 shadow-sm text-primary' : 'text-slate-400'}`}
                >
                  تكملة مبلغ (ترقية)
                </button>
              </div>
            )}

            {isUpgradeMode && !editId && (
              <div className="bg-amber-50 dark:bg-amber-950/20 border-2 border-amber-100 dark:border-amber-900/30 p-6 rounded-3xl mb-4 space-y-4">
                <h4 className="text-xs font-black text-amber-800 dark:text-amber-300 flex items-center gap-2 uppercase tracking-widest">
                  <Boxes size={14}/> اختر العملية المراد ترقيتها
                </h4>
                <select 
                  className="w-full bg-white dark:bg-slate-900 border-2 border-amber-100 dark:border-amber-900/30 p-4 rounded-2xl text-xs font-bold"
                  value={selectedOrderToUpgrade?.id || ''}
                  onChange={(e) => {
                    const order = orders.find(o => o.id === parseInt(e.target.value));
                    if (order) {
                      setSelectedOrderToUpgrade(order);
                      setForm(prev => ({
                        ...prev,
                        name: order.name,
                        quantity: order.quantity,
                        completedQty: order.completedQty,
                      }));
                      setInputValue(order.name);
                    }
                  }}
                >
                  <option value="">-- اختر طلب --</option>
                  {orders.filter(o => o.status !== 'ملغى' && (!editId || o.id !== editId)).slice(0, 50).map(o => (
                    <option key={o.id} value={o.id}>{o.name} - {o.date} ({o.sector} - {o.type})</option>
                  ))}
                </select>
                <p className="text-[9px] font-bold text-amber-600 italic">سيقوم النظام تلقائياً بحساب فرق السعر والمطالبة بالمبلغ الإضافي فقط.</p>
              </div>
            )}

            {/* Main Form Body - Grid Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-8">
              
              {/* Right Column: Customer & Service Info */}
              <div className="space-y-8">
                <SectionHeader number="1" title="بيانات العملية" icon={<Info size={16} strokeWidth={2.5} />} />
                
                <FormGroup label="اسم العميل">
                  <div className="relative">
                    <input 
                      list="customers-list"
                      type="text" 
                      className="w-full bg-slate-50 dark:bg-slate-800/50 border-2 border-slate-100 dark:border-slate-800 p-4 pr-12 rounded-2xl text-md font-bold focus:border-primary focus:bg-white dark:focus:bg-slate-800 transition-all outline-none text-slate-800 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-600"
                      placeholder="ابحث أو اكتب اسم العميل..."
                      value={inputValue}
                      onChange={e => setInputValue(e.target.value)}
                    />
                    <datalist id="customers-list">
                      {customers.map(c => <option key={c.id} value={c.name} />)}
                    </datalist>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 text-primary/40">
                      <Plus size={18} strokeWidth={2.5} />
                    </div>
                  </div>
                </FormGroup>

                <div className="space-y-4">
                  <FormGroup label="رقم الجوال">
                    <div className="relative">
                      <input 
                        type="tel" 
                        dir="ltr"
                        className="w-full bg-slate-50 dark:bg-slate-800/50 border-2 border-slate-100 dark:border-slate-800 p-4 rounded-2xl text-md font-bold text-right focus:border-primary focus:bg-white dark:focus:bg-slate-800 transition-all outline-none text-slate-800 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-600" 
                        placeholder="05xxxxxxxx" 
                        value={form.customerPhone || ''}
                        onChange={e => {
                          const val = e.target.value.replace(/[^0-9]/g, '');
                          setForm({...form, customerPhone: val});
                        }}
                      />
                    </div>
                  </FormGroup>
                  <FormGroup label="تفاصيل إضافية (اختياري)">
                    <div className="relative">
                      <input 
                        type="text" 
                        className="w-full bg-slate-50 dark:bg-slate-800/50 border-2 border-slate-100 dark:border-slate-800 p-4 rounded-2xl text-md font-bold focus:border-primary focus:bg-white dark:focus:bg-slate-800 transition-all outline-none text-slate-800 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-600" 
                        placeholder="ملاحظات موقع أو تفاصيل أخرى" 
                        value={form.customerLocation || ''}
                        onChange={e => setForm({...form, customerLocation: e.target.value})}
                      />
                    </div>
                  </FormGroup>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <FormGroup label="تاريخ التوريد">
                    <input 
                      type="date" 
                      className="form-input bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl font-bold border-2 border-slate-100 dark:border-slate-800 text-slate-800 dark:text-slate-100 w-full" 
                      value={form.date} 
                      onChange={e => setForm({...form, date: e.target.value})} 
                    />
                  </FormGroup>
                  <FormGroup label="طريقة السداد">
                    <div className="relative">
                      <select 
                        className="form-input bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl font-bold border-2 border-slate-100 dark:border-slate-800 appearance-none pr-10 w-full text-slate-800 dark:text-slate-100" 
                        value={form.paymentMethod} 
                        onChange={e => setForm({...form, paymentMethod: e.target.value})}
                      >
                        <option value="كاش">كاش</option>
                        <option value="شبكة (POS)">شبكة</option>
                        <option value="تحويل بنكي">تحويل</option>
                        <option value="آجل">آجل</option>
                      </select>
                      <ChevronDown size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    </div>
                  </FormGroup>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <FormGroup label="القطاع">
                    <select 
                      className="form-input bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl font-bold border-2 border-slate-100 dark:border-slate-800 w-full text-slate-800 dark:text-slate-100" 
                      value={form.sector} 
                      onChange={e => setForm({...form, sector: e.target.value as Sector})}
                    >
                      <option value="المنزلي">المنزلي</option>
                      <option value="التجاري">التجاري</option>
                      <option value="مؤسسة شركات">شركات/مؤسسات</option>
                    </select>
                  </FormGroup>
                  <FormGroup label="الناقلة">
                    <select 
                      className="form-input bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl font-bold border-2 border-slate-100 dark:border-slate-800 w-full text-slate-800 dark:text-slate-100" 
                      value={form.type} 
                      onChange={e => setForm({...form, type: e.target.value as WhiteType})}
                    >
                      <option value="الكبير">الكبير</option>
                      <option value="الصغير">الصغير</option>
                    </select>
                  </FormGroup>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <FormGroup label="عدد الزفات">
                    <input 
                      type="number" 
                      className="form-input text-center font-bold bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border-2 border-slate-100 dark:border-slate-800 w-full" 
                      value={form.quantity || ''}
                      placeholder="0"
                      onChange={e => setForm({...form, quantity: parseInt(e.target.value) || 0})}
                    />
                  </FormGroup>
                  <FormGroup label="زفات منجزة">
                    <input 
                      type="number" 
                      className="form-input text-center font-bold text-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 rounded-2xl border-2 border-emerald-100/50 dark:border-emerald-900/30 w-full" 
                      value={form.completedQty || ''}
                      placeholder="0"
                      onChange={e => setForm({...form, completedQty: parseInt(e.target.value) || 0})}
                    />
                  </FormGroup>
                </div>
              </div>

              {/* Left Column: Financials & Status */}
              <div className="space-y-8">
                <SectionHeader number="2" title="الحسابات والمالية" icon={<Calculator size={16} strokeWidth={2.5} />} />
                
                <div className="grid grid-cols-1 gap-4">
                  <FormGroup label="الخصم (٣٠٪)">
                     <div className="relative">
                        <input 
                          type="text" 
                          className="form-input bg-slate-100 dark:bg-slate-900 p-4 rounded-2xl font-black text-center border-2 border-slate-200 dark:border-slate-800 w-full text-slate-500" 
                          value={`${(profitRatio * 100).toFixed(0)}%`}
                          disabled
                        />
                     </div>
                  </FormGroup>

                  <FormGroup label="الخصم الإداري">
                    <div className="flex gap-2">
                       <div className="relative flex-1">
                          <input 
                            type="number" 
                            className="form-input bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl font-bold text-center border-2 border-slate-100 dark:border-slate-800 w-full" 
                            value={form.managerDiscount || ''}
                            placeholder="٠.٠٠"
                            onChange={e => setForm({...form, managerDiscount: parseFloat(e.target.value) || 0})}
                          />
                          <div className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400">
                            {form.managerDiscountType === 'percentage' ? '%' : (CURRENCIES.find(c => c.code === currency)?.symbol || 'ريال')}
                          </div>
                       </div>
                       <button 
                        type="button"
                        onClick={() => {
                          setForm({...form, managerDiscountType: form.managerDiscountType === 'percentage' ? 'amount' : 'percentage'});
                        }}
                        className="bg-slate-100 dark:bg-slate-800 px-4 rounded-2xl text-[10px] font-black hover:bg-slate-200 transition-colors whitespace-nowrap"
                       >
                        قلب للـ {form.managerDiscountType === 'percentage' ? 'مبلغ' : 'نسبة'}
                       </button>
                    </div>
                  </FormGroup>
                </div>

                <FormGroup label="حالة الطلب">
                  <div className="flex gap-2">
                    {(['قيد الانتظار', 'تم', 'ملغى'] as OrderStatus[]).map((st) => (
                      <button
                        key={st}
                        onClick={() => setForm({...form, status: st})}
                        className={`flex-1 py-3 px-2 rounded-xl text-[10px] font-bold border-2 transition-all ${
                          form.status === st 
                          ? 'bg-primary border-primary text-white' 
                          : 'bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-800 text-slate-400'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </FormGroup>

                <div className="bg-primary shadow-xl shadow-primary/10 rounded-3xl p-6 text-white relative overflow-hidden">
                  <div className="relative z-10 space-y-4">
                    <div className="flex justify-between items-center border-b border-white/10 pb-3">
                      <span className="text-[10px] font-bold text-white/70 uppercase">الإجمالي</span>
                      <span className="text-lg font-black">{formatNum(calc.initialTotal, currency)}</span>
                    </div>

                    <div className="flex justify-between items-center opacity-80">
                      <span className="text-[9px] font-bold">الخصم (٣٠٪)</span>
                      <span className="text-sm font-black text-amber-200">-{formatNum(calc.adminDiscountValue, currency)}</span>
                    </div>

                    <div className="flex justify-between items-center opacity-80 border-b border-white/10 pb-3">
                      <span className="text-[9px] font-bold">الخصم الإداري</span>
                      <span className="text-sm font-black text-red-200">-{formatNum(calc.managerDiscountValue, currency)}</span>
                    </div>

                    <div className="flex justify-between items-baseline pt-2">
                      <span className="text-xs font-black">الإجمالي بعد الخصم</span>
                      <span className="text-2xl font-black">{formatNum(calc.totalPrice, currency)}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mt-6 pt-4 border-t border-white/10">
                      <div>
                        <span className="block text-[8px] text-white/50 mb-1">الربح الصافي</span>
                        <span className="text-sm font-bold text-amber-300">{formatNum(calc.netPrice, currency)}</span>
                      </div>
                      <div className="text-left">
                        <span className="block text-[8px] text-white/50 mb-1">صافي التوريد</span>
                        <span className="text-sm font-bold">{formatNum(calc.supplyPrice, currency)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <FormGroup label="ملاحظات">
                  <textarea 
                    className="w-full bg-slate-50 dark:bg-slate-800/50 border-2 border-slate-100 dark:border-slate-800 p-4 rounded-2xl text-xs font-bold min-h-[100px] text-slate-700 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600" 
                    placeholder="مثال: يرجى التواصل مع السائق عند الوصول للموقع"
                    value={form.notes}
                    onChange={e => setForm({...form, notes: e.target.value})}
                  />
                </FormGroup>
              </div>
            </div>

            {/* Sticky Action Buttons at bottom or just standard but big */}
            <div className="pt-8 border-t dark:border-slate-800 flex gap-4">
              <button 
                onClick={() => { setEditId(null); setActivePage('orders'); }}
                className="flex-1 bg-slate-100 dark:bg-slate-800 text-slate-500 p-4 rounded-2xl font-bold hover:bg-slate-200 transition-all"
              >
                رجوع
              </button>
              <button 
                onClick={handleSave}
                className="flex-[2] bg-primary text-white p-4 rounded-2xl font-black shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <CircleCheck size={20} strokeWidth={2.5} /> {editId ? 'تعديل البيانات' : 'اعتماد التوريدة'}
              </button>
            </div>
          </div>

        </div>
      </div>
    </motion.div>
  );
}

function SectionHeader({ number, title, icon }: { number: string, title: string, icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-r-4 border-primary pr-4 py-1">
      <span className="text-xl font-black text-primary/30 font-mono tracking-tighter">{number}</span>
      <div className="flex flex-col">
        <h3 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
          {icon} {title}
        </h3>
        <div className="h-[2px] w-8 bg-primary/20 rounded-full mt-0.5"></div>
      </div>
    </div>
  );
}

function FormGroup({ label, children }: { label: string, children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 text-right">
      <label className="text-[10px] font-black text-slate-400 mr-1 uppercase tracking-[0.2em]">{label}</label>
      {children}
    </div>
  );
}
