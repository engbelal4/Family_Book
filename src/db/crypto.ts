/* تشفير على الجهاز: الرقم السري → PBKDF2-SHA256 (600 ألف دورة) → مفتاح بيلف مفتاح بيانات عشوائي (DEK) بـ AES-GCM.
   يعني الرقم السري مش شاشة قفل وبس: من غيره البيانات الحساسة نص مش مقروء.
   الـ DEK بيفضل في الذاكرة بس وقت الفتح، وبايتاته الخام بتتمسح مع القفل. */
export const PBKDF2_ITER = 600_000;

const te = new TextEncoder();
const td = new TextDecoder();

function subtle(): SubtleCrypto {
  const c = globalThis.crypto as Crypto;
  if (!c?.subtle) throw new Error('التشفير مش متاح في المتصفح ده');
  return c.subtle;
}

export function toB64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function fromB64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  (globalThis.crypto as Crypto).getRandomValues(out);
  return out;
}

/* الاشتقاف من الرقم السري */
export async function deriveKek(pin: string, salt: Uint8Array, iter = PBKDF2_ITER): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', te.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations: iter, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface Vault {
  salt: string; // b64
  iter: number;
  wrappedDek: string; // ivB64.ctB64
  check: string; // enc:v1:...
  prfCredId?: string;
  wrappedDekPrf?: string; // ivB64.ctB64 ملفوف بمفتاح البصمة
  prfUiOnly?: boolean; // بصمة واجهة بس (أضعف — المفتاح متخزن بمفتاح ثابت مش سري)
  wrappedDekUi?: string; // ivB64.ctB64 لبصمة الواجهة
}

const CHECK_TEXT = 'family-book-check-v1';

export async function importDek(bytes: Uint8Array): Promise<CryptoKey> {
  return subtle().importKey('raw', bytes as unknown as BufferSource, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt', 'decrypt'
  ]);
}

export interface UnlockedKey {
  dek: CryptoKey;
  raw: Uint8Array; // بتتمسح مع القفل
}

async function makeCheck(dek: CryptoKey): Promise<string> {
  return encryptString(dek, CHECK_TEXT);
}

export async function createVault(pin: string): Promise<{ vault: Vault; key: UnlockedKey }> {
  const salt = randomBytes(16);
  const dekBytes = randomBytes(32);
  const kek = await deriveKek(pin, salt);
  const wrapped = await wrapWithKek(kek, dekBytes);
  const dek = await importDek(dekBytes);
  return {
    vault: { salt: toB64(salt), iter: PBKDF2_ITER, wrappedDek: wrapped, check: await makeCheck(dek) },
    key: { dek, raw: dekBytes }
  };
}

async function wrapWithKek(kek: CryptoKey, dekBytes: Uint8Array): Promise<string> {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    kek,
    dekBytes as unknown as BufferSource
  );
  return toB64(iv) + '.' + toB64(new Uint8Array(ct));
}

async function unwrapWithKek(kek: CryptoKey, wrapped: string): Promise<Uint8Array> {
  const [ivB64, dataB64] = wrapped.split('.');
  const raw = await subtle().decrypt(
    { name: 'AES-GCM', iv: fromB64(ivB64) as unknown as BufferSource },
    kek,
    fromB64(dataB64) as unknown as BufferSource
  );
  return new Uint8Array(raw);
}

/* فتح الخزنة بالرقم السري — بترجع خطأ واضح لو غلط */
export async function unlockWithPin(pin: string, vault: Vault): Promise<UnlockedKey> {
  const kek = await deriveKek(pin, fromB64(vault.salt), vault.iter);
  let raw: Uint8Array;
  try {
    raw = await unwrapWithKek(kek, vault.wrappedDek);
  } catch {
    throw new Error('الرقم السري غلط');
  }
  const dek = await importDek(raw);
  const check = await decryptString(dek, vault.check);
  if (check !== CHECK_TEXT) throw new Error('الرقم السري غلط');
  return { dek, raw };
}

/* لف نفس الـ DEK بمفتاح البصمة — بيتنفذ والمفتاح مفتوح */
export async function wrapForPrf(kek: CryptoKey, raw: Uint8Array): Promise<string> {
  return wrapWithKek(kek, raw);
}

