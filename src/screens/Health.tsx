/* شاشة الصحة: مركز لكل السجلات الطبية — ملخص فوق وكيانات تحته، وطلب موافقة قبل أول سجل */
import React, { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Chip, Input, PageHeader, SectionTitle, Sheet, Isolate, Avatar } from '../ui/components';
import { MED_ENTITY_DEFS, MedEntitySheet } from './medicalConfig';
import { Person } from '../types';
import { IconPill, IconStethoscope } from '../ui/icons';
import * as lock from '../state/lock';
import { savePerson } from '../db/repo';

export function HealthScreen({ personId, quick }: { personId?: string; quick?: 'visit' | 'medication' }) {
  const { data, go, back, toast } = useApp();
  const [entitySheet, setEntitySheet] = useState<{ key: string; record?: Record<string, unknown> | null } | null>(null);
  const [personPicker, setPersonPicker] = useState<'visit' | 'medication' | null>(quick ?? null);
  const [consentAsk, setConsentAsk] = useState<Person | null>(null);

  const person = personId ? data?.persons.find((p) => p.id === personId) : undefined;

  const doctors = useMemo(
    () => (data?.medical.doctors ?? []).map((d) => ({ id: d.id, name: d.name })),
    [data]
  );

  /* استرجاع الطلب السريع (زيارة/دوا) — لازم قبل أي return عشان قواعد الهوكات */
  React.useEffect(() => {
    if (quick && personId && person && person.consentMedical === 'yes') {
      setEntitySheet({ key: quick === 'visit' ? 'visits' : 'medications', record: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quick, personId, person?.consentMedical]);

  if (!data) return null;

  /* الجذر: من عنده سجل طبي + الأطباء */
  if (!person) {
    const withRecords = data.persons.filter((p) => {
      const m = data.medical;
      return (
        m.medSummary.some((s) => s.personId === p.id) ||
        m.conditions.some((x) => x.personId === p.id) ||
        m.medications.some((x) => x.personId === p.id) ||
        m.allergies.some((x) => x.personId === p.id) ||
        m.visits.some((x) => x.personId === p.id) ||
        m.tests.some((x) => x.personId === p.id) ||
        m.vaccinations.some((x) => x.personId === p.id) ||
        m.surgeries.some((x) => x.personId === p.id)
      );
    });
    return (
      <div className="max-w-2xl mx-auto p-4 pb-24">
        <h1 className="text-2xl font-extrabold mb-3">الصحة</h1>
        <div className="grid grid-cols-2 gap-2 mb-4">
          <Button variant="secondary" onClick={() => setPersonPicker('visit')} icon={<IconStethoscope className="w-5 h-5" />}>تسجيل زيارة</Button>
          <Button variant="secondary" onClick={() => setPersonPicker('medication')} icon={<IconPill className="w-5 h-5" />}>إضافة دواء</Button>
        </div>
        <SectionTitle>سجلات العيلة</SectionTitle>
        {withRecords.length === 0 ? (
          <Card><p className="text-slate-500">لسه مفيش سجلات طبية. ابدأ بتسجيل زيارة أو دواء لحد من العيلة.</p></Card>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
            {withRecords.map((p) => (
              <button key={p.id} type="button" onClick={() => go('health', { personId: p.id })} className="flex w-full items-center gap-3 py-3 text-start">
                <Avatar name={p.firstName} gender={p.gender} />
                <div className="flex-1">
                  <div className="font-extrabold">{p.firstName}</div>
                  <div className="text-slate-500 text-[15px]">
                    {[
                      data.medical.conditions.filter((c) => c.personId === p.id && c.state === 'active').length > 0 ? 'أمراض نشطة' : null,
                      data.medical.medications.filter((m) => m.personId === p.id && m.active !== false).length > 0 ? 'أدوية حالية' : null,
                      data.medical.allergies.filter((a) => a.personId === p.id).length > 0 ? 'حساسيات' : null
                    ].filter(Boolean).join(' • ') || 'سجل طبي'}
                  </div>
                </div>
                {p.confidentiality === 'sensitive' && <Chip tone="warn">حساس</Chip>}
              </button>
            ))}
          </div>
        )}
        <SectionTitle>الأطباء (مشتركين لكل العيلة)</SectionTitle>
        {data.medical.doctors.length === 0 ? (
          <Card><p className="text-slate-500">مفيش أطباء متسجلين.</p></Card>
        ) : (
          <Card>
            {data.medical.doctors.map((d) => (
              <div key={d.id} className="py-2 border-b border-slate-100 dark:border-slate-700/60 last:border-0">
                <div className="font-bold">{d.name}</div>
                <div className="text-slate-500 text-[15px]">{d.specialty ?? ''}{d.clinic ? ` — ${d.clinic}` : ''}</div>
              </div>
            ))}
          </Card>
        )}
        <div className="mt-3">
          <Button variant="secondary" onClick={() => setEntitySheet({ key: 'doctors', record: null })}>+ إضافة طبيب</Button>
        </div>

        <PersonPickerSheet
          open={personPicker !== null}
          onClose={() => setPersonPicker(null)}
          persons={data.persons}
          onPick={(pid) => {
            const kind = personPicker;
            setPersonPicker(null);
            go('health', { personId: pid, quick: kind === 'visit' ? 'visit' : 'medication' });
          }}
        />
        <MedEntitySheet
          open={entitySheet?.key === 'doctors'}
          defKey="doctors"
          record={null}
          doctors={doctors}
          persons={data.persons.map((p) => ({ id: p.id, firstName: p.firstName }))}
          onClose={() => setEntitySheet(null)}
          onSaved={() => toast('تم الحفظ')}
        />
      </div>
    );
  }

  /* مركز شخص */
  const m = data.medical;
  const summary = m.medSummary.find((s) => s.personId === person.id);
  const allergies = m.allergies.filter((x) => x.personId === person.id);
  const criticalAllergies = allergies.filter((a) => a.severity === 'severe' || a.severity === 'moderate');
  const conditions = m.conditions.filter((x) => x.personId === person.id);
  const meds = m.medications.filter((x) => x.personId === person.id);

  /* طلب الموافقة قبل أول سجل طبي */
  const startEntity = (key: string, record?: Record<string, unknown> | null) => {
    if (person.consentMedical === 'unknown') {
      setConsentAsk(person);
      setEntitySheet({ key, record: record ?? null });
      return;
    }
    if (person.consentMedical === 'no') {
      toast(`مسجل إنك مش موافق على تسجيل بيانات طبية لـ${person.firstName} — عدّل الموافقة من صفحته`, 'err');
      return;
    }
    setEntitySheet({ key, record: record ?? null });
  };

  const answerConsent = async (answer: 'yes' | 'no') => {
    const dek = lock.getDek();
    if (!dek) return;
    await savePerson(dek, { ...person, consentMedical: answer });
    setConsentAsk(null);
    if (answer === 'no') {
      setEntitySheet(null);
      toast('تمام — مش هنسجل بيانات طبية ليه');
    }
  };

  const entityList = (key: string) => {
    const def = MED_ENTITY_DEFS.find((d) => d.key === key)!;
    const list = ((m as unknown as Record<string, { personId?: string }[]>)[key] ?? []).filter((x) => !def.perPerson || x.personId === person.id);
    return { def, list };
  };

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <PageHeader title={`السجل الطبي — ${person.firstName}`} onBack={back} />

      {person.confidentiality === 'sensitive' && (
        <div className="bg-amber-50 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-700 rounded-xl p-3 mb-3 text-[15px]">
          السجل ده متعلم «حساس»: مخفي من العروض السريعة والطباعة الجماعية.
        </div>
      )}
      {person.consentMedical === 'no' && (
        <div className="bg-slate-100 dark:bg-slate-700 rounded-xl p-3 mb-3 text-[15px]">
          مسجل إنك مش موافق على تسجيل بيانات طبية ليه.
        </div>
      )}

      {/* الملخص */}
      <Card className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-extrabold text-lg">الملخص</h2>
          <Button size="sm" variant="ghost" onClick={() => setEntitySheet({ key: 'summary' })}>تعديل الملخص</Button>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[16px]">
          <div><span className="text-slate-500">فصيلة الدم: </span><b>{summary?.bloodType || 'غير معروف'}</b></div>
          {summary?.weightKg && <div><span className="text-slate-500">الوزن: </span><b>{summary.weightKg} كجم</b></div>}
          {summary?.heightCm && <div><span className="text-slate-500">الطول: </span><b>{summary.heightCm} سم</b></div>}
        </div>
        {criticalAllergies.length > 0 && (
          <div className="mt-3 rounded-xl bg-red-50 dark:bg-red-900/40 border border-red-200 dark:border-red-800 p-2">
            <b className="text-red-700 dark:text-red-300">حساسيات مهمة: </b>
            {criticalAllergies.map((a) => <Isolate key={a.id}>{a.substance}</Isolate>).reduce<React.ReactNode[]>((acc, el, i) => (i === 0 ? [el] : [...acc, '، ', el]), [])}
          </div>
        )}
        {conditions.filter((c) => c.state === 'active').length > 0 && (
          <div className="mt-2"><b>أمراض نشطة: </b>{conditions.filter((c) => c.state === 'active').map((c) => c.nameAr).join('، ')}</div>
        )}
        {meds.filter((x) => x.active !== false).length > 0 && (
          <div className="mt-2"><b>أدوية حالية: </b>{meds.filter((x) => x.active !== false).map((x) => x.brandName).join('، ')}</div>
        )}
      </Card>

      {/* الكيانات */}
      {['conditions', 'medications', 'allergies', 'surgeries', 'visits', 'tests', 'vaccinations', 'medNotes', 'familyHistory'].map((key) => {
        const { def, list } = entityList(key);
        return (
          <div key={key} className="mb-4">
            <SectionTitle action={
              <button type="button" className="text-brand-700 dark:text-brand-300 font-bold min-h-12 px-2" onClick={() => startEntity(key)}>+ إضافة</button>
            }>
              {def.label}
            </SectionTitle>
            {list.length === 0 ? (
              <p className="text-slate-400 text-[15px]">مفيش — اضغط «إضافة» لو فيه حاجة.</p>
            ) : (
              <Card>
                {list.map((rec, i) => (
                  <button key={(rec as { id: string }).id} type="button" onClick={() => startEntity(key, rec as Record<string, unknown>)} className="block w-full text-start py-2.5 border-b border-slate-100 dark:border-slate-700/60 last:border-0">
                    <div className="font-bold">{def.title(rec as Record<string, unknown>)}</div>
                    {def.subtitle?.(rec as Record<string, unknown>) && <div className="text-slate-500 text-[15px]">{def.subtitle?.(rec as Record<string, unknown>)}</div>}
                  </button>
                ))}
              </Card>
            )}
          </div>
        );
      })}

      <Button variant="secondary" full onClick={() => go('print', { personId: person.id, mode: 'doctor' })}>طلع تقرير الطبيب</Button>
      <p className="text-slate-400 text-sm mt-2 text-center">تقرير الطبيب بيطلب تأكيد صريح قبل ما يفتح.</p>

      {/* حوار الموافقة قبل أول سجل طبي */}
      <Sheet open={consentAsk !== null} title="موافقة على السجل الطبي" onClose={() => { setConsentAsk(null); setEntitySheet(null); }}>
        <p className="text-[17px] leading-relaxed mb-4">
          بتسمح نسجل بيانات طبية لـ<b>{person.firstName}</b>؟ ده معناه إن حالاته وأدويته وحساسياته هتتحفظ مشفرة على جهازك.
          تقدر تغير الموافقة في أي وقت من صفحته.
        </p>
        <div className="flex gap-2">
          <Button full onClick={() => answerConsent('yes')}>أيوة، سجل</Button>
          <Button variant="secondary" full onClick={() => answerConsent('no')}>لأ، متسجلش</Button>
        </div>
      </Sheet>

      <MedEntitySheet
        open={entitySheet?.key !== undefined && entitySheet?.key !== 'doctors' && entitySheet?.key !== 'summary'}
        defKey={entitySheet?.key ?? 'conditions'}
        personId={person.id}
        record={entitySheet?.record ?? null}
        doctors={doctors}
        persons={data.persons.map((p) => ({ id: p.id, firstName: p.firstName }))}
        onClose={() => setEntitySheet(null)}
        onSaved={() => toast('تم الحفظ')}
      />

      {/* محرر الملخص */}
      <SummarySheet
        open={entitySheet?.key === 'summary'}
        personId={person.id}
        onClose={() => setEntitySheet(null)}
      />
    </div>
  );
}

function SummarySheet({ open, personId, onClose }: { open: boolean; personId: string; onClose: () => void }) {
  const { data, toast } = useApp();
  const existing = data?.medical.medSummary.find((s) => s.personId === personId);
  const [bloodType, setBloodType] = useState(existing?.bloodType ?? '');
  const [rh, setRh] = useState(existing?.bloodType?.includes('-') ? '-' : existing?.bloodType?.includes('+') ? '+' : '');
  const [group, setGroup] = useState(existing?.bloodType?.replace(/[+-]/, '') ?? '');
  const [weight, setWeight] = useState(existing?.weightKg ?? '');
  const [height, setHeight] = useState(existing?.heightCm ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const dek = lock.getDek();
    if (!dek) return;
    setBusy(true);
    try {
      const { saveMedSummary } = await import('../db/repo');
      await saveMedSummary(dek, {
        personId,
        bloodType: group ? group + (rh || '') : undefined,
        weightKg: weight || undefined,
        heightCm: height || undefined,
        updatedAt: new Date().toISOString()
      });
      toast('تم الحفظ');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} title="ملخص السجل الطبي" onClose={onClose}>
      <div className="grid grid-cols-2 gap-2 mb-4">
        <div>
          <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">الفصيلة</span>
          <div className="flex gap-1.5">
            {['A', 'B', 'AB', 'O'].map((g) => (
              <button key={g} type="button" onClick={() => setGroup(g)} className={`min-h-12 flex-1 rounded-xl border font-extrabold ${group === g ? 'bg-brand-700 text-white border-brand-700' : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'}`}>{g}</button>
            ))}
          </div>
        </div>
        <div>
          <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">RH</span>
          <div className="flex gap-1.5">
            {[{ id: '+', l: 'موجب' }, { id: '-', l: 'سالب' }].map((r) => (
              <button key={r.id} type="button" onClick={() => setRh(r.id)} className={`min-h-12 flex-1 rounded-xl border font-bold ${rh === r.id ? 'bg-brand-700 text-white border-brand-700' : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'}`}>{r.l}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-4">
        <div>
          <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">الوزن (كجم)</span>
          <Input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </div>
        <div>
          <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">الطول (سم)</span>
          <Input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />
        </div>
      </div>
      <Button full onClick={save} disabled={busy}>حفظ</Button>
    </Sheet>
  );
}

export function PersonPickerSheet({
  open, onClose, persons, onPick
}: {
  open: boolean; onClose: () => void; persons: Person[]; onPick: (id: string) => void;
}) {
  return (
    <Sheet open={open} title="لمين؟" onClose={onClose}>
      <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
        {persons.map((p) => (
          <button key={p.id} type="button" onClick={() => onPick(p.id)} className="flex w-full items-center gap-3 py-3 text-start">
            <Avatar name={p.firstName} gender={p.gender} />
            <span className="font-bold">{p.firstName}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
