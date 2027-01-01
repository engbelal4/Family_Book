/* طبقة الوصول للبيانات: تشفير عند الكتابة وفك عند القراءة — الحقول الحساسة ما بتوصلش للتخزين نص أبدًا */
import {
  AttachmentMeta, Person, Marriage, StoredReminder, nowISO, makeId,
  MedSummary, Condition, Medication, Allergy, Surgery, Doctor, Visit,
  TestResult, Vaccination, MedicalNote, FamilyHistory, AppData, AppSettings, ParentLink
} from '../types';
import { db, getSettings, saveSettings, PersonRec, MarriageRec, MedRec, DoctorRec, ReminderRec, MED_TABLES } from './db';
import { decryptString, encryptString, encryptBytes, decryptBytes, toB64, fromB64 } from './crypto';

/* ===== الشخص ===== */

export async function toPersonRec(dek: CryptoKey, p: Person): Promise<PersonRec> {
  const enc = async (v: unknown) => (v == null ? undefined : await encryptString(dek, JSON.stringify(v)));
  const rec: PersonRec = {
    id: p.id,
    createdAt: p.createdAt,
    updatedAt: nowISO(),
    firstName: p.firstName,
    fatherName: p.fatherName,
    grandfatherName: p.grandfatherName,
    familyName: p.familyName,
    nickname: p.nickname,
    gender: p.gender,
    birthDate: p.birthDate,
    birthPlace: p.birthPlace,
    lifeStatus: p.lifeStatus,
    deathDate: p.deathDate,
    deathPlace: p.deathPlace,
    burialPlace: p.burialPlace,
    email: p.email,
    originTown: p.originTown,
    religion: p.religion,
    nationality: p.nationality,
    jobTitle: p.jobTitle,
    education: p.education,
    photoId: p.photoId,
    customFields: p.customFields ?? [],
    consentMedical: p.consentMedical ?? 'unknown',
    confidentiality: p.confidentiality ?? 'normal',
    maritalOverride: p.maritalOverride,
    kinOverrideMe: p.kinOverrideMe,
    kinOverrideWife: p.kinOverrideWife,
    flags: p.flags,
    isMe: p.isMe,
    isWife: p.isWife
  };
  if (p.nationalId != null) rec.eNationalId = await encryptString(dek, p.nationalId);
  if (p.phones?.length) rec.ePhones = await enc(p.phones);
  if (p.address) rec.eAddress = await enc(p.address);
  if (p.secondAddress) rec.eSecondAddress = await enc(p.secondAddress);
  if (p.notes) rec.eNotes = await encryptString(dek, p.notes);
  if (p.bio) rec.eBio = await encryptString(dek, p.bio);
  return rec;
}

export async function toPerson(dek: CryptoKey, rec: PersonRec): Promise<Person> {
  const dec = async (v?: string) => (v ? JSON.parse(await decryptString(dek, v)) : undefined);
  return {
    id: rec.id,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    firstName: rec.firstName,
    fatherName: rec.fatherName,
    grandfatherName: rec.grandfatherName,
    familyName: rec.familyName,
    nickname: rec.nickname,
    gender: rec.gender,
    birthDate: rec.birthDate,
    birthPlace: rec.birthPlace,
    lifeStatus: rec.lifeStatus,
    deathDate: rec.deathDate,
    deathPlace: rec.deathPlace,
    burialPlace: rec.burialPlace,
    nationalId: rec.eNationalId ? await decryptString(dek, rec.eNationalId) : undefined,
    phones: rec.ePhones ? ((await dec(rec.ePhones)) ?? []) : [],
    email: rec.email,
    address: rec.eAddress ? await dec(rec.eAddress) : undefined,
    secondAddress: rec.eSecondAddress ? await dec(rec.eSecondAddress) : undefined,
    originTown: rec.originTown,
    religion: rec.religion,
    nationality: rec.nationality,
    jobTitle: rec.jobTitle,
    education: rec.education,
    photoId: rec.photoId,
    notes: rec.eNotes ? await decryptString(dek, rec.eNotes) : undefined,
    bio: rec.eBio ? await decryptString(dek, rec.eBio) : undefined,
    customFields: rec.customFields ?? [],
    consentMedical: rec.consentMedical ?? 'unknown',
    confidentiality: rec.confidentiality ?? 'normal',
    maritalOverride: rec.maritalOverride,
    kinOverrideMe: rec.kinOverrideMe,
    kinOverrideWife: rec.kinOverrideWife,
    flags: rec.flags,
    isMe: rec.isMe,
    isWife: rec.isWife
  };
}

