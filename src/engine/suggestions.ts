/* محرك الاقتراحات — الشجرة بتتبني من المركز للخارج، والترتيب اقتراح مش إجبار.
   ممنوع اقتراح حد بعيد قبل ما الأساس يكتمل، وممنوع أكتر من تلات اقتراحات في المرة. */
import { AppData, Person, Suggestion } from '../types';
import { ageAt } from './dateutils';

function parentsOf(data: AppData, id: string): Person[] {
  const ids = new Set(data.links.filter((l) => l.child === id).map((l) => l.parent));
  return data.persons.filter((p) => ids.has(p.id));
}

function fatherOf(data: AppData, id: string): Person | undefined {
  return parentsOf(data, id).find((p) => p.gender === 'male');
}

function motherOf(data: AppData, id: string): Person | undefined {
  return parentsOf(data, id).find((p) => p.gender === 'female');
}

function childrenOf(data: AppData, id: string): Person[] {
  const ids = new Set(data.links.filter((l) => l.parent === id).map((l) => l.child));
  return data.persons.filter((p) => ids.has(p.id));
}

function spouseIdsOf(data: AppData, id: string): string[] {
  const ids: string[] = [];
  for (const m of data.marriages) {
    if (m.spouseA === id) ids.push(m.spouseB);
    if (m.spouseB === id) ids.push(m.spouseA);
  }
  return ids;
}

function isAdult(p: Person): boolean {
  if (!p.birthDate || p.birthDate.kind !== 'full' || !p.birthDate.y) return true; // مش معروف العمر: نحسبه بالغ
  const age = ageAt(p.birthDate, new Date());
  if (age == null) return true;
  return age >= 18;
}

function nameOf(p: Person): string {
  return p.firstName;
}

/* هل الشخص له أصل في الشجرة (مش مرتبط بحاجة)؟ */
function linked(p: Person, data: AppData): boolean {
  const isRef = p.isMe || p.isWife;
  const hasLinks =
    data.links.some((l) => l.parent === p.id || l.child === p.id) ||
    data.marriages.some((m) => m.spouseA === p.id || m.spouseB === p.id);
  return isRef || hasLinks;
}

