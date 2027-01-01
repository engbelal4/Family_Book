import { describe, expect, it } from 'vitest';
import { maritalStatus } from '../src/engine/marital';
import { AppData, Marriage, ParentLink, Person, nowISO } from '../src/types';

function person(id: string): Person {
  return {
    id, createdAt: nowISO(), updatedAt: nowISO(), firstName: id, gender: 'male',
    lifeStatus: 'alive', phones: [], customFields: [], consentMedical: 'unknown', confidentiality: 'normal'
  };
}

function marriage(a: string, b: string, status: Marriage['status']): Marriage {
  return { id: `m-${a}-${b}-${status}`, createdAt: nowISO(), updatedAt: nowISO(), spouseA: a, spouseB: b, status };
}

function data(persons: Person[], marriages: Marriage[]): AppData {
  return {
    persons, marriages, links: [] as ParentLink[],
    medical: { medSummary: [], conditions: [], medications: [], allergies: [], surgeries: [], doctors: [], visits: [], tests: [], vaccinations: [], medNotes: [], familyHistory: [] },
    reminders: [], attachments: [],
    settings: {
      onboardingDone: true, theme: 'system', simple: false, lockBgMin: 1, lockIdleMin: 5,
      wipeAfterTries: false, quietHours: true,
      reminderTypes: { birthday: true, wedding: true, death: true, medical_visit: true, medication: true, test: true, vaccination: true, age: true, custom: true }
    }
  };
}

describe('الحالة الاجتماعية المحسوبة من الزيجات', () => {
  it('من غير زواج: أعزب', () => {
    const d = data([person('a')], []);
    expect(maritalStatus('a', d).label).toBe('أعزب');
  });

  it('زواج قائم: متجوز مع ذكر الشريك', () => {
    const d = data([person('a'), { ...person('b'), firstName: 'سارة' }], [marriage('a', 'b', 'active')]);
    const r = maritalStatus('a', d);
    expect(r.label).toBe('متجوز');
    expect(r.reason).toContain('سارة');
  });

  it('زواج منتهي بالطلاق: مطلق', () => {
    const d = data([person('a'), person('b')], [marriage('a', 'b', 'divorced')]);
    expect(maritalStatus('a', d).label).toBe('مطلق');
  });

  it('زواج انتهى بالوفاة: أرمل', () => {
    const d = data([person('a'), person('b')], [marriage('a', 'b', 'ended_death')]);
    expect(maritalStatus('a', d).label).toBe('أرمل');
  });

  it('تعدد زيجات: قائم بيغلب', () => {
    const d = data([person('a'), person('b'), person('c')], [
      marriage('a', 'b', 'divorced'),
      marriage('a', 'c', 'active')
    ]);
    expect(maritalStatus('a', d).label).toBe('متجوز');
  });

  it('طلاق وأرمل: بنصرّح بالاتنين بدل ما نخترع', () => {
    const d = data([person('a'), person('b'), person('c')], [
      marriage('a', 'b', 'divorced'),
      marriage('a', 'c', 'ended_death')
    ]);
    const r = maritalStatus('a', d);
    expect(r.label).toBe('مطلق وأرمل');
  });

  it('التصحيح اليدوي بيغلب الحساب مع ذكر السبب', () => {
    const d = data([person('a'), person('b')], [marriage('a', 'b', 'active')]);
    d.persons[0].maritalOverride = { status: 'divorced', reason: 'مطلقة رسمي' };
    const r = maritalStatus('a', d);
    expect(r.label).toBe('مطلق');
    expect(r.manual).toBe(true);
  });

  it('أنثى: عزباء ومتجوزة', () => {
    const d = data([{ ...person('f'), gender: 'female' }], []);
    expect(maritalStatus('f', d).label).toBe('عزباء');
  });
});
