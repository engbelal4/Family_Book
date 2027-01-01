import { describe, expect, it } from 'vitest';
import { ageDisplay, nextOccurrence, isLeap } from '../src/engine/dateutils';
import { PartialDate } from '../src/types';

const full = (y: number, m: number, d: number): PartialDate => ({ kind: 'full', y, m, d });

describe('السن المحسوب', () => {
  it('سن كامل بالسنين', () => {
    const age = ageDisplay(full(1990, 6, 15), 'alive');
    expect(age.text).toMatch(/سنين|سنة/);
    expect(age.known).toBe(true);
  });
  it('أقل من سنتين بالشهور', () => {
    const now = new Date(2027, 0, 2);
    /* مولود قبل 14 شهر بالظبط: سنة وشهرين */
    const age = ageDisplay(full(2025, 11, 2), 'alive', undefined, now);
    expect(age.text).toContain('شهر');
  });
  it('سنة بس: «حوالي» بدون رقم دقيق', () => {
    const age = ageDisplay({ kind: 'year', y: 1970 }, 'alive');
    expect(age.text).toContain('حوالي');
  });
  it('شهر وسنة: «حوالي»', () => {
    const age = ageDisplay({ kind: 'month-year', y: 1970, m: 3 }, 'alive');
    expect(age.text).toContain('حوالي');
  });
  it('تاريخ غير معروف: السن غير معروف — مش صفر', () => {
    const age = ageDisplay({ kind: 'unknown' }, 'alive');
    expect(age.text).toBe('السن غير معروف');
  });
  it('متوفى بتاريخ وفاة كامل: السن عند الوفاة بنفس شكل الحي', () => {
    const age = ageDisplay(full(1950, 1, 1), 'deceased', full(2020, 1, 1));
    expect(age.text).toBe('70 سنة عند الوفاة');
  });
  it('متوفى وتاريخ الوفاة غير معروف', () => {
    const age = ageDisplay(full(1950, 1, 1), 'deceased', { kind: 'unknown' });
    expect(age.text).toBe('السن عند الوفاة غير معروف');
  });
});

describe('قاعدة 29 فبراير', () => {
  it('في السنة غير الكبيسة بيتحسب 28 فبراير', () => {
    const birth = full(2000, 2, 29);
    const occ = nextOccurrence(birth, new Date(2027, 0, 10));
    expect(occ?.m).toBe(2);
    expect(occ?.d).toBe(28); // 2027 مش كبيسة
    expect(occ?.y).toBe(2027);
  });
  it('في السنة الكبيسة بيفضل 29', () => {
    const occ = nextOccurrence(full(2000, 2, 29), new Date(2028, 0, 10));
    expect(occ?.d).toBe(29);
  });
  it('isLeap', () => {
    expect(isLeap(2024)).toBe(true);
    expect(isLeap(2027)).toBe(false);
  });
});