/* البناء: كل خطوة تقترح اللي بعدها بالترتيب من المركز للخارج */
export function computeSuggestions(data: AppData, opts?: { max?: number; focusPersonId?: string }): Suggestion[] {
  const max = Math.min(opts?.max ?? 3, 3); // ممنوع أكتر من تلاتة
  const me = data.persons.find((p) => p.isMe);
  const wife = data.persons.find((p) => p.isWife);
  if (!me) return [];
  const out: Suggestion[] = [];
  const focused = opts?.focusPersonId;
  const add = (s: Suggestion) => {
    if (out.length >= max) return;
    if (focused && s.personId !== focused) return;
    if (out.some((x) => x.id === s.id)) return;
    out.push(s);
  };

  /* 1) أولادنا */
  const ourChildren = me && wife ? childrenOf(data, me.id).filter((c) => spouseIdsOf(data, c.id).includes(wife.id) || true) : childrenOf(data, me.id);
  const kidsCount = wife ? childrenOf(data, me.id).filter((c) => parentsOf(data, c.id).some((p) => p.id === wife.id)).length : childrenOf(data, me.id).length;
  void ourChildren;
  if (kidsCount === 0 && !me.flags?.noChildren) {
    add({
      id: 'me-children',
      kind: 'child',
      personId: me.id,
      personName: nameOf(me),
      title: 'عندكم أولاد؟ أضف ابن أو بنت',
      tier: 1
    });
  }

  /* 2) آباؤنا وأمهاتنا: أب وأم كل واحد فينا */
  const parentChecks: [Person | undefined, 'father' | 'mother', (p: Person) => string][] = [
    [fatherOf(data, me.id), 'father', (p) => (p.isWife ? 'أضف والد ' + (wife ? nameOf(wife) : 'زوجتك') : `أضف والدك ${nameOf(p)}`)],
    [motherOf(data, me.id), 'mother', (p) => `أضف والدتك ${nameOf(p)}`]
  ];
  // الطلب: أنا الأول (أبويا وأمي) وبعدين أهل زوجتي
  const order: Person[] = [me];
  if (wife) order.push(wife);
  for (const refP of order) {
    const f = fatherOf(data, refP.id);
    const m = motherOf(data, refP.id);
    const who = refP.isMe ? 'ك' : ` ${nameOf(refP)}`;
    if (!f && !refP.flags?.noFather) {
      add({
        id: `father-${refP.id}`,
        kind: 'father',
        personId: refP.id,
        personName: nameOf(refP),
        title: refP.isMe ? 'أضف والدك' : `أضف والد${who} (${nameOf(refP)})`,
        tier: 2
      });
    }
    if (!m && !refP.flags?.noMother) {
      add({
        id: `mother-${refP.id}`,
        kind: 'mother',
        personId: refP.id,
        personName: nameOf(refP),
        title: refP.isMe ? 'أضف والدتك' : `أضف والدة${who} (${nameOf(refP)})`,
        tier: 2
      });
    }
  }
  void parentChecks;

  /* الأساس (أنا + الزوجة + الأولاد + الآباء) لازم يكتمل قبل أي اقتراح أبعد */
  const foundationDone = () => {
    if (kidsCount === 0 && !me.flags?.noChildren) return false;
    for (const refP of order) {
      if (!fatherOf(data, refP.id) && !refP.flags?.noFather) return false;
      if (!motherOf(data, refP.id) && !refP.flags?.noMother) return false;
    }
    return true;
  };
  if (!foundationDone()) return out;

  /* 3) أعمامي وعماتي وأخوالي وخالاتي: إخوة والديّ */
  const myParents = parentsOf(data, me.id);
  for (const par of myParents) {
    const parSiblings = childrenOf(data, par.id).filter((c) => c.id !== me.id);
    // إخوة الوالد المقصودين: أبناء والدي الوالد
    const grand = parentsOf(data, par.id);
    const uncles = grand.flatMap((g) => childrenOf(data, g.id)).filter((c) => c.id !== par.id);
    if (uncles.length === 0 && !par.flags?.noSiblings && grand.length > 0) {
      const rel = par.gender === 'female' ? (grand[0].gender === 'female' ? 'خالاتك' : 'أخوالك') : (grand[0].gender === 'female' ? 'عماتك' : 'أعمامك');
      add({
        id: `sib-${par.id}`,
        kind: 'sibling',
        personId: par.id,
        personName: nameOf(par),
        title: `${par.gender === 'female' ? 'أمك' : 'أبوك'} ${nameOf(par)} عنده ${rel}؟ أضف أخوه أو أخته`,
        tier: 3
      });
    }
  }

  /* 4) إخوتي وأخواتي */
  const mySiblings = new Set<string>();
  for (const par of myParents) for (const c of childrenOf(data, par.id)) if (c.id !== me.id) mySiblings.add(c.id);
  if (mySiblings.size === 0 && !me.flags?.noSiblings && myParents.length > 0) {
    add({
      id: 'me-siblings',
      kind: 'sibling',
      personId: me.id,
      personName: nameOf(me),
      title: 'عندك إخوة أو أخوات؟ أضفهم',
      tier: 4
    });
  }

  /* 5) أولاد الإخوة والأخوات */
  for (const sibId of mySiblings) {
    const sib = data.persons.find((p) => p.id === sibId);
    if (!sib) continue;
    if (childrenOf(data, sib.id).length === 0 && !sib.flags?.noChildren && isAdult(sib)) {
      add({
        id: `kids-${sib.id}`,
        kind: 'child',
        personId: sib.id,
        personName: nameOf(sib),
        title: `${nameOf(sib)} عنده أولاد؟`,
        tier: 5
      });
    }
  }

  /* 6) أزواج الأبناء وزوجاتهم */
  for (const childId of (wife ? childrenOf(data, me.id).map((c) => c.id) : childrenOf(data, me.id))) {
    const child = data.persons.find((p) => p.id === childId);
    if (!child) continue;
    if (spouseIdsOf(data, child.id).length === 0 && !child.flags?.noSpouse && isAdult(child) && child.lifeStatus !== 'deceased') {
      add({
        id: `spouse-${child.id}`,
        kind: 'spouse',
        personId: child.id,
        personName: nameOf(child),
        title: `${nameOf(child)} ${child.gender === 'female' ? 'متجوزة؟ أضف جوزها' : 'متجوز؟ أضف مراته'}`,
        tier: 6
      });
    }
  }

  /* 7) أولاد أولادنا الأحفاد */
  const ourKids = childrenOf(data, me.id).concat(wife ? childrenOf(data, wife.id) : []);
  const kidIds = new Set(ourKids.map((k) => k.id));
  for (const kid of ourKids) {
    if (childrenOf(data, kid.id).length === 0 && !kid.flags?.noChildren && spouseIdsOf(data, kid.id).length > 0) {
      add({
        id: `grand-${kid.id}`,
        kind: 'child',
        personId: kid.id,
        personName: nameOf(kid),
        title: `${nameOf(kid)} عنده أولاد؟ (أحفادك)`,
        tier: 7
      });
    }
  }

  /* 8) أهل الزوجة: إخوتها وأخوالها وأعمامها وأولادهم */
  if (wife) {
    const wifeParents = parentsOf(data, wife.id);
    const wifeSiblings = new Set<string>();
    for (const par of wifeParents) for (const c of childrenOf(data, par.id)) if (c.id !== wife.id) wifeSiblings.add(c.id);
    if (wifeSiblings.size === 0 && !wife.flags?.noSiblings && wifeParents.length > 0) {
      add({
        id: 'wife-siblings',
        kind: 'sibling',
        personId: wife.id,
        personName: nameOf(wife),
        title: 'زوجتك عندها إخوة أو أخوات؟ أضفهم',
        tier: 8
      });
    }
    for (const sibId of wifeSiblings) {
      const sib = data.persons.find((p) => p.id === sibId);
      if (!sib) continue;
      if (childrenOf(data, sib.id).length === 0 && !sib.flags?.noChildren && isAdult(sib)) {
        add({ id: `wkids-${sib.id}`, kind: 'child', personId: sib.id, personName: nameOf(sib), title: `${nameOf(sib)} عنده أولاد؟`, tier: 8 });
      }
    }
  }

  /* 9) للخارج: أي شخص مرتبط ناقص أساسياته، الأقرب الأول */
  const others = data.persons.filter((p) => !kidIds.has(p.id) && p.id !== me.id && p.id !== wife?.id && linked(p, data));
  for (const p of others) {
    if (out.length >= max) break;
    if (focused && p.id !== focused) continue;
    if (!fatherOf(data, p.id) && !p.flags?.noFather && parentsOf(data, p.id).length > 0) {
      add({ id: `xf-${p.id}`, kind: 'father', personId: p.id, personName: nameOf(p), title: `أضف والد ${nameOf(p)}`, tier: 9 });
    }
    if (!motherOf(data, p.id) && !p.flags?.noMother && parentsOf(data, p.id).length > 0) {
      add({ id: `xm-${p.id}`, kind: 'mother', personId: p.id, personName: nameOf(p), title: `أضف والدة ${nameOf(p)}`, tier: 9 });
    }
  }

  return out;
}

