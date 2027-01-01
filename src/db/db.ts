/* قاعدة البيانات المحلية — IndexedDB عبر Dexie.
   الاسم مميز «family-book» عشان التطبيق ما يتشاركش أي تخزين مع تطبيق «شجرة عائلتي» أو أي تطبيق تاني على نفس النطاق. */
import Dexie, { type Table } from 'dexie';
import {
  Address, Allergy, AttachmentMeta, Condition, Doctor, FamilyHistory, MedicalNote,
  Medication, MedSummary, PartialDate, Person, Phone, SecondAddress, Surgery,
  TestResult, Vaccination, Visit, Marriage, ParentLink, StoredReminder, AppSettings
} from '../types';
import type { Vault } from './crypto';

/* شكل الشخص في التخزين: الحقول الحساسة كنصوص مشفرة e* */
export interface PersonRec {
  id: string;
  createdAt: string;
  updatedAt: string;
  firstName: string;
  fatherName?: string;
  grandfatherName?: string;
  familyName?: string;
  nickname?: string;
  gender: Person['gender'];
  birthDate?: PartialDate;
  birthPlace?: string;
  lifeStatus: Person['lifeStatus'];
  deathDate?: PartialDate;
  deathPlace?: string;
  burialPlace?: string;
  email?: string;
  originTown?: string;
  religion?: string;
  nationality?: string;
  jobTitle?: string;
  education?: string;
  photoId?: string;
  customFields: Person['customFields'];
  consentMedical: Person['consentMedical'];
  confidentiality: Person['confidentiality'];
  maritalOverride?: Person['maritalOverride'];
  kinOverrideMe?: string;
  kinOverrideWife?: string;
  flags?: Person['flags'];
  isMe?: boolean;
  isWife?: boolean;
  /* مشفر */
  eNationalId?: string;
  ePhones?: string; // JSON مشفر
  eAddress?: string; // JSON مشفر
  eSecondAddress?: string; // JSON مشفر
  eNotes?: string;
  eBio?: string;
}

/* كيان طبي في التخزين: الهيكل ظاهر والباقي مشفر */
export interface MedRec {
  id: string;
  personId: string;
  createdAt: string;
  updatedAt: string;
  e: string; // JSON مشفر لكل الكيان
}

export interface DoctorRec {
  id: string;
  createdAt: string;
  updatedAt: string;
  e: string;
}

export interface MarriageRec {
  id: string;
  createdAt: string;
  updatedAt: string;
  spouseA: string;
  spouseB: string;
  status: Marriage['status'];
  date?: PartialDate;
  place?: string;
  divorceDate?: PartialDate;
  eNotes?: string;
}

export interface ReminderRec {
  id: string;
  e: string; // التذكير كله مشفر — عنوانه ممكن يفشي بيانات طبية
}

export interface AttachmentRec {
  id: string;
  ownerType: AttachmentMeta['ownerType'];
  ownerId: string;
  mime: string;
  size: number;
  createdAt: string;
  eName: string; // الاسم مشفر
}

/* البايتات المشفرة في جدول منفصل عشان تحميل القوائم خفيف */
export interface AttachmentDataRec {
  id: string;
  eIv: string; // b64
  eData: ArrayBuffer;
}

export interface MetaRec {
  key: string;
  value: unknown;
}

class FamilyBookDB extends Dexie {
  persons!: Table<PersonRec, string>;
  marriages!: Table<MarriageRec, string>;
  parentLinks!: Table<ParentLink, string>;
  medSummary!: Table<{ personId: string; updatedAt: string; e: string }, string>;
  conditions!: Table<MedRec, string>;
  medications!: Table<MedRec, string>;
  allergies!: Table<MedRec, string>;
  surgeries!: Table<MedRec, string>;
  doctors!: Table<DoctorRec, string>;
  visits!: Table<MedRec, string>;
  tests!: Table<MedRec, string>;
  vaccinations!: Table<MedRec, string>;
  medNotes!: Table<MedRec, string>;
  familyHistory!: Table<MedRec, string>;
  reminders!: Table<ReminderRec, string>;
  attachments!: Table<AttachmentRec, string>;
  attachmentData!: Table<AttachmentDataRec, string>;
  meta!: Table<MetaRec, string>;

  constructor() {
    super('family-book-db-v1');
    this.version(1).stores({
      persons: 'id, firstName, isMe, isWife',
      marriages: 'id, spouseA, spouseB, status',
      parentLinks: 'id, parent, child, [parent+child]',
      medSummary: 'personId',
      conditions: 'id, personId',
      medications: 'id, personId',
      allergies: 'id, personId',
      surgeries: 'id, personId',
      doctors: 'id',
      visits: 'id, personId',
      tests: 'id, personId',
      vaccinations: 'id, personId',
      medNotes: 'id, personId',
      familyHistory: 'id, personId',
      reminders: 'id',
      attachments: 'id, ownerType, ownerId',
      attachmentData: 'id',
      meta: 'key'
    });
  }
}

export const db = new FamilyBookDB();

export const MED_TABLES = [
  'conditions', 'medications', 'allergies', 'surgeries', 'doctors',
  'visits', 'tests', 'vaccinations', 'medNotes', 'familyHistory'
] as const;

export type MedTable = (typeof MED_TABLES)[number] | 'medSummary';

export const META_KEYS = {
  app: 'app',
  vault: 'vault'
} as const;

export async function getSettings(): Promise<AppSettings | null> {
  const rec = await db.meta.get(META_KEYS.app);
  return (rec?.value as AppSettings) ?? null;
}

export async function saveSettings(s: AppSettings): Promise<void> {
  await db.meta.put({ key: META_KEYS.app, value: s });
}

export async function getVault(): Promise<Vault | null> {
  const rec = await db.meta.get(META_KEYS.vault);
  return (rec?.value as Vault) ?? null;
}

export async function saveVault(v: Vault): Promise<void> {
  await db.meta.put({ key: META_KEYS.vault, value: v });
}

export type { Address, Phone, SecondAddress, MedSummary, Condition, Medication, Allergy, Surgery, Doctor, Visit, TestResult, Vaccination, MedicalNote, FamilyHistory, StoredReminder, AttachmentMeta };