export async function savePerson(dek: CryptoKey, p: Person): Promise<void> {
  const rec = await toPersonRec(dek, p);
  await db.persons.put(rec);
}

export async function getPerson(dek: CryptoKey, id: string): Promise<Person | null> {
  const rec = await db.persons.get(id);
  return rec ? await toPerson(dek, rec) : null;
}

/* حذف شخص وكل ما يخصه — بعد تأكيد صريح */
export async function deletePersonCascade(personId: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.persons, db.marriages, db.parentLinks, db.attachments, db.attachmentData, db.medSummary, ...MED_TABLES.map((t) => db[t as 'conditions'] as never)],
    async () => {
      await db.persons.delete(personId);
      await db.marriages.filter((m) => m.spouseA === personId || m.spouseB === personId).delete();
      await db.parentLinks.filter((l) => l.parent === personId || l.child === personId).delete();
      await db.medSummary.delete(personId);
      for (const t of MED_TABLES) {
        const table = db[t as 'conditions'] as unknown as { filter: (f: (r: MedRec) => boolean) => { delete: () => Promise<void> } };
        await table.filter((r) => r.personId === personId).delete();
      }
      const atts = await db.attachments.filter((a) => a.ownerId === personId).toArray();
      for (const a of atts) {
        await db.attachments.delete(a.id);
        await db.attachmentData.delete(a.id);
      }
    }
  );
}

/* ===== الزواج والروابط ===== */

export async function saveMarriage(dek: CryptoKey, m: Marriage): Promise<void> {
  const rec: MarriageRec = {
    id: m.id,
    createdAt: m.createdAt,
    updatedAt: nowISO(),
    spouseA: m.spouseA,
    spouseB: m.spouseB,
    status: m.status,
    date: m.date,
    place: m.place,
    divorceDate: m.divorceDate,
    eNotes: m.notes ? await encryptString(dek, m.notes) : undefined
  };
  await db.marriages.put(rec);
}

export async function deleteMarriage(id: string): Promise<void> {
  await db.marriages.delete(id);
}

export async function saveLink(link: ParentLink): Promise<void> {
  await db.parentLinks.put({ ...link, updatedAt: nowISO() });
}

export async function deleteLink(id: string): Promise<void> {
  await db.parentLinks.delete(id);
}

/* ===== الكيانات الطبية ===== */

type AnyEntity =
  | Condition | Medication | Allergy | Surgery | Doctor | Visit
  | TestResult | Vaccination | MedicalNote | FamilyHistory;

export async function saveMedEntity(dek: CryptoKey, table: string, entity: AnyEntity & { id: string; personId?: string }): Promise<void> {
  const { id, personId, createdAt, ...rest } = entity as unknown as { id: string; personId?: string; createdAt?: string; [k: string]: unknown };
  const e = await encryptString(dek, JSON.stringify(rest));
  const rec: MedRec | DoctorRec = {
    id,
    personId: personId ?? '',
    createdAt: createdAt ?? nowISO(),
    updatedAt: nowISO(),
    e
  };
  await (db as unknown as { [k: string]: { put: (r: unknown) => Promise<void> } })[table].put(rec);
}

export async function saveMedSummary(dek: CryptoKey, s: MedSummary): Promise<void> {
  const { personId, ...rest } = s;
  await db.medSummary.put({
    personId,
    updatedAt: nowISO(),
    e: await encryptString(dek, JSON.stringify(rest))
  });
}

