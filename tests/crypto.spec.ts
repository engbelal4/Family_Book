import { describe, expect, it } from 'vitest';
import {
  createVault, unlockWithPin, encryptString, decryptString, encryptBytes, decryptBytes, sha256Hex
} from '../src/db/crypto';

describe('التشفير على الجهاز', () => {
  it('إنشاء الخزنة وفتحها بنفس الرقم', async () => {
    const { vault, key } = await createVault('123456');
    const unlocked = await unlockWithPin('123456', vault);
    const plain = 'اختبار التشفير';
    const enc = await encryptString(key.dek, plain);
    expect(enc.startsWith('enc:v1:')).toBe(true);
    expect(await decryptString(unlocked.dek, enc)).toBe(plain);
  });

  it('رقم غلط: بيرفض وما بيرجع مفتاح', async () => {
    const { vault } = await createVault('123456');
    await expect(unlockWithPin('111111', vault)).rejects.toThrow('الرقم السري غلط');
  });

  it('الرقم غلط 3 مرات متتالية: كل مرة رفض', async () => {
    const { vault } = await createVault('999999');
    for (let i = 0; i < 3; i++) {
      await expect(unlockWithPin('000000', vault)).rejects.toThrow();
    }
    await expect(unlockWithPin('999999', vault)).resolves.toBeTruthy();
  });

  it('تشغيل المرفقات: تشفير وفك بايتات', async () => {
    const { key } = await createVault('1234');
    const bytes = new Uint8Array([1, 2, 3, 4, 5, 200, 255]);
    const { iv, ct } = await encryptBytes(key.dek, bytes.buffer.slice(0) as ArrayBuffer);
    const back = new Uint8Array(await decryptBytes(key.dek, iv, ct));
    expect(Array.from(back)).toEqual(Array.from(bytes));
  });

  it('بصمة السلامة SHA-256 ثابتة', async () => {
    const h1 = await sha256Hex('دفتر');
    const h2 = await sha256Hex('دفتر');
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });
});
