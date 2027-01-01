/* مين فين: الأفراد مجمعة حسب المحافظة أو المدينة، بأعداد بس — والعنوان الكامل مخفي */
import React, { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Card, Chip, PageHeader, Segmented } from '../ui/components';
import { matchesQuery } from '../engine/arabic';

export function WhoWhereScreen() {
  const { data, go } = useApp();
  const [mode, setMode] = useState<'governorate' | 'city'>('governorate');

  const groups = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, string[]>();
    for (const p of data.persons) {
      const addr = p.address;
      if (!addr?.governorate) continue;
      const key = mode === 'governorate'
        ? addr.governorate === 'خارج مصر' ? `خارج مصر${addr.abroadCountry ? ' — ' + addr.abroadCountry : ''}` : addr.governorate
        : addr.city || addr.governorate;
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p.id);
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [data, mode]);

  const nameOf = (id: string) => data?.persons.find((p) => p.id === id)?.firstName ?? '';

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <PageHeader title="مين فين" onBack={() => go('more')} />
      <p className="text-slate-500 mb-3">أعداد بس من غير عناوين تفصيلية — والعنوان الكامل بيبقى في صفحة الشخص لوحدها.</p>
      <div className="mb-4">
        <Segmented value={mode} onChange={setMode} options={[{ id: 'governorate', label: 'حسب المحافظة' }, { id: 'city', label: 'حسب المدينة' }]} />
      </div>
      {groups.length === 0 ? (
        <Card><p className="text-slate-500">لسه مفيش عناوين متسجلة — ضيفها من صفحة أي شخص (تفاصيل إضافية).</p></Card>
      ) : (
        <div className="space-y-2">
          {groups.map(([place, ids]) => (
            <Card key={place}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-extrabold text-lg">{place}</span>
                <Chip tone="info">{ids.length}</Chip>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ids.map((id) => (
                  <button key={id} type="button" onClick={() => go('person', { personId: id })} className="rounded-lg bg-slate-100 dark:bg-slate-700 px-2.5 py-1.5 text-[15px] font-bold active:bg-brand-100">
                    {nameOf(id)}
                  </button>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function matchesQueryExport(h: (string | undefined)[], q: string) {
  return matchesQuery(h, q);
}
