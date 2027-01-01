/* المواعيد: الجاي، التقويم، مركز التنبيهات، وإدارة التذكيرات + تصدير ملف التقويم.
   التطبيق بينبه جواه نفسه — وللتنبيه الموثوق صدّر ملف التقويم يتضاف لتقويم الموبايل. */
import React, { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Chip, Field, Input, PageHeader, SectionTitle, Segmented, Select, Sheet, Toggle } from '../ui/components';
import { IconDownload, IconPlus } from '../ui/icons';
import { alertCenter, deviceTimeZone } from '../engine/reminders';
import { buildICS, downloadICS, icsCount, IcsScope } from '../engine/ics';
import { daysBetween, formatDate, todayISO, addDays } from '../engine/dateutils';
import { ReminderType, StoredReminder, makeId, nowISO, AlertInstance } from '../types';
import { saveReminder, deleteReminder } from '../db/repo';
import { PersonPickerSheet } from './Health';
import { MONTHS_AR } from '../engine/arabic';

type Tab = 'next' | 'calendar' | 'alerts' | 'manage';

export function DatesScreen() {
  const { data, settings, go, toast } = useApp();
  const [tab, setTab] = useState<Tab>('next');
  const [addOpen, setAddOpen] = useState(false);
  const [icsSheet, setIcsSheet] = useState(false);
  const [month, setMonth] = useState(() => new Date());

  /* كل الهوكات قبل أي return */
  const alerts = useMemo(() => (data ? alertCenter(data, settings) : null), [data, settings]);

  /* الجاي: أقرب 60 يوم مجمعة بالتاريخ */
  const upcoming = useMemo(() => {
    const byDate = new Map<string, AlertInstance[]>();
    for (const a of alerts?.upcoming ?? []) {
      if (!byDate.has(a.date)) byDate.set(a.date, []);
      byDate.get(a.date)!.push(a);
    }
    return [...byDate.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)).slice(0, 30);
  }, [alerts]);

  /* التقويم: شبكة شهر */
  const cal = useMemo(() => {
    const y = month.getFullYear();
    const m = month.getMonth();
    const first = new Date(y, m, 1);
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const startOffset = (first.getDay() + 1) % 7; // الأسبوع يبدأ السبت
    const today = todayISO();
    const dots: Record<string, number> = {};
    for (const a of alerts?.upcoming ?? []) {
      dots[a.occDate] = (dots[a.occDate] ?? 0) + 1;
    }
    return { y, m, startOffset, daysInMonth, dots, today };
  }, [month, alerts]);

  if (!data) return null;

  const me = data.persons.find((p) => p.isMe);

  const exportICS = (scope: IcsScope) => {
    const ics = buildICS(data, settings, scope);
    downloadICS(`family-book-${scope.kind}-${todayISO()}.ics`, ics);
    setIcsSheet(false);
    toast('طلع ملف التقويم — ضيفه لتقويم الموبايل عشان يفكرك حتى والتطبيق مقفول');
  };

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <h1 className="text-2xl font-extrabold mb-3">المواعيد والمناسبات</h1>

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { id: 'next', label: 'الجاي' },
          { id: 'calendar', label: 'التقويم' },
          { id: 'alerts', label: 'تنبيهات اليوم' },
          { id: 'manage', label: 'التذكيرات' }
        ]}
      />

      {tab === 'next' && (
        <div className="mt-4 space-y-4">
          {upcoming.length === 0 && <Card><p className="text-slate-500">مفيش مناسبات قادمة. ضيف تواريخ ميلاد وجواز وهتظهر هنا أو في صفحات الأشخاص.</p></Card>}
          {upcoming.map(([date, items]) => {
            const d = new Date(date + 'T00:00:00');
            const diff = daysBetween(todayISO(), date);
            return (
              <Card key={date}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-extrabold text-lg">
                    {diff === 0 ? 'النهارده' : diff === 1 ? 'بكرة' : formatDate({ kind: 'full', y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() })}
                  </span>
                  <Chip tone={diff <= 7 ? 'warn' : 'neutral'}>{diff === 0 ? 'اليوم' : `بعد ${diff} يوم`}</Chip>
                </div>
                {items.map((a) => (
                  <div key={a.key} className="flex items-center justify-between py-1.5 text-[16px] border-t border-slate-100 dark:border-slate-700/60">
                    <button type="button" className="text-start flex-1" onClick={() => a.personIds[0] && go('person', { personId: a.personIds[0] })}>
                      {a.title}
                      {a.time && <span dir="ltr" className="text-slate-400"> ({a.time})</span>}
                    </button>
                  </div>
                ))}
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'calendar' && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <Button size="sm" variant="secondary" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>الشهر اللي فات</Button>
            <span className="font-extrabold text-lg">{MONTHS_AR[cal.m]} {cal.y}</span>
            <Button size="sm" variant="secondary" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>الشهر الجاي</Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[13px] text-slate-500 mb-1">
            {['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'].map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: cal.startOffset }).map((_, i) => <span key={'e' + i} />)}
            {Array.from({ length: cal.daysInMonth }).map((_, i) => {
              const day = i + 1;
              const iso = `${cal.y}-${String(cal.m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isToday = iso === cal.today;
              const hasDots = cal.dots[iso];
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setTab('next')}
                  className={`aspect-square rounded-xl flex items-center justify-center text-[15px] font-bold border ${
                    isToday ? 'bg-brand-700 text-white border-brand-700' : hasDots ? 'border-brand-400 text-brand-800 dark:text-brand-200' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <p className="text-slate-400 text-sm mt-2">الأيام اللي عليها إطار فيها مناسبات — دوس عليها تشوف الجاي.</p>
        </div>
      )}

      {tab === 'alerts' && (
        <div className="mt-4 space-y-3">
          {(alerts?.today ?? []).length === 0 ? (
            <Card><p className="text-slate-500">مفيش تنبيهات النهارده.</p></Card>
          ) : (
            <>
              <Card>
                <p className="font-bold mb-2">تنبيهات اليوم بتتجمع في إشعار واحد ({alerts?.today.length})</p>
                {alerts?.today.map((a) => (
                  <div key={a.key} className="flex items-center justify-between py-1.5 border-t border-slate-100 dark:border-slate-700/60 text-[16px]">
                    <span>{a.title}</span>
                    {a.time && <span dir="ltr" className="text-slate-500">{a.time}</span>}
                  </div>
                ))}
              </Card>
              <p className="text-slate-400 text-[15px]">
                توقيت الجهاز: {deviceTimeZone()} — التنبيهات بتتبع توقيت جهازك من غير أي افتراض توقيت صيفي.
                {settings.quietHours && ' الساعات الهادية (10 مساء - 8 صباحا): الإشعارات الخارجية بتتأجل للصبح.'}
              </p>
            </>
          )}
        </div>
      )}

      {tab === 'manage' && (
        <div className="mt-4 space-y-4">
          <Card>
            <h3 className="font-extrabold mb-2">مناسبات بتتولد تلقائي</h3>
            <p className="text-slate-500 text-[15px] mb-2">دي بتتولد من تواريخ الميلاد والجواز والوفيات — بتتحدث لوحدها مع كل تغيير. تقدر توقف أي نوع من هنا، أو توقف شخص بعينه من صفحته.</p>
            {([
              ['birthday', 'أعياد الميلاد'], ['wedding', 'أعياد الجواز'], ['death', 'ذكرى الوفيات'],
              ['medical_visit', 'المواعيد الطبية'], ['medication', 'مواعيد الأدوية'], ['test', 'التحاليل الدورية'],
              ['vaccination', 'التطعيمات المستحقة'], ['age', 'سن محدد (18، 60…)'], ['custom', 'المناسبات المخصصة']
            ] as [ReminderType, string][]).map(([t, label]) => (
              <Toggle
                key={t}
                label={label}
                checked={settings.reminderTypes[t]}
                onChange={async (v) => {
                  const { updateSettings } = await import('../state/lock');
                  await updateSettings({ reminderTypes: { ...settings.reminderTypes, [t]: v } });
                }}
              />
            ))}
          </Card>
          <Card>
            <h3 className="font-extrabold mb-2">مناسبات مخصصة</h3>
            {data.reminders.length === 0 && <p className="text-slate-500 text-[15px] mb-2">مفيش — أضف ذكرى أو موعد متكرر.</p>}
            {data.reminders.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-700/60 last:border-0">
                <div className="flex-1">
                  <div className="font-bold">{r.title}</div>
                  <div className="text-slate-500 text-[15px]">{formatDate(r.date)} • {r.repeat === 'yearly' ? 'كل سنة' : r.repeat === 'monthly' ? 'كل شهر' : r.repeat === 'weekly' ? 'كل أسبوع' : r.repeat === 'daily' ? 'كل يوم' : 'مرة واحدة'}</div>
                </div>
                <Button size="sm" variant="ghost" onClick={async () => { await deleteReminder(r.id); toast('اتحذف'); }}>حذف</Button>
              </div>
            ))}
            <Button variant="secondary" className="mt-2" onClick={() => setAddOpen(true)} icon={<IconPlus className="w-5 h-5" />}>مناسبة مخصصة</Button>
          </Card>
          <Card>
            <h3 className="font-extrabold mb-1">تصدير التقويم</h3>
            <p className="text-slate-500 text-[15px] mb-3">
              المتصفح ما يقدرش يبعت تنبيه والتطبيق مقفول. للتنبيه الموثوق: طلع ملف التقويم وضيفه لتقويم الموبايل — بينبه بجد.
            </p>
            <Button variant="secondary" onClick={() => setIcsSheet(true)} icon={<IconDownload className="w-5 h-5" />}>طلع ملف التقويم</Button>
          </Card>
        </div>
      )}

      <AddReminderSheet open={addOpen} onClose={() => setAddOpen(false)} />
      <Sheet open={icsSheet} title="تصدير التقويم" onClose={() => setIcsSheet(false)}>
        <p className="text-slate-500 text-[15px] mb-3">الملف فيه {icsCount(data, settings, { kind: 'all' })} مناسبة. تختار تصدير الكل أو نوع واحد أو شخص واحد.</p>
        <div className="space-y-2">
          <Button full variant="secondary" onClick={() => exportICS({ kind: 'all' })}>كل المناسبات</Button>
          <Button full variant="secondary" onClick={() => exportICS({ kind: 'type', type: 'birthday' })}>أعياد الميلاد بس</Button>
          <Button full variant="secondary" onClick={() => exportICS({ kind: 'type', type: 'wedding' })}>أعياد الجواز بس</Button>
          {me && (
            <Button full variant="secondary" onClick={() => exportICS({ kind: 'person', personId: me.id })}>مناسباتي أنا بس</Button>
          )}
        </div>
      </Sheet>
    </div>
  );
}

function AddReminderSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, toast } = useApp();
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'custom' | 'medical_visit' | 'test' | 'age'>('custom');
  const [y, setY] = useState('');
  const [m, setM] = useState('');
  const [d, setD] = useState('');
  const [time, setTime] = useState('');
  const [repeat, setRepeat] = useState<'once' | 'yearly' | 'monthly' | 'weekly' | 'daily'>('yearly');
  const [daysBefore, setDaysBefore] = useState<number[]>([7, 1]);
  const [targetAge, setTargetAge] = useState('');
  const [personId, setPersonId] = useState('');
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);

  const person = data?.persons.find((p) => p.id === personId);

  const save = async () => {
    if (!title.trim()) { toast('اكتب اسم المناسبة', 'err'); return; }
    if (type === 'age' && !person) { toast('اختار الشخص الأول', 'err'); return; }
    const yy = parseInt(y, 10); const mm = parseInt(m, 10); const dd = parseInt(d, 10);
    if (!(yy && mm && dd)) { toast('التاريخ لازم يكون كامل (يوم وشهر وسنة) عشان التنبيه ينطلق', 'err'); return; }
    setBusy(true);
    try {
      const r: StoredReminder = {
        id: makeId(),
        createdAt: nowISO(),
        updatedAt: nowISO(),
        type,
        title: title.trim(),
        date: { kind: 'full', y: yy, m: mm, d: dd },
        time: time || undefined,
        daysBefore,
        repeat,
        personIds: personId ? [personId] : [],
        status: 'active',
        targetAge: type === 'age' ? parseInt(targetAge || '0', 10) || undefined : undefined
      };
      await saveReminder((await import('../state/lock')).getDek()!, r);
      toast('تم الحفظ');
      setTitle(''); setY(''); setM(''); setD(''); setTime(''); setDaysBefore([7, 1]);
      onClose();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Sheet open={open} title="مناسبة مخصصة" onClose={onClose}>
        <Field label="نوع المناسبة">
          <Select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="custom">مناسبة مخصصة (ذكرى، ميلاد حد تاني…)</option>
            <option value="medical_visit">موعد طبي</option>
            <option value="test">تحليل دوري</option>
            <option value="age">سن محدد (بيكمل 18، 60…)</option>
          </Select>
        </Field>
        {type === 'age' && (
          <>
            <Field label="الشخص">
              <Button variant="secondary" full onClick={() => setPicker(true)}>{person ? person.firstName : 'اختار شخص'}</Button>
            </Field>
            <Field label="السن اللي بيكمله">
              <Input inputMode="numeric" value={targetAge} onChange={(e) => setTargetAge(e.target.value)} placeholder="مثلا: 60" />
            </Field>
            <p className="text-slate-500 text-[15px] mb-3">التاريخ اللي هيتحسب: يوم ميلاده اللي بيكمل فيه السن ده — والسن بيتحسب وقت التنبيه وميتخزنش.</p>
          </>
        )}
        <Field label="اسم المناسبة">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="زي: عيد ميلاد ملاك" />
        </Field>
        <div className="grid grid-cols-3 gap-2 mb-4">
          <div>
            <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">اليوم</span>
            <Input inputMode="numeric" value={d} onChange={(e) => setD(e.target.value)} />
          </div>
          <div>
            <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">الشهر</span>
            <Input inputMode="numeric" value={m} onChange={(e) => setM(e.target.value)} />
          </div>
          <div>
            <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">السنة</span>
            <Input inputMode="numeric" value={y} onChange={(e) => setY(e.target.value)} />
          </div>
        </div>
        <Field label="الساعة (اختياري)">
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Field label="التكرار">
          <Select value={repeat} onChange={(e) => setRepeat(e.target.value as typeof repeat)}>
            <option value="yearly">كل سنة</option>
            <option value="monthly">كل شهر</option>
            <option value="weekly">كل أسبوع</option>
            <option value="once">مرة واحدة</option>
          </Select>
        </Field>
        <div className="mb-4">
          <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">فكّرني قبلها بكام يوم؟</span>
          <div className="flex flex-wrap gap-1.5">
            {[30, 14, 7, 3, 1, 0].map((n) => {
              const on = daysBefore.includes(n);
              return (
                <button
                  key={n} type="button"
                  onClick={() => setDaysBefore((s) => (on ? s.filter((x) => x !== n) : [...s, n]))}
                  className={`min-h-12 px-3 rounded-xl border font-bold ${on ? 'bg-brand-700 text-white border-brand-700' : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'}`}
                >
                  {n === 0 ? 'يومها' : `${n} يوم قبل`}
                </button>
              );
            })}
          </div>
        </div>
        <Button full onClick={save} disabled={busy}>حفظ المناسبة</Button>
      </Sheet>
      <PersonPickerSheet
        open={picker}
        onClose={() => setPicker(false)}
        persons={data?.persons ?? []}
        onPick={(id) => { setPersonId(id); setPicker(false); }}
      />
    </>
  );
}
