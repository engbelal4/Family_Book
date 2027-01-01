/* إعادة لف مفتاح البيانات برقم سري جديد — نفس المفتاح، لفة جديدة وملح جديد */
import { deriveKek, randomBytes, toB64, PBKDF2_ITER, type Vault } from '../db/crypto';

export async function wrapWithPin(
  pin: string,
  _vault: Vault,
  raw: Uint8Array
): Promise<{ salt: string; wrapped: string; iter: number }> {
  const salt = randomBytes(16);
  const iter = _vault.iter || PBKDF2_ITER;
  const kek = await deriveKek(pin, salt, iter);
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    kek,
    raw as unknown as BufferSource
  );
  return { salt: toB64(salt), wrapped: toB64(iv) + '.' + toB64(new Uint8Array(ct)), iter };
}
