/* تعريفات الكيانات الطبية — شاشات كاملة مدفوعة بالوصف ده، والمعدلات الطبيعية نص كما كتبه المعمل.
   ممنوع أي تشخيص أو نصيحة طبية، وكل حقل اختياري ويقبل «غير معروف». */
import React, { useMemo, useRef, useState } from 'react';
import { Button, DateField, Field, Input, Select, Sheet, Textarea, Isolate } from '../ui/components';
import { makeId, nowISO, MedTime, AttachmentMeta } from '../types';
import { saveMedEntity, deleteMedEntity, putAttachment, getAttachmentBlob, deleteAttachment } from '../db/repo';
import { useApp } from '../state/AppContext';
import * as lock from '../state/lock';

export interface MedFieldDef {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'date' | 'select' | 'times' | 'medlist';
  options?: { id: string; label: string }[];
  ltr?: boolean; // للنص اللاتيني: أسماء أدوية وتحاليل
}

export interface MedEntityDef {
  key: string;
  label: string;
  owner: string; // نوع المرفق
  fields: MedFieldDef[];
  title: (rec: Record<string, unknown>) => string;
  subtitle?: (rec: Record<string, unknown>) => string;
  perPerson: boolean;
}

const SEV = [
  { id: 'unknown', label: 'غير محدد' }, { id: 'mild', label: 'خفيف' },
  { id: 'moderate', label: 'متوسط' }, { id: 'severe', label: 'شديد' }
];

