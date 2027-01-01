/* نموذج الشخص: الأساسي بس في الأول (الاسم والنوع والصلة)، والباقي تحت «تفاصيل إضافية».
   مسودة بتتحفظ تلقائي — مفيش فقدان بيانات لو خرجت من الشاشة بالغلط. */
import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import {
  Button, Card, DateField, Field, Input, PageHeader, Segmented, Select, Textarea
} from '../ui/components';
import { CustomField, Gender, LifeStatus, PartialDate, Person, Phone, PhoneLabel, makeId, nowISO, EGYPT_GOVERNORATES, ABROAD, ConsentMedical, Confidentiality } from '../types';
import * as lock from '../state/lock';
import { savePerson, saveLink, saveMarriage } from '../db/repo';

const DRAFT_KEY = 'familyBook:draft:person';

interface FormState {
  firstName: string;
  fatherName: string;
  grandfatherName: string;
  familyName: string;
  nickname: string;
  gender: Gender;
  birthDate?: PartialDate;
  birthPlace: string;
  lifeStatus: LifeStatus;
  deathDate?: PartialDate;
  deathPlace: string;
  burialPlace: string;
  nationalId: string;
  phones: Phone[];
  email: string;
  address: { governorate: string; abroadCountry: string; city: string; street: string; building: string; landmark: string; postal: string };
  secondAddress: { country: string; city: string; free: string };
  originTown: string;
  religion: string;
  nationality: string;
  jobTitle: string;
  education: string;
  notes: string;
  bio: string;
  customFields: CustomField[];
  consentMedical: ConsentMedical;
  confidentiality: Confidentiality;
}

const emptyForm: FormState = {
  firstName: '', fatherName: '', grandfatherName: '', familyName: '', nickname: '',
  gender: 'male', birthDate: undefined, birthPlace: '',
  lifeStatus: 'alive', deathDate: undefined, deathPlace: '', burialPlace: '',
  nationalId: '', phones: [], email: '',
  address: { governorate: '', abroadCountry: '', city: '', street: '', building: '', landmark: '', postal: '' },
  secondAddress: { country: '', city: '', free: '' },
  originTown: '', religion: '', nationality: '', jobTitle: '', education: '',
  notes: '', bio: '', customFields: [],
  consentMedical: 'unknown', confidentiality: 'normal'
};

const RELATION_LABELS: Record<string, string> = {
  father: 'والد', mother: 'والدة', son: 'ابن', daughter: 'بنت',
  husband: 'زوج', wife: 'زوجة', brother: 'أخ', sister: 'أخت'
};

