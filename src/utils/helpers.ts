import { Order, OrderStatus, Currency, CURRENCIES } from '../types';

export function formatNum(num: number, currencyCode?: Currency): string {
  const formatted = new Intl.NumberFormat('en-US').format(Math.round(num || 0));
  if (currencyCode) {
    const config = CURRENCIES.find(c => c.code === currencyCode);
    return `${formatted} ${config?.symbol || ''}`;
  }
  return formatted;
}

export function formatCurrency(amount: number, currencyCode: Currency = 'YER'): string {
  return formatNum(amount, currencyCode);
}

export function formatSaudiDate(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('ar-SA', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch (e) {
    return dateStr;
  }
}

export function formatDiscountDisplay(val: number, type: 'percentage' | 'amount', currencyCode?: Currency): string {
  if (!val || val === 0) return '0';
  if (type === 'amount') {
    return formatNum(val, currencyCode);
  }
  return val + '%';
}

export async function safeCopyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      console.warn('Clipboard writeText failed or permission denied, using legacy fallback:', e);
    }
  }

  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    if (successful) return true;
  } catch (err) {
    console.warn('Legacy copy to clipboard failed:', err);
  }

  return false;
}

export function getStatusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'تم': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400';
    case 'قيد الانتظار': return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
    case 'ملغى': return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400';
    default: return 'bg-slate-100 text-slate-700';
  }
}

export function getStatusBorderClass(status: OrderStatus): string {
  switch (status) {
    case 'تم': return 'border-emerald-500';
    case 'قيد الانتظار': return 'border-amber-500';
    case 'ملغى': return 'border-red-500';
    default: return 'border-slate-300';
  }
}

export async function withOklabCompatibility<T>(fn: () => Promise<T>): Promise<T> {
  const originalGetComputedStyle = window.getComputedStyle;
  const originalCssRulesDescriptor = Object.getOwnPropertyDescriptor(CSSStyleSheet.prototype, 'cssRules');

  // 1. Intercept window.getComputedStyle
  window.getComputedStyle = function (elt, pseudoElt) {
    const style = originalGetComputedStyle.call(this, elt, pseudoElt);
    return new Proxy(style, {
      get(target, prop) {
        const val = target[prop as any];
        if (typeof val === 'string' && (val.includes('oklch') || val.includes('oklab'))) {
          return val.replace(/oklch\([^)]+\)/g, '#1e293b').replace(/oklab\([^)]+\)/g, '#1e293b');
        }
        if (typeof val === 'function') {
          return val.bind(target);
        }
        return val;
      }
    });
  };

  // 2. Intercept CSSStyleSheet.prototype.cssRules
  if (originalCssRulesDescriptor) {
    Object.defineProperty(CSSStyleSheet.prototype, 'cssRules', {
      configurable: true,
      get() {
        try {
          const rules = originalCssRulesDescriptor.get?.call(this);
          if (!rules) return rules;
          return new Proxy(rules, {
            get(target, prop) {
              if (prop === 'length') return target.length;
              if (typeof prop === 'string' && !isNaN(Number(prop))) {
                const rule = target[Number(prop)];
                if (rule && rule.cssText && (rule.cssText.includes('oklch') || rule.cssText.includes('oklab'))) {
                  return new Proxy(rule, {
                    get(ruleTarget, ruleProp) {
                      if (ruleProp === 'cssText') {
                        return ruleTarget.cssText.replace(/oklch\([^)]+\)/g, '#1e293b').replace(/oklab\([^)]+\)/g, '#1e293b');
                      }
                      const val = ruleTarget[ruleProp as any];
                      if (typeof val === 'function') {
                        return val.bind(ruleTarget);
                      }
                      return val;
                    }
                  });
                }
                return rule;
              }
              const val = target[prop as any];
              if (typeof val === 'function') return val.bind(target);
              return val;
            }
          });
        } catch (e) {
          return null;
        }
      }
    });
  }

  // 3. Temporarily edit style tags in the real DOM if any contain oklch / oklab
  const originalStyles = new Map<HTMLStyleElement, string>();
  const documentStyleTags = Array.from(document.querySelectorAll('style'));
  documentStyleTags.forEach(tag => {
    const content = tag.innerHTML || tag.textContent || '';
    if (content.includes('oklch') || content.includes('oklab')) {
      originalStyles.set(tag, content);
      tag.innerHTML = content.replace(/oklch\([^)]+\)|oklab\([^)]+\)/g, '#1e293b');
    }
  });

  try {
    return await fn();
  } finally {
    // Restore window.getComputedStyle
    window.getComputedStyle = originalGetComputedStyle;

    // Restore CSSStyleSheet.prototype.cssRules descriptor
    if (originalCssRulesDescriptor) {
      Object.defineProperty(CSSStyleSheet.prototype, 'cssRules', originalCssRulesDescriptor);
    }

    // Restore original style tags content
    originalStyles.forEach((originalContent, tag) => {
      tag.innerHTML = originalContent;
    });
  }
}

export function playNotificationSound(type: 'success' | 'error' | 'info' = 'success') {
  try {
    const soundEnabled = localStorage.getItem('water_sound_enabled') !== 'false';
    if (!soundEnabled) return;
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.1);
      osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.35);
    } else if (type === 'error') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(300, ctx.currentTime);
      osc.frequency.setValueAtTime(200, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.3);
    } else {
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.2);
    }
  } catch (e) {
    // Audio Context blocked or unavailable
  }
}
