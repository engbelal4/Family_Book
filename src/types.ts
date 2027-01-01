/* نموذج البيانات — دفتر العائلة */

export type Gender = 'male' | 'female' | 'unknown';
export type LifeStatus = 'alive' | 'deceased' | 'unknown';

/* التاريخ الجزئي: كامل / شهر وسنة / سنة / تقريبي / غير معروف — وممنوع نكمل الناقص من عندنا */
export type DateKind = 'full' | 'month-year' | 'year' | 'approx' | 'unknown';
export interface PartialDate {
  kind: DateKind;
  y?: number;
  m?: number; // 1..12
  d?: number;
}

export type PhoneLabel = 'mobile' | 'home' | 'work' | 'whatsapp' | 'other';
export interface Phone {
  label: PhoneLabel;
  number: string; // نص زي ما ات entered بالظبط (بأرقام إنجليزية بس)
  primary?: boolean;
}

/* العنوان الحالي بأجزاء منفصلة */
export interface Address {
  governorate: string; // محافظة مصر أو «خارج مصر»
  abroadCountry?: string; // لو خارج مصر
  city?: string;
  street?: string;
  building?: string;
  landmark?: string;
  postal?: string;
}

/* عنوان تاني لمن يعيش في الخارج */
export interface SecondAddress {
  country: string;
  city?: string;
  free?: string; // العنوان كما هو مكتوب هناك
}

export type CustomFieldType = 'text' | 'number' | 'date' | 'bool';
export interface CustomField {
  name: string;
  type: CustomFieldType;
  value: string;
}

export type ConsentMedical = 'yes' | 'no' | 'unknown';
export type Confidentiality = 'normal' | 'sensitive';
export type MaritalLabel = 'single' | 'married' | 'divorced' | 'widowed' | 'unknown';

/* علم «مش عارف» لكل فرع ناقص */
export interface PersonFlags {
  noFather?: boolean;
  noMother?: boolean;
  noSpouse?: boolean;
  noChildren?: boolean;
  noSiblings?: boolean;
  /* إيقاف التذكيرات المشتقة لشخص معين */
  noBirthdayRem?: boolean;
  noWeddingRem?: boolean;
  noDeathRem?: boolean;
}

/* الشخص — الحقول الحساسة بتتوفر بعد فك التشفير وقت التشغيل */
export interface Person {
  id: string;
  createdAt: string;
  updatedAt: string;
  firstName: string; // إجباري وحيد
  fatherName?: string;
  grandfatherName?: string;
  familyName?: string;
  nickname?: string;
  gender: Gender;
  birthDate?: PartialDate;
  birthPlace?: string;
  lifeStatus: LifeStatus;
  deathDate?: PartialDate;
  deathPlace?: string;
  burialPlace?: string;
  nationalId?: string; // مشفر
  phones: Phone[]; // مشفر
  email?: string;
  address?: Address; // مشفر بكل أجزائه
  secondAddress?: SecondAddress; // مشفر
  originTown?: string;
  religion?: string;
  nationality?: string;
  jobTitle?: string;
  education?: string;
  photoId?: string; // معرف مرفق الصورة
  notes?: string; // مشفر
  bio?: string; // مشفر
  customFields: CustomField[];
  consentMedical: ConsentMedical;
  confidentiality: Confidentiality;
  maritalOverride?: { status: MaritalLabel; reason?: string };
  kinOverrideMe?: string; // تصحيح يدوي لمصطلح القرابة بالنسبة ليا
  kinOverrideWife?: string; // تصحيح يدوي بالنسبة لزوجتي
  flags?: PersonFlags;
  isMe?: boolean;
  isWife?: boolean;
}

/* الزواج — الطرفان وحالة الزواج. يدعم تعدد الزيجات */
export type MarriageStatus = 'active' | 'divorced' | 'ended_death' | 'unknown';
export interface Marriage {
  id: string;
  createdAt: string;
  updatedAt: string;
  spouseA: string;
  spouseB: string;
  status: MarriageStatus;
  date?: PartialDate;
  place?: string;
  divorceDate?: PartialDate;
  notes?: string; // مشفر
}

/* رابطة الوالد والابن. الإخوة والأعمام والأحفاد تحسب من الروابط ومتخزنش مكررة */
export type ParentLinkKind = 'biological' | 'foster' | 'other';
export interface ParentLink {
  id: string;
  createdAt: string;
  updatedAt: string;
  parent: string;
  child: string;
  kind: ParentLinkKind; // نسب / كفالة / أخرى
  order?: number;
}

/* ===== السجل الطبي ===== */

