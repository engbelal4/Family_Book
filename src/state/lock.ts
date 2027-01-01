/* الجلسة والقفل — المفتاح في الذاكرة أثناء الفتح بس، والمحاولات الخاطئة بتأخير متزايد محفوظ في التخزين
   (ما يتصفرش بإعادة تحميل الصفحة). مفيش «نسيت الرقم السري»: الاسترجاع الوحيد نسخة احتياطية وكلمة سرها. */
import {
  createVault, unlockWithPin, unlockWithPrfKey, prfDeriveKek, wrapForPrf,
  createPrfCredential, deviceSupportsPlatformAuthenticator, deriveKek, importDek,
  type Vault, type UnlockedKey
} from '../db/crypto';
import { getSettings, getVault, saveSettings, saveVault } from '../db/db';
import { AppSettings, DEFAULT_SETTINGS } from '../types';

const LS_ATTEMPTS = 'familyBook:attempts';
const LS_PREFIX = 'familyBook:';

export type LockStatus = 'boot' | 'setup' | 'locked' | 'unlocked';

let status: LockStatus = 'boot';
let session: UnlockedKey | null = null;
let settings: AppSettings = { ...DEFAULT_SETTINGS };
const listeners = new Set<() => void>();

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const l of listeners) l();
}

export function getStatus(): LockStatus {
  return status;
}

export function isUnlocked(): boolean {
  return status === 'unlocked' && session != null;
}

export function getDek(): CryptoKey | null {
  return session?.dek ?? null;
}

function getRaw(): Uint8Array | null {
  return session?.raw ?? null;
}

/* ===== المحاولات والتأخير المتزايد ===== */

interface Attempts {
  fails: number;
  until: number;
}

function loadAttempts(): Attempts {
  try {
    const raw = localStorage.getItem(LS_ATTEMPTS);
    if (raw) return JSON.parse(raw) as Attempts;
  } catch { /* تجاهل */ }
  return { fails: 0, until: 0 };
}

function saveAttempts(a: Attempts) {
  localStorage.setItem(LS_ATTEMPTS, JSON.stringify(a));
}

export function remainingLockSeconds(): number {
  const a = loadAttempts();
  if (!a.until) return 0;
  return Math.max(0, Math.ceil((a.until - Date.now()) / 1000));
}

function registerFail(): Attempts {
  const a = loadAttempts();
  a.fails += 1;
  /* تأخير متزايد: 1، 2، 4، 8 … لحد 5 دقايق */
  const delayMs = Math.min(1000 * Math.pow(2, a.fails - 1), 5 * 60 * 1000);
  a.until = Date.now() + delayMs;
  saveAttempts(a);
  return a;
}

function clearAttempts() {
  localStorage.removeItem(LS_ATTEMPTS);
}

/* مسح بعد 10 محاولات — مقفول افتراضيا، ولا يتفعل إلا بموافقة صريحة مع تحذير إنه نهائي */
async function maybeWipe(): Promise<boolean> {
  if (!settings.wipeAfterTries) return false;
  const a = loadAttempts();
  if (a.fails >= 10) {
    await wipeLocal();
    return true;
  }
  return false;
}

export async function wipeLocal(): Promise<void> {
  const { wipeEverything } = await import('../db/repo');
  await wipeEverything();
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(LS_PREFIX)) keys.push(k);
  }
  for (const k of keys) localStorage.removeItem(k);
}

/* ===== التشغيل والفتح ===== */

export async function bootLock(): Promise<LockStatus> {
  const s = await getSettings();
  settings = { ...DEFAULT_SETTINGS, ...(s ?? {}) };
  const vault = await getVault();
  status = vault ? 'locked' : 'setup';
  emit();
  return status;
}

export async function setupPin(pin: string): Promise<void> {
  const { vault, key } = await createVault(pin);
  await saveVault(vault);
  session = key;
  settings.onboardingDone = true;
  await saveSettings(settings);
  status = 'unlocked';
  emit();
}

export async function changePin(currentPin: string, newPin: string): Promise<void> {
  const vault = await getVault();
  if (!vault) throw new Error('مفيش قفل مفعل');
  const key = await unlockWithPin(currentPin, vault);
  /* نعيد لف نفس بايتات المفتاح برقم سري جديد وملح جديد — تصدير البصمة يتلغي */
  const { wrapWithPin } = await import('./pinwrap');
  const { salt, wrapped, iter } = await wrapWithPin(newPin, vault, key.raw);
  await saveVault({ ...vault, salt, wrappedDek: wrapped, iter, prfCredId: undefined, wrappedDekPrf: undefined, prfUiOnly: false, wrappedDekUi: undefined });
  session = key;
  emit();
}

