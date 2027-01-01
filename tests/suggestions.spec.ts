import { describe, expect, it } from 'vitest';
import { computeSuggestions, computeMissing, progressSteps } from '../src/engine/suggestions';
import { AppData, Marriage, ParentLink, Person, nowISO } from '../src/types';

function person(id: string, extra: Partial<Person> = {}): Person {
  return {
    id, createdAt: nowISO(), updatedAt: nowISO(), firstName: id, gender: 'male',
    lifeStatus: 'alive', phones: [], customFields: [], consentMedical: 'unknown', confidentiality: 'normal',
    ...extra
  };
}

function link(parent: string, child: string): ParentLink {
  return { id: `l-${parent}-${child}`, createdAt: nowISO(), updatedAt: nowISO(), parent, child, kind: 'biological' };
}

function baseData(persons: Person[], links: ParentLink[] = [], marriages: Marriage[] = []): AppData {
  return {
    persons, marriages, links,
    medical: { medSummary: [], conditions: [], medications: [], allergies: [], surgeries: [], doctors: [], visits: [], tests: [], vaccinations: [], medNotes: [], familyHistory: [] },
    reminders: [], attachments: [],
    settings: {
      onboardingDone: true, theme: 'system', simple: false, lockBgMin: 1, lockIdleMin: 5,
      wipeAfterTries: false, quietHours: true,
      reminderTypes: { birthday: true, wedding: true, death: true, medical_visit: true, medication: true, test: true, vaccination: true, age: true, custom: true }
    }
  };
}

describe('اقتراحات البناء من المركز للخارج', () => {
  it('أول اقتراح: الأولاد (مش حد بعيد)', () => {
    const me = person('me', { isMe: true });
    const wife = person('wife', { isWife: true, gender: 'female' });
    const d = baseData([me, wife], [], [{ id: 'm1', createdAt: nowISO(), updatedAt: nowISO(), spouseA: 'me', spouseB: 'wife', status: 'active' }]);
    const s = computeSuggestions(d);
    expect(s[0].kind).toBe('child');
    /* مفيش اقتراح أبعد قبل الأساس */
    expect(s.every((x) => x.tier <= 2)).toBe(true);
  });

  it('ممنوع أكتر من تلاتة اقتراحات', () => {
    const me = person('me', { isMe: true });
    const wife = person('wife', { isWife: true, gender: 'female' });
    const d = baseData([me, wife], [], [{ id: 'm1', createdAt: nowISO(), updatedAt: nowISO(), spouseA: 'me', spouseB: 'wife', status: 'active' }]);
    expect(computeSuggestions(d, { max: 10 }).length).toBeLessThanOrEqual(3);
  });

  it('بعد الأولاد: الآباء، وبعدهم الأعمام مش قبلهم', () => {
    const me = person('me', { isMe: true });
    const wife = person('wife', { isWife: true, gender: 'female' });
    const kid = person('kid');
    const d = baseData(
      [me, wife, kid],
      [link('me', 'kid'), link('wife', 'kid')],
      [{ id: 'm1', createdAt: nowISO(), updatedAt: nowISO(), spouseA: 'me', spouseB: 'wife', status: 'active' }]
    );
    const s = computeSuggestions(d);
    /* لسه الآباء ناقصين: مفيش اقتراح أعمام (tier 3+) */
    expect(s.every((x) => x.tier <= 2)).toBe(true);
    expect(s.some((x) => x.kind === 'father')).toBe(true);
  });

  it('بعد إضافة الأب والأم: الاقتراح الأبعد بيوصل', () => {
    const me = person('me', { isMe: true });
    const wife = person('wife', { isWife: true, gender: 'female' });
    const kid = person('kid');
    const father = person('father');
    const mother = person('mother', { gender: 'female' });
    const wf = person('wf');
    const wm = person('wm', { gender: 'female' });
    const d = baseData(
      [me, wife, kid, father, mother, wf, wm],
      [link('me', 'kid'), link('wife', 'kid'), link('father', 'me'), link('mother', 'me'), link('wf', 'wife'), link('wm', 'wife')],
      [{ id: 'm1', createdAt: nowISO(), updatedAt: nowISO(), spouseA: 'me', spouseB: 'wife', status: 'active' }]
    );
    const s = computeSuggestions(d);
    expect(s.some((x) => x.tier >= 3)).toBe(true);
  });

  it('«مش عارف» بتقفل الاقتراح وبترجع في ناقص', () => {
    const me = person('me', { isMe: true });
    const wife = person('wife', { isWife: true, gender: 'female' });
    const d = baseData([me, wife], [], [{ id: 'm1', createdAt: nowISO(), updatedAt: nowISO(), spouseA: 'me', spouseB: 'wife', status: 'active' }]);
    expect(computeSuggestions(d).some((x) => x.kind === 'child')).toBe(true);
    me.flags = { noChildren: true };
    expect(computeSuggestions(d).some((x) => x.kind === 'child' && x.personId === 'me')).toBe(false);
    const missing = computeMissing(d);
    expect(missing.some((x) => x.personId === 'me' && x.kind === 'children' && x.unknown)).toBe(true);
  });

  it('مؤشر التقدم: 5 خطوات', () => {
    const me = person('me', { isMe: true });
    const wife = person('wife', { isWife: true, gender: 'female' });
    const d = baseData([me, wife], [], [{ id: 'm1', createdAt: nowISO(), updatedAt: nowISO(), spouseA: 'me', spouseB: 'wife', status: 'active' }]);
    const steps = progressSteps(d);
    expect(steps.map((s) => s.id)).toEqual(['me', 'wife', 'kids', 'parents', 'siblings']);
    expect(steps[0].done).toBe(true);
    expect(steps[1].done).toBe(true);
    expect(steps[2].done).toBe(false);
  });
});
