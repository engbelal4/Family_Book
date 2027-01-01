/* الرئيسية بتجيب اللي جاي: أقرب مناسبات، تذكيرات اليوم، تنبيه طبي، أزرار سريعة، وكمل شجرتك */
import React, { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Chip, EmptyState, SectionTitle } from '../ui/components';
import { IconBell, IconDontKnow, IconHealth, IconPill, IconPlus, IconStethoscope, IconUser } from '../ui/icons';
import { alertCenter } from '../engine/reminders';
import { computeMissing, computeSuggestions, generationCount, progressSteps } from '../engine/suggestions';
import { daysBetween, formatDate, todayISO } from '../engine/dateutils';
import { Person } from '../types';

export function HomeScreen() {
  const { data, go, settings } = useApp();
  const [unknownBusy, setUnknownBusy] = useState<string | null>(null);

  /* كل الهوكات قبل أي return — ممنوع hook بعد early return */
  const alerts = useMemo(() => (data ? alertCenter(data, settings) : null), [data, settings]);
  const suggestions = useMemo(() => (data ? computeSuggestions(data, { max: 3 }) : []), [data]);
  const missing = useMemo(() => (data ? computeMissing(data) : []), [data]);
  const steps = useMemo(() => (data ? progressSteps(data) : []), [data]);
  const generations = useMemo(() => (data ? generationCount(data) : 0), [data]);

  /* أقرب ثلاث مناسبات */
  const nextOcc = useMemo(() => {
    const seen = new Set<string>();
    const out: { title: string; date: string; days: number; key: string }[] = [];
    for (const a of alerts?.upcoming ?? []) {
      if (a.key.endsWith('-0') && !seen.has(a.occDate + a.title)) {
        seen.add(a.occDate + a.title);
        out.push({ title: a.title, date: a.occDate, days: daysBetween(todayISO(), a.occDate), key: a.key });
      }
      if (out.length >= 3) break;
    }
    return out;
  }, [alerts]);

  /* تنبيه طبي: حساسيات حرجة أو أمراض نشطة — مع احترام الخصوصية */
  const medAlerts = useMemo(() => {
    const out: { personId: string; text: string }[] = [];
    for (const p of data?.persons ?? []) {
      if (p.confidentiality === 'sensitive') continue;
      const critical = data?.medical.allergies.filter(
        (a) => a.personId === p.id && (a.severity === 'severe' || a.severity === 'moderate')
      ) ?? [];
      for (const a of critical.slice(0, 1)) {
        out.push({ personId: p.id, text: `حساسية ${a.substance}${a.severity === 'severe' ? ' (شديدة)' : ''}` });
      }
    }
    return out.slice(0, 3);
  }, [data]);

  if (!data) return null;

  const me = data.persons.find((p) => p.isMe);
  const realMissing = missing.filter((m) => !m.unknown);

  const nameOf = (id: string) => data.persons.find((p) => p.id === id)?.firstName ?? '';

  const markUnknown = async (personId: string, kind: string) => {
    const { savePerson } = await import('../db/repo');
    const dek = (await import('../state/lock')).getDek();
    const person = data.persons.find((p) => p.id === personId);
    if (!dek || !person) return;
    setUnknownBusy(personId + kind);
    const flagKey =
      kind === 'father' ? 'noFather' : kind === 'mother' ? 'noMother' : kind === 'child' ? 'noChildren' : kind === 'sibling' ? 'noSiblings' : 'noSpouse';
    try {
      await savePerson(dek, { ...person, flags: { ...person.flags, [flagKey]: true } });
    } finally {
      setUnknownBusy(null);
    }
  };

  const openSuggestion = (personId: string, kind: string) => {
    go('personForm', { mode: 'quick', relateTo: personId, relation: kind });
  };

  const todayCount = alerts?.today.length ?? 0;

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <h1 className="text-2xl font-extrabold mb-1">أهلاً {me?.firstName} 👋</h1>
      <p className="text-slate-500 mb-4">إيه اللي جاي في عيلتك؟</p>

      {/* الأزرار السريعة الثلاثة */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <Button variant="secondary" className="!flex-col !h-auto !py-3" onClick={() => go('personForm', { mode: 'add' })} icon={<IconUser className="w-6 h-6" />}>إضافة شخص</Button>
        <Button variant="secondary" className="!flex-col !h-auto !py-3" onClick={() => go('medical', { quick: 'visit' })} icon={<IconStethoscope className="w-6 h-6" />}>تسجيل زيارة</Button>
        <Button variant="secondary" className="!flex-col !h-auto !py-3" onClick={() => go('medical', { quick: 'medication' })} icon={<IconPill className="w-6 h-6" />}>إضافة دواء</Button>
      </div>

      {/* كارت شجرتك */}
      <Card className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-extrabold">شجرتك</h2>
          <Chip tone={realMissing.length ? 'warn' : 'ok'}>{realMissing.length ? `${realMissing.length} ناقص` : 'كاملة الأساس'}</Chip>
        </div>
        <div className="flex gap-2 mb-3">
          <span className="text-slate-600 dark:text-slate-300 text-[15px]">{data.persons.length} فرد</span>
          <span className="text-slate-400">•</span>
          <span className="text-slate-600 dark:text-slate-300 text-[15px]">{generations} أجيال</span>
        </div>
        {/* شريط تقدم على خمس خطوات */}
        <div className="flex gap-1 mb-2">
          {steps.map((s) => (
            <div key={s.id} className={`h-2.5 flex-1 rounded-full ${s.done ? 'bg-brand-600' : s.skipped ? 'bg-slate-300 dark:bg-slate-600' : 'bg-brand-200 dark:bg-brand-900'}`} />
          ))}
        </div>
        <div className="flex justify-between text-[13px] text-slate-500 mb-3">
          {steps.map((s) => <span key={s.id}>{s.label}</span>)}
        </div>
        {realMissing.length > 0 && (
          <Button variant="ghost" full onClick={() => go('missing')}>
            شوف {realMissing.length} حاجة ناقصة
          </Button>
        )}
      </Card>

      {/* كمل شجرتك: اقتراحات جاهزة */}
      {suggestions.length > 0 && (
        <>
          <SectionTitle>كمل شجرتك</SectionTitle>
          <div className="space-y-2 mb-4">
            {suggestions.map((s) => (
              <Card key={s.id} className="!p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[17px] flex-1">{s.title}</span>
                  <div className="flex gap-1 shrink-0">
                    <Button size="sm" onClick={() => openSuggestion(s.personId, s.kind)}>أضف</Button>
                    <Button
                      size="sm" variant="ghost"
                      disabled={unknownBusy === s.personId + s.kind}
                      onClick={() => markUnknown(s.personId, s.kind)}
                      icon={<IconDontKnow className="w-4 h-4" />}
                    >
                      مش عارف
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* أقرب ثلاث مناسبات */}
      <SectionTitle>أقرب مناسبات</SectionTitle>
      {nextOcc.length === 0 ? (
        <Card><p className="text-slate-500">لسه مفيش مناسبات قادمة — ضيف تواريخ الميلاد وأعياد الجواز وهتظهر هنا.</p></Card>
      ) : (
        <div className="space-y-2 mb-4">
          {nextOcc.map((o) => (
            <Card key={o.key} className="!p-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[17px]">{o.title}</span>
                <div className="text-end">
                  <div className="font-extrabold text-brand-700 dark:text-brand-300">{o.days === 0 ? 'النهارده' : o.days === 1 ? 'بكرة' : `بعد ${o.days} يوم`}</div>
                  <div className="text-sm text-slate-500">{formatDate({ kind: 'full', y: parseInt(o.date.slice(0, 4), 10), m: parseInt(o.date.slice(5, 7), 10), d: parseInt(o.date.slice(8, 10), 10) })}</div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* تذكيرات اليوم */}
      <SectionTitle action={<button type="button" className="text-brand-700 dark:text-brand-300 font-bold min-h-12 px-2" onClick={() => go('dates')}>الكل</button>}>
        تذكيرات اليوم
      </SectionTitle>
      <Card className="mb-4">
        {todayCount === 0 ? (
          <p className="text-slate-500 flex items-center gap-2"><IconBell className="w-5 h-5" /> مفيش تذكيرات النهارده.</p>
        ) : (
          <div className="space-y-2">
            <p className="font-bold">عندك {todayCount} تنبيه النهارده:</p>
            {(alerts?.today ?? []).slice(0, 4).map((a) => (
              <div key={a.key} className="flex items-center justify-between text-[16px]">
                <span>{a.title}</span>
                {a.time && <span dir="ltr" className="text-slate-500">{a.time}</span>}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* تنبيه طبي */}
      {medAlerts.length > 0 && (
        <>
          <SectionTitle>تنبيهات طبية</SectionTitle>
          <div className="space-y-2">
            {medAlerts.map((m, i) => (
              <Card key={i} className="!border-red-200 dark:!border-red-900" onClick={() => go('health', { personId: m.personId })}>
                <div className="flex items-center gap-2">
                  <IconHealth className="w-5 h-5 text-red-600" />
                  <span className="font-bold">{nameOf(m.personId)}: {m.text}</span>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export type { Person };
