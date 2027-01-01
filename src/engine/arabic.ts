/* أدوات اللغة العربية: توحيد البحث والجمع */

const TASHKEEL = /[\u064B-\u065F\u0670]/g;
const TATWEEL = /\u0640/g;

/* توحيد النص للبحث: يشيل التشكيل والتطويل، ويوحّد الهمزات و ة/ه و ى/ي والأرقام */
export function normalizeArabic(s: string): string {
  if (!s) return '';
  let out = s.toLowerCase();
  out = out.replace(TASHKEEL, '').replace(TATWEEL, '');
  out = out
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
  out = out.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  out = out.replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
  out = out.replace(/\s+/g, ' ').trim();
  return out;
}

/* البحث: أي كلمة في النص تبدأ بجزء من أي كلمة في الاستعلام */
export function matchesQuery(haystacks: (string | undefined | null)[], query: string): boolean {
  const q = normalizeArabic(query);
  if (!q) return true;
  const hay = normalizeArabic(haystacks.filter(Boolean).join(' '));
  if (!hay) return false;
  if (hay.includes(q)) return true;
  // أي كلمة من الاستعلام موجودة كجزء من كلمة في النص
  return q.split(' ').some((w) => w.length >= 2 && hay.includes(w));
}

/* جمع السنوات بالعربي: سنة / سنتين / سنين / سنة */
export function pluralYears(n: number): string {
  if (n === 1) return 'سنة';
  if (n === 2) return 'سنتين';
  if (n >= 3 && n <= 10) return `${n} سنين`;
  return `${n} سنة`;
}

/* جمع الشهور: شهر / شهرين / شهور */
export function pluralMonths(n: number): string {
  if (n === 1) return 'شهر';
  if (n === 2) return 'شهرين';
  if (n >= 3 && n <= 10) return `${n} شهور`;
  return `${n} شهر`;
}

export function pluralDays(n: number): string {
  if (n === 1) return 'يوم';
  if (n === 2) return 'يومين';
  if (n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوم`;
}

export const MONTHS_AR = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

export const WEEKDAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
