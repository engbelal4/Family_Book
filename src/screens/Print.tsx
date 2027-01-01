/* الطباعة: ملف شخص (من غير الحقول الحساسة) أو تقرير الطبيب (بعد تأكيد صريح) */
import React, { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, ConfirmDialog, PageHeader, Toggle } from '../ui/components';
import { ageDisplay, formatDate } from '../engine/dateutils';
import { kinshipLabel } from '../engine/kinship';
import { maritalStatus } from '../engine/marital';

export function PrintScreen({ personId, mode }: { personId: string; mode: 'person' | 'doctor' }) {
  const { data, back, toast } = useApp();
  const [confirmOpen, setConfirmOpen] = useState(mode === 'doctor');
  const [includePhones, setIncludePhones] = useState(false);

  const person = data?.persons.find((p) => p.id === personId);
  const me = data?.persons.find((p) => p.isMe);

  useEffect(() => {
    if (mode === 'person' && person) {
      const t = setTimeout(() => window.print(), 350);
      return () => clearTimeout(t);
    }
  }, [mode, person]);

  if (!data || !person) return null;

  const doPrint = () => {
    window.print();
    toast('لو ظهرت نافذة الطباعة — اختار «حفظ كـ PDF» لو عايز ملف');
  };

  const age = ageDisplay(person.birthDate, person.lifeStatus, person.deathDate);
  const kin = me && me.id !== person.id ? kinshipLabel(data, me.id, person) : null;
  const marital = maritalStatus(person.id, data);

  const doctorReport = (
    <div className="print-area bg-white text-black p-6 rounded-xl">
      <h1 className="text-2xl font-extrabold mb-1">تقرير طبي — {person.firstName} {person.familyName ?? ''}</h1>
      <p className="mb-4 text-slate-600">طُلب من دفتر العائلة في {formatDate({ kind: 'full', y: new Date().getFullYear(), m: new Date().getMonth() + 1, d: new Date().getDate() })} — {age.text}</p>

      {(() => {
        const m = data.medical;
        const summary = m.medSummary.find((s) => s.personId === person.id);
        const allergies = m.allergies.filter((x) => x.personId === person.id);
        const conditions = m.conditions.filter((x) => x.personId === person.id);
        const meds = m.medications.filter((x) => x.personId === person.id);
        const surgeries = m.surgeries.filter((x) => x.personId === person.id);
        const visits = [...m.visits.filter((x) => x.personId === person.id)].sort((a, b) => String(a.date?.y ?? '').localeCompare(String(b.date?.y ?? '')));
        const vaccs = m.vaccinations.filter((x) => x.personId === person.id);
        const tests = m.tests.filter((x) => x.personId === person.id);
        return (
          <div className="space-y-4">
            {summary?.bloodType && <p><b>فصيلة الدم:</b> {summary.bloodType}</p>}
            {allergies.length > 0 && (
              <div>
                <h2 className="font-extrabold text-lg border-b border-black pb-1 mb-1">الحساسيات</h2>
                {allergies.map((a) => (
                  <p key={a.id}>{a.substance} — {a.kind === 'drug' ? 'دواء' : a.kind === 'food' ? 'طعام' : 'غير ذلك'}{a.reaction ? ` (${a.reaction})` : ''}{a.severity === 'severe' ? ' — شديدة' : ''}</p>
                ))}
              </div>
            )}
            {conditions.length > 0 && (
              <div>
                <h2 className="font-extrabold text-lg border-b border-black pb-1 mb-1">الأمراض والحالات</h2>
                {conditions.map((c) => (
                  <p key={c.id}>{c.nameAr}{c.nameLatin ? ` (${c.nameLatin})` : ''} — {c.state === 'active' ? 'نشط' : c.state === 'controlled' ? 'تحت السيطرة' : 'انتهى'}{c.notes ? ` — ${c.notes}` : ''}</p>
                ))}
              </div>
            )}
            {meds.length > 0 && (
              <div>
                <h2 className="font-extrabold text-lg border-b border-black pb-1 mb-1">الأدوية</h2>
                {meds.map((x) => (
                  <p key={x.id}>{x.brandName}{x.scientificName ? ` (${x.scientificName})` : ''} — {x.dose ?? ''}{x.active === false ? ' — متوقف' : ''}</p>
                ))}
              </div>
            )}
            {surgeries.length > 0 && (
              <div>
                <h2 className="font-extrabold text-lg border-b border-black pb-1 mb-1">العمليات</h2>
                {surgeries.map((s) => <p key={s.id}>{s.name} — {formatDate(s.date)}{s.hospital ? ` — ${s.hospital}` : ''}</p>)}
              </div>
            )}
            {vaccs.length > 0 && (
              <div>
                <h2 className="font-extrabold text-lg border-b border-black pb-1 mb-1">التطعيمات</h2>
                {vaccs.map((v) => <p key={v.id}>{v.name} — {formatDate(v.date)}</p>)}
              </div>
            )}
            {tests.length > 0 && (
              <div>
                <h2 className="font-extrabold text-lg border-b border-black pb-1 mb-1">أحدث التحاليل</h2>
                {tests.slice(0, 5).map((t) => (
                  <p key={t.id}>{t.name ?? 'تحليل'} — {formatDate(t.date)}: {t.value ?? ''} {t.unit ?? ''}{t.normalRange ? ` (المعدل: ${t.normalRange})` : ''}</p>
                ))}
              </div>
            )}
            {visits.length > 0 && (
              <div>
                <h2 className="font-extrabold text-lg border-b border-black pb-1 mb-1">آخر الزيارات</h2>
                {visits.slice(-3).reverse().map((v) => (
                  <p key={v.id}>{formatDate(v.date)} — {v.reason ?? 'زيارة'}{v.diagnosis ? ` — تشخيص: ${v.diagnosis}` : ''}</p>
                ))}
              </div>
            )}
            {includePhones && person.phones.length > 0 && (
              <div>
                <h2 className="font-extrabold text-lg border-b border-black pb-1 mb-1">التواصل</h2>
                {person.phones.map((p, i) => <p key={i}>{p.number}</p>)}
              </div>
            )}
            <p className="text-slate-500 text-sm">التقرير ده نسخة من البيانات كما سُجلت — التطبيق ما بيضيفش ولا يشخّص أي حاجة.</p>
          </div>
        );
      })()}
    </div>
  );

  const personFile = (
    <div className="print-area bg-white text-black p-6 rounded-xl">
      <h1 className="text-2xl font-extrabold mb-2">{person.firstName} {person.familyName ?? ''}</h1>
      {kin && <p className="mb-1">الصلة: {kin.line}</p>}
      <p className="mb-4">{age.text} — {marital.label}</p>
      <div className="space-y-1">
        {person.birthDate && <p><b>تاريخ الميلاد:</b> {formatDate(person.birthDate)}{person.birthPlace ? ` — ${person.birthPlace}` : ''}</p>}
        {person.lifeStatus === 'deceased' && <p><b>تاريخ الوفاة:</b> {formatDate(person.deathDate)}</p>}
        {person.jobTitle && <p><b>الوظيفة:</b> {person.jobTitle}</p>}
        {person.education && <p><b>المؤهل:</b> {person.education}</p>}
        {person.bio && <p><b>سيرة:</b> {person.bio}</p>}
        <p className="text-slate-500 text-sm mt-2">الرقم القومي والعنوان والسجل الطبي مش مطبوعين هنا إلا باختيار صريح.</p>
      </div>
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24 no-print">
      <PageHeader title={mode === 'doctor' ? 'تقرير الطبيب' : 'ملف الشخص'} onBack={back} />

      {mode === 'doctor' ? (
        <>
          <Card className="mb-4">
            <Toggle label="تضمين أرقام التليفون في التقرير (افتراضيا مقفول)" checked={includePhones} onChange={setIncludePhones} />
          </Card>
          <div className="mb-4">{doctorReport}</div>
          <Button full onClick={doPrint}>اطبع / احفظ PDF</Button>
        </>
      ) : (
        <>
          <div className="mb-4">{personFile}</div>
          <Button full onClick={doPrint}>اطبع / احفظ PDF</Button>
        </>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="تأكيد طباعة تقرير طبي"
        message={`ده بيطبع بيانات طبية لـ${person.firstName} على ورق أو PDF بره التطبيق. متأكد؟`}
        confirmLabel="أيوة، اطبع"
        onConfirm={() => setConfirmOpen(false)}
        onClose={() => { setConfirmOpen(false); back(); }}
      />
    </div>
  );
}
