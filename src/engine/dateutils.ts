/* التواريخ الجزئية والسن المحسوب — السن ما يتخزنش في أي مكان */
import { PartialDate, Gender, LifeStatus } from '../types';
import { MONTHS_AR, pluralYears, pluralMonths, pluralDays } from './arabic';

export function isFullDate(d?: PartialDate): d is PartialDate & { y: number; m: number; d: number } {
  return !!d && d.kind === 'full' && typeof d.y === 'number' && typeof d.m === 'number' && typeof d.d === 'number';
}

export function fullDate(y: number, m: number, d: number): PartialDate {
  return { kind: 'full', y, m, d };
}

export function partialDate(y?: number, m?: number, d?: number): PartialDate {
  if (typeof y === 'number' && typeof m === 'number' && typeof d === 'number') return { kind: 'full', y, m, d };
  if (typeof y === 'number' && typeof m === 'number') return { kind: 'month-year', y, m };
  if (typeof y === 'number') return { kind: 'year', y };
  return { kind: 'unknown' };
}

export function formatDate(d?: PartialDate): string {
  if (!d || d.kind === 'unknown') return 'غير معروف';
  if (d.kind === 'full' && isFullDate(d)) return `${d.d} ${MONTHS_AR[(d.m ?? 1) - 1]} ${d.y}`;
  if (d.kind === 'month-year' && d.y != null && d.m != null) return `${MONTHS_AR[d.m - 1]} ${d.y}`;
  if (d.kind === 'year' && d.y != null) return `${d.y}`;
  if (d.kind === 'approx') return `حوالي ${d.y != null ? d.y : 'غير معروف'}`;
  return 'غير معروف';
}

/* تحويل التاريخ الجزئي لتاريخ حقيقي — يرجع null لو مش كامل */
export function toDate(d?: PartialDate): Date | null {
  if (!isFullDate(d)) return null;
  return new Date(d.y, d.m - 1, d.d);
}

export function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/* عيد ميلاد 29 فبراير: بيتحسب 28 فبراير في السنة غير الكبيسة */
export function birthdayInYear(d: PartialDate, year: number): { y: number; m: number; d: number } | null {
  if (!isFullDate(d)) return null;
  const day = d.m === 2 && d.d === 29 && !isLeap(year) ? 28 : d.d;
  return { y: year, m: d.m, d: day };
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}

/* السن بالسنين والشهور بين تاريخين جزئيين على قد ما نعرف */
function ageParts(birth: PartialDate, at: Date): { years: number; months: number; days: number; exact: boolean } | null {
  if (!isFullDate(birth)) return null;
  let b = new Date(birth.y, birth.m - 1, birth.d);
  if (b > at) b = at;
  let years = at.getFullYear() - b.getFullYear();
  let months = at.getMonth() - b.getMonth();
  let days = at.getDate() - b.getDate();
  if (days < 0) {
    months -= 1;
    const pm = at.getMonth() === 0 ? 12 : at.getMonth();
    const py = at.getMonth() === 0 ? at.getFullYear() - 1 : at.getFullYear();
    days += daysInMonth(py, pm);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days, exact: true };
}

export interface AgeDisplay {
  text: string;
  known: boolean;
}

/* السن المعروض: متسق بين الحي والمتوفى */
export function ageDisplay(
  birth?: PartialDate,
  lifeStatus: LifeStatus = 'alive',
  death?: PartialDate,
  now: Date = new Date()
): AgeDisplay {
  if (!birth || birth.kind === 'unknown') {
    return { text: lifeStatus === 'deceased' ? 'السن عند الوفاة غير معروف' : 'السن غير معروف', known: false };
  }
  // سنة بس أو شهر وسنة أو تقريبي: «حوالي X سنة» — ممنوع رقم دقيق من تاريخ ناقص
  if (birth.kind !== 'full') {
    const years = birth.y != null ? new Date().getFullYear() - birth.y : null;
    if (years == null) return { text: 'السن غير معروف', known: false };
    return { text: `حوالي ${pluralYears(Math.max(0, years))}`, known: true };
  }
  if (!isFullDate(birth)) return { text: 'السن غير معروف', known: false };

  const suffix = lifeStatus === 'deceased' ? ' عند الوفاة' : '';
  // متوفى وتاريخ الوفاة معروف كامل: السن عند الوفاة
  if (lifeStatus === 'deceased') {
    if (isFullDate(death)) {
      const parts = ageParts(birth, new Date(death.y, death.m - 1, death.d));
      if (parts) return { text: fmtParts(parts) + suffix, known: true };
    }
    return { text: 'السن عند الوفاة غير معروف', known: false };
  }

  const parts = ageParts(birth, now);
  if (!parts) return { text: 'السن غير معروف', known: false };
  return { text: fmtParts(parts), known: true };
}

function fmtParts(p: { years: number; months: number; days: number }): string {
  if (p.years < 0) return 'السن غير معروف';
  // أقل من سنة: شهور وأيام
  if (p.years === 0 && p.months === 0) return pluralDays(Math.max(1, p.days));
  if (p.years === 0) return pluralMonths(p.months);
  // أقل من سنتين: سنين وشهور
  if (p.years < 2) return `${pluralYears(p.years)} و${pluralMonths(p.months)}`;
  return pluralYears(p.years);
}

/* السن بالسنين كرقم عند تاريخ معين — للتذكيرات، بيتحسب وقت التنبيه */
export function ageAt(birth: PartialDate, at: Date): number | null {
  const parts = ageParts(birth, at);
  return parts ? parts.years : null;
}

/* أقرب مناسبة سنوية قادمة لتاريخ كامل — مع قاعدة 29 فبراير */
export function nextOccurrence(d: PartialDate, from: Date = new Date()): { y: number; m: number; d: number } | null {
  if (!isFullDate(d)) return null;
  const y = from.getFullYear();
  for (let i = 0; i <= 2; i++) {
    const occ = birthdayInYear(d, y + i);
    if (!occ) continue;
    const dt = new Date(occ.y, occ.m - 1, occ.d);
    if (dt >= new Date(y, from.getMonth(), from.getDate())) return occ;
  }
  return null;
}

export function dateToISO(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function todayISO(): string {
  const t = new Date();
  return dateToISO(t.getFullYear(), t.getMonth() + 1, t.getDate());
}

export function daysBetween(fromISOStr: string, toISOStr: string): number {
  const a = new Date(fromISOStr + 'T00:00:00');
  const b = new Date(toISOStr + 'T00:00:00');
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return dateToISO(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function weekdayAr(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][d.getDay()];
}

/* مواليد اليوم لعرض «عيد ميلاد سعيد» */
export function genderWord(g: Gender): string {
  if (g === 'male') return 'ذكر';
  if (g === 'female') return 'أنثى';
  return 'غير معروف';
}

export function parseYMDInput(y: string, m: string, d: string): PartialDate | undefined {
  const yy = parseInt(y, 10); const mm = parseInt(m, 10); const dd = parseInt(d, 10);
  if (y && m && d && !isNaN(yy) && !isNaN(mm) && !isNaN(dd)) return fullDate(yy, mm, dd);
  if (y && m && !isNaN(yy) && !isNaN(mm)) return { kind: 'month-year', y: yy, m: mm };
  if (y && !isNaN(yy)) return { kind: 'year', y: yy };
  return undefined;
}
