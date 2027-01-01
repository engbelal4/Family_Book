/* محرك التذكيرات — المشتقة بتتولد تلقائي وما تتكررش، والسن بيتحسب وقت التنبيه وميتخزنش */
import { AlertInstance, AppData, AppSettings, PartialDate, ReminderType, StoredReminder } from '../types';
import { addDays, ageAt, daysBetween, isFullDate, nextOccurrence, todayISO } from './dateutils';
import { pluralYears } from './arabic';

export interface NormalizedReminder {
  key: string; // معرف ثابت لكل مناسبة
  type: ReminderType;
  title: string;
  subtitle?: string;
  personIds: string[];
  daysBefore: number[];
  repeat: 'once' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  /* التاريخ أو الميعاد الأصلي (كامل) */
  origin?: { y: number; m: number; d: number };
  time?: string;
  status?: 'active' | 'paused' | 'done';
}

const MED_TIMES: Record<string, string> = { morning: '08:00', noon: '14:00', evening: '20:00', bedtime: '22:30' };

/* تذكيرات المناسبات المشتقة: أعياد ميلاد وزيجات ووفيات + أدوية وتطعيمات — مولدة مش مخزنة */
export function deriveAll(data: AppData, settings: AppSettings): NormalizedReminder[] {
  const out: NormalizedReminder[] = [];
  const t = settings.reminderTypes;
  const nameOf = (id: string) => data.persons.find((p) => p.id === id)?.firstName ?? '';

  /* عيد ميلاد: للأحياء افتراضيا، وقبلها 7 و 1 ويومها */
  if (t.birthday) {
    for (const p of data.persons) {
      if (p.flags?.noBirthdayRem || p.lifeStatus === 'deceased') continue;
      if (!isFullDate(p.birthDate)) continue;
      out.push({
        key: `bday-${p.id}`,
        type: 'birthday',
        title: `عيد ميلاد ${nameOf(p.id)}`,
        subtitle: ageSubtitle(p.birthDate),
        personIds: [p.id],
        daysBefore: [7, 1, 0],
        repeat: 'yearly',
        origin: p.birthDate
      });
    }
  }

  /* ذكرى زواج: للزيجات القائمة فقط افتراضيا، وقبلها 7 و 1 ويومها */
  if (t.wedding) {
    for (const m of data.marriages) {
      if (m.status !== 'active' || !isFullDate(m.date)) continue;
      const a = data.persons.find((p) => p.id === m.spouseA);
      const b = data.persons.find((p) => p.id === m.spouseB);
      if (a?.flags?.noWeddingRem || b?.flags?.noWeddingRem) continue;
      out.push({
        key: `wed-${m.id}`,
        type: 'wedding',
        title: `ذكرى جواز ${a?.firstName ?? ''} و${b?.firstName ?? ''}`,
        personIds: [m.spouseA, m.spouseB],
        daysBefore: [7, 1, 0],
        repeat: 'yearly',
        origin: m.date
      });
    }
  }

  /* ذكرى وفاة: اختيارية لكل شخص، وقبلها 3 ويومها — تنبيه هادي */
  if (t.death) {
    for (const p of data.persons) {
      if (p.flags?.noDeathRem) continue;
      if (p.lifeStatus !== 'deceased' || !isFullDate(p.deathDate)) continue;
      out.push({
        key: `death-${p.id}`,
        type: 'death',
        title: `ذكرى وفاة ${nameOf(p.id)}`,
        subtitle: 'تنبيه هادي',
        personIds: [p.id],
        daysBefore: [3, 0],
        repeat: 'yearly',
        origin: p.deathDate
      });
    }
  }

  /* دواء: يومي بمواعيد محددة — الأدوية الحالية بس */
  if (t.medication) {
    for (const med of data.medical.medications) {
      if (med.active === false) continue;
      const times = med.times.filter((x) => x !== 'custom');
      for (const slot of times) {
        out.push({
          key: `med-${med.id}-${slot}`,
          type: 'medication',
          title: `دواء ${nameOf(med.personId)}: ${med.brandName}`,
          personIds: [med.personId],
          daysBefore: [],
          repeat: 'daily',
          origin: null as unknown as { y: number; m: number; d: number },
          time: MED_TIMES[slot]
        });
      }
      if (med.times.includes('custom') && med.customTime) {
        out.push({
          key: `med-${med.id}-custom`,
          type: 'medication',
          title: `دواء ${nameOf(med.personId)}: ${med.brandName}`,
          personIds: [med.personId],
          daysBefore: [],
          repeat: 'daily',
          origin: null as unknown as { y: number; m: number; d: number },
          time: med.customTime
        });
      }
    }
  }

  /* تطعيم مستحق: قبلها 14 و 7 و 1 */
  if (t.vaccination) {
    for (const v of data.medical.vaccinations) {
      if (!isFullDate(v.nextDue)) continue;
      out.push({
        key: `vacc-${v.id}`,
        type: 'vaccination',
        title: `تطعيم مستحق ل${nameOf(v.personId)}: ${v.name}`,
        personIds: [v.personId],
        daysBefore: [14, 7, 1],
        repeat: 'once',
        origin: v.nextDue
      });
    }
  }

  /* التذكيرات المخزنة (موعد طبي، تحليل دوري، سن محدد، مناسبة مخصصة) */
  for (const r of data.reminders) {
    if (r.status !== 'active' || !isFullDate(r.date)) continue;
    if (r.type !== 'custom' && !t[r.type]) continue;
    if (r.type === 'age' && r.targetAge != null) {
      const p = data.persons.find((x) => x.id === r.personIds[0]);
      if (!p || !isFullDate(p.birthDate)) continue;
      const birth = p.birthDate;
      const year = birth.y + r.targetAge;
      const title = `${nameOf(p.id)} بيكممل ${pluralYears(r.targetAge)}`;
      out.push({
        key: `age-${r.id}`,
        type: 'age',
        title,
        subtitle: 'السن بيتحسب وقت التنبيه',
        personIds: r.personIds,
        daysBefore: [30, 7, 0],
        repeat: 'once',
        origin: { y: year, m: birth.m, d: birth.d }
      });
      continue;
    }
    out.push({
      key: `rem-${r.id}`,
      type: r.type,
      title: r.title,
      personIds: r.personIds,
      daysBefore: r.daysBefore.length ? r.daysBefore : [0],
      repeat: r.repeat,
      origin: r.date,
      time: r.time
    });
  }

  return out;
}

