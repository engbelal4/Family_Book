/* الحالة الاجتماعية — محسوبة من الزيجات، والتصحيح اليدوي للعرض بس */
import { AppData, MaritalLabel, MaritalResult, Person } from '../types';

function labelFor(status: MaritalLabel, gender: Person['gender']): string {
  if (status === 'married') return gender === 'female' ? 'متجوزة' : 'متجوز';
  if (status === 'divorced') return gender === 'female' ? 'مطلقة' : 'مطلق';
  if (status === 'widowed') return gender === 'female' ? 'أرملة' : 'أرمل';
  if (status === 'single') return gender === 'female' ? 'عزباء' : 'أعزب';
  return 'غير معروف';
}

export function maritalStatus(personId: string, data: AppData): MaritalResult {
  const person = data.persons.find((p) => p.id === personId);
  if (!person) return { status: 'unknown', label: 'غير معروف', reason: 'الشخص مش موجود', manual: false };

  /* التصحيح اليدوي: بيتعرض مع سببه، والحساب بيتكتب جنبه */
  const marriages = data.marriages.filter((m) => m.spouseA === personId || m.spouseB === personId);

  if (marriages.length === 0) {
    const result: MaritalResult = {
      status: 'single',
      label: labelFor('single', person.gender),
      reason: 'محسوبة من الزيجات: مفيش زواج مسجل',
      manual: false
    };
    return withOverride(person, result);
  }

  const active = marriages.filter((m) => m.status === 'active');
  if (active.length > 0) {
    const spouseNames = active
      .map((m) => {
        const other = m.spouseA === personId ? m.spouseB : m.spouseA;
        return displayNameById(other, data);
      })
      .join(' و');
    const result: MaritalResult = {
      status: 'married',
      label: labelFor('married', person.gender),
      reason: `محسوبة من الزيجات: زواج قائم مع ${spouseNames}`,
      manual: false
    };
    return withOverride(person, result);
  }

  const divorced = marriages.filter((m) => m.status === 'divorced');
  const widowed = marriages.filter((m) => m.status === 'ended_death');
  const unknown = marriages.filter((m) => m.status === 'unknown');

  let result: MaritalResult;
  if (divorced.length > 0 && widowed.length > 0) {
    /* تعدد زيجات بنهايات مختلفة: بنصرّح بالاثنين بدل ما نخترع */
    result = {
      status: 'unknown',
      label: 'مطلق وأرمل',
      reason: `محسوبة من الزيجات: ${divorced.length} زواج بالطلاق و${widowed.length} انتهى بالوفاة`,
      manual: false
    };
  } else if (divorced.length > 0) {
    result = {
      status: 'divorced',
      label: labelFor('divorced', person.gender),
      reason: `محسوبة من الزيجات: ${divorced.length} زواج منتهي بالطلاق`,
      manual: false
    };
  } else if (widowed.length > 0) {
    result = {
      status: 'widowed',
      label: labelFor('widowed', person.gender),
      reason: `محسوبة من الزيجات: ${widowed.length} زواج انتهى بالوفاة`,
      manual: false
    };
  } else {
    result = {
      status: 'unknown',
      label: 'غير معروف',
      reason: `محسوبة من الزيجات: ${unknown.length} زواج حالته غير معروفة`,
      manual: false
    };
  }
  return withOverride(person, result);
}

function withOverride(person: Person, computed: MaritalResult): MaritalResult {
  if (person.maritalOverride) {
    return {
      status: person.maritalOverride.status,
      label: labelFor(person.maritalOverride.status, person.gender),
      reason: person.maritalOverride.reason || 'مصحوبة يدويا',
      manual: true
    };
  }
  return computed;
}

function displayNameById(id: string, data: AppData): string {
  const p = data.persons.find((x) => x.id === id);
  return p ? [p.firstName].filter(Boolean).join(' ') : 'شخص محذوف';
}
