/* هيكل التطبيق: شريط تنقل سفلي بخمسة عناصر كحد أقصى، وقفل تلقائي بالخلفية والخمول */
import React, { useEffect, useRef, useState } from 'react';
import { AppProvider, useApp, ScreenName } from './state/AppContext';
import * as lock from './state/lock';
import { IconCalendar, IconFamily, IconHealth, IconHome, IconMore, IconPill } from './ui/icons';
import { Onboarding } from './screens/Onboarding';
import { LockScreen } from './screens/Lock';
import { HomeScreen } from './screens/Home';
import { FamilyScreen } from './screens/Family';
import { PersonViewScreen } from './screens/PersonView';
import { PersonFormScreen } from './screens/PersonForm';
import { HealthScreen } from './screens/Health';
import { DatesScreen } from './screens/Dates';
import { MoreScreen } from './screens/More';
import { MissingScreen } from './screens/Missing';
import { WhoWhereScreen } from './screens/WhoWhere';
import { WhoMarriedScreen } from './screens/WhoMarried';
import { SecurityScreen } from './screens/Security';
import { SimpleMedsScreen } from './screens/SimpleMeds';
import { PrintScreen } from './screens/Print';

function BottomNav() {
  const { screen, resetTo, settings } = useApp();

  const items: { id: ScreenName; label: string; icon: React.ReactNode }[] = settings.simple
    ? [
        { id: 'family', label: 'الأشخاص', icon: <IconFamily className="w-6 h-6" /> },
        { id: 'dates', label: 'المواعيد', icon: <IconCalendar className="w-6 h-6" /> },
        { id: 'simpleMeds', label: 'الأدوية', icon: <IconPill className="w-6 h-6" /> }
      ]
    : [
        { id: 'home', label: 'الرئيسية', icon: <IconHome className="w-6 h-6" /> },
        { id: 'family', label: 'العائلة', icon: <IconFamily className="w-6 h-6" /> },
        { id: 'health', label: 'الصحة', icon: <IconHealth className="w-6 h-6" /> },
        { id: 'dates', label: 'المواعيد', icon: <IconCalendar className="w-6 h-6" /> },
        { id: 'more', label: 'المزيد', icon: <IconMore className="w-6 h-6" /> }
      ];

  const activeOf = (id: ScreenName): boolean => {
    if (id === 'family') return ['family', 'person', 'personForm'].includes(screen.name);
    if (id === 'health') return ['health', 'medical'].includes(screen.name);
    if (id === 'dates') return ['dates'].includes(screen.name);
    if (id === 'home') return ['home', 'missing', 'print'].includes(screen.name);
    if (id === 'more') return ['more', 'whoWhere', 'whoMarried', 'security'].includes(screen.name);
    if (id === 'simpleMeds') return ['simpleMeds'].includes(screen.name);
    return false;
  };

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 no-print">
      <div className="max-w-2xl mx-auto flex">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => resetTo(it.id)}
            className={`flex-1 flex flex-col items-center gap-0.5 py-2 min-h-14 ${activeOf(it.id) ? 'text-brand-700 dark:text-brand-300' : 'text-slate-400'}`}
          >
            {it.icon}
            <span className="text-[12px] font-bold">{it.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

function CurrentScreen() {
  const { screen } = useApp();
  const p = screen.params ?? {};
  switch (screen.name) {
    case 'home': return <HomeScreen />;
    case 'family': return <FamilyScreen />;
    case 'person': return <PersonViewScreen personId={String(p.personId)} />;
    case 'personForm': return <PersonFormScreen mode={(p.mode as 'add' | 'edit' | 'quick') ?? 'add'} personId={p.personId as string | undefined} relateTo={p.relateTo as string | undefined} relation={p.relation as string | undefined} />;
    case 'health': return <HealthScreen personId={p.personId as string | undefined} quick={p.quick as 'visit' | 'medication' | undefined} />;
    case 'medical': return <HealthScreen personId={p.personId as string | undefined} quick={p.quick as 'visit' | 'medication' | undefined} />;
    case 'dates': return <DatesScreen />;
    case 'more': return <MoreScreen />;
    case 'missing': return <MissingScreen />;
    case 'whoWhere': return <WhoWhereScreen />;
    case 'whoMarried': return <WhoMarriedScreen />;
    case 'security': return <SecurityScreen />;
    case 'simpleMeds': return <SimpleMedsScreen />;
    case 'print': return <PrintScreen personId={String(p.personId)} mode={(p.mode as 'person' | 'doctor') ?? 'person'} />;
    default: return <HomeScreen />;
  }
}

function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="fixed top-3 inset-x-0 z-[60] flex flex-col items-center gap-2 no-print pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`px-4 py-2.5 rounded-xl shadow-lg text-[16px] font-bold ${t.kind === 'err' ? 'bg-red-600 text-white' : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'}`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

function Shell() {
  const { locked, settings } = useApp();
  const hiddenAtRef = useRef<number | null>(null);

  /* القفل التلقائي: بعد المدة المحددة في الخلفية، وبعد خمول والتطبيق مفتوح */
  useEffect(() => {
    if (locked !== 'unlocked') return;
    let idleTimer: number | undefined;
    const lockNow = () => lock.lock();
    const resetIdle = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(lockNow, Math.max(1, settings.lockIdleMin) * 60_000);
    };
    const onVis = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        window.clearTimeout(idleTimer);
      } else {
        const hiddenAt = hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (hiddenAt != null && Date.now() - hiddenAt >= settings.lockBgMin * 60_000) {
          lockNow();
          return;
        }
        resetIdle();
      }
    };
    window.addEventListener('pointerdown', resetIdle);
    window.addEventListener('keydown', resetIdle);
    document.addEventListener('visibilitychange', onVis);
    resetIdle();
    return () => {
      window.removeEventListener('pointerdown', resetIdle);
      window.removeEventListener('keydown', resetIdle);
      document.removeEventListener('visibilitychange', onVis);
      window.clearTimeout(idleTimer);
    };
  }, [locked, settings.lockBgMin, settings.lockIdleMin]);

  if (locked === 'boot') return null;

  return (
    <>
      <div className={locked === 'locked' ? 'hidden' : ''}>
        <CurrentScreen />
      </div>
      {locked === 'locked' && <LockScreen />}
      {locked === 'unlocked' && <BottomNav />}
      <Toasts />
    </>
  );
}

