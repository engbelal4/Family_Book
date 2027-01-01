/* شاشة ناقص: كل فرع ناقص في سطر واحد بزر «أضف» — واللي متعلم «مش عارف» ظاهر بعد ما نكمل الناقص الحقيقي */
import React from 'react';
import { useApp } from '../state/AppContext';
import { Card, Chip, PageHeader } from '../ui/components';
import { computeMissing } from '../engine/suggestions';
import { IconCheck } from '../ui/icons';

const KIND_LABEL: Record<string, string> = {
  father: 'والد', mother: 'والدة', spouse: 'شريك', children: 'أولاد', siblings: 'إخوة'
};

export function MissingScreen() {
  const { data, go } = useApp();
  if (!data) return null;
  const missing = computeMissing(data);
  const real = missing.filter((m) => !m.unknown);
  const unknownMarked = missing.filter((m) => m.unknown);

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <PageHeader title="ناقص" onBack={() => go('home')} />
      <p className="text-slate-500 mb-4">كل فرع ناقص قصادك — دوس «أضف» وقفل النواقص في دقايق. اللي متعلم «مش عارف» مش هيقترح تاني، بس بيفضل هنا لحد ما تعرفه.</p>

      {real.length === 0 && unknownMarked.length === 0 && (
        <Card><p className="flex items-center gap-2 font-bold"><IconCheck className="w-5 h-5 text-emerald-600" /> مفيش أي حاجة ناقصة — الشجرة كاملة.</p></Card>
      )}

      {real.length > 0 && (
        <div className="space-y-2 mb-6">
          {real.map((m) => (
            <Card key={m.id} className="!p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[17px] flex-1">{m.label} — مش مسجل</span>
                <Chip tone="warn">{KIND_LABEL[m.kind]}</Chip>
                <button
                  type="button"
                  onClick={() => go('personForm', { mode: 'quick', relateTo: m.personId, relation: m.kind })}
                  className="min-h-12 px-4 rounded-xl bg-brand-700 text-white font-bold active:bg-brand-800"
                >
                  أضف
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {unknownMarked.length > 0 && (
        <>
          <h2 className="text-lg font-extrabold mb-2 text-slate-500">متعلم «مش عارف»</h2>
          <div className="space-y-2">
            {unknownMarked.map((m) => (
              <Card key={m.id} className="!p-3 opacity-80">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[17px] flex-1">{m.label}</span>
                  <button
                    type="button"
                    onClick={() => go('personForm', { mode: 'quick', relateTo: m.personId, relation: m.kind })}
                    className="min-h-12 px-3 rounded-xl border border-brand-600 text-brand-700 dark:text-brand-300 font-bold"
                  >
                    عرفته؟ أضفه
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
