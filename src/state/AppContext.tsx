/* سياق التطبيق: البيانات المفكوكة في الذاكرة، التنقل بمكدس واحد بسهم رجوع واحد، والرسائل القصيرة */
import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AppData, AppSettings, DEFAULT_SETTINGS } from '../types';
import { loadAllData } from '../db/repo';
import { getSettings } from '../db/db';
import * as lock from './lock';

export type ScreenName =
  | 'home' | 'family' | 'person' | 'personForm' | 'health' | 'medical' | 'dates' | 'more'
  | 'missing' | 'whoWhere' | 'whoMarried' | 'security' | 'simpleMeds' | 'print' | 'doctors' | 'gedcom';

export interface Screen {
  name: ScreenName;
  params?: Record<string, unknown>;
}

export interface Toast {
  id: number;
  text: string;
  kind: 'ok' | 'err';
}

interface AppCtx {
  data: AppData | null;
  settings: AppSettings;
  screen: Screen;
  stack: Screen[];
  toasts: Toast[];
  locked: lock.LockStatus;
  go(name: ScreenName, params?: Record<string, unknown>): void;
  back(): void;
  resetTo(name: ScreenName): void;
  toast(text: string, kind?: 'ok' | 'err'): void;
  refreshLock(): void;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp خارج التطبيق');
  return ctx;
}

const LS_LAST_SCREEN = 'familyBook:lastScreen';

function loadLastScreen(): Screen | null {
  try {
    const raw = localStorage.getItem(LS_LAST_SCREEN);
    if (raw) return JSON.parse(raw) as Screen;
  } catch { /* تجاهل */ }
  return null;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lockTick, setLockTick] = useState(0);
  const lockStatus = useSyncExternalStore(
    lock.subscribe,
    () => lock.getStatus(),
    () => 'boot' as lock.LockStatus
  );
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [settings, setSettings] = useState<AppSettings>(lock.currentSettings());
  const [stack, setStack] = useState<Screen[]>([{ name: 'home' }]);
  const lastToastId = useRef(0);

  /* متابعة تغييرات القفل والإعدادات */
  useEffect(() => {
    return lock.subscribe(() => {
      setLockTick((t) => t + 1);
      setSettings(lock.currentSettings());
    });
  }, []);

  /* رجوع لنفس المكان بعد الفتح: استرجاع آخر شاشة */
  useEffect(() => {
    if (lockStatus === 'unlocked' && stack.length === 1 && stack[0].name === 'home') {
      const last = loadLastScreen();
      if (last && (last.name !== 'home')) {
        setStack([last]);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockStatus]);

  const toast = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    const id = ++lastToastId.current;
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2500);
  }, []);

  const go = useCallback((name: ScreenName, params?: Record<string, unknown>) => {
    setStack((s) => {
      const next = [...s, { name, params }];
      try { localStorage.setItem(LS_LAST_SCREEN, JSON.stringify({ name, params })); } catch { /* تجاهل */ }
      return next;
    });
  }, []);

  const back = useCallback(() => {
    setStack((s) => {
      const next = s.length > 1 ? s.slice(0, -1) : s;
      const top = next[next.length - 1];
      try { localStorage.setItem(LS_LAST_SCREEN, JSON.stringify(top)); } catch { /* تجاهل */ }
      return next;
    });
  }, []);

  const resetTo = useCallback((name: ScreenName) => {
    setStack([{ name }]);
    try { localStorage.setItem(LS_LAST_SCREEN, JSON.stringify({ name })); } catch { /* تجاهل */ }
  }, []);

  /* البيانات المفكوكة — بتتراجع لما نقفل */
  const unlocked = lockStatus === 'unlocked';
  const data = useLiveQuery(
    async () => {
      if (!unlocked) return null;
      const dek = lock.getDek();
      const s = await getSettings();
      if (!dek || !s) return null;
      return await loadAllData(dek, s);
    },
    [unlocked, lockTick],
    null
  );

  /* حفظ الإعدادات لما تتغير من أي شاشة */
  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    await lock.updateSettings(patch);
    setSettings(lock.currentSettings());
  }, []);

  const ctx: AppCtx = useMemo(
    () => ({
      data,
      settings,
      screen: stack[stack.length - 1],
      stack,
      toasts,
      locked: lockStatus,
      go,
      back,
      resetTo,
      toast,
      refreshLock: () => setLockTick((t) => t + 1)
    }),
    [data, settings, stack, toasts, lockStatus, go, back, resetTo, toast]
  );

  /* الوضع الليلي يتبع إعداد الجهاز أو اختياري */
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', dark);
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme]);

  /* الوضع البسيط: خط وأزرار أكبر */
  useEffect(() => {
    document.documentElement.classList.toggle('simple-mode', settings.simple);
  }, [settings.simple]);

  void updateSettings;
  void DEFAULT_SETTINGS;

  return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>;
}
