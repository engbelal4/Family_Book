import { describe, expect, it } from 'vitest';
import { encryptBackup, decryptBackup, buildBackupPayload, BACKUP_MAGIC, BACKUP_VERSION } from '../src/engine/backup';
import { AppData, Person, Marriage, nowISO, DEFAULT_SETTINGS } from '../src/types';

function person(id: string): Person {
  return {
    id, createdAt: nowISO(), updatedAt: nowISO(), firstName: id, gender: 'male',
    lifeStatus: 'alive', phones: [{ label: 'mobile', number: '0100000000', primary: true }],
    customFields: [], consentMedical: 'unknown', confidentiality: 'normal'
  };
}

function appData(): AppData {
  return {
    persons: [person('a'), person('b'), person('c')],
    marriages: [{ id: 'm1', createdAt: nowISO(), updatedAt: nowISO(), spouseA: 'a', spouseB: 'b', status: 'active' }],
    links: [],
    medical: { medSummary: [], conditions: [], medications: [], allergies: [], surgeries: [], doctors: [], visits: [], tests: [], vaccinations: [], medNotes: [], familyHistory: [] },
    reminders: [], attachments: [],
    settings: { ...DEFAULT_SETTINGS, onboardingDone: true }
  };
}

async function blobToBytes(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

describe('النسخة الاحتياطية المشفرة', () => {
  it('تصدير واستيراد بنفس كلمة السر', async () => {
    const payload = buildBackupPayloadLite();
    const blob = await encryptBackup(payload, 'كلمة-سر');
    const bytes = await blobToBytes(blob);
    const file = new File([bytes], 'backup.fbk');
    const restored = await decryptBackup(file, 'كلمة-سر');
    expect(restored.counts.persons).toBe(3);
    expect(restored.data.persons[0].firstName).toBe('a');
    expect(restored.data.persons[0].phones[0].number).toBe('0100000000');
  });

  it('كلمة سر غلط: بيرفض', async () => {
    const payload = buildBackupPayloadLite();
    const blob = await encryptBackup(payload, 'كلمة-سر');
    const file = new File([await blobToBytes(blob)], 'backup.fbk');
    await expect(decryptBackup(file, 'غلط')).rejects.toThrow();
  });

  it('ملف مش نسخة احتياطية: بيرفض', async () => {
    const file = new File([new TextEncoder().encode('أي حاجة')], 'x.fbk');
    await expect(decryptBackup(file, 'x')).rejects.toThrow('مش نسخة احتياطية');
  });

  it('فحص السلامة: أي تعديل في الملف بيفشل', async () => {
    const payload = buildBackupPayloadLite();
    const blob = await encryptBackup(payload, 'pass123');
    const bytes = await blobToBytes(blob);
    /* تعديل بايت في النهاية */
    bytes[bytes.length - 2] ^= 0x01;
    const file = new File([bytes], 'backup.fbk');
    await expect(decryptBackup(file, 'pass123')).rejects.toThrow();
  });

  it('الرأس فيه أعداد بس (مفيش بيانات حساسة)', async () => {
    const payload = buildBackupPayloadLite();
    const blob = await encryptBackup(payload, 'pass123');
    const bytes = await blobToBytes(blob);
    const text = new TextDecoder().decode(bytes.slice(0, 400));
    expect(text.startsWith(BACKUP_MAGIC)).toBe(true);
    /* الرأس JSON — ما فيهش أسماء ولا أرقام */
    expect(text).not.toContain('0100000000');
    expect(text).not.toContain('"firstName"');
    expect(payload.version).toBe(BACKUP_VERSION);
  });
});

/* نسخة خفيفة من buildBackupPayload من غير مرفقات — نفس المنطق الأساسي */
function buildBackupPayloadLite() {
  const d = appData();
  return {
    app: 'family-book' as const,
    version: BACKUP_VERSION,
    exportedAt: nowISO(),
    data: { persons: d.persons, marriages: d.marriages, links: d.links, medical: d.medical, reminders: d.reminders, attachments: [], settings: d.settings },
    counts: { persons: d.persons.length, marriages: d.marriages.length, links: 0, conditions: 0, medications: 0, allergies: 0, visits: 0, vaccinations: 0, attachments: 0, reminders: 0 }
  };
}