export const MED_ENTITY_DEFS: MedEntityDef[] = [
  {
    key: 'conditions', label: 'الأمراض والحالات', owner: 'condition', perPerson: true,
    title: (r) => String(r.nameAr ?? ''),
    subtitle: (r) => [r.kind === 'chronic' ? 'مزمن' : r.kind === 'acute' ? 'حاد' : r.kind === 'historical' ? 'تاريخي' : '', r.state === 'active' ? 'نشط' : r.state === 'controlled' ? 'تحت السيطرة' : r.state === 'ended' ? 'انتهى' : ''].filter(Boolean).join(' — '),
    fields: [
      { key: 'nameAr', label: 'الاسم بالعربي', type: 'text' },
      { key: 'nameLatin', label: 'الاسم اللاتيني', type: 'text', ltr: true },
      { key: 'kind', label: 'النوع', type: 'select', options: [{ id: 'chronic', label: 'مزمن' }, { id: 'acute', label: 'حاد' }, { id: 'historical', label: 'تاريخي' }] },
      { key: 'state', label: 'الحالة', type: 'select', options: [{ id: 'active', label: 'نشط' }, { id: 'controlled', label: 'تحت السيطرة' }, { id: 'ended', label: 'انتهى' }] },
      { key: 'severity', label: 'الشدة', type: 'select', options: SEV },
      { key: 'startDate', label: 'تاريخ البداية', type: 'date' },
      { key: 'doctorId', label: 'الطبيب المسؤول', type: 'select' },
      { key: 'notes', label: 'ملاحظات', type: 'textarea' }
    ]
  },
  {
    key: 'medications', label: 'الأدوية', owner: 'condition', perPerson: true,
    title: (r) => String(r.brandName ?? ''),
    subtitle: (r) => String(r.dose ?? ''),
    fields: [
      { key: 'brandName', label: 'الاسم التجاري', type: 'text', ltr: true },
      { key: 'scientificName', label: 'الاسم العلمي', type: 'text', ltr: true },
      { key: 'dose', label: 'الجرعة', type: 'text', ltr: true },
      { key: 'form', label: 'الشكل (أقراص، شراب…)', type: 'text' },
      { key: 'times', label: 'المواعيد', type: 'times' },
      { key: 'customTime', label: 'وقت محدد (لو اخترت «وقت محدد»)', type: 'text', ltr: true },
      { key: 'startDate', label: 'تاريخ البداية', type: 'date' },
      { key: 'endDate', label: 'تاريخ النهاية', type: 'date' },
      { key: 'reasonText', label: 'سبب الاستخدام', type: 'text' },
      { key: 'refillAlert', label: 'تنبيه إعادة الصرف', type: 'select', options: [{ id: 'no', label: 'لا' }, { id: 'yes', label: 'أيوة' }] },
      { key: 'active', label: 'لسه بياخده؟', type: 'select', options: [{ id: 'yes', label: 'أيوه — دواء حالي' }, { id: 'no', label: 'بطّله' }] }
    ]
  },
  {
    key: 'allergies', label: 'الحساسيات', owner: 'condition', perPerson: true,
    title: (r) => String(r.substance ?? ''),
    subtitle: (r) => String(r.reaction ?? ''),
    fields: [
      { key: 'substance', label: 'المادة', type: 'text' },
      { key: 'kind', label: 'النوع', type: 'select', options: [{ id: 'drug', label: 'دواء' }, { id: 'food', label: 'طعام' }, { id: 'other', label: 'غير ذلك' }] },
      { key: 'reaction', label: 'نوع التفاعل', type: 'text' },
      { key: 'severity', label: 'الشدة', type: 'select', options: SEV },
      { key: 'discoveredAt', label: 'تاريخ الاكتشاف', type: 'date' },
      { key: 'notes', label: 'ملاحظات', type: 'textarea' }
    ]
  },
  {
    key: 'surgeries', label: 'العمليات', owner: 'surgery', perPerson: true,
    title: (r) => String(r.name ?? ''),
    subtitle: (r) => String(r.hospital ?? ''),
    fields: [
      { key: 'name', label: 'اسم العملية', type: 'text' },
      { key: 'date', label: 'التاريخ', type: 'date' },
      { key: 'hospital', label: 'المستشفى', type: 'text' },
      { key: 'doctor', label: 'الطبيب', type: 'text' },
      { key: 'cause', label: 'السبب', type: 'text' },
      { key: 'complications', label: 'المضاعفات', type: 'textarea' }
    ]
  },
  {
    key: 'visits', label: 'الزيارات', owner: 'visit', perPerson: true,
    title: (r) => String(r.reason ?? 'زيارة'),
    subtitle: (r) => String(r.diagnosis ?? ''),
    fields: [
      { key: 'date', label: 'التاريخ', type: 'date' },
      { key: 'doctorId', label: 'الطبيب', type: 'select' },
      { key: 'doctorName', label: 'اسم الطبيب (لو مش في القايمة)', type: 'text' },
      { key: 'reason', label: 'السبب', type: 'text' },
      { key: 'complaint', label: 'الشكوى', type: 'text' },
      { key: 'diagnosis', label: 'التشخيص', type: 'text' },
      { key: 'procedure', label: 'الإجراء', type: 'text' },
      { key: 'cost', label: 'التكلفة (اختياري)', type: 'text', ltr: true },
      { key: 'nextVisitDate', label: 'موعد قادم؟', type: 'date' }
    ]
  },
  {
    key: 'tests', label: 'التحاليل والأشعة', owner: 'test', perPerson: true,
    title: (r) => String(r.name ?? 'تحليل'),
    subtitle: (r) => String(r.value ?? ''),
    fields: [
      { key: 'kind', label: 'النوع', type: 'select', options: [{ id: 'lab', label: 'تحليل' }, { id: 'imaging', label: 'أشعة' }, { id: 'other', label: 'غير ذلك' }] },
      { key: 'name', label: 'الاسم', type: 'text', ltr: true },
      { key: 'date', label: 'التاريخ', type: 'date' },
      { key: 'lab', label: 'المعمل أو المركز', type: 'text' },
      { key: 'value', label: 'القيمة', type: 'text', ltr: true },
      { key: 'unit', label: 'الوحدة', type: 'text', ltr: true },
      { key: 'normalRange', label: 'المعدل الطبيعي — كما كتبه المعمل بالظبط', type: 'text', ltr: true },
      { key: 'status', label: 'الحالة', type: 'select', options: [{ id: 'normal', label: 'طبيعي' }, { id: 'high', label: 'مرتفع' }, { id: 'low', label: 'منخفض' }, { id: 'unspecified', label: 'غير محدد' }] }
    ]
  },
  {
    key: 'vaccinations', label: 'التطعيمات', owner: 'vaccination', perPerson: true,
    title: (r) => String(r.name ?? 'تطعيم'),
    subtitle: (r) => String(r.doseNo ?? ''),
    fields: [
      { key: 'name', label: 'اسم التطعيم', type: 'text' },
      { key: 'date', label: 'التاريخ', type: 'date' },
      { key: 'doseNo', label: 'رقم الجرعة', type: 'text' },
      { key: 'nextDue', label: 'الجرعة التالية المستحقة', type: 'date' },
      { key: 'center', label: 'المركز', type: 'text' }
    ]
  },
  {
    key: 'medNotes', label: 'ملاحظات طبية', owner: 'condition', perPerson: true,
    title: (r) => String(r.text ?? '').slice(0, 40),
    subtitle: (r) => (r.kind === 'doctor' ? 'ملاحظة طبيب' : r.kind === 'family' ? 'تاريخ عائلي' : 'ملاحظة شخصية'),
    fields: [
      { key: 'text', label: 'النص', type: 'textarea' },
      { key: 'kind', label: 'النوع', type: 'select', options: [{ id: 'doctor', label: 'ملاحظة طبيب' }, { id: 'personal', label: 'ملاحظة شخصية' }] },
      { key: 'date', label: 'التاريخ', type: 'date' }
    ]
  },
  {
    key: 'familyHistory', label: 'التاريخ العائلي', owner: 'condition', perPerson: true,
    title: (r) => String(r.conditionText ?? ''),
    subtitle: (r) => String(r.relatedPersonId ?? ''),
    fields: [
      { key: 'relatedPersonId', label: 'شخص من الشجرة', type: 'select' },
      { key: 'conditionText', label: 'الحالة', type: 'text' },
      { key: 'date', label: 'التاريخ', type: 'date' }
    ]
  },
  {
    key: 'doctors', label: 'الأطباء', owner: 'condition', perPerson: false,
    title: (r) => String(r.name ?? ''),
    subtitle: (r) => String(r.specialty ?? ''),
    fields: [
      { key: 'name', label: 'الاسم', type: 'text' },
      { key: 'specialty', label: 'التخصص', type: 'text' },
      { key: 'clinic', label: 'المستشفى أو العيادة', type: 'text' },
      { key: 'phone', label: 'التليفون', type: 'text', ltr: true },
      { key: 'address', label: 'العنوان', type: 'text' },
      { key: 'notes', label: 'ملاحظات', type: 'textarea' }
    ]
  }
];

