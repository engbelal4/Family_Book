/* صفحة الأمان والحدود — بجمل قصيرة، وممنوع أي جملة تسويقية */
import React from 'react';
import { useApp } from '../state/AppContext';
import { Card, PageHeader } from '../ui/components';
import { IconCheck, IconX } from '../ui/icons';

interface Row {
  risk: string;
  protected: 'yes' | 'partial' | 'no';
  how: string;
}

const ROWS: Row[] = [
  { risk: 'حد واخد الموبايل أو الكمبيوتر وهو مفتوح', protected: 'yes', how: 'القفل التلقائي بيقفل بسرعة، والمحتوى الحساس مخفي وراء زر إظهار.' },
  { risk: 'جهاز مسروق ومقفول', protected: 'partial', how: 'البيانات الحساسة مشفرة بمفتاح مشتق من رقمك السري — ففتح الجهاز لوحده ما يكفيش.' },
  { risk: 'نسخة احتياطية اتسربت', protected: 'yes', how: 'النسخة ملف واحد مشفر بكلمة سر، ومفيش أي نسخة غير مشفرة.' },
  { risk: 'كود تاني على نفس الموقع', protected: 'partial', how: 'التطبيق بيستخدم أسماء تخزين خاصة بيه — ما يتشاركش بيانات مع أي تطبيق تاني على نفس النطاق.' },
  { risk: 'تصدير بالغلط', protected: 'yes', how: 'كل تصدير محتاج تأكيد صريح، والافتراضي مقفول.' },
  { risk: 'حد عارف رقمك السري وماسك الجهاز مفتوح', protected: 'no', how: 'التطبيق ما يقدرش يحمي — خلي رقمك السري لوحدك.' },
  { risk: 'نظام تشغيل مخترق أو كيبورد بيسجل', protected: 'no', how: 'ده خارج قدرة التطبيق.' },
  { risk: 'مسح بيانات المتصفح', protected: 'no', how: 'مشكلة توفر — حلها نسخة احتياطية دورية.' }
];

export function SecurityScreen() {
  const { go } = useApp();
  const icon = (p: Row['protected']) =>
    p === 'yes' ? <IconCheck className="w-5 h-5 text-emerald-600" /> : p === 'partial' ? <span className="text-amber-600 font-extrabold">جزئي</span> : <IconX className="w-5 h-5 text-red-600" />;

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <PageHeader title="الأمان والحدود" onBack={() => go('more')} />

      <Card className="mb-4">
        <h2 className="font-extrabold text-lg mb-2">التطبيق بيحمي من إيه؟</h2>
        <ul className="space-y-1.5 text-[16px] text-slate-700 dark:text-slate-300 list-disc ps-5">
          <li>بياناتك على جهازك بس: مفيش سيرفر، ومفيش حساب، ومفيش إنترنت بعد التثبيت.</li>
          <li>الرقم السري مش شاشة قفل وبس: بيه بيتفتح مفتاح تشفير بياناتك الحساسة. من غيره، السجلات الطبية والرقم القومي والتليفونات والعناوين والملاحظات والمرفقات نص مش مقروء.</li>
          <li>الأسماء والتواريخ وروابط القرابة مش متشفرة عشان البحث والشجرة يشتغلوا بسرعة — دي مقايضة معروفة.</li>
          <li>النسخة الاحتياطية ملف واحد مشفر بكلمة سر منفصلة.</li>
        </ul>
      </Card>

      <Card className="mb-4">
        <h2 className="font-extrabold text-lg mb-2">التطبيق ما بيحميش من إيه؟</h2>
        <ul className="space-y-1.5 text-[16px] text-slate-700 dark:text-slate-300 list-disc ps-5">
          <li>مفيش «نسيت الرقم السري»: لو نسيت الرقم، الاسترجاع الوحيد نسخة احتياطية وكلمة سرها.</li>
          <li>التنبيهات: المتصفح ما يقدرش يبعت تنبيه والتطبيق مقفول. للتنبيه الموثوق صدّر ملف التقويم وضيفه لتقويم الموبايل.</li>
          <li>التطبيق ما بيعطيش أي تشخيص ولا نصيحة طبية، وبيعمل فحص تفاعلات دوائية من مصدر واحد معروف بس بعد موافقتك عليه.</li>
        </ul>
      </Card>

      <h2 className="font-extrabold text-lg mb-2">جدول المخاطر بالبلدي</h2>
      <div className="space-y-2">
        {ROWS.map((r) => (
          <Card key={r.risk}>
            <div className="flex items-start justify-between gap-2 mb-1">
              <span className="font-bold text-[16px]">{r.risk}</span>
              <span className="shrink-0 flex items-center gap-1 font-bold text-[15px]">{icon(r.protected)}</span>
            </div>
            <p className="text-slate-500 text-[15px]">{r.how}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