export async function deleteMedEntity(table: string, id: string): Promise<void> {
  if (table === 'medSummary') { await db.medSummary.delete(id); return; }
  await (db as unknown as { [k: string]: { delete: (i: string) => Promise<void> } })[table].delete(id);
}

/* ===== التذكيرات ===== */

export async function saveReminder(dek: CryptoKey, r: StoredReminder): Promise<void> {
  await db.reminders.put({ id: r.id, e: await encryptString(dek, JSON.stringify(r)) });
}

export async function deleteReminder(id: string): Promise<void> {
  await db.reminders.delete(id);
}

/* ===== المرفقات ===== */

export async function putAttachment(
  dek: CryptoKey,
  file: File,
  ownerType: AttachmentMeta['ownerType'],
  ownerId: string
): Promise<AttachmentMeta> {
  const id = makeId();
  const buf = await file.arrayBuffer();
  const { iv, ct } = await encryptBytes(dek, buf);
  const name = await encryptString(dek, file.name);
  await db.attachmentData.put({ id, eIv: toB64(iv), eData: ct });
  await db.attachments.put({
    id,
    ownerType,
    ownerId,
    mime: file.type || 'application/octet-stream',
    size: buf.byteLength,
    createdAt: nowISO(),
    eName: name
  });
  return { id, ownerType, ownerId, mime: file.type || 'application/octet-stream', size: buf.byteLength, createdAt: nowISO(), name: file.name };
}

export async function getAttachmentBlob(dek: CryptoKey, id: string): Promise<{ blob: Blob; name: string } | null> {
  const meta = await db.attachments.get(id);
  const data = await db.attachmentData.get(id);
  if (!meta || !data) return null;
  const name = await decryptString(dek, meta.eName);
  const bytes = await decryptBytes(dek, fromB64(data.eIv), data.eData);
  return { blob: new Blob([bytes], { type: meta.mime }), name };
}

export async function deleteAttachment(id: string): Promise<void> {
  await db.attachments.delete(id);
  await db.attachmentData.delete(id);
}

/* ===== تحميل كل البيانات في الذاكرة (بعد الفتح) ===== */

export async function loadAllData(dek: CryptoKey, settings: AppSettings): Promise<AppData> {
  const personRecs = await db.persons.toArray();
  const persons = await Promise.all(personRecs.map((r) => toPerson(dek, r)));

  const marriageRecs = await db.marriages.toArray();
  const marriages: Marriage[] = await Promise.all(
    marriageRecs.map(async (r) => ({
      id: r.id,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      spouseA: r.spouseA,
      spouseB: r.spouseB,
      status: r.status,
      date: r.date,
      place: r.place,
      divorceDate: r.divorceDate,
      notes: r.eNotes ? await decryptString(dek, r.eNotes) : undefined
    }))
  );

  const links = await db.parentLinks.toArray();

  const loadTable = async <T>(table: string): Promise<T[]> => {
    const recs = await (db as unknown as { [k: string]: { toArray: () => Promise<MedRec[]> } })[table].toArray();
    return Promise.all(
      recs.map(async (r) => {
        const parsed = JSON.parse(await decryptString(dek, r.e)) as Record<string, unknown>;
        const base: Record<string, unknown> = { id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt };
        if (table !== 'doctors') base.personId = r.personId;
        return { ...parsed, ...base } as T;
      })
    );
  };

  const summaryRecs = await db.medSummary.toArray();
  const medSummary: MedSummary[] = [];
  for (const r of summaryRecs) {
    const parsed = JSON.parse(await decryptString(dek, r.e)) as Partial<MedSummary>;
    medSummary.push({ personId: r.personId, updatedAt: r.updatedAt, ...parsed });
  }

  const reminderRecs = await db.reminders.toArray();
  const reminders: StoredReminder[] = await Promise.all(
    reminderRecs.map(async (r) => JSON.parse(await decryptString(dek, r.e)) as StoredReminder)
  );

  const attachmentRecs = await db.attachments.toArray();
  const attachments: AttachmentMeta[] = await Promise.all(
    attachmentRecs.map(async (a) => ({
      id: a.id,
      ownerType: a.ownerType,
      ownerId: a.ownerId,
      mime: a.mime,
      size: a.size,
      createdAt: a.createdAt,
      name: await decryptString(dek, a.eName)
    }))
  );

  return {
    persons,
    marriages,
    links,
    medical: {
      medSummary,
      conditions: await loadTable<Condition>('conditions'),
      medications: await loadTable<Medication>('medications'),
      allergies: await loadTable<Allergy>('allergies'),
      surgeries: await loadTable<Surgery>('surgeries'),
      doctors: await loadTable<Doctor>('doctors'),
      visits: await loadTable<Visit>('visits'),
      tests: await loadTable<TestResult>('tests'),
      vaccinations: await loadTable<Vaccination>('vaccinations'),
      medNotes: await loadTable<MedicalNote>('medNotes'),
      familyHistory: await loadTable<FamilyHistory>('familyHistory')
    },
    reminders,
    attachments,
    settings
  };
}

