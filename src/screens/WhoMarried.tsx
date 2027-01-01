/* مين متزوج مين: كل الزيجات في مكان واحد — من غير ما تفتح كل شخص */
import React from 'react';
import { useApp } from '../state/AppContext';
import { Card, Chip, PageHeader } from '../ui/components';
import { formatDate } from '../engine/dateutils';

const STATUS: Record<string, string> = {
  active: 'قائم', divorced: 'بالطلاق', ended_death: 'انتهى بالوفاة', unknown: 'غير معروف'
};

export function WhoMarriedScreen() {
  const { data, go } = useApp();
  if (!data) return null;

  const nameOf = (id: string) => {
    const p = data.persons.find((x) => x.id === id);
    return p?.firstName ?? 'شخص محذوف';
  };

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <PageHeader title="مين متزوج مين" onBack={() => go('more')} />
      {data.marriages.length === 0 ? (
        <Card><p className="text-slate-500">مفيش زيجات متسجلة.</p></Card>
      ) : (
        <div className="space-y-2">
          {data.marriages.map((m) => (
            <Card key={m.id}>
              <div className="flex items-center justify-between mb-1">
                <button type="button" className="font-extrabold text-[17px] text-start" onClick={() => go('person', { personId: m.spouseA })}>
                  {nameOf(m.spouseA)}
                </button>
                <span className="text-slate-400 mx-2">جوّز</span>
                <button type="button" className="font-extrabold text-[17px] text-end flex-1" onClick={() => go('person', { personId: m.spouseB })}>
                  {nameOf(m.spouseB)}
                </button>
              </div>
              <div className="flex items-center gap-2 text-slate-500 text-[15px]">
                <Chip tone={m.status === 'active' ? 'ok' : m.status === 'unknown' ? 'neutral' : 'err'}>{STATUS[m.status]}</Chip>
                {m.date && <span>من {formatDate(m.date)}</span>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