export function PersonFormScreen({
  mode, personId, relateTo, relation
}: {
  mode: 'add' | 'edit' | 'quick';
  personId?: string;
  relateTo?: string;
  relation?: string;
}) {
  const { data, go, back, toast } = useApp();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [showDetails, setShowDetails] = useState(false);
  const [linkPerson, setLinkPerson] = useState('');
  const [linkRelation, setLinkRelation] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [saving, setSaving] = useState(false);

  const editing = mode === 'edit' ? data?.persons.find((p) => p.id === personId) : undefined;
  const anchor = relateTo ? data?.persons.find((p) => p.id === relateTo) : undefined;

  useEffect(() => {
    if (editing) {
      setForm({
        ...emptyForm,
        firstName: editing.firstName,
        fatherName: editing.fatherName ?? '',
        grandfatherName: editing.grandfatherName ?? '',
        familyName: editing.familyName ?? '',
        nickname: editing.nickname ?? '',
        gender: editing.gender,
        birthDate: editing.birthDate,
        birthPlace: editing.birthPlace ?? '',
        lifeStatus: editing.lifeStatus,
        deathDate: editing.deathDate,
        deathPlace: editing.deathPlace ?? '',
        burialPlace: editing.burialPlace ?? '',
        nationalId: editing.nationalId ?? '',
        phones: editing.phones ?? [],
        email: editing.email ?? '',
        address: editing.address
          ? { governorate: editing.address.governorate ?? '', abroadCountry: editing.address.abroadCountry ?? '', city: editing.address.city ?? '', street: editing.address.street ?? '', building: editing.address.building ?? '', landmark: editing.address.landmark ?? '', postal: editing.address.postal ?? '' }
          : { ...emptyForm.address },
        secondAddress: editing.secondAddress
          ? { country: editing.secondAddress.country ?? '', city: editing.secondAddress.city ?? '', free: editing.secondAddress.free ?? '' }
          : { ...emptyForm.secondAddress },
        originTown: editing.originTown ?? '',
        religion: editing.religion ?? '',
        nationality: editing.nationality ?? '',
        jobTitle: editing.jobTitle ?? '',
        education: editing.education ?? '',
        notes: editing.notes ?? '',
        bio: editing.bio ?? '',
        customFields: editing.customFields ?? [],
        consentMedical: editing.consentMedical ?? 'unknown',
        confidentiality: editing.confidentiality ?? 'normal'
      });
      return;
    }
    /* استرجاع المسودة */
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as { form: FormState };
        if (d.form.firstName) {
          setForm({ ...emptyForm, ...d.form });
          setDraftRestored(true);
        }
      }
    } catch { /* تجاهل */ }
  }, [editing, mode]);

  /* حفظ تلقائي للمسودة */
  useEffect(() => {
    if (mode === 'edit') return;
    if (form.firstName || form.notes || form.phones.length) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ form, savedAt: Date.now() }));
    }
  }, [form, mode]);

  const clearDraft = () => {
    localStorage.removeItem(DRAFT_KEY);
    setDraftRestored(false);
  };

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  /* تحويل الأرقام العربية لإنجليزية في الرقم القومي والتليفون — بدون أي تنسيق مخترع */
  const toEnDigits = (s: string) => s.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 0xf));

  const save = async () => {
    if (!form.firstName.trim()) { toast('الاسم الأول إجباري — اكتبه وكمّل', 'err'); return; }
    const dek = lock.getDek();
    if (!dek || !data) return;
    setSaving(true);
    try {
      const now = nowISO();
      const id = editing?.id ?? makeId();
      const person: Person = {
        id,
        createdAt: editing?.createdAt ?? now,
        updatedAt: now,
        firstName: form.firstName.trim(),
        fatherName: form.fatherName.trim() || undefined,
        grandfatherName: form.grandfatherName.trim() || undefined,
        familyName: form.familyName.trim() || undefined,
        nickname: form.nickname.trim() || undefined,
        gender: form.gender,
        birthDate: form.birthDate,
        birthPlace: form.birthPlace.trim() || undefined,
        lifeStatus: form.lifeStatus,
        deathDate: form.deathDate,
        deathPlace: form.deathPlace.trim() || undefined,
        burialPlace: form.burialPlace.trim() || undefined,
        nationalId: toEnDigits(form.nationalId.trim()) || undefined,
        phones: form.phones
          .filter((p) => p.number.trim())
          .map((p) => ({ ...p, number: toEnDigits(p.number.trim()) })),
        email: form.email.trim() || undefined,
        address: form.address.governorate
          ? {
              governorate: form.address.governorate,
              abroadCountry: form.address.governorate === ABROAD ? form.address.abroadCountry.trim() || undefined : undefined,
              city: form.address.city.trim() || undefined,
              street: form.address.street.trim() || undefined,
              building: form.address.building.trim() || undefined,
              landmark: form.address.landmark.trim() || undefined,
              postal: form.address.postal.trim() || undefined
            }
          : undefined,
        secondAddress: form.secondAddress.country.trim()
          ? { country: form.secondAddress.country.trim(), city: form.secondAddress.city.trim() || undefined, free: form.secondAddress.free.trim() || undefined }
          : undefined,
        originTown: form.originTown.trim() || undefined,
        religion: form.religion.trim() || undefined,
        nationality: form.nationality.trim() || undefined,
        jobTitle: form.jobTitle.trim() || undefined,
        education: form.education.trim() || undefined,
        notes: form.notes.trim() || undefined,
        bio: form.bio.trim() || undefined,
        customFields: form.customFields.filter((c) => c.name.trim()),
        consentMedical: form.consentMedical,
        confidentiality: form.confidentiality,
        maritalOverride: editing?.maritalOverride,
        kinOverrideMe: editing?.kinOverrideMe,
        kinOverrideWife: editing?.kinOverrideWife,
        flags: editing?.flags,
        isMe: editing?.isMe,
        isWife: editing?.isWife
      };
      await savePerson(dek, person);

      /* الروابط */
      const applyRelation = async (rel: string, anchorId: string) => {
        if (rel === 'father' || rel === 'mother') {
          await saveLink({ id: makeId(), createdAt: now, updatedAt: now, parent: id, child: anchorId, kind: 'biological' });
        } else if (rel === 'son' || rel === 'daughter') {
          await saveLink({ id: makeId(), createdAt: now, updatedAt: now, parent: anchorId, child: id, kind: 'biological' });
        } else if (rel === 'husband' || rel === 'wife') {
          await saveMarriage(dek, {
            id: makeId(), createdAt: now, updatedAt: now,
            spouseA: anchorId, spouseB: id, status: 'active'
          });
        } else if (rel === 'brother' || rel === 'sister') {
          /* الأخوة عبر والدين مشتركين */
          const parentIds = data.links.filter((l) => l.child === anchorId).map((l) => l.parent);
          for (const pid of parentIds) {
            await saveLink({ id: makeId(), createdAt: now, updatedAt: now, parent: pid, child: id, kind: 'biological' });
          }
        }
      };
      if (mode === 'quick' && anchor && relation) {
        await applyRelation(relation, anchor.id);
      } else if (mode === 'add' && linkPerson && linkRelation) {
        await applyRelation(linkRelation, linkPerson);
      }

      clearDraft();
      toast('تم الحفظ');
      if (mode === 'edit') back();
      else go('person', { personId: id });
    } catch (e) {
      toast((e as Error).message || 'حصلت مشكلة في الحفظ — جرب تاني', 'err');
    } finally {
      setSaving(false);
    }
  };

  const anchorName = anchor?.firstName ?? '';
  const title = mode === 'edit' ? `تعديل ${form.firstName || 'شخص'}` : relation ? `إضافة ${RELATION_LABELS[relation] ?? 'شخص'} ${anchorName}` : 'إضافة شخص';

  const personPickerList = useMemo(() => (data?.persons ?? []).filter((p) => !p.isMe), [data]);

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <PageHeader title={title} onBack={back} />

      {draftRestored && (
        <div className="bg-amber-50 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-700 rounded-xl p-3 mb-4 flex items-center justify-between gap-2">
          <span className="text-[15px]">رجعنا المسودة اللي كنت بتكتبها.</span>
          <Button size="sm" variant="ghost" onClick={() => { clearDraft(); setForm(emptyForm); }}>امسحها</Button>
        </div>
      )}

      {/* الأساسي */}
      <Card className="mb-4">
        <Field label="الاسم الأول *">
          <Input value={form.firstName} onChange={(e) => set('firstName', e.target.value)} placeholder="زي: محمود" autoFocus={mode !== 'edit'} />
        </Field>
        <Field label="النوع">
          <Segmented value={form.gender} onChange={(g) => set('gender', g)} options={[{ id: 'male', label: 'ذكر' }, { id: 'female', label: 'أنثى' }, { id: 'unknown', label: 'غير معروف' }]} />
        </Field>

        {mode === 'add' && (
          <div className="mb-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40">
            <p className="text-[15px] font-bold text-slate-600 dark:text-slate-300 mb-2">اربطه بحد في العيلة؟ (اختياري)</p>
            <Field label="الشخص">
              <Select value={linkPerson} onChange={(e) => setLinkPerson(e.target.value)}>
                <option value="">من غير ربط دلوقتي</option>
                {personPickerList.map((p) => (
                  <option key={p.id} value={p.id}>{p.firstName}{p.familyName ? ' ' + p.familyName : ''}</option>
                ))}
              </Select>
            </Field>
            {linkPerson && (
              <Field label="هو إيه بالنسبة ليه؟">
                <Select value={linkRelation} onChange={(e) => setLinkRelation(e.target.value)}>
                  <option value="">اختار الصلة</option>
                  {Object.entries(RELATION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
            )}
          </div>
        )}

        <button type="button" onClick={() => setShowDetails(!showDetails)} className="w-full text-start min-h-12 font-bold text-brand-700 dark:text-brand-300">
          {showDetails ? '▲ إخفاء التفاصيل الإضافية' : '▼ تفاصيل إضافية (اختياري)'}
        </button>

        {showDetails && (
          <div className="mt-2 border-t border-slate-100 dark:border-slate-700 pt-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="اسم الأب"><Input value={form.fatherName} onChange={(e) => set('fatherName', e.target.value)} /></Field>
              <Field label="اسم الجد"><Input value={form.grandfatherName} onChange={(e) => set('grandfatherName', e.target.value)} /></Field>
              <Field label="اسم العائلة"><Input value={form.familyName} onChange={(e) => set('familyName', e.target.value)} /></Field>
              <Field label="اللقب / اسم الشهرة"><Input value={form.nickname} onChange={(e) => set('nickname', e.target.value)} /></Field>
            </div>

            <DateField label="تاريخ الميلاد" value={form.birthDate} onChange={(v) => set('birthDate', v)} />
            <Field label="مكان الميلاد"><Input value={form.birthPlace} onChange={(e) => set('birthPlace', e.target.value)} /></Field>

            <Field label="حالة الحياة">
              <Segmented value={form.lifeStatus} onChange={(v) => set('lifeStatus', v)} options={[{ id: 'alive', label: 'عايش' }, { id: 'deceased', label: 'متوفي' }, { id: 'unknown', label: 'غير معروف' }]} />
            </Field>
            {form.lifeStatus === 'deceased' && (
              <>
                <DateField label="تاريخ الوفاة" value={form.deathDate} onChange={(v) => set('deathDate', v)} />
                <Field label="مكان الوفاة"><Input value={form.deathPlace} onChange={(e) => set('deathPlace', e.target.value)} /></Field>
                <Field label="مكان الدفن"><Input value={form.burialPlace} onChange={(e) => set('burialPlace', e.target.value)} /></Field>
              </>
            )}

            <Field label="الرقم القومي (حقل حساس — مشفر على جهازك)">
              <Input value={form.nationalId} onChange={(e) => set('nationalId', e.target.value)} placeholder="الرقم أو «غير معروف»" />
            </Field>

            {/* التليفونات: أكتر من رقم لكل شخص */}
            <div className="mb-2">
              <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">التليفونات</span>
              {form.phones.map((ph, i) => (
                <div key={i} className="flex gap-1.5 mb-2">
                  <Select
                    value={ph.label}
                    onChange={(e) => {
                      const phones = [...form.phones];
                      phones[i] = { ...ph, label: e.target.value as PhoneLabel };
                      set('phones', phones);
                    }}
                    className="w-28"
                  >
                    <option value="mobile">موبايل</option>
                    <option value="home">بيت</option>
                    <option value="work">شغل</option>
                    <option value="whatsapp">واتساب</option>
                    <option value="other">تاني</option>
                  </Select>
                  <Input
                    dir="ltr" className="flex-1" placeholder="01xxxxxxxxx" value={ph.number}
                    onChange={(e) => {
                      const phones = [...form.phones];
                      phones[i] = { ...ph, number: e.target.value };
                      set('phones', phones);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => set('phones', form.phones.map((p, j) => ({ ...p, primary: i === j ? true : p.primary && i !== j ? false : p.primary })))}
                    className={`min-h-12 px-2 rounded-xl border text-[13px] font-bold ${ph.primary ? 'border-brand-600 bg-brand-50 dark:bg-slate-700 text-brand-700 dark:text-brand-200' : 'border-slate-300 dark:border-slate-600'}`}
                  >
                    أساسي
                  </button>
                  <button type="button" onClick={() => set('phones', form.phones.filter((_, j) => j !== i))} className="min-h-12 px-2 text-red-600 font-bold" aria-label="حذف الرقم">✕</button>
                </div>
              ))}
              <Button size="sm" variant="secondary" onClick={() => set('phones', [...form.phones, { label: 'mobile', number: '' }])}>+ رقم</Button>
            </div>

            <Field label="البريد الإلكتروني"><Input dir="ltr" value={form.email} onChange={(e) => set('email', e.target.value)} /></Field>

            {/* العنوان بأجزاء منفصلة */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 mb-4">
              <p className="text-[15px] font-bold text-slate-600 dark:text-slate-300 mb-2">العنوان الحالي (مشفر)</p>
              <Field label="المحافظة">
                <Select value={form.address.governorate} onChange={(e) => set('address', { ...form.address, governorate: e.target.value })}>
                  <option value="">مش متحدد</option>
                  {EGYPT_GOVERNORATES.map((g) => <option key={g} value={g}>{g}</option>)}
                  <option value={ABROAD}>{ABROAD}</option>
                </Select>
              </Field>
              {form.address.governorate === ABROAD && (
                <Field label="الدولة"><Input value={form.address.abroadCountry} onChange={(e) => set('address', { ...form.address, abroadCountry: e.target.value })} /></Field>
              )}
              <Field label="المدينة أو القرية"><Input value={form.address.city} onChange={(e) => set('address', { ...form.address, city: e.target.value })} /></Field>
              <Field label="الشارع"><Input value={form.address.street} onChange={(e) => set('address', { ...form.address, street: e.target.value })} /></Field>
              <Field label="رقم العقار"><Input value={form.address.building} onChange={(e) => set('address', { ...form.address, building: e.target.value })} /></Field>
              <Field label="علامة مميزة قريبة (جامع، مدرسة، محل)"><Input value={form.address.landmark} onChange={(e) => set('address', { ...form.address, landmark: e.target.value })} /></Field>
              <Field label="الرمز البريدي (اختياري)"><Input value={form.address.postal} onChange={(e) => set('address', { ...form.address, postal: e.target.value })} /></Field>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 mb-4">
              <p className="text-[15px] font-bold text-slate-600 dark:text-slate-300 mb-2">عنوان تاني (لو عايش بره)</p>
              <Field label="الدولة"><Input value={form.secondAddress.country} onChange={(e) => set('secondAddress', { ...form.secondAddress, country: e.target.value })} /></Field>
              <Field label="المدينة"><Input value={form.secondAddress.city} onChange={(e) => set('secondAddress', { ...form.secondAddress, city: e.target.value })} /></Field>
              <Field label="العنوان كما هو مكتوب هناك"><Textarea value={form.secondAddress.free} onChange={(e) => set('secondAddress', { ...form.secondAddress, free: e.target.value })} /></Field>
            </div>

            <Field label="البلد الأصلي"><Input value={form.originTown} onChange={(e) => set('originTown', e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="الديانة"><Input value={form.religion} onChange={(e) => set('religion', e.target.value)} /></Field>
              <Field label="الجنسية"><Input value={form.nationality} onChange={(e) => set('nationality', e.target.value)} /></Field>
              <Field label="الوظيفة"><Input value={form.jobTitle} onChange={(e) => set('jobTitle', e.target.value)} /></Field>
              <Field label="المؤهل"><Input value={form.education} onChange={(e) => set('education', e.target.value)} /></Field>
            </div>
            <Field label="سيرة مختصرة"><Textarea value={form.bio} onChange={(e) => set('bio', e.target.value)} /></Field>
            <Field label="ملاحظات"><Textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>

            {/* حقول مخصصة */}
            <div className="mb-2">
              <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">حقول مخصصة</span>
              {form.customFields.map((f, i) => (
                <div key={i} className="flex gap-1.5 mb-2">
                  <Input placeholder="اسم الحقل" value={f.name} onChange={(e) => { const c = [...form.customFields]; c[i] = { ...c[i], name: e.target.value }; set('customFields', c); }} />
                  <Input placeholder="القيمة" value={f.value} onChange={(e) => { const c = [...form.customFields]; c[i] = { ...c[i], value: e.target.value }; set('customFields', c); }} />
                  <button type="button" onClick={() => set('customFields', form.customFields.filter((_, j) => j !== i))} className="min-h-12 px-2 text-red-600 font-bold" aria-label="حذف الحقل">✕</button>
                </div>
              ))}
              <Button size="sm" variant="secondary" onClick={() => set('customFields', [...form.customFields, { name: '', type: 'text', value: '' }])}>+ حقل</Button>
            </div>

            <Field label="موافق على تسجيل بياناته الطبية؟">
              <Segmented
                value={form.consentMedical}
                onChange={(v) => set('consentMedical', v)}
                options={[{ id: 'yes', label: 'موافق' }, { id: 'no', label: 'غير موافق' }, { id: 'unknown', label: 'غير معروف' }]}
              />
            </Field>
            <Field label="خصوصية السجل الطبي" hint="«حساس» بيخفي السجل الطبي من العروض السريعة والطباعة">
              <Segmented
                value={form.confidentiality}
                onChange={(v) => set('confidentiality', v)}
                options={[{ id: 'normal', label: 'عادي' }, { id: 'sensitive', label: 'حساس' }]}
              />
            </Field>
          </div>
        )}
      </Card>

      <Button full size="lg" onClick={save} disabled={saving}>حفظ</Button>
      <p className="text-center text-slate-400 text-sm mt-2">الاسم بس إجباري — كل الباقي تكمّله في أي وقت.</p>
      {mode === 'quick' && relation && anchor && (
        <p className="text-center text-slate-500 text-[15px] mt-1">هيتسجل تلقائي كـ{RELATION_LABELS[relation]} لـ{anchor.firstName}.</p>
      )}
    </div>
  );
}