export async function unlock(pin: string): Promise<void> {
  const wait = remainingLockSeconds();
  if (wait > 0) throw new Error(`استنى ${wait} ثانية قبل المحاولة التانية`);
  const vault = await getVault();
  if (!vault) throw new Error('مفيش قفل مفعل');
  try {
    const key = await unlockWithPin(pin, vault);
    session = key;
    clearAttempts();
    status = 'unlocked';
    emit();
  } catch (e) {
    const a = registerFail();
    const wiped = await maybeWipe();
    if (wiped) {
      status = 'setup';
      emit();
      throw new Error('امسحنا كل البيانات بعد 10 محاولات غلط، زي ما فعّلت الخيار. ابدأ من جديد أو استعيد نسخة احتياطية.');
    }
    throw new Error(
      `الرقم غلط (${a.fails}/10). ${remainingLockSeconds() > 0 ? `استنى ${remainingLockSeconds()} ثانية` : 'جرّب تاني'}`
    );
  }
}

export async function tryUnlockPrf(): Promise<boolean> {
  const vault = await getVault();
  if (!vault?.prfCredId || !vault.wrappedDekPrf) return false;
  const kek = await prfDeriveKek(vault.prfCredId);
  if (!kek) return false;
  const key = await unlockWithPrfKey(kek, vault);
  session = key;
  clearAttempts();
  status = 'unlocked';
  emit();
  return true;
}

/* فتح ببصمة الواجهة بس — أضعف: المفتاح بيتخزن ملفوف بمفتاح ثابت مش سري */
export async function tryUnlockUi(): Promise<boolean> {
  const vault = await getVault();
  if (!vault?.prfUiOnly) return false;
  try {
    const uiKek = await deriveKek('family-book-ui-unlock', new Uint8Array(16), 100_000);
    const { wrappedDekUi } = vault as Vault & { wrappedDekUi?: string };
    if (!wrappedDekUi) return false;
    const [ivB64, dataB64] = wrappedDekUi.split('.');
    const { fromB64: fb } = await import('../db/crypto');
    const raw = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fb(ivB64) as unknown as BufferSource },
      uiKek,
      fb(dataB64) as unknown as BufferSource
    );
    const dek = await importDek(new Uint8Array(raw));
    session = { dek, raw: new Uint8Array(raw) };
    clearAttempts();
    status = 'unlocked';
    emit();
    return true;
  } catch {
    return false;
  }
}

export function lock(): void {
  if (session) {
    session.raw.fill(0); /* مسح بايتات المفتاح من الذاكرة */
    session = null;
  }
  status = 'locked';
  emit();
}

/* ===== البصمة ===== */

export async function prfSupported(): Promise<boolean> {
  return await deviceSupportsPlatformAuthenticator();
}

export async function enablePrf(): Promise<'prf' | 'ui-only-unavailable' | 'failed'> {
  if (!session || !getRaw()) return 'failed';
  const cred = await createPrfCredential('دفتر العائلة');
  if (!cred) return 'failed';
  const kek = await prfDeriveKek(cred.credIdB64);
  const vault = await getVault();
  if (!vault) return 'failed';
  if (kek) {
    /* PRF مدعوم: البصمة بيلف منها مفتاح حقيقي */
    const wrapped = await wrapForPrf(kek, session.raw);
    await saveVault({ ...vault, prfCredId: cred.credIdB64, wrappedDekPrf: wrapped, prfUiOnly: false });
    return 'prf';
  }
  return 'ui-only-unavailable';
}

export async function enableUiOnly(): Promise<void> {
  if (!session) throw new Error('افتح بالمفتاح الأول');
  const uiKek = await deriveKek('family-book-ui-unlock', new Uint8Array(16), 100_000);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    uiKek,
    session.raw as unknown as BufferSource
  );
  const { toB64: tb } = await import('../db/crypto');
  const vault = await getVault();
  if (!vault) return;
  await saveVault({ ...vault, prfUiOnly: true, wrappedDekUi: tb(iv) + '.' + tb(new Uint8Array(ct)), prfCredId: undefined, wrappedDekPrf: undefined });
}

export async function disablePrf(): Promise<void> {
  const vault = await getVault();
  if (!vault) return;
  const { wrappedDekUi, prfUiOnly, ...rest } = vault as Vault & { wrappedDekUi?: string };
  void wrappedDekUi; void prfUiOnly;
  await saveVault({ ...rest, prfCredId: undefined, wrappedDekPrf: undefined, prfUiOnly: false });
}

export function currentSettings(): AppSettings {
  return settings;
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<void> {
  settings = { ...settings, ...patch };
  await saveSettings(settings);
  emit();
}
