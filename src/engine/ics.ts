/* تصدير ملف تقويم ICS — التنبيه الموثوق: بيتضاف لتقويم الموبايل بينبه حتى والتطبيق مقفول.
   عيد ميلاد 29 فبراير: بنطلع مناسبات سنوية فردية (28 فبراير في السنة غير الكبيسة) بدل RRULE عشان السنوات الكبيسة تحسب صح. */
import { AlertInstance, AppData, AppSettings, ReminderType } from '../types';
import { alertCenter, deriveAll, occurrencesInWindow } from './reminders';
import { daysBetween, isFullDate, nextOccurrence, todayISO } from './dateutils';

export type IcsScope =
  | { kind: 'all' }
  | { kind: 'type'; type: ReminderType }
  | { kind: 'person'; personId: string };

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function icsDate(y: number, m: number, d: number, withTime?: string): string {
  if (withTime) {
    const [hh, mm] = withTime.split(':').map((x) => parseInt(x, 10) || 0);
    return `${y}${pad(m)}${pad(d)}T${pad(hh)}${pad(mm)}00`;
  }
  return `${y}${pad(m)}${pad(d)}`;
}

/* تهريب نص ICS */
function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/* تقسيم السطور على 74 بايت مع مراعاة UTF-8 */
function fold(line: string): string[] {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 74) return [line];
  const parts: string[] = [];
  let cur = '';
  let count = 0;
  for (const ch of line) {
    const chBytes = new TextEncoder().encode(ch).length;
    if (count + chBytes > 74) {
      parts.push(cur);
      cur = ' ' + ch;
      count = 1 + chBytes;
    } else {
      cur += ch;
      count += chBytes;
    }
  }
  if (cur) parts.push(cur);
  return parts;
}

const TYPE_LABEL: Record<ReminderType, string> = {
  birthday: 'عيد ميلاد',
  wedding: 'ذكرى جواج',
  death: 'ذكرى وفاة',
  medical_visit: 'موعد طبي',
  medication: 'دواء',
  test: 'تحليل',
  vaccination: 'تطعيم',
  age: 'سن',
  custom: 'مناسبة'
};

export function buildICS(data: AppData, settings: AppSettings, scope: IcsScope): string {
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Family Book//دفتر العائلة//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:دفتر العائلة'
  ];

  const rems = deriveAll(data, settings).filter((r) => {
    if (scope.kind === 'type') return r.type === scope.type;
    if (scope.kind === 'person') return r.personIds.includes(scope.personId);
    return true;
  });

  const pushEvent = (
    uid: string,
    dateStr: string,
    title: string,
    description: string,
    alarms: number[],
    rruleYearly: boolean,
    time?: string
  ) => {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}@family-book`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(rruleYearly ? `DTSTART;VALUE=DATE:${dateStr}` : `DTSTART:${dateStr}`);
    if (rruleYearly) lines.push('RRULE:FREQ=YEARLY');
    for (const l of fold(`SUMMARY:${esc(title)}`)) lines.push(l);
    for (const l of fold(`DESCRIPTION:${esc(description)}`)) lines.push(l);
    for (const d of alarms) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      for (const l of fold(`DESCRIPTION:${esc(title)}`)) lines.push(l);
      lines.push(d === 0 ? 'TRIGGER:PT0S' : `TRIGGER:-P${d}D`);
      lines.push('END:VALARM');
    }
    lines.push('END:VEVENT');
  };

  for (const r of rems) {
    if (!r.origin || !r.origin.y) {
      /* دواء يومي بميعاد: مناسبة يومية متكررة لمدة سنة */
      const start = new Date();
      const ds = icsDate(start.getFullYear(), start.getMonth() + 1, start.getDate(), r.time || '08:00');
      pushEvent(r.key, ds, r.title, `دواء — ${TYPE_LABEL[r.type]}`, [], false, r.time);
      continue;
    }

    const isFeb29 = r.origin.m === 2 && r.origin.d === 29;
    if (r.repeat === 'yearly' && !isFeb29) {
      const occ = nextOccurrence({ kind: 'full', y: r.origin.y, m: r.origin.m, d: r.origin.d }, new Date());
      if (!occ) continue;
      pushEvent(
        r.key,
        icsDate(occ.y, occ.m, occ.d),
        r.title,
        `${TYPE_LABEL[r.type]}${r.subtitle ? ' — ' + r.subtitle : ''}`,
        r.daysBefore,
        true
      );
    } else if (r.repeat === 'yearly' && isFeb29) {
      /* 29 فبراير: مناسبات فردية لخمس سنين جاية، 28 فبراير في السنة غير الكبيسة */
      for (let i = 0; i < 5; i++) {
        const y = new Date().getFullYear() + i;
        const d = (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28;
        pushEvent(`${r.key}-${y}`, icsDate(y, 2, d), r.title, `${TYPE_LABEL[r.type]}${r.subtitle ? ' — ' + r.subtitle : ''}`, r.daysBefore, false);
      }
    } else {
      const dateStr = icsDate(r.origin.y, r.origin.m, r.origin.d, r.time);
      pushEvent(r.key, dateStr, r.title, TYPE_LABEL[r.type], r.daysBefore, false, r.time);
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/* تنزيل ملف ICS */
export function downloadICS(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/* تسمية الملف حسب النطاق */
export function icsFileName(scope: IcsScope): string {
  const today = todayISO().replace(/-/g, '');
  if (scope.kind === 'person') return `family-book-${scope.personId}-${today}.ics`;
  if (scope.kind === 'type') return `family-book-${scope.type}-${today}.ics`;
  return `family-book-all-${today}.ics`;
}

/* عدد المناسبات اللي هتتصدر — للمعاينة قبل التنزيل */
export function icsCount(data: AppData, settings: AppSettings, scope: IcsScope): number {
  const rems = deriveAll(data, settings).filter((r) => {
    if (scope.kind === 'type') return r.type === scope.type;
    if (scope.kind === 'person') return r.personIds.includes(scope.personId);
    return true;
  });
  return rems.length;
}

export { daysBetween, isFullDate, alertCenter, occurrencesInWindow };
