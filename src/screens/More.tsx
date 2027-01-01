/* المزيد: العرض، الأمان والقفل، البيانات (نسخة احتياطية واستيراد)، أدوات، وعن التطبيق */
import React, { useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Chip, ConfirmDialog, Field, Input, PageHeader, SectionTitle, Segmented, Select, Sheet, Toggle } from '../ui/components';
import { IconDownload, IconFingerprint, IconLock, IconUpload } from '../ui/icons';
import * as lock from '../state/lock';
import { enablePrf, enableUiOnly, disablePrf } from '../state/lock';
import { buildBackupPayload, encryptBackup, decryptBackup, downloadBlob, backupFileName, BackupPayload } from '../engine/backup';
import { restoreBackup, wipeEverything } from '../db/repo';
import { parseGedcom } from '../engine/gedcom';
import { savePerson, saveLink, saveMarriage } from '../db/repo';
import { makeId, nowISO } from '../types';

export function MoreScreen() {
  const { data, settings, go, toast, refreshLock } = useApp();
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newPin2, setNewPin2] = useState('');
  const [pinSheet, setPinSheet] = useState(false);
  const [prfSheet, setPrfSheet] = useState(false);
  const [backupSheet, setBackupSheet] = useState(false);
  const [bkPass, setBkPass] = useState('');
  const [bkPass2, setBkPass2] = useState('');
  const [restoreSheet, setRestoreSheet] = useState(false);
  const [restorePass, setRestorePass] = useState('');
  const [restorePreview, setRestorePreview] = useState<BackupPayload | null>(null);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [gedcomSheet, setGedcomSheet] = useState(false);
  const [gedcomPreview, setGedcomPreview] = useState<ReturnType<typeof parseGedcom> | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const backupFileRef = useRef<HTMLInputElement>(null);
  const gedcomFileRef = useRef<HTMLInputElement>(null);

  if (!data) return null;

  /* ===== النسخة الاحتياطية ===== */
  const createBackup = async () => {
    if (bkPass.length < 4) { toast('كلمة السر من 4 حروف/أرقام على الأقل', 'err'); return; }
    if (bkPass !== bkPass2) { toast('الكلمتين مختلفين', 'err'); return; }
    const dek = lock.getDek();
    if (!dek || !data) return;
    try {
      const payload = await buildBackupPayload(data, dek);
      const blob = await encryptBackup(payload, bkPass);
      downloadBlob(blob, backupFileName());
      setBackupSheet(false);
      setBkPass(''); setBkPass2('');
      toast('النسخة نزلت — احتفظ بيها وكلمة سرها في مكان آمن');
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const startRestore = async (file: File) => {
    try {
      const payload = await decryptBackup(file, restorePass);
      setRestorePreview(payload);
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const doRestore = async () => {
    const dek = lock.getDek();
    if (!dek || !restorePreview) return;
    try {
      await restoreBackup(dek, restorePreview);
      setRestorePreview(null);
      setRestoreSheet(false);
      setRestorePass('');
      setRestoreFile(null);
      refreshLock();
      toast('رجعت البيانات زي ما كانت');
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  /* ===== استيراد GEDCOM ===== */
  const importGedcom = async () => {
    const dek = lock.getDek();
    if (!dek || !gedcomPreview) return;
    /* استيراد مرة واحدة: بيستبدل كل البيانات الحالية */
    await wipeEverything();
    for (const p of gedcomPreview.persons) {
      await savePerson(dek, { ...p, isMe: false, isWife: false });
    }
    for (const m of gedcomPreview.marriages) {
      await saveMarriage(dek, { ...m, id: makeId(), createdAt: nowISO(), updatedAt: nowISO() });
    }
    for (const l of gedcomPreview.links) {
      await saveLink({ ...l, id: makeId(), createdAt: nowISO(), updatedAt: nowISO() });
    }
    setGedcomPreview(null);
    setGedcomSheet(false);
    toast(`اتستورد ${gedcomPreview.counts.persons} شخص`);
    refreshLock();
  };

  /* ===== تغيير الرقم السري ===== */
  const doChangePin = async () => {
    if (newPin.length < 4) { toast('الرمز الجديد من 4 لـ 12 رقم', 'err'); return; }
    if (newPin !== newPin2) { toast('الرمزين مختلفين', 'err'); return; }
    try {
      await lock.changePin(oldPin, newPin);
      setPinSheet(false);
      setOldPin(''); setNewPin(''); setNewPin2('');
      toast('تم تغيير الرقم السري');
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  /* ===== البصمة ===== */
  const doEnablePrf = async () => {
    const res = await enablePrf();
    if (res === 'prf') {
      setPrfSheet(false);
      toast('البصمة اتفعلت بجد — بيلف منها مفتاح التشفير');
    } else if (res === 'ui-only-unavailable') {
      setPrfSheet(false);
      toast('جهازك مش بيدعم بصمة قوية — تقدر تفعل بصمة واجهة بس (أضعف) من نفس الخيار', 'err');
    } else {
      toast('متعرفنش نسجل البصمة — جرب تاني', 'err');
    }
  };

  const doEnableUiOnly = async () => {
    try {
      await enableUiOnly();
      setPrfSheet(false);
      toast('اتفعلت بصمة الواجهة — أضعف، مش بتشفر');
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <h1 className="text-2xl font-extrabold mb-3">المزيد</h1>

      {/* العرض */}
      <SectionTitle>العرض</SectionTitle>
      <Card className="mb-4">
        <Field label="الوضع الليلي">
          <Segmented
            value={settings.theme}
            onChange={async (v) => { await lock.updateSettings({ theme: v }); refreshLock(); }}
            options={[{ id: 'system', label: 'زي الجهاز' }, { id: 'light', label: 'فاتح' }, { id: 'dark', label: 'ليلي' }]}
          />
        </Field>
        <Toggle
          label="الوضع البسيط (الأشخاص والمواعيد والأدوية بس، بخط أكبر)"
          checked={settings.simple}
          onChange={async (v) => { await lock.updateSettings({ simple: v }); refreshLock(); }}
        />
      </Card>

      {/* الأمان والقفل */}
      <SectionTitle>الأمان والقفل</SectionTitle>
      <Card className="mb-4">
        <button type="button" onClick={() => setPinSheet(true)} className="flex w-full items-center justify-between py-3 text-start">
          <span className="font-bold flex items-center gap-2"><IconLock className="w-5 h-5" /> تغيير الرقم السري</span>
          <span className="text-slate-400">›</span>
        </button>
        <Field label="القفل التلقائي لما التطبيق يبقى في الخلفية">
          <Select
            value={String(settings.lockBgMin)}
            onChange={async (e) => { await lock.updateSettings({ lockBgMin: parseInt(e.target.value, 10) }); refreshLock(); }}
          >
            <option value="0">فورا لما أطلع من التطبيق</option>
            <option value="1">بعد دقيقة في الخلفية</option>
            <option value="5">بعد 5 دقايق</option>
            <option value="15">بعد ربع ساعة</option>
          </Select>
        </Field>
        <Field label="القفل بعد خمول والتطبيق مفتوح">
          <Select
            value={String(settings.lockIdleMin)}
            onChange={async (e) => { await lock.updateSettings({ lockIdleMin: parseInt(e.target.value, 10) }); refreshLock(); }}
          >
            <option value="1">دقيقة</option>
            <option value="5">5 دقايق</option>
            <option value="15">ربع ساعة</option>
            <option value="30">نصف ساعة</option>
          </Select>
        </Field>
        <button type="button" onClick={() => setPrfSheet(true)} className="flex w-full items-center justify-between py-3 text-start">
          <span className="font-bold flex items-center gap-2"><IconFingerprint className="w-5 h-5" /> البصمة</span>
          <span className="text-slate-400">›</span>
        </button>
        <Toggle
          label="مسح كل البيانات بعد 10 محاولات غلط (نهائي — افتراضيا مقفول)"
          checked={settings.wipeAfterTries}
          onChange={async (v) => { await lock.updateSettings({ wipeAfterTries: v }); refreshLock(); }}
        />
        {settings.wipeAfterTries && (
          <p className="text-red-600 text-[15px] mt-1">خطر: لو حد جرب 10 مرات غلط، كل حاجة بتمسح نهائي. متفعلهش غير لو متأكد.</p>
        )}
        <button type="button" onClick={() => go('security')} className="flex w-full items-center justify-between py-3 text-start font-bold">
          <span>صفحة الأمان والحدود</span>
          <span className="text-slate-400">›</span>
        </button>
      </Card>

      {/* البيانات */}
      <SectionTitle>البيانات</SectionTitle>
      <Card className="mb-4">
        <div className="flex items-center justify-between py-3">
          <span className="font-bold flex items-center gap-2"><IconDownload className="w-5 h-5" /> نسخة احتياطية</span>
          <Button size="sm" onClick={() => setBackupSheet(true)}>اعمل نسخة</Button>
        </div>
        <div className="flex items-center justify-between py-3 border-t border-slate-100 dark:border-slate-700/60">
          <span className="font-bold flex items-center gap-2"><IconUpload className="w-5 h-5" /> استعادة نسخة</span>
          <Button size="sm" variant="secondary" onClick={() => setRestoreSheet(true)}>استعيد</Button>
        </div>
        <div className="flex items-center justify-between py-3 border-t border-slate-100 dark:border-slate-700/60">
          <span className="font-bold">استيراد GEDCOM (مرة واحدة)</span>
          <Button size="sm" variant="secondary" onClick={() => setGedcomSheet(true)}>استورد</Button>
        </div>
        <div className="flex items-center justify-between py-3 border-t border-slate-100 dark:border-slate-700/60">
          <span className="font-bold text-red-600">مسح كل البيانات</span>
          <Button size="sm" variant="danger" onClick={() => setConfirmWipe(true)}>امسح</Button>
        </div>
      </Card>

      {/* أدوات */}
      <SectionTitle>أدوات</SectionTitle>
      <Card className="mb-4">
        {[
          ['مين متزوج مين', () => go('whoMarried')],
          ['مين فين (التوزيع الجغرافي)', () => go('whoWhere')],
          ['ناقص (اللي محتاجين نكمّله)', () => go('missing')]
        ].map(([label, fn]) => (
          <button key={label as string} type="button" onClick={fn as () => void} className="flex w-full items-center justify-between py-3 text-start border-b border-slate-100 dark:border-slate-700/60 last:border-0">
            <span className="font-bold">{label as string}</span>
            <span className="text-slate-400">›</span>
          </button>
        ))}
      </Card>

      {/* عن التطبيق */}
      <SectionTitle>عن التطبيق</SectionTitle>
      <Card className="mb-4">
        <div className="text-[15px] space-y-1.5 text-slate-600 dark:text-slate-300">
          <p>دفتر العائلة — إصدار 1.0</p>
          <p>كل البيانات على جهازك وحدك: قاعدة بيانات محلية باسم family-book منفصلة تماما عن أي تطبيق تاني.</p>
          <p>الحقول الحساسة (السجل الطبي، الرقم القومي، التليفونات، العناوين، الملاحظات، المرفقات) متشفرة على الجهاز.</p>
          <p>النسخة الاحتياطية ملف واحد مشفر بكلمة سر منفصلة.</p>
        </div>
      </Card>

      {/* حواريات */}
      <Sheet open={pinSheet} title="تغيير الرقم السري" onClose={() => setPinSheet(false)}>
        <Field label="الرقم الحالي"><Input type="password" inputMode="numeric" value={oldPin} onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label="الرقم الجديد (4-12 رقم)"><Input type="password" inputMode="numeric" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label="كرر الجديد"><Input type="password" inputMode="numeric" value={newPin2} onChange={(e) => setNewPin2(e.target.value.replace(/\D/g, ''))} /></Field>
        <Button full onClick={doChangePin}>تغيير</Button>
      </Sheet>

      <Sheet open={prfSheet} title="البصمة" onClose={() => setPrfSheet(false)}>
        <p className="text-[16px] leading-relaxed mb-4">
          فيه نوعين:<br />
          <b>بصمة قوية (WebAuthn + PRF):</b> بيلف منها مفتاح التشفير نفسه — لو جهازك ومتصفحك بيدعموها هتشتغل ودي الأفضل.<br />
          <b>بصمة واجهة بس:</b> بتفتح الشاشة من غير رقم — أضعف، لأن المفتاح بيتخزن بمفتاح مش سري، وده معناه الحماية على التخزين بتقل.
        </p>
        <div className="space-y-2">
          <Button full onClick={doEnablePrf}>فعّل البصمة القوية</Button>
          <Button full variant="secondary" onClick={doEnableUiOnly}>فعّل بصمة الواجهة بس (أضعف)</Button>
          <Button full variant="ghost" onClick={async () => { await disablePrf(); setPrfSheet(false); toast('البصمة اتلغت'); }}>إلغاء البصمة</Button>
        </div>
      </Sheet>

      <Sheet open={backupSheet} title="نسخة احتياطية مشفرة" onClose={() => setBackupSheet(false)}>
        <p className="text-[15px] text-slate-500 mb-3">الملف بيتشفر بكلمة سر منفصلة عن رمز القفل. كلمة السر دي هي اللي هتفتح النسخة وقت الاستعادة — مفيش استرجاع لو ضاعت.</p>
        <Field label="كلمة سر النسخة"><Input type="password" value={bkPass} onChange={(e) => setBkPass(e.target.value)} /></Field>
        <Field label="كرر كلمة السر"><Input type="password" value={bkPass2} onChange={(e) => setBkPass2(e.target.value)} /></Field>
        <Button full onClick={createBackup} icon={<IconDownload className="w-5 h-5" />}>نزّل الملف المشفر</Button>
      </Sheet>

      <Sheet open={restoreSheet} title="استعادة نسخة احتياطية" onClose={() => { setRestoreSheet(false); setRestorePreview(null); }}>
        {!restorePreview && (
          <>
            <p className="text-[15px] text-slate-500 mb-3">الاستعادة بتستبدل كل البيانات الحالية باللي في الملف — بعد معاينة وتأكيد منك.</p>
            <Field label="كلمة سر النسخة"><Input type="password" value={restorePass} onChange={(e) => setRestorePass(e.target.value)} /></Field>
            <input
              ref={backupFileRef}
              type="file"
              accept=".fbk,application/octet-stream"
              className="w-full mb-4 text-[15px]"
              onChange={(e) => setRestoreFile(e.target.files?.[0] ?? null)}
            />
            <Button full onClick={() => { if (restoreFile) startRestore(restoreFile); else toast('اختار الملف الأول', 'err'); }} disabled={!restoreFile}>افحص الملف وعاين</Button>
          </>
        )}
        {restorePreview && (
          <>
            <h3 className="font-extrabold text-lg mb-2">الملف فيه:</h3>
            <div className="space-y-1 text-[16px] mb-4">
              <div>{restorePreview.counts.persons} شخص</div>
              <div>{restorePreview.counts.marriages} زواج</div>
              <div>{restorePreview.counts.conditions} حالة مرضية</div>
              <div>{restorePreview.counts.medications} دواء</div>
              <div>{restorePreview.counts.visits} زيارة</div>
              <div>{restorePreview.counts.vaccinations} تطعيم</div>
              <div>{restorePreview.counts.attachments} مرفق</div>
              <div className="text-slate-500 text-[15px]">اتعملت: {restorePreview.exportedAt.slice(0, 10)}</div>
            </div>
            <div className="flex gap-2">
              <Button variant="danger" full onClick={() => setConfirmRestore(true)}>استبدل كل البيانات</Button>
              <Button variant="secondary" onClick={() => { setRestorePreview(null); setRestoreFile(null); }}>تراجع</Button>
            </div>
          </>
        )}
      </Sheet>

      <ConfirmDialog
        open={confirmRestore}
        title="استبدال كل البيانات"
        message="كل البيانات الحالية هتتمسح وترجع اللي في النسخة. متأكد؟"
        confirmLabel="استبدل"
        danger
        onConfirm={doRestore}
        onClose={() => setConfirmRestore(false)}
      />

      <Sheet open={gedcomSheet} title="استيراد GEDCOM" onClose={() => { setGedcomSheet(false); setGedcomPreview(null); }}>
        {!gedcomPreview ? (
          <>
            <p className="text-[15px] text-slate-500 mb-3">
              استيراد مرة واحدة لبدء دفتر العائلة من ملف GEDCOM. الاستيراد بيستبدل أي بيانات موجودة.
              لو عايز تستورد من نسخة «شجرة عائلتي» الاحتياطية، ابعتهالي عينة من الملف وأنا أضيف دعمها.
            </p>
            <input ref={gedcomFileRef} type="file" accept=".ged,text/plain" className="w-full mb-3 text-[15px]" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const text = await f.text();
                setGedcomPreview(parseGedcom(text));
              } catch (err) {
                toast((err as Error).message, 'err');
              }
            }} />
          </>
        ) : (
          <>
            <h3 className="font-extrabold text-lg mb-2">الملف فيه:</h3>
            <div className="space-y-1 text-[16px] mb-3">
              <div>{gedcomPreview.counts.persons} شخص</div>
              <div>{gedcomPreview.counts.marriages} عائلة زواج</div>
              <div>{gedcomPreview.counts.links} رابطة والدين</div>
              {gedcomPreview.warnings.length > 0 && <div className="text-amber-700 dark:text-amber-300 text-[15px]">{gedcomPreview.warnings.slice(0, 3).join('، ')}</div>}
            </div>
            <p className="text-[15px] text-slate-500 mb-3">هتتستبدل البيانات الحالية. متأكد؟</p>
            <div className="flex gap-2">
              <Button full onClick={importGedcom}>استورد واستبدل</Button>
              <Button variant="secondary" onClick={() => setGedcomPreview(null)}>تراجع</Button>
            </div>
          </>
        )}
      </Sheet>

      <ConfirmDialog
        open={confirmWipe}
        title="مسح كل البيانات"
        message="كل الأشخاص والسجلات الطبية والمواعيد هتتمسح نهائي من الجهاز ده. متأكد؟"
        confirmLabel="امسح كل حاجة"
        danger
        onConfirm={async () => {
          await wipeEverything();
          toast('اتمسحت كل البيانات');
          setTimeout(() => window.location.reload(), 800);
        }}
        onClose={() => setConfirmWipe(false)}
      />
    </div>
  );
}