export interface MedSummary {
  personId: string;
  bloodType?: string; // A+/B-/AB+/O+ ...
  weightKg?: string;
  heightCm?: string;
  measuredAt?: PartialDate;
  updatedAt: string;
}

export type ConditionKind = 'chronic' | 'acute' | 'historical';
export type ConditionState = 'active' | 'controlled' | 'ended';
export interface Condition {
  id: string;
  personId: string;
  createdAt: string;
  updatedAt: string;
  nameAr: string;
  nameLatin?: string;
  kind?: ConditionKind;
  state?: ConditionState;
  severity?: 'mild' | 'moderate' | 'severe' | 'unknown';
  startDate?: PartialDate;
  doctorId?: string;
  notes?: string;
}

export type MedTime = 'morning' | 'noon' | 'evening' | 'bedtime' | 'custom';
export interface Medication {
  id: string;
  personId: string;
  createdAt: string;
  updatedAt: string;
  brandName: string;
  scientificName?: string;
  dose?: string;
  form?: string; // أقراص / شراب / ...
  times: MedTime[];
  customTime?: string; // HH:MM
  startDate?: PartialDate;
  endDate?: PartialDate;
  reasonText?: string;
  conditionId?: string;
  doctorId?: string;
  refillAlert?: boolean;
  active?: boolean;
}

export type AllergyKind = 'drug' | 'food' | 'other';
export interface Allergy {
  id: string;
  personId: string;
  createdAt: string;
  updatedAt: string;
  substance: string;
  kind?: AllergyKind;
  reaction?: string;
  severity?: 'mild' | 'moderate' | 'severe' | 'unknown';
  discoveredAt?: PartialDate;
  notes?: string;
}

export interface Surgery {
  id: string;
  personId: string;
  createdAt: string;
  updatedAt: string;
  name: string;
  date?: PartialDate;
  hospital?: string;
  doctor?: string;
  cause?: string;
  complications?: string;
}

