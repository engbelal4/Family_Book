import { describe, expect, it } from 'vitest';
import { normalizeArabic, matchesQuery } from '../src/engine/arabic';

describe('توحيد البحث العربي', () => {
  it('يوحد الهمزات', () => {
    expect(normalizeArabic('أحمد')).toBe(normalizeArabic('احمد'));
    expect(normalizeArabic('إبراهيم')).toBe(normalizeArabic('ابراهيم'));
    expect(normalizeArabic('آمنة')).toBe(normalizeArabic('امنه'));
  });
  it('يساوي بين ة و ه', () => {
    expect(normalizeArabic('فاطمة')).toBe(normalizeArabic('فاطمه'));
  });
  it('يساوي بين ى و ي', () => {
    expect(normalizeArabic('هدى')).toBe(normalizeArabic('هدي'));
  });
  it('يشيل التشكيل والتطويل', () => {
    expect(normalizeArabic('مُحمَّـد')).toBe(normalizeArabic('محمد'));
  });
  it('يحول الأرقام العربية لإنجليزية', () => {
    expect(normalizeArabic('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
  });
  it('البحث يلاقي بالاسم الجزئي', () => {
    expect(matchesQuery(['محمد أحمد'], 'أحمد')).toBe(true);
  });
  it('البحث بالصلة يشتغل', () => {
    expect(matchesQuery(['عمو — أخو أبوك'], 'عم')).toBe(true);
  });
  it('البحث بالتليفون يشتغل بالأرقام العربية', () => {
    expect(matchesQuery(['0101234567'], '٠١٠١٢٣')).toBe(true);
  });
});