export async function unlockWithPrfKey(kek: CryptoKey, vault: Vault): Promise<UnlockedKey> {
  if (!vault.wrappedDekPrf) throw new Error('البصمة مش مفعلة');
  const raw = await unwrapWithKek(kek, vault.wrappedDekPrf);
  const dek = await importDek(raw);
  const check = await decryptString(dek, vault.check);
  if (check !== CHECK_TEXT) throw new Error('فش فتح البصمة');
  return { dek, raw };
}

/* تشفير نص — للحقول الحساسة */
export async function encryptString(dek: CryptoKey, plain: string): Promise<string> {
  if (plain == null) return '';
  const iv = randomBytes(12);
  const ct = await subtle().encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    dek,
    te.encode(plain) as unknown as BufferSource
  );
  return `enc:v1:${toB64(iv)}:${toB64(new Uint8Array(ct))}`;
}

export async function decryptString(dek: CryptoKey, enc: string | undefined): Promise<string> {
  if (!enc) return '';
  if (!enc.startsWith('enc:v1:')) return enc;
  try {
    const [, , ivB64, ctB64] = enc.split(':');
    const plain = await subtle().decrypt(
      { name: 'AES-GCM', iv: fromB64(ivB64) as unknown as BufferSource },
      dek,
      fromB64(ctB64) as unknown as BufferSource
    );
    return td.decode(plain);
  } catch {
    return '';
  }
}

/* تشفير بايتات — للمرفقات والصور */
export async function encryptBytes(dek: CryptoKey, data: ArrayBuffer): Promise<{ iv: Uint8Array; ct: ArrayBuffer }> {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv: iv as unknown as BufferSource }, dek, data);
  return { iv, ct };
}

export async function decryptBytes(dek: CryptoKey, iv: Uint8Array, ct: ArrayBuffer): Promise<ArrayBuffer> {
  return subtle().decrypt({ name: 'AES-GCM', iv: iv as unknown as BufferSource }, dek, ct);
}

export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === 'string' ? te.encode(data) : data;
  const digest = await subtle().digest('SHA-256', bytes as unknown as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* ===== البصمة (WebAuthn مع امتداد PRF) ===== */

export function canUsePrf(): boolean {
  try {
    const p = (window as unknown as { PublicKeyCredential?: { isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean> } }).PublicKeyCredential;
    return !!p?.isUserVerifyingPlatformAuthenticatorAvailable;
  } catch {
    return false;
  }
}

export async function deviceSupportsPlatformAuthenticator(): Promise<boolean> {
  try {
    const p = (window as unknown as { PublicKeyCredential?: { isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean> } }).PublicKeyCredential;
    if (!p?.isUserVerifyingPlatformAuthenticatorAvailable) return false;
    return await p.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function createPrfCredential(userDisplayName: string): Promise<{ credIdB64: string } | null> {
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32) as unknown as BufferSource,
        rp: { name: 'دفتر العائلة' },
        user: {
          id: randomBytes(16) as unknown as BufferSource,
          name: 'family-book-user',
          displayName: userDisplayName
        },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
        extensions: { prf: { eval: { first: te.encode('family-book-prf-v1') as unknown as BufferSource } } }
      }
    })) as PublicKeyCredential | null;
    if (!cred) return null;
    return { credIdB64: toB64(new Uint8Array(cred.rawId)) };
  } catch {
    return null;
  }
}

/* محاولة اشتقاق مفتاح من البصمة — بترجع null لو الجهاز/المتصفح مش بيدعم PRF */
export async function prfDeriveKek(credIdB64: string): Promise<CryptoKey | null> {
  try {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32) as unknown as BufferSource,
        allowCredentials: [{ id: fromB64(credIdB64) as unknown as BufferSource, type: 'public-key' }],
        userVerification: 'required',
        extensions: { prf: { eval: { first: te.encode('family-book-prf-v1') as unknown as BufferSource } } }
      }
    })) as PublicKeyCredential | null;
    if (!assertion) return null;
    const ext = (assertion.getClientExtensionResults() as unknown as { prf?: { results?: { first?: ArrayBuffer } } }).prf;
    const bits = ext?.results?.first;
    if (!bits) return null;
    return subtle().importKey('raw', bits, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  } catch {
    return null;
  }
}