export interface Doctor {
  id: string;
  createdAt: string;
  updatedAt: string;
  name: string;
  specialty?: string;
  clinic?: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export interface Visit {
  id: string;
  personId: string;
  createdAt: string;
  updatedAt: string;
  date?: PartialDate;
  doctorId?: string;
  doctorName?: string;
  reason?: string;
  complaint?: string;
  diagnosis?: string;
  procedure?: string;
  medicationIds: string[];
  cost?: string;
  nextVisitDate?: PartialDate; // لو فيه موعد جاي
}

export type TestKind = 'lab' | 'imaging' | 'other';
export interface TestResult {
  id: string;
  personId: string;
  createdAt: string;
  updatedAt: string;
  kind?: TestKind;
  name?: string;
  date?: PartialDate;
  lab?: string;
  value?: string; // القيمة كما كتبها المعمل
  unit?: string;
  normalRange?: string; // المعدل الطبيعي كما كتبه المعمل — وممنوع نخترعه
  status?: 'normal' | 'high' | 'low' | 'unspecified';
}

export interface Vaccination {
  id: string;
  personId: string;
  createdAt: string;
  updatedAt: string;
  name: string;
  date?: PartialDate;
  doseNo?: string;
  nextDue?: PartialDate;
  center?: string;
}

export type MedNoteKind = 'doctor' | 'personal' | 'family';
export interface MedicalNote {
  id: string;
  personId: string;
  createdAt: string;
  updatedAt: string;
  text: string;
  date?: PartialDate;
  kind?: MedNoteKind;
}

/* تاريخ عائلي: حالة مرتبطة بشخص من الشجرة */
export interface FamilyHistory {
  id: string;
  personId: string;
  createdAt: string;
  updatedAt: string;
  relatedPersonId: string;
  conditionText: string;
}

/* ===== المرفقات ===== */
export interface AttachmentMeta {
  id: string;
  ownerType: 'person' | 'condition' | 'surgery' | 'visit' | 'test' | 'vaccination' | 'photo';
  ownerId: string;
  mime: string;
  size: number;
  createdAt: string;
  name: string; // مشفر اسمه بس بيتفك وقت التشغيل
}

/* ===== التذكيرات ===== */
export type ReminderType =
  | 'birthday' | 'wedding' | 'death'
  | 'medical_visit' | 'medication' | 'test' | 'vaccination'
  | 'age' | 'custom';

export type ReminderRepeat = 'once' | 'daily' | 'weekly' | 'monthly' | 'yearly';

/* التذكيرات المخزنة: أنواع مخصصة بس (المشتقة من التواريخ بتتولد تلقائي) */
export interface StoredReminder {
  id: string;
  createdAt: string;
  updatedAt: string;
  type: ReminderType;
  title: string;
  date: PartialDate; // لازم كامل عشان ينطلق
  time?: string; // HH:MM
  daysBefore: number[];
  repeat: ReminderRepeat;
  personIds: string[];
  status: 'active' | 'paused' | 'done';
  targetAge?: number; // لتذكير سن محدد
}

/* ===== الإعدادات ===== */
export type ThemePref = 'system' | 'light' | 'dark';

export interface ReminderTypeToggles {
  birthday: boolean;
  wedding: boolean;
  death: boolean;
  medical_visit: boolean;
  medication: boolean;
  test: boolean;
  vaccination: boolean;
  age: boolean;
  custom: boolean;
}

export interface AppSettings {
  onboardingDone: boolean;
  meId?: string;
  wifeId?: string;
  theme: ThemePref;
  simple: boolean;
  lockBgMin: number; // القفل بعد كام دقيقة في الخلفية (0 = فوري)
  lockIdleMin: number; // القفل بعد كام دقيقة خمول
  wipeAfterTries: boolean; // مسح بعد 10 محاولات — مقفول افتراضيا
  quietHours: boolean; // ساعات هادية 10 مساء - 8 صباحا
  reminderTypes: ReminderTypeToggles;
}

export const DEFAULT_SETTINGS: AppSettings = {
  onboardingDone: false,
  theme: 'system',
  simple: false,
  lockBgMin: 1,
  lockIdleMin: 5,
  wipeAfterTries: false,
  quietHours: true,
  reminderTypes: {
    birthday: true, wedding: true, death: false,
    medical_visit: true, medication: true, test: true,
    vaccination: true, age: true, custom: true
  }
};

/* خزنة القفل — بيانات اشتقاق المفتاح. مفيش أسرار هنا */
export interface VaultData {
  salt: string; // b64
  iter: number;
  wrappedDek: string; // b64
  check: string; // نص مشفر بيه نتحقق من الرقم السري
  prfCredId?: string; // بصمة WebAuthn لو متسجلة
  wrappedDekPrf?: string; // b64
  prfUiOnly?: boolean; // بصمة واجهة بس (أضعف)
}

/* ===== شكل البيانات المحملة في الذاكرة بعد فك التشفير ===== */
export interface MedicalData {
  medSummary: MedSummary[];
  conditions: Condition[];
  medications: Medication[];
  allergies: Allergy[];
  surgeries: Surgery[];
  doctors: Doctor[];
  visits: Visit[];
  tests: TestResult[];
  vaccinations: Vaccination[];
  medNotes: MedicalNote[];
  familyHistory: FamilyHistory[];
}

export interface AppData {
  persons: Person[];
  marriages: Marriage[];
  links: ParentLink[];
  medical: MedicalData;
  reminders: StoredReminder[];
  attachments: AttachmentMeta[];
  settings: AppSettings;
}

/* ===== نتايج المحركات ===== */

export interface KinshipLine {
  phrase: string; // الوصف الصريح
  term?: string; // المصطلح الشائع زي ما هو في القاموس
  side?: string; // من الأب / من الأم / بالكفالة
  path: string[]; // المسار
  manual?: boolean;
}

export interface KinshipResult {
  lines: KinshipLine[];
  known: boolean;
}

export interface MaritalResult {
  status: MaritalLabel;
  label: string;
  reason: string;
  manual: boolean;
}

export type SuggestionKind = 'father' | 'mother' | 'spouse' | 'child' | 'sibling';
export interface Suggestion {
  id: string;
  kind: SuggestionKind;
  personId: string;
  personName: string;
  title: string;
  tier: number;
}

/* تنبيه جاهز للعرض */
export interface AlertInstance {
  key: string;
  date: string; // YYYY-MM-DD
  time?: string;
  title: string;
  subtitle?: string;
  personIds: string[];
  type: ReminderType;
  occDate: string; // تاريخ المناسبة نفسها
}

/* عناصر واجهة */
export type RelationRole =
  | 'father' | 'mother' | 'son' | 'daughter' | 'husband' | 'wife'
  | 'brother' | 'sister';

export function nowISO(): string {
  return new Date().toISOString();
}

export function makeId(): string {
  const c = globalThis.crypto as Crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export const EGYPT_GOVERNORATES = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'المنوفية', 'الغربية', 'الشرقية',
  'الدقهلية', 'كفر الشيخ', 'البحيرة', 'الإسماعيلية', 'بورسعيد', 'السويس',
  'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط',
  'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'مطروح', 'الوادي الجديد'
];

export const ABROAD = 'خارج مصر';
