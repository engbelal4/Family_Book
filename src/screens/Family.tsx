/* شاشة العائلة: بحث واحد ظاهر فوق، قائمة مرتبة بالأقرب، وزر كبير ثابت «إضافة شخص» */
import React, { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Avatar, Chip, SearchInput } from '../ui/components';
import { IconFamily, IconPlus } from '../ui/icons';
import { ageDisplay } from '../engine/dateutils';
import { kinshipLabel } from '../engine/kinship';
import { matchesQuery } from '../engine/arabic';
import { maritalStatus } from '../engine/marital';

export function FamilyScreen() {
  const { data, go } = useApp();
  const [q, setQ] = useState('');

  const me = data?.persons.find((p) => p.isMe);

  /* فهرس البحث: الاسم والتليفون والصلة — من غير ما الرقم نفسه يظهر في النتيجة */
  const results = useMemo(() => {
    if (!data) return [];
    const withKin = data.persons.map((p) => {
      const kin = me ? kinshipLabel(data, me.id, p) : { line: '', known: false, manual: false };
      const phones = p.phones.map((x) => x.number).join(' ');
      const marital = maritalStatus(p.id, data).label;
      return { p, kin, phones, marital };
    });
    let list = withKin;
    if (q.trim()) {
      list = withKin.filter((x) => matchesQuery([x.p.firstName, x.p.familyName, x.p.nickname, x.phones, x.kin.line], q));
    }
    return list;
  }, [data, q, me]);

  if (!data) return null;

  return (
    <div className="max-w-2xl mx-auto p-4 pb-28">
      <h1 className="text-2xl font-extrabold mb-3">العائلة</h1>

      <div className="sticky top-0 z-10 -mx-4 px-4 py-2 bg-slate-50 dark:bg-slate-900">
        <SearchInput value={q} onChange={setQ} placeholder="ابحث بالاسم أو التليفون أو الصلة" />
      </div>

      {results.length === 0 ? (
        <div className="py-16 text-center">
          {q ? (
            <p className="text-slate-500 text-lg">مفيش حد بالاسم ده — بس اكتب جزء من الاسم أو رقم التليفون أو الصلة (زي: عم، خال).</p>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <IconFamily className="w-14 h-14 text-slate-300" />
              <p className="text-slate-500 text-lg">ابدأ بضافتك</p>
            </div>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
          {results.map(({ p, kin, marital }) => (
            <button
              key={p.id}
              type="button"
              onClick={() => go('person', { personId: p.id })}
              className="flex w-full items-center gap-3 py-3 text-start active:bg-slate-100 dark:active:bg-slate-800 rounded-xl px-1"
            >
              <Avatar name={p.firstName} gender={p.gender} deceased={p.lifeStatus === 'deceased'} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-extrabold text-[17px] truncate">{p.firstName} {p.familyName ?? ''}</span>
                  {p.isMe && <Chip tone="info">أنا</Chip>}
                  {p.isWife && <Chip tone="info">زوجتي</Chip>}
                  {p.lifeStatus === 'deceased' && <Chip>رحمه الله</Chip>}
                </div>
                <div className="text-slate-500 text-[15px] truncate">
                  {kin.line}
                  {kin.line && marital ? ' • ' : ''}
                  {marital}
                </div>
              </div>
              <div className="text-slate-500 text-[14px] shrink-0">{ageDisplay(p.birthDate, p.lifeStatus, p.deathDate).text}</div>
            </button>
          ))}
        </div>
      )}

      {/* زر ثابت كبير */}
      <div className="fixed bottom-20 inset-x-0 z-20 px-4 pointer-events-none">
        <div className="max-w-2xl mx-auto pointer-events-auto">
          <button
            type="button"
            onClick={() => go('personForm', { mode: 'add' })}
            className="w-full min-h-14 rounded-2xl bg-brand-700 text-white text-lg font-extrabold shadow-lg flex items-center justify-center gap-2 active:bg-brand-800"
          >
            <IconPlus className="w-6 h-6" /> إضافة شخص
          </button>
        </div>
      </div>
    </div>
  );
}