export default function App() {
  const [phase, setPhase] = useState<'boot' | 'setup' | 'main'>('boot');

  useEffect(() => {
    let mounted = true;
    (async () => {
      const status = await lock.bootLock();
      if (!mounted) return;
      setPhase(status === 'setup' ? 'setup' : 'main');
    })();
    const unsub = lock.subscribe(() => {
      const s = lock.getStatus();
      setPhase((prev) => {
        if (prev === 'setup') return prev;
        return s === 'unlocked' || s === 'locked' ? 'main' : prev;
      });
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  let content: React.ReactNode;
  if (phase === 'boot') {
    content = null;
  } else if (phase === 'setup') {
    content = <Onboarding onFinish={() => setPhase('main')} />;
  } else {
    content = <ResumeGate />;
  }

  return <AppProvider>{content}</AppProvider>;
}

/* استكمال أول تشغيل: لو القفل موجود والمعالج مش مكتمل، نكمّله بعد فتح القفل */
function ResumeGate() {
  const { locked, data } = useApp();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (locked === 'unlocked' && data && !data.settings.onboardingDone && !dismissed) {
      setShowOnboarding(true);
    } else {
      setShowOnboarding(false);
    }
  }, [locked, data, dismissed]);

  if (showOnboarding && locked === 'unlocked') {
    return (
      <div className="fixed inset-0 z-[70] bg-slate-50 dark:bg-slate-900 overflow-y-auto">
        <Onboarding onFinish={() => { setDismissed(true); }} />
      </div>
    );
  }
  return <Shell />;
}