/* قائمة «ناقص»: كل فرع ناقص لكل شخص، مع علامة «مش عارف» لو متعلم */
export interface MissingItem {
  id: string;
  personId: string;
  personName: string;
  kind: 'father' | 'mother' | 'spouse' | 'children' | 'siblings';
  label: string;
  unknown: boolean; // متعلم «مش عارف»
}

export function computeMissing(data: AppData): MissingItem[] {
  const out: MissingItem[] = [];
  for (const p of data.persons) {
    const n = nameOf(p);
    /* الفرع الناقص بيفضل ظاهر في «ناقص» لحد ما يتكمل — والمتعلم «مش عارف» بيظهر بعده بامتداد خاص */
    if (!fatherOf(data, p.id)) {
      out.push({ id: `mf-${p.id}`, personId: p.id, personName: n, kind: 'father', label: `والد ${n}`, unknown: !!p.flags?.noFather });
    }
    if (!motherOf(data, p.id)) {
      out.push({ id: `mm-${p.id}`, personId: p.id, personName: n, kind: 'mother', label: `والدة ${n}`, unknown: !!p.flags?.noMother });
    }
    const hasSpouse = spouseIdsOf(data, p.id).length > 0;
    const linkedToTree =
      p.isMe || p.isWife ||
      data.links.some((l) => l.parent === p.id || l.child === p.id) ||
      data.marriages.some((m) => m.spouseA === p.id || m.spouseB === p.id);
    if (!hasSpouse && p.lifeStatus === 'alive' && isAdult(p) && linkedToTree) {
      out.push({ id: `ms-${p.id}`, personId: p.id, personName: n, kind: 'spouse', label: `شريك ${n}`, unknown: !!p.flags?.noSpouse });
    }
    /* الأبناء: لمن عنده زواج */
    const isCoupled = data.marriages.some((m) => m.spouseA === p.id || m.spouseB === p.id);
    if (isCoupled && childrenOf(data, p.id).length === 0) {
      out.push({ id: `mc-${p.id}`, personId: p.id, personName: n, kind: 'children', label: `أولاد ${n}`, unknown: !!p.flags?.noChildren });
    }
    /* الإخوة */
    const pars = parentsOf(data, p.id);
    if (pars.length > 0) {
      const sibCount = new Set(pars.flatMap((par) => childrenOf(data, par.id).map((c) => c.id)).filter((x) => x !== p.id)).size;
      if (sibCount === 0) {
        out.push({ id: `mb-${p.id}`, personId: p.id, personName: n, kind: 'siblings', label: `إخوة ${n}`, unknown: !!p.flags?.noSiblings });
      }
    }
  }
  /* الناقص الحقيقي الأول، وبعدين المتعلم «مش عارف» */
  return out.sort((a, b) => Number(a.unknown) - Number(b.unknown));
}

