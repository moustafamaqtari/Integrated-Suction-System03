
import { Order, Currency, Sector, WhiteType, PricingMatrix, DiscountType } from '../types';

/**
 * محرك الحسابات المالي المركزي (Financial Engine)
 * يضمن توحيد الحسابات في كل أجزاء النظام
 */
export const FinancialService = {
  
  /**
   * حساب تفاصيل المبالغ لطلب جديد أو موجود مع دعم الضريبة والخصومات
   */
  calculateOrderFinancials: (params: {
    quantity: number;
    sector: Sector;
    type: WhiteType;
    pricingMatrix: PricingMatrix;
    profitRatio: number;
    managerDiscount: number;
    managerDiscountType: DiscountType;
    customDiscount?: number;
    taxRate?: number;
    isTaxEnabled?: boolean;
    isPricesIncludeTax?: boolean;
    isUpgrade?: boolean;
    selectedOrderToUpgrade?: Order | null;
  }) => {
    const { 
      quantity, sector, type, pricingMatrix, profitRatio, 
      managerDiscount, managerDiscountType, customDiscount = 0,
      taxRate = 15, isTaxEnabled = false, isPricesIncludeTax = false,
      isUpgrade, selectedOrderToUpgrade 
    } = params;

    let basePricePerUnit = pricingMatrix[type]?.[sector] || 0;
    
    // في حالة الترقية، نحسب فرق السعر
    if (isUpgrade && selectedOrderToUpgrade) {
      const oldBase = pricingMatrix[selectedOrderToUpgrade.type]?.[selectedOrderToUpgrade.sector] || 0;
      basePricePerUnit = Math.max(0, basePricePerUnit - oldBase);
    }

    // 1. الإجمالي الأولي (قبل أي خصومات)
    const initialTotal = basePricePerUnit * (quantity || 0);
    
    // 2. الخصم الإداري الثابت (30% عادةً)
    const adminDiscountValue = Math.round(initialTotal * profitRatio);
    
    // 3. خصم المدير (نسبة أو مبلغ)
    const managerDiscountValue = managerDiscountType === 'percentage'
      ? Math.round(initialTotal * (managerDiscount / 100))
      : managerDiscount;

    // 4. خصم العميل المخصص (إن وجد)
    const customDiscountValue = customDiscount > 0
      ? Math.round(initialTotal * (customDiscount / 100))
      : 0;

    // 5. الإجمالي قبل الضريبة
    const totalBeforeTax = Math.max(0, initialTotal - adminDiscountValue - managerDiscountValue - customDiscountValue);
    
    // 6. حساب الضريبة
    let taxAmount = 0;
    let totalPrice = totalBeforeTax;

    if (isTaxEnabled && taxRate > 0) {
      if (isPricesIncludeTax) {
        // السعر شامل الضريبة -> استخراج الضريبة من السعر
        taxAmount = Math.round(totalBeforeTax - (totalBeforeTax / (1 + taxRate / 100)));
        totalPrice = totalBeforeTax;
      } else {
        // السعر غير شامل الضريبة -> إضافة الضريبة
        taxAmount = Math.round(totalBeforeTax * (taxRate / 100));
        totalPrice = totalBeforeTax + taxAmount;
      }
    }
    
    // 7. صافي الربح (يساوي قيمة خصم الإدارة)
    const netPrice = adminDiscountValue;
    
    // 8. صافي التوريد
    const supplyPrice = totalBeforeTax;

    return {
      initialTotal,
      adminDiscountValue,
      managerDiscountValue,
      customDiscountValue,
      totalBeforeTax,
      taxAmount,
      taxRate: isTaxEnabled ? taxRate : 0,
      totalPrice,
      netPrice,
      supplyPrice,
      profitRatioValue: adminDiscountValue
    };
  }
};
