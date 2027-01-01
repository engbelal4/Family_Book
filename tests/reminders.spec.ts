import { describe, expect, it } from 'vitest';
import { alertCenter, deriveAll, inQuietHours } from '../src/engine/reminders';
import { AppData, Marriage, ParentLink, Person, Medication, nowISO, AppSettings, DEFAULT_SETTINGS } from '../src/types';

function person(id: string, extra: Partial<Person> = {}): Person {
  return {
    id, createdAt: nowISO(), updatedAt: nowISO(), firstName: id, gender: 'male',
    lifeStatus: 'alive', phones: [], customFields: [], consentMedical: 'unknown', confidentiality: 'normal',
    ...extra
  };
}

const birth2000Jan5: Person['birthDate'] = { kind: 'full', y: 2000, m: 1, d: 5 };

function settings(patch: Partial<AppSettings> = {}): AppSettings {
  return { ...DEFAULT_SETTINGS, onboardingDone: true, ...patch };
}

function data(persons: Person[], opts: { marriages?: Marriage[]; links?: ParentLink[]; meds?: Medication[] } = {}): AppData {
  return {
    persons, marriages: opts.marriages ?? [], links: opts.links ?? [],
    medical: {
      medSummary: [], conditions: [], medications: opts.meds ?? [], allergies: [], surgeries: [],
      doctors: [], visits: [], tests: [], vaccinations: [], medNotes: [], familyHistory: []
    },
    reminders: [], attachments: [], settings: settings()
  };
}

describe('التذكيرات المشتقة', () => {
  it('عيد ميلاد للأحياء بس افتراضيا', () => {
    const alive = person('a', { birthDate: birth2000Jan5 });
    const dead = person('d', { birthDate: birth2000Jan5, lifeStatus: 'deceased', deathDate: { kind: 'full', y: 2020, m: 1, d: 1 } });
    const rems = deriveAll(data([alive, dead]), settings());
    expect(rems.some((r) => r.key === 'bday-a')).toBe(true);
    expect(rems.some((r) => r.key === 'bday-d')).toBe(false);
  });

  it('ذكرى جواز للقائم بس', () => {
    const a = person('a', { isMe: true });
    const b = person('b', { isWife: true, gender: 'female' });
    const d = data([a, b], {
      marriages: [
        { id: 'm1', createdAt: nowISO(), updatedAt: nowISO(), spouseA: 'a', spouseB: 'b', status: 'active', date: { kind: 'full', y: 2015, m: 3, d: 10 } },
        { id: 'm2', createdAt: nowISO(), updatedAt: nowISO(), spouseA: 'a', spouseB: 'c', status: 'divorced', date: { kind: 'full', y: 2012, m: 3, d: 10 } }
      ]
    });
    d.persons.push(person('c', { gender: 'female' }));
    const rems = deriveAll(d, settings());
    expect(rems.some((r) => r.key === 'wed-m1')).toBe(true);
    expect(rems.some((r) => r.key === 'wed-m2')).toBe(false);
  });

  it('إيقاف نوع من الإعدادات العامة بيمسح التذكير', () => {
    const a = person('a', { birthDate: birth2000Jan5 });
    const s = settings({ reminderTypes: { ...DEFAULT_SETTINGS.reminderTypes, birthday: false } });
    expect(deriveAll(data([a]), s).some((r) => r.key === 'bday-a')).toBe(false);
  });

  it('إيقاف شخص بعينه بيمسح تذكيره (الأخص يغلب الأعم)', () => {
    const a = person('a', { birthDate: birth2000Jan5, flags: { noBirthdayRem: true } });
    expect(deriveAll(data([a]), settings()).some((r) => r.key === 'bday-a')).toBe(false);
  });

  it('دواء بمواعيد: تذكير يومي بميعاد', () => {
    const a = person('a');
    const med: Medication = {
      id: 'med1', personId: 'a', createdAt: nowISO(), updatedAt: nowISO(),
      brandName: 'Concor', times: ['morning', 'bedtime'], active: true
    };
    const rems = deriveAll(data([a], { meds: [med] }), settings());
    const medRems = rems.filter((r) => r.type === 'medication');
    expect(medRems.length).toBe(2);
    expect(medRems.some((r) => r.time === '08:00')).toBe(true);
    expect(medRems.some((r) => r.time === '22:30')).toBe(true);
  });

  it('الساعات الهادية: من 10 مساء لـ 8 صباحا', () => {
    expect(inQuietHours(settings(), new Date(2027, 0, 2, 23, 0))).toBe(true);
    expect(inQuietHours(settings(), new Date(2027, 0, 2, 6, 30))).toBe(true);
    expect(inQuietHours(settings(), new Date(2027, 0, 2, 12, 0))).toBe(false);
    expect(inQuietHours(settings({ quietHours: false }), new Date(2027, 0, 2, 23, 0))).toBe(false);
  });

  it('مركز التنبيهات: تذكير قبلها بأسبوع بيظهر في الجاي', () => {
    const now = new Date();
    const nextBirthday = new Date(now.getFullYear() + (now.getMonth() === 0 && now.getDate() > 5 ? 1 : 0), 0, 5);
    const a = person('a', { birthDate: { kind: 'full', y: 2000, m: 1, d: 5 } });
    const { upcoming } = alertCenter(data([a]), settings());
    expect(upcoming.some((u) => u.title.includes('عيد ميلاد a'))).toBe(true);
    void nextBirthday;
  });
});
