/* النسخة الاحتياطية: ملف واحد مشفر بكلمة سر — PBKDF2 ثم AES-GCM، ورأس فيه الإصدار والملح والـ IV.
   مفيش نسخة غير مشفرة، ومفيش بيانات حساسة في الرأس (أعداد بس). */
import { AppData, nowISO } from '../types';
import { decryptString, deriveKek, encryptString, fromB64, randomBytes, sha256Hex, toB64 } from '../db/crypto';
import { db } from '../db/db';

export const BACKUP_MAGIC = 'FKB1';
export const BACKUP_VERSION = 1;

export interface BackupPayload {
  app: 'family-book';
  version: number;
  exportedAt: string;
  data: {
    persons: AppData['persons'];
    marriages: AppData['marriages'];
    links: AppData['links'];
    medical: AppData['medical'];
    reminders: AppData['reminders'];
    attachments: {
      id: string;
      ownerType: string;
      ownerId: string;
      mime: string;
      size: number;
      createdAt: string;
      name: string;
      dataB64: string; // بايتات مفكوكة التشفير وقت التصدير — والملف كله متشفر بكلمة السر
    }[];
    settings: AppData['settings'];
  };
  counts: {
    persons: number;
    marriages: number;
    links: number;
    conditions: number;
    medications: number;
    allergies: number;
    visits: number;
    vaccinations: number;
    attachments: number;
    reminders: number;
  };
}

export async function buildBackupPayload(data: AppData, dek: CryptoKey): Promise<BackupPayload> {
  const attRecs = await db.attachments.toArray();
  const attachments: BackupPayload['data']['attachments'] = [];
  for (const meta of attRecs) {
    const dataRec = await db.attachmentData.get(meta.id);
    if (!dataRec) continue;
    /* فك تشفير المرفق بالمفتاح الحالي عشان يتحفظ في النسخة — النسخة نفسها مشفرة بكلمة سرها */
    const { decryptBytes } = await import('../db/crypto');
    const bytes = await decryptBytes(dek, fromB64(dataRec.eIv), dataRec.eData);
    attachments.push({
      id: meta.id,
      ownerType: meta.ownerType,
      ownerId: meta.ownerId,
      mime: meta.mime,
      size: meta.size,
      createdAt: meta.createdAt,
      name: await decryptString(dek, meta.eName),
      dataB64: toB64(new Uint8Array(bytes))
    });
  }
  return {
    app: 'family-book',
    version: BACKUP_VERSION,
    exportedAt: nowISO(),
    data: {
      persons: data.persons,
      marriages: data.marriages,
      links: data.links,
      medical: data.medical,
      reminders: data.reminders,
      attachments,
      settings: { ...data.settings }
    },
    counts: {
      persons: data.persons.length,
      marriages: data.marriages.length,
      links: data.links.length,
      conditions: data.medical.conditions.length,
      medications: data.medical.medications.length,
      allergies: data.medical.allergies.length,
      visits: data.medical.visits.length,
      vaccinations: data.medical.vaccinations.length,
      attachments: attachments.length,
      reminders: data.reminders.length
    }
  };
}

/* بناء الملف المشفر: MAGIC + رأس JSON + نص مشفر */
export async function encryptBackup(payload: BackupPayload, password: string): Promise<Blob> {
  const json = JSON.stringify(payload);
  const salt = randomBytes(16);
  const kek = await deriveKek(password, salt, 600_000);
  const enc = await encryptString(kek, json);
  const hash = await sha256Hex(enc);
  const header = { v: BACKUP_VERSION, salt: toB64(salt), iter: 600_000, hash, when: payload.exportedAt, meta: payload.counts };
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const magicBytes = new TextEncoder().encode(BACKUP_MAGIC);
  const all = new Uint8Array(magicBytes.length + headerBytes.length + new TextEncoder().encode(enc).length);
  all.set(magicBytes, 0);
  all.set(headerBytes, magicBytes.length);
  all.set(new TextEncoder().encode(enc), magicBytes.length + headerBytes.length);
  return new Blob([all], { type: 'application/octet-stream' });
}

export interface BackupPreview {
  counts: BackupPayload['counts'];
  exportedAt: string;
}

/* فك تشفير الملف ومعاينة محتواه قبل الاستعادة — مع فحص سلامة */
export async function decryptBackup(file: File, password: string): Promise<BackupPayload> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const magic = new TextDecoder().decode(buf.slice(0, 4));
  if (magic !== BACKUP_MAGIC) throw new Error('الملف ده مش نسخة احتياطية من دفتر العائلة');
  /* الرأس: أول JSON متوازن بعد الـ magic مباشرة، وبعده النص المشفر */
  const firstBrace = buf.indexOf(0x7b);
  if (firstBrace < 4) throw new Error('الملف تالف');
  let depth = 0;
  let headerEnd = -1;
  for (let i = firstBrace; i < buf.length; i++) {
    if (buf[i] === 0x7b) depth++;
    if (buf[i] === 0x7d) { depth--; if (depth === 0) { headerEnd = i + 1; break; } }
  }
  if (headerEnd < 0) throw new Error('الملف تالف');
  const header = JSON.parse(new TextDecoder().decode(buf.slice(firstBrace, headerEnd))) as {
    v: number; salt: string; iter: number; hash: string; when: string; meta?: BackupPayload['counts'];
  };
  if (header.v > BACKUP_VERSION) throw new Error('النسخة من إصدار أحدث — حدّث التطبيق الأول');
  const encText = new TextDecoder().decode(buf.slice(headerEnd));
  const integrity = await sha256Hex(encText);
  if (integrity !== header.hash) throw new Error('فحص السلامة فشل — الملف اتغير أو تالف');
  const kek = await deriveKek(password, fromB64(header.salt), header.iter);
  const json = await decryptString(kek, encText);
  const payload = JSON.parse(json) as BackupPayload;
  if (payload.app !== 'family-book') throw new Error('الملف ده مش نسخة احتياطية من دفتر العائلة');
  return payload;
}

export function backupFileName(): string {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `family-book-backup-${d}.fbk`;
}

/* تنزيل النسخة */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
