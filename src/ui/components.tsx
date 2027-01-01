/* مكونات الواجهة — أزرار 48 بكسل فأكتر، خط 16 بكسل فأكتر، مساحات واسعة، وكل حاجة بإيد واحدة */
import React, { useEffect, useState } from 'react';
import { PartialDate } from '../types';
import { MONTHS_AR } from '../engine/arabic';
import { IconBack, IconEye, IconEyeOff, IconSearch, IconX } from './icons';

/* ===== زر ===== */
export function Button({
  children, onClick, variant = 'primary', size = 'md', className = '', icon, disabled, type = 'button', full
}: {
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent) => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'md' | 'lg' | 'sm';
  className?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  type?: 'button' | 'submit';
  full?: boolean;
}) {
  const styles: Record<string, string> = {
    primary: 'bg-brand-700 text-white active:bg-brand-800 shadow-sm',
    secondary: 'bg-white dark:bg-slate-800 text-brand-800 dark:text-brand-200 border border-brand-200 dark:border-slate-600 active:bg-brand-50 dark:active:bg-slate-700',
    ghost: 'bg-transparent text-brand-700 dark:text-brand-300 active:bg-brand-50 dark:active:bg-slate-800',
    danger: 'bg-red-600 text-white active:bg-red-700',
    success: 'bg-emerald-600 text-white active:bg-emerald-700'
  };
  const sizes: Record<string, string> = {
    sm: 'min-h-12 px-3 text-base gap-1.5',
    md: 'min-h-12 px-4 text-[17px] gap-2',
    lg: 'min-h-14 px-5 text-lg gap-2'
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center rounded-xl font-bold transition-colors select-none
        disabled:opacity-40 disabled:pointer-events-none ${styles[variant]} ${sizes[size]} ${full ? 'w-full' : ''} ${className}`}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}

/* ===== حقول الإدخال ===== */
const inputCls =
  'w-full min-h-12 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 ' +
  'text-[17px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-600';

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className ?? ''}`} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputCls} min-h-24 leading-relaxed ${props.className ?? ''}`} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputCls} ${props.className ?? ''}`} />;
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block mb-4">
      <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">{label}</span>
      {children}
      {hint && <span className="block mt-1 text-sm text-slate-500">{hint}</span>}
    </label>
  );
}

/* عزل اتجاهي للنص اللاتيني جوه نص عربي — أسماء الأدوية والتحاليل */
export function Isolate({ children }: { children: React.ReactNode }) {
  return <bdi>{children}</bdi>;
}

/* ===== التاريخ الجزئي ===== */
export function DateField({
  label, value, onChange
}: {
  label: string;
  value: PartialDate | undefined;
  onChange: (v: PartialDate | undefined) => void;
}) {
  const kind = value?.kind ?? 'unknown';
  const modes: { id: PartialDate['kind']; text: string }[] = [
    { id: 'full', text: 'تاريخ كامل' },
    { id: 'month-year', text: 'شهر وسنة' },
    { id: 'year', text: 'سنة' },
    { id: 'approx', text: 'تقريبي' },
    { id: 'unknown', text: 'غير معروف' }
  ];
  const setKind = (k: PartialDate['kind']) => {
    if (k === 'unknown') return onChange(undefined);
    if (k === 'full') return onChange({ kind: 'full', y: value?.y, m: value?.m, d: value?.d });
    if (k === 'month-year') return onChange({ kind: 'month-year', y: value?.y, m: value?.m });
    if (k === 'year') return onChange({ kind: 'year', y: value?.y });
    return onChange({ kind: 'approx', y: value?.y });
  };
  return (
    <div className="mb-4">
      <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">{label}</span>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setKind(m.id)}
            className={`min-h-12 px-3 rounded-xl text-[15px] font-bold border transition-colors ${
              kind === m.id
                ? 'bg-brand-700 text-white border-brand-700'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600'
            }`}
          >
            {m.text}
          </button>
        ))}
      </div>
      {kind !== 'unknown' && (
        <div className="flex gap-2 flex-wrap">
          {kind === 'full' && (
            <Input
              type="number" inputMode="numeric" placeholder="اليوم" min={1} max={31} value={value?.d ?? ''}
              onChange={(e) => onChange({ kind: 'full', y: value?.y, m: value?.m, d: clampInt(e.target.value, 1, 31) })}
              className="w-20"
            />
          )}
          {(kind === 'full' || kind === 'month-year') && (
            <Select
              value={value?.m ?? ''}
              onChange={(e) => {
                const m = e.target.value ? parseInt(e.target.value, 10) : undefined;
                onChange(kind === 'full' ? { kind: 'full', y: value?.y, m, d: value?.d } : { kind: 'month-year', y: value?.y, m });
              }}
              className="w-36"
            >
              <option value="">الشهر</option>
              {MONTHS_AR.map((mn, i) => (
                <option key={mn} value={i + 1}>{mn}</option>
              ))}
            </Select>
          )}
          <Input
            type="number" inputMode="numeric" placeholder="السنة" min={1800} max={2100}
            value={value?.y ?? ''}
            onChange={(e) => {
              const y = clampInt(e.target.value, 1800, 2100);
              const nk = kind === 'full' ? { kind: 'full' as const, y } : kind === 'month-year' ? { kind: 'month-year' as const, y } : kind === 'approx' ? { kind: 'approx' as const, y } : { kind: 'year' as const, y };
              onChange(nk);
            }}
            className="w-28"
          />
        </div>
      )}
    </div>
  );
}

