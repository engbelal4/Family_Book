/* أول تشغيل: ثلاث خطوات بس — اسمي، رمز القفل، زوجتي — وبعدها الأولاد سريعين، ومفيش شاشة فاضية بعدها */
import React, { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Chip, Field, Input, Segmented } from '../ui/components';
import { Gender, Person, makeId, nowISO } from '../types';
import * as lock from '../state/lock';
import { savePerson, saveMarriage, saveLink } from '../db/repo';
import { IconCheck, IconFamily, IconLock } from '../ui/icons';

type Step = 'me' | 'pin' | 'wife' | 'kids' | 'done';

export function Onboarding({ onFinish }: { onFinish: () => void }) {
  const { data, toast } = useApp();
  const meExists = data?.persons.some((p) => p.isMe) ?? false;
  const wifeExists = data?.persons.some((p) => p.isWife) ?? false;

  const [step, setStep] = useState<Step>(() => {
    if (!meExists) return 'me';
    if (!wifeExists && !(data?.persons.find((p) => p.isMe)?.flags?.noSpouse)) return 'wife';
    return 'kids';
  });

  /* ===== خطوة 1: أنا ===== */
  const [myName, setMyName] = useState('');
  const [myGender, setMyGender] = useState<Gender>('male');

  /* ===== خطوة 2: رمز القفل ===== */
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinAck, setPinAck] = useState(false);

  /* ===== خطوة 3: زوجتي ===== */
  const [wifeName, setWifeName] = useState('');

  /* ===== خطوة 4: الأولاد ===== */
  const [kids, setKids] = useState<{ name: string; gender: Gender }[]>([]);
  const [kidName, setKidName] = useState('');
  const [kidGender, setKidGender] = useState<Gender>('male');

  useEffect(() => {
    if (step === 'pin') {
      /* لو الرقم اتعمل خلاص (استئناف بعد انقطاع) — نكمل */
      if (lock.getStatus() === 'unlocked' && meExists) setStep('wife');
    }
  }, [step, meExists]);

  const saveMe = async () => {
    if (!myName.trim()) { toast('اكتب اسمك الأول', 'err'); return; }
    const me: Person = {
      id: makeId(),
      createdAt: nowISO(),
      updatedAt: nowISO(),
      firstName: myName.trim(),
      gender: myGender,
      lifeStatus: 'alive',
      phones: [],
      customFields: [],
      consentMedical: 'unknown',
      confidentiality: 'normal',
      isMe: true
    };
    const dek = lock.getDek();
    if (!dek) {
      /* أول مرة: مفيش مفتاح لسه — نحفظها مؤقتا ونكمل بعد الرمز */
      window.__fbPendingMe = me;
      setStep('pin');
      return;
    }
    await savePerson(dek, me);
    await lock.updateSettings({ meId: me.id });
    setStep('pin');
  };

  const doSetupPin = async () => {
    if (pin.length < 4) { setPinError('الرمز من 4 لـ 12 رقم'); return; }
    if (pin !== pin2) { setPinError('الرمزين مختلفين'); return; }
    if (!pinAck) { setPinError('لازم تقر إنك عارف إن مفيش استرجاع غير النسخة الاحتياطية'); return; }
    try {
      await lock.setupPin(pin);
      /* حفظ «أنا» اللي كان مستنى */
      const pending = window.__fbPendingMe as Person | undefined;
      if (pending) {
        await savePerson(lock.getDek()!, pending);
        await lock.updateSettings({ meId: pending.id });
        window.__fbPendingMe = undefined;
      }
      setPinError('');
      setStep('wife');
    } catch (e) {
      setPinError((e as Error).message);
    }
  };

  const skipWife = async () => {
    const dek = lock.getDek();
    const me = data?.persons.find((p) => p.isMe);
    if (dek && me) {
      await savePerson(dek, { ...me, flags: { ...me.flags, noSpouse: true } });
    }
    await lock.updateSettings({ onboardingDone: true });
    setStep('done');
    onFinish();
  };

  const saveWife = async () => {
    if (!wifeName.trim()) { toast('اكتب اسمها الأول', 'err'); return; }
    const dek = lock.getDek();
    const me = data?.persons.find((p) => p.isMe);
    if (!dek || !me) return;
    const wife: Person = {
      id: makeId(),
      createdAt: nowISO(),
      updatedAt: nowISO(),
      firstName: wifeName.trim(),
      gender: 'female',
      lifeStatus: 'alive',
      phones: [],
      customFields: [],
      consentMedical: 'unknown',
      confidentiality: 'normal',
      isWife: true
    };
    await savePerson(dek, wife);
    await saveMarriage(dek, {
      id: makeId(),
      createdAt: nowISO(),
      updatedAt: nowISO(),
      spouseA: me.id,
      spouseB: wife.id,
      status: 'active'
    });
    await lock.updateSettings({ wifeId: wife.id });
    setStep('kids');
  };

  const addKid = () => {
    if (!kidName.trim()) { toast('اكتب اسم الولد أو البنت', 'err'); return; }
    setKids((k) => [...k, { name: kidName.trim(), gender: kidGender }]);
    setKidName('');
    setKidGender('male');
  };

  const finish = async () => {
    const dek = lock.getDek();
    const me = data?.persons.find((p) => p.isMe);
    const wife = data?.persons.find((p) => p.isWife);
    if (!dek || !me) { onFinish(); return; }
    for (const kid of kids) {
      const child: Person = {
        id: makeId(),
        createdAt: nowISO(),
        updatedAt: nowISO(),
        firstName: kid.name,
        gender: kid.gender,
        lifeStatus: 'alive',
        phones: [],
        customFields: [],
        consentMedical: 'unknown',
        confidentiality: 'normal'
      };
      await savePerson(dek, child);
      await saveLink({ id: makeId(), createdAt: nowISO(), updatedAt: nowISO(), parent: me.id, child: child.id, kind: 'biological' });
      if (wife) {
        await saveLink({ id: makeId(), createdAt: nowISO(), updatedAt: nowISO(), parent: wife.id, child: child.id, kind: 'biological' });
      }
    }
    await lock.updateSettings({ onboardingDone: true });
    toast('تم الحفظ');
    setStep('done');
    onFinish();
  };

  const stepDots = (
    <div className="flex items-center gap-2 mb-6 justify-center">
      {(['me', 'pin', 'wife', 'kids'] as Step[]).map((s, i) => {
        const order = ['me', 'pin', 'wife', 'kids'];
        const active = order.indexOf(step) >= i;
        return <span key={s} className={`h-2.5 w-2.5 rounded-full ${active ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-600'}`} />;
      })}
    </div>
  );

  return (
    <div className="max-w-lg mx-auto p-4 min-h-dvh flex flex-col">
      <div className="text-center mt-8 mb-4">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-brand-700 text-white mb-3">
          <IconFamily className="w-10 h-10" />
        </div>
        <h1 className="text-2xl font-extrabold">دفتر العائلة</h1>
        <p className="text-slate-500 mt-1">شجرة عيلتك منك وإنت بتضيفها، خطوة خطوة. البيانات على جهازك وحدك.</p>
      </div>
      {stepDots}

      {step === 'me' && (
        <Card>
          <h2 className="text-lg font-extrabold mb-3">خطوة 1: أنت</h2>
          <Field label="اسمك الأول">
            <Input value={myName} onChange={(e) => setMyName(e.target.value)} placeholder="زي: أحمد" autoFocus />
          </Field>
          <Field label="النوع">
            <Segmented
              value={myGender}
              onChange={setMyGender}
              options={[{ id: 'male', label: 'ذكر' }, { id: 'female', label: 'أنثى' }]}
            />
          </Field>
          <Button full size="lg" onClick={saveMe}>التالي</Button>
        </Card>
      )}

      {step === 'pin' && (
        <Card>
          <h2 className="text-lg font-extrabold mb-1">خطوة 2: رمز القفل</h2>
          <p className="text-slate-500 text-[15px] mb-3">الرمز ده مش شاشة قفل وبس — بيه بيتقفل تشفير بياناتك الحساسة على جهازك.</p>
          <Field label="الرمز (4 إلى 12 رقم)">
            <Input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="••••••" />
          </Field>
          <Field label="كرر الرمز">
            <Input type="password" inputMode="numeric" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} placeholder="••••••" />
          </Field>
          <label className="flex items-start gap-2 mb-4 text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={pinAck} onChange={(e) => setPinAck(e.target.checked)} className="mt-1 w-5 h-5 accent-brand-700" />
            <span>أنا فاهم إن <b>مفيش «نسيت الرمز»</b> — لو نسيت الرمز، الاسترجاع الوحيد نسخة احتياطية بكلمة سرها، وده بيتعمل من الإعدادات بعد كده.</span>
          </label>
          {pinError && <p className="text-red-600 font-bold mb-3">{pinError}</p>}
          <Button full size="lg" icon={<IconLock className="w-5 h-5" />} onClick={doSetupPin}>تفعيل القفل والتالي</Button>
        </Card>
      )}

      {step === 'wife' && (
        <Card>
          <h2 className="text-lg font-extrabold mb-3">خطوة 3: زوجتك</h2>
          <p className="text-slate-500 text-[15px] mb-3">بتتسجل تلقائي كزوجة ليك، وكل القرابات بتحسب بالنسبة ليك ولبعض.</p>
          <Field label="اسمها الأول">
            <Input value={wifeName} onChange={(e) => setWifeName(e.target.value)} placeholder="زي: منى" autoFocus />
          </Field>
          <div className="flex gap-2">
            <Button full size="lg" onClick={saveWife}>التالي</Button>
            <Button variant="secondary" size="lg" onClick={skipWife}>متجوزش لسه — تخطى</Button>
          </div>
        </Card>
      )}

      {step === 'kids' && (
        <Card>
          <h2 className="text-lg font-extrabold mb-1">خطوة 4: عندكم أولاد؟</h2>
          <p className="text-slate-500 text-[15px] mb-3">ضيفهم واحد واحد — بيتسجلوا تلقائي أبناء ليك ولزوجتك.</p>
          {kids.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-4">
              {kids.map((k, i) => (
                <Chip key={i} tone="info">{k.name} — {k.gender === 'male' ? 'ابن' : 'بنت'}</Chip>
              ))}
            </div>
          )}
          <Field label="اسم الولد أو البنت">
            <Input value={kidName} onChange={(e) => setKidName(e.target.value)} placeholder="زي: عمر" />
          </Field>
          <Field label="ابن ولا بنت؟">
            <Segmented
              value={kidGender}
              onChange={setKidGender}
              options={[{ id: 'male', label: 'ابن' }, { id: 'female', label: 'بنت' }]}
            />
          </Field>
          <div className="flex gap-2 mb-2">
            <Button variant="secondary" full onClick={addKid}>أضف الولد/البنت ده وكمل</Button>
          </div>
          <Button full size="lg" icon={<IconCheck className="w-5 h-5" />} onClick={finish}>
            {kids.length > 0 ? `خلصنا (${kids.length})` : 'مفيش أولاد دلوقتي — يلا بينا'}
          </Button>
        </Card>
      )}
    </div>
  );
}

declare global {
  interface Window {
    __fbPendingMe?: Person;
  }
}
