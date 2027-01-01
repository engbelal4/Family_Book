// دعم WebCrypto داخل اختبارات Node
import { webcrypto } from 'node:crypto';

if (!(globalThis.crypto as unknown as Crypto)?.subtle) {
  (globalThis as unknown as { crypto: Crypto }).crypto = webcrypto as unknown as Crypto;
}