function clampInt(s: string, min: number, max: number): number | undefined {
  if (!s) return undefined;
  const n = parseInt(s, 10);
  if (isNaN(n)) return undefined;
  return Math.max(min, Math.min(max, n));
}

/* ===== بحث ===== */
export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <span className="absolute inset-y-0 start-3 flex items-center text-slate-400 pointer-events-none">
        <IconSearch className="w-5 h-5" />
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-h-12 ps-10 pe-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[17px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-600"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} className="absolute inset-y-0 end-2 my-auto h-8 w-8 flex items-center justify-center text-slate-400" aria-label="مسح البحث">
          <IconX className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}

/* ===== شريحة ===== */
export function Chip({ children, tone = 'neutral', onClick }: { children: React.ReactNode; tone?: 'neutral' | 'ok' | 'warn' | 'err' | 'info'; onClick?: () => void }) {
  const tones: Record<string, string> = {
    neutral: 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300',
    ok: 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300',
    warn: 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300',
    err: 'bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300',
    info: 'bg-brand-100 dark:bg-brand-900/60 text-brand-800 dark:text-brand-200'
  };
  const cls = `inline-flex items-center rounded-lg px-2.5 py-1 text-[14px] font-bold ${tones[tone]}`;
  if (onClick) {
    return <button type="button" onClick={onClick} className={cls}>{children}</button>;
  }
  return <span className={cls}>{children}</span>;
}

/* ===== كارت ===== */
export function Card({ children, className = '', onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  const cls = `bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/70 dark:border-slate-700 p-4 ${className}`;
  if (onClick) {
    return <button type="button" onClick={onClick} className={`${cls} text-start w-full active:bg-slate-50 dark:active:bg-slate-700`}>{children}</button>;
  }
  return <div className={cls}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between mb-2 mt-5">
      <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">{children}</h2>
      {action}
    </div>
  );
}

/* ===== شاشة فاضية بتقول الخطوة الجاية وبزرها ===== */
export function EmptyState({ icon, text, actionLabel, onAction }: { icon?: React.ReactNode; text: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-6 gap-3">
      {icon && <div className="text-slate-300 dark:text-slate-600">{icon}</div>}
      <p className="text-slate-500 dark:text-slate-400 text-[17px] leading-relaxed">{text}</p>
      {actionLabel && onAction && <Button onClick={onAction} icon={<span>＋</span>}>{actionLabel}</Button>}
    </div>
  );
}