function ageSubtitle(birth: PartialDate): string | undefined {
  /* السن بيتحسب وقت التنبيه، مش وقت الإنشاء — هنا مجرد دلالة */
  const age = ageAt(birth, new Date());
  return age != null ? `بيكمل ${pluralYears(age + 1)} ` : undefined;
}

/* أقرب مناسبة سنوية (أو يومية) في نافذة — مع قاعدة 29 فبراير */
export interface Occurrence {
  key: string;
  date: string; // ISO للتاريخ الأصلي
  reminder: NormalizedReminder;
}

export function occurrencesInWindow(rems: NormalizedReminder[], from: Date, days: number): Occurrence[] {
  const out: Occurrence[] = [];
  const today = todayISO();
  for (const r of rems) {
    if (r.repeat === 'once' && r.origin) {
      const iso = `${r.origin.y}-${String(r.origin.m).padStart(2, '0')}-${String(r.origin.d).padStart(2, '0')}`;
      const diff = daysBetween(today, iso);
      if (diff >= 0 && diff <= days) out.push({ key: `${r.key}-${iso}`, date: iso, reminder: r });
      continue;
    }
    if (r.repeat === 'daily') {
      const iso = today;
      out.push({ key: `${r.key}-${iso}`, date: iso, reminder: r });
      continue;
    }
    if (!r.origin) continue;
    /* سنوي: أقرب ذكرى قادمة */
    const occ = nextOccurrence(
      { kind: 'full', y: r.origin.y, m: r.origin.m, d: r.origin.d },
      from
    );
    if (!occ) continue;
    const iso = `${occ.y}-${String(occ.m).padStart(2, '0')}-${String(occ.d).padStart(2, '0')}`;
    const diff = daysBetween(today, iso);
    if (diff >= 0 && diff <= days) out.push({ key: `${r.key}-${iso}`, date: iso, reminder: r });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/* مركز التنبيهات: النهارده والجاي — ساعات هادية من 10 مساء لـ 8 صباحا للإشعارات الخارجية بس */
export function alertCenter(data: AppData, settings: AppSettings): { today: AlertInstance[]; upcoming: AlertInstance[] } {
  const rems = deriveAll(data, settings);
  const today = todayISO();
  const todayAlerts: AlertInstance[] = [];
  const upcoming: AlertInstance[] = [];

  const occ30 = occurrencesInWindow(rems, new Date(), 60);
  for (const occ of occ30) {
    for (const before of new Set([...occ.reminder.daysBefore, 0])) {
      const alertDate = addDays(occ.date, -before);
      const alert: AlertInstance = {
        key: `${occ.key}-${before}`,
        date: alertDate,
        time: occ.reminder.time ?? undefined,
        title: occ.reminder.title,
        subtitle:
          before === 0
            ? 'النهارده'
            : `بعد ${before} يوم — ${occ.reminder.subtitle ?? ''}`.trim(),
        personIds: occ.reminder.personIds,
        type: occ.reminder.type,
        occDate: occ.date
      };
      if (alertDate === today) todayAlerts.push(alert);
      else if (alertDate > today && upcoming.length < 60) {
        alert.subtitle = before === 0 ? undefined : `قبل ${before} يوم`;
        upcoming.push(alert);
      }
    }
  }

  todayAlerts.sort((a, b) => (a.occDate < b.occDate ? -1 : 1));
  upcoming.sort((a, b) => (a.date < b.date ? -1 : 1));
  return { today: todayAlerts, upcoming };
}

/* هل إحنا في الساعات الهادية؟ (للإشعارات الخارجية) */
export function inQuietHours(settings: AppSettings, now = new Date()): boolean {
  if (!settings.quietHours) return false;
  const h = now.getHours();
  return h >= 22 || h < 8;
}

/* توقيت الجهاز من غير افتراض توقيت صيفي */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'توقيت الجهاز';
  } catch {
    return 'توقيت الجهاز';
  }
}

export type { StoredReminder };
