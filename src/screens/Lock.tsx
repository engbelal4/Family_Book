/* شاشة القفل — الرقم السري، مع تأخير متزايد بعد المحاولات الغلط، وزر بصمة لو مفعلة */
import React, { useEffect, useState } from 'react';
import * as lock from '../state/lock';
import { IconFingerprint, IconLock } from '../ui/icons';

export function LockScreen() {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [waitLeft, setWaitLeft] = useState(lock.remainingLockSeconds());
  const [prfAvailable, setPrfAvailable] = useState(false);
  const [prfUiAvailable, setPrfUiAvailable] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setWaitLeft(lock.remainingLockSeconds()), 1000);
    (async () => {
      const { getVault } = await import('../db/db');
      const vault = await getVault();
      setPrfAvailable(!!vault?.prfCredId);
      setPrfUiAvailable(!!vault?.prfUiOnly);
    })();
    return () => clearInterval(t);
  }, []);

  const tryUnlock = async (value: string) => {
    setBusy(true);
    setError('');
    try {
      await lock.unlock(value);
    } catch (e) {
      setError((e as Error).message);
      setWaitLeft(lock.remainingLockSeconds());
    } finally {
      setBusy(false);
      setPin('');
    }
  };

  const press = (d: string) => {
    if (busy || waitLeft > 0) return;
    const next = (pin + d).slice(0, 12);
    setPin(next);
    if (next.length >= 4 && next.length === pin.length + 1) {
      /* بنفتح تلقائي أول ما يوصل 4 — أو المستخدم يدوس السهم */
    }
  };

  const submit = () => {
    if (pin.length >= 4) tryUnlock(pin);
  };

  const tryPrf = async () => {
    setBusy(true);
    try {
      const ok = (await lock.tryUnlockPrf()) || (await lock.tryUnlockUi());
      if (!ok) setError('البصمة متتشافتش — جرب بالرقم السري');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-sm mx-auto min-h-dvh flex flex-col justify-center p-6">
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-brand-700 text-white mb-4">
          <IconLock className="w-10 h-10" />
        </div>
        <h1 className="text-2xl font-extrabold">دفتر العائلة مقفول</h1>
        <p className="text-slate-500 mt-1">اكتب الرقم السري</p>
      </div>

      <div className="flex justify-center gap-3 mb-6" aria-label="عدد الأرقام المدخلة">
        {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full ${i < pin.length ? 'bg-brand-700' : 'bg-slate-300 dark:bg-slate-600'}`} />
        ))}
      </div>

      {error && <p className="text-center text-red-600 font-bold mb-4">{error}</p>}
      {waitLeft > 0 && !error && (
        <p className="text-center text-amber-700 dark:text-amber-300 font-bold mb-4">استنى {waitLeft} ثانية قبل المحاولة</p>
      )}

      {(prfAvailable || prfUiAvailable) && (
        <button
          type="button"
          onClick={tryPrf}
          disabled={busy || waitLeft > 0}
          className="mx-auto flex items-center gap-2 mb-6 px-5 min-h-12 rounded-xl bg-brand-100 dark:bg-slate-700 text-brand-800 dark:text-brand-200 font-bold text-lg"
        >
          <IconFingerprint className="w-6 h-6" /> افتح بالبصمة
        </button>
      )}

      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'دخول'].map((k) => {
          if (k === '⌫') {
            return (
              <button key={k} type="button" onClick={() => setPin((p) => p.slice(0, -1))} className="h-16 rounded-2xl bg-slate-200 dark:bg-slate-700 text-2xl font-extrabold text-slate-700 dark:text-slate-200 active:bg-slate-300 dark:active:bg-slate-600">
                ⌫
              </button>
            );
          }
          if (k === 'دخول') {
            return (
              <button key={k} type="button" onClick={submit} disabled={busy || pin.length < 4 || waitLeft > 0} className="h-16 rounded-2xl bg-brand-700 text-white text-xl font-extrabold active:bg-brand-800 disabled:opacity-40">
                دخول
              </button>
            );
          }
          return (
            <button key={k} type="button" onClick={() => press(k)} disabled={busy || waitLeft > 0} className="h-16 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-2xl font-extrabold text-slate-900 dark:text-white active:bg-brand-50 dark:active:bg-slate-700 disabled:opacity-40">
              {k}
            </button>
          );
        })}
      </div>

      <p className="text-center text-slate-400 text-sm mt-8">
        نسيت الرمز؟ مفيش استرجاع منه — الاسترجاع الوحيد نسخة احتياطية بكلمة سرها من شاشة المزيد.
      </p>
    </div>
  );
}