/* ===== نافذة سفلية ===== */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = ''; };
    }
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white dark:bg-slate-800 rounded-t-3xl max-h-[88vh] flex flex-col animate-slide-up">
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700">
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">{title}</h3>
          <button type="button" onClick={onClose} className="h-12 w-12 -me-2 flex items-center justify-center rounded-xl text-slate-500" aria-label="إغلاق">
            <IconX className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-4 pb-8">{children}</div>
      </div>
    </div>
  );
}

/* تأكيد — للحذف والتصدير بس */
export function ConfirmDialog({
  open, title, message, confirmLabel = 'تأكيد', danger, onConfirm, onClose
}: {
  open: boolean; title: string; message: string; confirmLabel?: string; danger?: boolean;
  onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <p className="text-[17px] leading-relaxed text-slate-700 dark:text-slate-300 mb-5">{message}</p>
      <div className="flex gap-2">
        <Button variant={danger ? 'danger' : 'primary'} full onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</Button>
        <Button variant="secondary" full onClick={onClose}>إلغاء</Button>
      </div>
    </Sheet>
  );
}

/* ===== مفتاح تشغيل ===== */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between min-h-14 gap-3 text-start"
    >
      <span className="text-[17px] font-bold text-slate-800 dark:text-slate-200">{label}</span>
      <span className={`relative h-8 w-14 rounded-full transition-colors shrink-0 ${checked ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${checked ? 'start-7' : 'start-1'}`} />
      </span>
    </button>
  );
}

/* ===== اختيار بين خيارات ===== */
export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex bg-slate-100 dark:bg-slate-700 rounded-xl p-1 gap-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`flex-1 min-h-11 rounded-lg text-[15px] font-bold transition-colors ${
            value === o.id ? 'bg-white dark:bg-slate-800 text-brand-800 dark:text-brand-200 shadow-sm' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ===== صورة رمزية ===== */
export function Avatar({ name, gender, size = 'md', deceased }: { name: string; gender?: string; size?: 'md' | 'lg'; deceased?: boolean }) {
  const colors = gender === 'female' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-200' : gender === 'male' ? 'bg-sky-100 text-sky-700 dark:bg-sky-900 dark:text-sky-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300';
  const s = size === 'lg' ? 'w-16 h-16 text-2xl' : 'w-11 h-11 text-lg';
  return (
    <div className={`${s} ${colors} rounded-full flex items-center justify-center font-extrabold shrink-0 ${deceased ? 'opacity-60' : ''}`}>
      {name?.charAt(0) || '؟'}
    </div>
  );
}

/* ===== إظهار قيمة مخفية (الرقم القومي والعنوان) ===== */
export function RevealValue({ value, label }: { value: string; label: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex items-center gap-2">
      {shown ? (
        <span dir="ltr" className="font-mono text-[17px] text-slate-900 dark:text-slate-100">{value}</span>
      ) : (
        <span className="text-slate-400">●●●●●●</span>
      )}
      <button
        type="button"
        onClick={() => setShown(!shown)}
        className="inline-flex items-center gap-1 min-h-12 px-2 text-brand-700 dark:text-brand-300 font-bold text-[15px]"
      >
        {shown ? <><IconEyeOff className="w-4 h-4" /> إخفاء</> : <><IconEye className="w-4 h-4" /> إظهار</>}
        <span className="sr-only">{label}</span>
      </button>
    </div>
  );
}

/* ===== رأس صفحة بسهم رجوع واحد ===== */
export function PageHeader({ title, onBack, action }: { title: React.ReactNode; onBack?: () => void; action?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1 mb-3 -mx-1">
      {onBack && (
        <button type="button" onClick={onBack} className="h-12 w-12 flex items-center justify-center rounded-xl text-brand-800 dark:text-brand-200 active:bg-brand-50 dark:active:bg-slate-700" aria-label="رجوع">
          <IconBack className="w-6 h-6" />
        </button>
      )}
      <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 flex-1 truncate">{title}</h1>
      {action}
    </div>
  );
}

/* سطر بيانات */
export function DataRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-700/60 last:border-0">
      <span className="text-slate-500 shrink-0">{label}</span>
      <span className="text-slate-900 dark:text-slate-100 font-bold text-end">{children}</span>
    </div>
  );
}
