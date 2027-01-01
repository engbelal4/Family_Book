/* كل الأدوية الحالية للعيلة — الشاشة التالتة في الوضع البسيط، وكمان متاحة من الصحة */
import React from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, PageHeader } from '../ui/components';
import { Isolate } from '../ui/components';
import { IconPill } from '../ui/icons';
import { IconSettings } from '../ui/icons';

export function SimpleMedsScreen() {
  const { data, go, settings } = useApp();

  if (!data) return null;

  const byPerson = data.medical.medications
    .filter((m) => m.active !== false)
    .map((m) => ({ med: m, person: data.persons.find((p) => p.id === m.personId) }))
    .filter((x) => !!x.person);

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24">
      <PageHeader
        title="الأدوية"
        onBack={settings.simple ? undefined : () => go('more')}
        action={
          settings.simple ? (
            <Button size="sm" variant="ghost" icon={<IconSettings className="w-5 h-5" />} onClick={async () => {
              const { updateSettings } = await import('../state/lock');
              await updateSettings({ simple: false });
              go('more');
            }}>
              إعدادات
            </Button>
          ) : undefined
        }
      />
      {byPerson.length === 0 ? (
        <Card><p className="text-slate-500 flex items-center gap-2"><IconPill className="w-5 h-5" /> مفيش أدوية حالية متسجلة.</p></Card>
      ) : (
        <div className="space-y-3">
          {byPerson.map(({ med, person }) => (
            <Card key={med.id} onClick={() => go('health', { personId: person!.id })}>
              <div className="font-extrabold text-lg">{person!.firstName}</div>
              <div className="text-[17px]"><Isolate>{med.brandName}</Isolate>{med.dose ? ` — ${med.dose}` : ''}</div>
              {med.times?.length > 0 && (
                <div className="text-slate-500 text-[15px] mt-1">
                  {med.times.map((t) => (t === 'morning' ? 'الصبح' : t === 'noon' ? 'الظهر' : t === 'evening' ? 'المغرب' : t === 'bedtime' ? 'قبل النوم' : 'وقت محدد')).join('، ')}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