/* مؤشر التقدم على خمس خطوات: أنا، الزوجة، الأولاد، الآباء، الإخوة */
export interface ProgressStep {
  id: string;
  label: string;
  done: boolean;
  skipped: boolean;
}

export function progressSteps(data: AppData): ProgressStep[] {
  const me = data.persons.find((p) => p.isMe);
  const wife = data.persons.find((p) => p.isWife);
  if (!me) return [];
  const kids = wife
    ? childrenOf(data, me.id).filter((c) => parentsOf(data, c.id).some((p) => p.id === wife.id))
    : childrenOf(data, me.id);
  const myParents = parentsOf(data, me.id);
  const siblingCount = new Set(myParents.flatMap((par) => childrenOf(data, par.id).map((c) => c.id)).filter((x) => x !== me.id)).size;
  return [
    { id: 'me', label: 'أنا', done: true, skipped: false },
    { id: 'wife', label: 'الزوجة', done: !!wife, skipped: !wife && !!me.flags?.noSpouse },
    {
      id: 'kids',
      label: 'الأولاد',
      done: kids.length > 0 || !!me.flags?.noChildren,
      skipped: kids.length === 0 && !!me.flags?.noChildren
    },
    {
      id: 'parents',
      label: 'الآباء',
      done:
        (myParents.length >= 2 || (myParents.length === 1 && !!(me.flags?.noFather || me.flags?.noMother))) ||
        (myParents.length === 0 && !!(me.flags?.noFather && me.flags?.noMother)),
      skipped: myParents.length < 2 && !!(me.flags?.noFather || me.flags?.noMother)
    },
    {
      id: 'siblings',
      label: 'الإخوة',
      done: siblingCount > 0 || !!me.flags?.noSiblings,
      skipped: siblingCount === 0 && !!me.flags?.noSiblings
    }
  ];
}

/* عدد الأجيال من المرجع */
export function generationCount(data: AppData): number {
  const me = data.persons.find((p) => p.isMe);
  if (!me) return 0;
  let maxDepth = 0;
  const seen = new Set<string>([me.id]);
  let frontier = [me.id];
  while (frontier.length && maxDepth < 12) {
    maxDepth += 1;
    const next: string[] = [];
    for (const id of frontier) {
      for (const l of data.links) {
        const other = l.parent === id ? l.child : l.child === id ? l.parent : null;
        if (other && !seen.has(other)) { seen.add(other); next.push(other); }
      }
    }
    frontier = next;
  }
  return maxDepth;
}