export function findEntityDef(key: string): MedEntityDef | undefined {
  return MED_ENTITY_DEFS.find((d) => d.key === key);
}

/* ===== محرر كيان طبي ===== */
export function MedEntitySheet({
  open, defKey, personId, record, onClose, onSaved, doctors, persons
}: {
  open: boolean;
  defKey: string;
  personId?: string;
  record?: Record<string, unknown> | null; // null = جديد
  onClose: () => void;
  onSaved: () => void;
  doctors: { id: string; name: string }[];
  persons: { id: string; firstName: string }[];
}) {
  const def = findEntityDef(defKey);
  const [values, setValues] = useState<Record<string, unknown>>(record ?? {});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useAppToast();

  const existingId = record?.id as string | undefined;

  const save = async () => {
    const dek = lock.getDek();
    if (!dek || !def) return;
    setBusy(true);
    try {
      const id = existingId ?? makeId();
      const clean = { ...values } as Record<string, unknown>;
      delete clean.id;
      delete clean.personId;
      delete clean.createdAt;
      delete clean.updatedAt;
      await saveMedEntity(dek, def.key, {
        id,
        personId: def.perPerson ? personId : undefined,
        createdAt: (record?.createdAt as string) ?? nowISO(),
        ...clean
      } as never);
      /* مرفقات جديدة */
      const files = fileRef.current?.files;
      if (files?.length) {
        for (const f of Array.from(files)) {
          await putAttachment(dek, f, def.owner as AttachmentMeta['ownerType'], id);
        }
      }
      toast('تم الحفظ');
      onSaved();
      onClose();
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existingId) return;
    const dek = lock.getDek();
    if (!dek || !def) return;
    await deleteMedEntity(def.key, existingId);
    toast('اتحذف');
    onSaved();
    onClose();
  };

  if (!def) return null;

  const renderField = (f: MedFieldDef) => {
    const v = values[f.key];
    if (f.type === 'date') {
      return (
        <DateField
          key={f.key}
          label={f.label}
          value={v as never}
          onChange={(nv) => setValues((s) => ({ ...s, [f.key]: nv }))}
        />
      );
    }
    if (f.type === 'select') {
      const options =
        f.key === 'doctorId' ? doctors.map((d) => ({ id: d.id, label: d.name })) :
        f.key === 'relatedPersonId' ? persons.map((p) => ({ id: p.id, label: p.firstName })) :
        f.options ?? [];
      return (
        <Field key={f.key} label={f.label}>
          <Select value={String(v ?? '')} onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))}>
            <option value="">غير معروف</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </Select>
        </Field>
      );
    }
    if (f.type === 'times') {
      const slots: { id: MedTime; label: string }[] = [
        { id: 'morning', label: 'الصبح' }, { id: 'noon', label: 'الظهر' },
        { id: 'evening', label: 'المغرب' }, { id: 'bedtime', label: 'قبل النوم' },
        { id: 'custom', label: 'وقت محدد' }
      ];
      const sel = (v as string[]) ?? [];
      return (
        <div key={f.key} className="mb-4">
          <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">{f.label}</span>
          <div className="flex flex-wrap gap-1.5">
            {slots.map((s) => {
              const on = sel.includes(s.id);
              return (
                <button
                  key={s.id} type="button"
                  onClick={() => setValues((st) => ({ ...st, [f.key]: on ? sel.filter((x) => x !== s.id) : [...sel, s.id] }))}
                  className={`min-h-12 px-3 rounded-xl text-[15px] font-bold border ${on ? 'bg-brand-700 text-white border-brand-700' : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'}`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
          {sel.includes('custom') && (
            <div className="mt-2">
              <Input dir="ltr" placeholder="HH:MM" value={String(values.customTime ?? '')} onChange={(e) => setValues((s) => ({ ...s, customTime: e.target.value }))} />
            </div>
          )}
        </div>
      );
    }
    if (f.type === 'textarea') {
      return (
        <Field key={f.key} label={f.label}>
          <Textarea value={String(v ?? '')} onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))} />
        </Field>
      );
    }
    return (
      <Field key={f.key} label={f.label}>
        <Input
          dir={f.ltr ? 'ltr' : undefined}
          value={String(v ?? '')}
          onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))}
          placeholder={f.ltr ? 'Paracetamol' : undefined}
        />
      </Field>
    );
  };

  return (
    <Sheet open={open} title={def.label} onClose={onClose}>
      {def.fields.map(renderField)}
      {/* مرفقات */}
      <div className="mb-4">
        <span className="block mb-1.5 text-[15px] font-bold text-slate-700 dark:text-slate-300">مرفقات (صور أو PDF — بتتشفر على جهازك)</span>
        <input ref={fileRef} type="file" multiple accept="image/*,application/pdf" className="w-full text-[15px]" />
      </div>
      <div className="flex gap-2">
        <Button full onClick={save} disabled={busy}>حفظ</Button>
        {existingId && <Button variant="danger" onClick={remove}>حذف</Button>}
      </div>
    </Sheet>
  );
}

/* توست صغير للمحرر */
function useAppToast() {
  const { toast } = useApp();
  return useMemo(() => ({ toast }), [toast]);
}

/* عارض مرفقات مشفر */
export function AttachmentList({ ownerId, attachments }: { ownerId: string; attachments: AttachmentMeta[] }) {
  const { toast } = useApp();
  const mine = attachments.filter((a) => a.ownerId === ownerId);
  const open = async (id: string) => {
    const dek = lock.getDek();
    if (!dek) return;
    const res = await getAttachmentBlob(dek, id);
    if (!res) { toast('الملف مش موجود', 'err'); return; }
    const url = URL.createObjectURL(res.blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const del = async (id: string) => {
    await deleteAttachment(id);
    toast('اتحذف المرفق');
  };
  if (mine.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {mine.map((a) => (
        <span key={a.id} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-700 px-2 py-1 text-[14px]">
          <button type="button" onClick={() => open(a.id)} className="font-bold text-brand-700 dark:text-brand-300">
            <Isolate>{a.name}</Isolate>
          </button>
          <button type="button" onClick={() => del(a.id)} className="text-red-600" aria-label="حذف المرفق">✕</button>
        </span>
      ))}
    </div>
  );
}
