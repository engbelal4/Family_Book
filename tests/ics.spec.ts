import { describe, expect, it } from 'vitest';
import { buildICS } from '../src/engine/ics';
import { AppData, Marriage, Person, nowISO, DEFAULT_SETTINGS, AppSettings } from '../src/types';

function person(id: string, extra: Partial<Person> = {}): Person {
  return {
    id, createdAt: nowISO(), updatedAt: nowISO(), firstName: id, gender: 'male',
    lifeStatus: 'alive', phones: [], customFields: [], consentMedical: 'unknown', confidentiality: 'normal',
    ...extra
  };
}

function data(persons: Person[], marriages: Marriage[] = []): AppData {
  return {
    persons, marriages, links: [],
    medical: { medSummary: [], conditions: [], medications: [], allergies: [], surgeries: [], doctors: [], visits: [], tests: [], vaccinations: [], medNotes: [], familyHistory: [] },
    reminders: [], attachments: [], settings: { ...DEFAULT_SETTINGS, onboardingDone: true } as AppSettings
  };
}

describe('تصدير ICS', () => {
  it('عيد ميلاد سنوي بـ RRULE وتنبيهات', () => {
    const a = person('a', { birthDate: { kind: 'full', y: 1990, m: 5, d: 10 } });
    const ics = buildICS(data([a]), { ...DEFAULT_SETTINGS, onboardingDone: true }, { kind: 'all' });
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('RRULE:FREQ=YEARLY');
    expect(ics).toContain('TRIGGER:-P7D');
    expect(ics).toContain('TRIGGER:-P1D');
    expect(ics).toContain('عيد ميلاد a');
  });

  it('عيد ميلاد 29 فبراير: مناسبات فردية 28 فبراير في السنة غير الكبيسة', () => {
    const a = person('a', { birthDate: { kind: 'full', y: 2000, m: 2, d: 29 } });
    const ics = buildICS(data([a]), { ...DEFAULT_SETTINGS, onboardingDone: true }, { kind: 'all' });
    expect(ics).not.toContain('RRULE:FREQ=YEARLY');
    expect(ics).toContain('0228');
  });

  it('تهريب النص العربي: الفواصل والفواصل المنقوطة', () => {
    const a = person('a;,b', { birthDate: { kind: 'full', y: 1990, m: 5, d: 10 } });
    const ics = buildICS(data([a]), { ...DEFAULT_SETTINGS, onboardingDone: true }, { kind: 'all' });
    expect(ics).toContain('a\\;\\,b');
  });

  it('نطاق شخص واحد', () => {
    const a = person('a', { birthDate: { kind: 'full', y: 1990, m: 5, d: 10 } });
    const b = person('b', { birthDate: { kind: 'full', y: 1985, m: 6, d: 15 } });
    const ics = buildICS(data([a, b]), { ...DEFAULT_SETTINGS, onboardingDone: true }, { kind: 'person', personId: 'a' });
    expect(ics).toContain('عيد ميلاد a');
    expect(ics).not.toContain('عيد ميلاد b');
  });

  it('أسطر ICS بمقاس مناسب (folding)', () => {
    const a = person('a', { birthDate: { kind: 'full', y: 1990, m: 5, d: 10 } });
    const ics = buildICS(data([a]), { ...DEFAULT_SETTINGS, onboardingDone: true }, { kind: 'all' });
    for (const line of ics.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});
