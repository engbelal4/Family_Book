/* صفحة الشخص: بياناته كاملة، وصلته بيا وبزوجتي، وأسرته، وسجله الطبي، مع إخفاء الرقم القومي والعنوان بزر إظهار */
import React, { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import {
  Avatar, Button, Card, Chip, ConfirmDialog, DataRow, PageHeader, RevealValue, SectionTitle, Sheet
} from '../ui/components';
import { IconEdit, IconPhone, IconTrash, IconWhatsApp } from '../ui/icons';
import { ageDisplay, formatDate } from '../engine/dateutils';
import { kinshipFor } from '../engine/kinship';
import { maritalStatus } from '../engine/marital';
import { computeSuggestions } from '../engine/suggestions';
import { Person } from '../types';

export function PersonViewScreen({ personId }: { personId: string }) {
  const { data, go, back, toast } = useApp();
  const [showNumbers, setShowNumbers] = useState(false);
  const [showAddress, setShowAddress] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  const [kinEdit, setKinEdit] = useState<'me' | 'wife' | null>(null);
  const [kinDraft, setKinDraft] = useState('');
  const [phoneSheet, setPhoneSheet] = useState<null | 'call' | 'wa'>(null);

  const person = data?.persons.find((p) => p.id === personId);
  const me = data?.persons.find((p) => p.isMe);
  const wife = data?.persons.find((p) => p.isWife);

  const kinMe = useMemo(() => (data && me ? kinshipFor(data, me.id, personId) : null), [data, me, personId]);
  const kinWife = useMemo(() => (data && wife ? kinshipFor(data, wife.id, personId, 'ها') : null), [data, wife, personId]);
  const marital = useMemo(() => (data ? maritalStatus(personId, data) : null), [data, personId]);
  const branchSuggestions = useMemo(() => (data && branchOpen ? computeSuggestions(data, { max: 3, focusPersonId: personId }) : []), [data, branchOpen, personId]);

  if (!data || !person) return null;

  const parents = data.links.filter((l) => l.child === personId).map((l) => data.persons.find((p) => p.id === l.parent)).filter(Boolean) as Person[];
  const children = data.links.filter((l) => l.parent === personId).map((l) => data.persons.find((p) => p.id === l.child)).filter(Boolean) as Person[];
  const parentIds = new Set(parents.map((p) => p.id));
  const siblings = parentIds.size
    ? data.links.filter((l) => l.child !== personId && parentIds.has(l.parent)).map((l) => data.persons.find((p) => p.id === l.child)).filter(Boolean) as Person[]
    : [];
  const uniqueSibs = [...new Map(siblings.map((s) => [s.id, s])).values()];
  const spouses = data.marriages
    .filter((m) => m.spouseA === personId || m.spouseB === personId)
    .map((m) => {
      const otherId = m.spouseA === personId ? m.spouseB : m.spouseA;
      return { marriage: m, spouse: data.persons.find((p) => p.id === otherId) };
    });

  const age = ageDisplay(person.birthDate, person.lifeStatus, person.deathDate);
  const primaryPhone = person.phones.find((p) => p.primary) ?? person.phones[0];
  const name = `${person.firstName} ${person.familyName ?? ''}`.trim();

  const callOrWa = (kind: 'call' | 'wa', number: string) => {
    if (kind === 'call') {
      window.location.href = `tel:${number}`;
    } else {
      const digits = number.replace(/[\s-()]/g, '');
      let intl = digits;
      if (digits.startsWith('00')) intl = digits.slice(2);
      else if (digits.startsWith('0') && digits.length === 11) intl = '20' + digits.slice(1);
      window.open(`https://wa.me/${intl}`, '_blank');
    }
    setPhoneSheet(null);
  };

  const startContact = (kind: 'call' | 'wa') => {
    if (!person.phones.length) return;
    if (person.phones.length === 1) {
      callOrWa(kind, person.phones[0].number);
    } else {
      setPhoneSheet(kind);
    }
  };

  const editKin = async (side: 'me' | 'wife') => {
    if (!person) return;
    const { savePerson } = await import('../db/repo');
    const dek = (await import('../state/lock')).getDek();
    if (!dek) return;
    const updated: Person = {
      ...person,
      kinOverrideMe: side === 'me' ? (kinDraft.trim() || undefined) : person.kinOverrideMe,
      kinOverrideWife: side === 'wife' ? (kinDraft.trim() || undefined) : person.kinOverrideWife
    };
    await savePerson(dek, updated);
    setKinEdit(null);
    setKinDraft('');
    toast('تم الحفظ');
  };

  const doDelete = async () => {
    const { deletePersonCascade } = await import('../db/repo');
    await deletePersonCascade(personId);
    toast('اتحذف هو وكل روابطه');
    back();
  };

  const quickAdd = (relation: string) => {
    /* الأخ محتاج والد مشترك — من غيره بنطلب الوالد الأول */
    if ((relation === 'brother' || relation === 'sister') && parents.length === 0) {
      toast('عشان نربط الأخوة لازم نعرف الوالد الأول — ضيف الأب أو الأم الأول', 'err');
      go('personForm', { mode: 'quick', relateTo: personId, relation: 'father' });
      return;
    }
    go('personForm', { mode: 'quick', relateTo: personId, relation });
  };

  const kinLineView = (lines: ReturnType<typeof kinshipFor>['lines'], override?: string) => {
    if (override) {
      return (
        <div>
          <div className="font-extrabold text-brand-800 dark:text-brand-200">{override}</div>
          {lines.length > 0 && <div className="text-slate-500 text-[15px]">المحسوب: {lines[0].term ?? lines[0].phrase}{lines[0].side ? ` (${lines[0].side})` : ''}</div>}
        </div>
      );
    }
    if (lines.length === 0) {
      return <span className="text-slate-500">لا توجد صلة معروفة من الناحية دي</span>;
    }
    return (
      <div className="space-y-1">
        {lines.map((l, i) => (
          <div key={i}>
            <span className="font-extrabold text-brand-800 dark:text-brand-200">{l.term ? `${l.term} — ` : ''}{l.phrase}</span>
            {l.side && <span className="text-slate-500"> {l.side}</span>}
            {lines.length > 1 && <span className="text-slate-400 text-sm"> (مسار: {l.path.join(' ← ')})</span>}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <PageHeader title={name} onBack={back} action={
        <Button size="sm" variant="ghost" onClick={() => go('personForm', { mode: 'edit', personId })} icon={<IconEdit className="w-5 h-5" />}>تعديل</Button>
      } />

      {/* الرأس */}
      <Card className="mb-4">
        <div className="flex items-start gap-3">
          <Avatar name={person.firstName} gender={person.gender} size="lg" deceased={person.lifeStatus === 'deceased'} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap mb-1">
              {person.isMe && <Chip tone="info">أنا</Chip>}
              {person.isWife && <Chip tone="info">زوجتي</Chip>}
              {person.lifeStatus === 'deceased' && <Chip>متوفى</Chip>}
              {person.confidentiality === 'sensitive' && <Chip tone="warn">سجل حساس</Chip>}
            </div>
            <div className="text-[17px]">{age.text}</div>
            {person.nickname && <div className="text-slate-500">شهرة: {person.nickname}</div>}
            {primaryPhone && (
              <div className="flex gap-2 mt-2">
                <Button size="sm" variant="secondary" icon={<IconPhone className="w-4 h-4" />} onClick={() => startContact('call')}>اتصال</Button>
                <Button size="sm" variant="secondary" icon={<IconWhatsApp className="w-4 h-4 text-green-600" />} onClick={() => startContact('wa')}>واتساب</Button>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* الصلة بيا وبزوجتي */}
      <Card className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="font-bold text-slate-500 text-[15px]">صلته بيا</span>
          <button type="button" className="text-brand-700 dark:text-brand-300 font-bold min-h-12 px-2" onClick={() => { setKinEdit('me'); setKinDraft(person.kinOverrideMe ?? ''); }}>تصحيح</button>
        </div>
        {kinMe && kinLineView(kinMe.lines, person.kinOverrideMe)}
        {wife && (
          <>
            <div className="flex items-center justify-between mt-3 mb-2 pt-3 border-t border-slate-100 dark:border-slate-700">
              <span className="font-bold text-slate-500 text-[15px]">صلته بزوجتك</span>
              <button type="button" className="text-brand-700 dark:text-brand-300 font-bold min-h-12 px-2" onClick={() => { setKinEdit('wife'); setKinDraft(person.kinOverrideWife ?? ''); }}>تصحيح</button>
            </div>
            {kinWife && kinLineView(kinWife.lines, person.kinOverrideWife)}
          </>
        )}
      </Card>

      {/* الأسرة */}
      <SectionTitle>أسرته</SectionTitle>
      <Card className="mb-4">
        <FamilyRow title="الوالدين" people={parents} go={go} onAdd={() => quickAdd(parents.length === 0 ? 'father' : 'mother')} addLabel="أضف والد" />
        <FamilyRow title="الأزواج" people={spouses.map((s) => s.spouse).filter(Boolean) as Person[]} go={go} onAdd={() => quickAdd('husband')} addLabel="أضف شريك" />
        <FamilyRow title="الأولاد" people={children} go={go} onAdd={() => quickAdd('son')} addLabel="أضف ابن" />
        <FamilyRow title="الإخوة" people={uniqueSibs} go={go} onAdd={() => quickAdd('brother')} addLabel="أضف أخ" />
        <div className="flex gap-2 flex-wrap pt-2 border-t border-slate-100 dark:border-slate-700 mt-2">
          {(['father', 'mother', 'son', 'daughter', 'husband', 'wife', 'brother', 'sister'] as const).map((r) => (
            <Button key={r} size="sm" variant="ghost" onClick={() => quickAdd(r)}>
              {r === 'father' ? 'أب' : r === 'mother' ? 'أم' : r === 'son' ? 'ابن' : r === 'daughter' ? 'بنت' : r === 'husband' ? 'زوج' : r === 'wife' ? 'زوجة' : r === 'brother' ? 'أخ' : 'أخت'}
            </Button>
          ))}
          <Button size="sm" variant="secondary" onClick={() => setBranchOpen(true)}>كمل فرعه</Button>
        </div>
      </Card>

      {/* البيانات الأساسية */}
      <SectionTitle>البيانات</SectionTitle>
      <Card className="mb-4">
        <DataRow label="النوع">{person.gender === 'male' ? 'ذكر' : person.gender === 'female' ? 'أنثى' : 'غير معروف'}</DataRow>
        <DataRow label="تاريخ الميلاد">{formatDate(person.birthDate)}</DataRow>
        {person.birthPlace && <DataRow label="مكان الميلاد">{person.birthPlace}</DataRow>}
        {person.lifeStatus === 'deceased' && (
          <>
            <DataRow label="تاريخ الوفاة">{formatDate(person.deathDate)}</DataRow>
            {person.deathPlace && <DataRow label="مكان الوفاة">{person.deathPlace}</DataRow>}
            {person.burialPlace && <DataRow label="مكان الدفن">{person.burialPlace}</DataRow>}
          </>
        )}
        <DataRow label="الحالة الاجتماعية">{marital?.label}{marital?.manual ? ' (تصحيح يدوي)' : ''}</DataRow>
        {marital && <div className="text-slate-400 text-sm -mt-1 mb-1">{marital.reason}</div>}
        {person.jobTitle && <DataRow label="الوظيفة">{person.jobTitle}</DataRow>}
        {person.education && <DataRow label="المؤهل">{person.education}</DataRow>}
        {person.religion && <DataRow label="الديانة">{person.religion}</DataRow>}
        {person.nationality && <DataRow label="الجنسية">{person.nationality}</DataRow>}
        {person.originTown && <DataRow label="البلد الأصلي">{person.originTown}</DataRow>}
      </Card>

      {/* التواصل */}
      <SectionTitle>التواصل</SectionTitle>
      <Card className="mb-4">
        {person.phones.length === 0 && <p className="text-slate-500">مفيش أرقام متسجلة ليه.</p>}
        {person.phones.map((ph, i) => (
          <div key={i} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-700/60 last:border-0">
            <span className="text-slate-500">
              {ph.label === 'mobile' ? 'موبايل' : ph.label === 'home' ? 'بيت' : ph.label === 'work' ? 'شغل' : ph.label === 'whatsapp' ? 'واتساب' : 'تاني'}
            </span>
            <span dir="ltr" className="font-bold">{ph.number}</span>
          </div>
        ))}
        {person.email && <DataRow label="البريد"><span dir="ltr">{person.email}</span></DataRow>}
        {/* الرقم القومي: مخفي افتراضيا وبيظهر بزر — لوحده لكل شخص */}
        <DataRow label="الرقم القومي">
          <RevealValue value={person.nationalId || 'غير معروف'} label="الرقم القومي" />
        </DataRow>
        {/* العنوان: مخفي وبيظهر بزر إظهار العنوان */}
        <div className="py-2 border-t border-slate-100 dark:border-slate-700/60">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">العنوان</span>
            <Button size="sm" variant="ghost" onClick={() => setShowAddress(!showAddress)}>
              {showAddress ? 'إخفاء العنوان' : 'إظهار العنوان'}
            </Button>
          </div>
          {showAddress && person.address && (
            <div className="text-end mt-2 space-y-0.5 text-[16px]">
              <div>{person.address.governorate === 'خارج مصر' ? `خارج مصر — ${person.address.abroadCountry ?? ''}` : person.address.governorate}</div>
              {person.address.city && <div>{person.address.city}</div>}
              {person.address.street && <div>{person.address.street}{person.address.building ? ` — عقار ${person.address.building}` : ''}</div>}
              {person.address.landmark && <div className="text-slate-500">قريب من {person.address.landmark}</div>}
            </div>
          )}
          {showAddress && !person.address && <p className="text-slate-400 mt-1 text-end">العنوان مش متسجل.</p>}
        </div>
      </Card>

      {/* السجل الطبي */}
      <SectionTitle>السجل الطبي</SectionTitle>
      <Card className="mb-4" onClick={() => go('health', { personId })}>
        <MedicalSummary personId={personId} />
      </Card>

      {/* ملاحظات وسيرة */}
      {(person.notes || person.bio) && (
        <>
          <SectionTitle>ملاحظات وسيرة</SectionTitle>
          <Card className="mb-4">
            {person.bio && <p className="mb-2"><b>سيرة:</b> {person.bio}</p>}
            {person.notes && <p><b>ملاحظات:</b> {person.notes}</p>}
          </Card>
        </>
      )}

      {/* حقول مخصصة */}
      {person.customFields.length > 0 && (
        <>
          <SectionTitle>حقول مخصصة</SectionTitle>
          <Card className="mb-4">
            {person.customFields.map((f, i) => (
              <DataRow key={i} label={f.name}>{f.value}</DataRow>
            ))}
          </Card>
        </>
      )}

      <div className="flex gap-2 mt-6">
        <Button variant="secondary" full onClick={() => go('print', { personId, mode: 'person' })}>طلع ملف الشخص</Button>
        <Button variant="danger" onClick={() => setConfirmDelete(true)} icon={<IconTrash className="w-5 h-5" />}>حذف</Button>
      </div>

      {/* حواريات */}
      <ConfirmDialog
        open={confirmDelete}
        title={`حذف ${person.firstName}`}
        message={`هيتحذف ${person.firstName} وكل روابطه الأسرية وسجله الطبي ومرفقاته (${data.links.filter((l) => l.parent === personId || l.child === personId).length} رابطة). ده مش بيرجع. متأكد؟`}
        confirmLabel="امسح نهائي"
        danger
        onConfirm={doDelete}
        onClose={() => setConfirmDelete(false)}
      />

      <Sheet open={branchOpen} title={`كمل فرع ${person.firstName}`} onClose={() => setBranchOpen(false)}>
        {branchSuggestions.length === 0 ? (
          <p className="text-slate-500">مفيش اقتراحات لفرعه دلوقتي — كل حاجة أساسية متسجلة أو متعلمة «مش عارف».</p>
        ) : (
          <div className="space-y-2">
            {branchSuggestions.map((s) => (
              <Card key={s.id} className="!p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold flex-1">{s.title}</span>
                  <Button size="sm" onClick={() => { setBranchOpen(false); quickAdd(s.kind === 'father' || s.kind === 'mother' || s.kind === 'spouse' || s.kind === 'child' || s.kind === 'sibling' ? s.kind : 'son'); }}>أضف</Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Sheet>

      <Sheet open={kinEdit !== null} title={kinEdit === 'me' ? 'تصحيح مصطلح الصلة بيا' : 'تصحيح مصطلح الصلة بزوجتك'} onClose={() => setKinEdit(null)}>
        <p className="text-slate-500 mb-3 text-[15px]">اكتب المصطلح زي ما إنت عايز يظهر (زي: خال الكبير). التصحيح بيغلب أي حساب، وتمسحه بتفضية الحقل.</p>
        <input
          className="w-full min-h-12 px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[17px] mb-4"
          value={kinDraft}
          onChange={(e) => setKinDraft(e.target.value)}
          placeholder="المصطلح الصح"
        />
        <Button full onClick={() => kinEdit && editKin(kinEdit)}>حفظ التصحيح</Button>
      </Sheet>

      <Sheet open={phoneSheet !== null} title={phoneSheet === 'call' ? 'اتصال بأنهي رقم؟' : 'واتساب بأنهي رقم؟'} onClose={() => setPhoneSheet(null)}>
        <div className="space-y-2">
          {person.phones.map((ph, i) => (
            <Button key={i} variant="secondary" full onClick={() => phoneSheet && callOrWa(phoneSheet, ph.number)}>
              <span dir="ltr">{ph.number}</span>
              <span className="text-slate-400 text-sm">
                ({ph.label === 'mobile' ? 'موبايل' : ph.label === 'home' ? 'بيت' : ph.label === 'work' ? 'شغل' : ph.label === 'whatsapp' ? 'واتساب' : 'تاني'})
              </span>
            </Button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

function FamilyRow({ title, people, go, onAdd, addLabel }: { title: string; people: Person[]; go: (n: 'person', p: Record<string, unknown>) => void; onAdd: () => void; addLabel: string }) {
  return (
    <div className="py-2 border-b border-slate-100 dark:border-slate-700/60 last:border-0">
      <div className="flex items-center justify-between mb-1">
        <span className="text-slate-500 text-[15px]">{title}</span>
        {people.length === 0 && (
          <button type="button" className="text-brand-700 dark:text-brand-300 font-bold min-h-12 px-2" onClick={onAdd}>{addLabel}</button>
        )}
      </div>
      {people.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {people.map((p) => (
            <Chip key={p.id} tone="neutral" onClick={() => go('person', { personId: p.id })}>
              {p.firstName}
              {p.lifeStatus === 'deceased' ? ' (رحمه الله)' : ''}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}

function MedicalSummary({ personId }: { personId: string }) {
  const { data } = useApp();
  if (!data) return null;
  const summary = data.medical.medSummary.find((s) => s.personId === personId);
  const allergies = data.medical.allergies.filter((a) => a.personId === personId);
  const meds = data.medical.medications.filter((m) => m.personId === personId && m.active !== false);
  const conditions = data.medical.conditions.filter((c) => c.personId === personId);
  if (!summary && allergies.length === 0 && meds.length === 0 && conditions.length === 0) {
    return <p className="text-slate-500">لسه مفيش سجل طبي — اضغط ليه تفتح صفحة الصحة.</p>;
  }
  return (
    <div className="space-y-1">
      {summary?.bloodType && <div><b>فصيلة الدم:</b> {summary.bloodType}</div>}
      {allergies.length > 0 && <div><b>حساسيات:</b> {allergies.map((a) => a.substance).join('، ')}</div>}
      {meds.length > 0 && <div><b>أدوية حالية:</b> {meds.map((m) => m.brandName).join('، ')}</div>}
      {conditions.length > 0 && <div><b>أمراض:</b> {conditions.map((c) => c.nameAr).join('، ')}</div>}
    </div>
  );
}