/* مسح كل شيء — للبدء من جديد أو المسح بعد المحاولات */
export async function wipeEverything(): Promise<void> {
  await db.delete();
}

/* استعادة نسخة احتياطية: استبدال كامل بعد معاينة وتأكيد.
   بيانات النسخة بيتشفروا تاني بمفتاح الجهاز الحالي — الرقم السري القديم مش بيتنفذ. */
export async function restoreBackup(dek: CryptoKey, payload: {
  data: {
    persons: Person[];
    marriages: Marriage[];
    links: ParentLink[];
    medical: AppData['medical'];
    reminders: StoredReminder[];
    attachments: { id: string; ownerType: string; ownerId: string; mime: string; size: number; createdAt: string; name: string; dataB64: string }[];
    settings: AppSettings;
  };
}): Promise<void> {
  await wipeEverything();
  const d = payload.data;
  for (const p of d.persons) {
    await savePerson(dek, { ...p, createdAt: p.createdAt || nowISO() });
  }
  for (const m of d.marriages) {
    await saveMarriage(dek, { ...m, createdAt: m.createdAt || nowISO() });
  }
  for (const l of d.links) {
    await saveLink({ ...l, createdAt: l.createdAt || nowISO() });
  }
  const med = d.medical;
  for (const s of med.medSummary ?? []) await saveMedSummary(dek, s);
  const tables: [string, { id: string; personId?: string }[]][] = [
    ['conditions', med.conditions], ['medications', med.medications], ['allergies', med.allergies],
    ['surgeries', med.surgeries], ['doctors', med.doctors], ['visits', med.visits],
    ['tests', med.tests], ['vaccinations', med.vaccinations], ['medNotes', med.medNotes],
    ['familyHistory', med.familyHistory]
  ];
  for (const [table, list] of tables) {
    for (const entity of list ?? []) {
      await saveMedEntity(dek, table, entity as never);
    }
  }
  for (const r of d.reminders ?? []) {
    await saveReminder(dek, { ...r, createdAt: r.createdAt || nowISO() });
  }
  for (const a of d.attachments ?? []) {
    const bytes = Uint8Array.from(atob(a.dataB64), (c) => c.charCodeAt(0));
    const { iv, ct } = await encryptBytes(dek, bytes.buffer);
    await db.attachmentData.put({ id: a.id, eIv: toB64(iv), eData: ct });
    await db.attachments.put({
      id: a.id,
      ownerType: a.ownerType as AttachmentMeta['ownerType'],
      ownerId: a.ownerId,
      mime: a.mime,
      size: a.size,
      createdAt: a.createdAt || nowISO(),
      eName: await encryptString(dek, a.name)
    });
  }
  if (d.settings) {
    await saveSettings({ ...d.settings });
  }
}

export { getSettings };
