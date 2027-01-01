/* محرك القرابة — الحساب من الروابط فقط (والد/ابن + زواج)، والمصطلحات المصرية بالوصف الصريح جنبها.
   الضمير: «ك» ليا (صلته بيا)، «ها» لزوجتي (صلته بزوجتي). */
import { AppData, Gender, KinshipLine, MarriageStatus, Person } from '../types';

interface HEdge {
  to: string;
  kind: 'up' | 'down' | 'spouse';
  via?: string; // للنزول: معرف الوالد
  upGender?: Gender;
  spGender?: Gender;
  mStatus?: MarriageStatus;
  foster?: boolean;
}

interface NodeInfo { phrase: string; term?: TermEntry; side?: string; foster?: boolean; note?: string }

const MAX_DEPTH = 12;
const MAX_PATHS = 8;

/* قاموس المصطلحات: X بتتبدل بـ «ك» (بيا) أو «ها» (بزوجتي). لو مفيش مصطلح مختصر، الوصف الصريح لوحده.
   base = المصطلح للعرض (زي ما الناس بتقوله)، comp = شكله بالضمير للتركيب جوه وصف أعمق (ابن عمك). */
interface TermEntry {
  base: string;
  comp: string; // بصيغة «ك» — و«ها» بتتولد بتبديل آخر ك
}

const TERM_PATTERNS: [string, string, string][] = [
  ['أبو مراتX', 'حمو', 'حمو'], ['أم مراتX', 'حماة', 'حماة'],
  ['أبو جوزX', 'حمو', 'حمو'], ['أم جوزX', 'حماة', 'حماة'],
  ['أخو مراتX', 'نسيب', 'نسيبك'], ['أخت مراتX', 'نسيبة', 'نسيبتك'],
  ['أخو جوزX', 'نسيب', 'نسيبك'], ['أخت جوزX', 'نسيبة', 'نسيبتك'],
  ['جوز أختX', 'عديل', 'عديلك'], ['مرات أخوX', 'سلفة', 'سلفة'],
  ['جوز نسيبX', 'عديل', 'عديلك'], ['مرات نسيبX', 'سلفة', 'سلفة'],
  ['جوز نسيبتX', 'عديل', 'عديلك'], ['مرات عمX', 'زوجة عم', 'مرات عمك'],
  ['جوز بنتX', 'صهر', 'صهرك'], ['مرات ابنX', 'كنة', 'كنة'],
  ['أبو أبوX', 'جد', 'جدك'], ['أبو أمX', 'جد', 'جدك'],
  ['أم أبوX', 'جدة', 'جدتك'], ['أم أمX', 'جدة', 'جدتك'],
  ['ابن ابنX', 'حفيد', 'حفيدك'], ['ابن بنتX', 'حفيد', 'حفيدك'],
  ['بنت ابنX', 'حفيدة', 'حفيدتك'], ['بنت بنتX', 'حفيدة', 'حفيدتك'],
  ['أخو أبوX', 'عم', 'عمك'], ['أخت أبوX', 'عمة', 'عمتك'],
  ['أخو أمX', 'خال', 'خالك'], ['أخت أمX', 'خالة', 'خالتك'],
  ['مراتX', 'زوجة', 'مراتك'], ['جوزX', 'زوج', 'جوزك']
];

function termFor(phrase: string, sfx: 'ك' | 'ها'): TermEntry | undefined {
  for (const [pat, base, comp] of TERM_PATTERNS) {
    if (phrase === pat.replace('X', sfx)) {
      return { base, comp: sfx === 'ك' ? comp : comp.replace(/ك$/, 'ها') };
    }
  }
  return undefined;
}

export interface KinshipInput {
  persons: Person[];
  links: AppData['links'];
  marriages: AppData['marriages'];
}

export function buildAdj(data: KinshipInput, excludeSpouse = false): Map<string, HEdge[]> {
  const persons = new Map(data.persons.map((p) => [p.id, p]));
  const adj = new Map<string, HEdge[]>();
  const push = (id: string, e: HEdge) => {
    if (!adj.has(id)) adj.set(id, []);
    adj.get(id)!.push(e);
  };
  for (const l of data.links) {
    const parent = persons.get(l.parent);
    if (!parent) continue;
    const foster = l.kind === 'foster';
    push(l.child, { to: l.parent, kind: 'up', upGender: parent.gender, foster });
    push(l.parent, { to: l.child, kind: 'down', via: l.parent, foster });
  }
  if (!excludeSpouse) {
    for (const m of data.marriages) {
      const a = persons.get(m.spouseA);
      const b = persons.get(m.spouseB);
      if (!a || !b) continue;
      push(m.spouseA, { to: m.spouseB, kind: 'spouse', spGender: b.gender, mStatus: m.status });
      push(m.spouseB, { to: m.spouseA, kind: 'spouse', spGender: a.gender, mStatus: m.status });
    }
  }
  return adj;
}

/* كل أقصر المسارات بين اتنين (محدودين العدد) */
function allShortestPaths(adj: Map<string, HEdge[]>, from: string, to: string): HEdge[][] {
  if (from === to) return [];
  const dist = new Map<string, number>([[from, 0]]);
  const prevs = new Map<string, { node: string; edge: HEdge }[]>();
  let frontier = [from];
  let found = false;
  for (let depth = 0; depth <= MAX_DEPTH && !found && frontier.length; depth++) {
    const next: string[] = [];
    for (const node of frontier) {
      for (const edge of adj.get(node) ?? []) {
        const d = depth + 1;
        const cur = dist.get(edge.to);
        if (cur === undefined || cur === d) {
          if (cur === undefined) { dist.set(edge.to, d); next.push(edge.to); }
          if (!prevs.has(edge.to)) prevs.set(edge.to, []);
          prevs.get(edge.to)!.push({ node, edge });
          if (edge.to === to) found = true;
        }
      }
    }
    frontier = next;
  }
  if (!found) return [];
  const paths: HEdge[][] = [];
  const build = (node: string, acc: HEdge[]) => {
    if (paths.length >= MAX_PATHS) return;
    if (node === from) { paths.push([...acc]); return; }
    for (const p of prevs.get(node) ?? []) build(p.node, [p.edge, ...acc]);
  };
  build(to, []);
  return paths;
}

/* أولياء الأمور البيولوجيين */
function bioParents(data: KinshipInput, id: string): Set<string> {
  const s = new Set<string>();
  for (const l of data.links) if (l.child === id && l.kind === 'biological') s.add(l.parent);
  return s;
}

export function displayName(p?: Person): string {
  if (!p) return 'شخص محذوف';
  return [p.firstName, p.familyName].filter(Boolean).join(' ');
}

/* تحويل مسار لوصف صريح + مصطلح — سير على المسار مع تجميع (صعود لوالد + نزول منه) في خطوة أخوة */
function describePath(
  data: KinshipInput,
  path: HEdge[],
  startId: string,
  sfx: 'ك' | 'ها',
  targetName: string
): KinshipLine & { note?: string; foster?: boolean } {
  const seq: string[] = [startId];
  for (const e of path) seq.push(e.to);
  const persons = new Map(data.persons.map((p) => [p.id, p]));
  const info = new Map<string, NodeInfo>();

  let i = 0;
  while (i < path.length) {
    const e = path[i];
    const fromNode = seq[i];
    const toNode = seq[i + 1];

    /* أخوة: صعود لوالد بعده نزول لطفل تاني لنفس الوالد — الأخ هو seq[i+2] */
    if (
      e.kind === 'up' &&
      i + 1 < path.length &&
      path[i + 1].kind === 'down' &&
      path[i + 1].via === e.to &&
      path[i + 1].to !== fromNode
    ) {
      const sibNode = seq[i + 2];
      const sib = persons.get(sibNode);
      const role = sib?.gender === 'female' ? 'أخت' : 'أخو';
      const ownerInfo = info.get(fromNode);
      /* الأخوة بتتركب بالوصف الصريح لصاحبها: «أخو مراتك» مش «أخو زوجتك» */
      const phrase = fromNode === startId || !ownerInfo
        ? role + sfx
        : role + ' ' + ownerInfo.phrase;
      /* الأخ من الأب أو من الأم بيتكتب صريح، مش «أخ» وبس */
      let side: string | undefined;
      const ownerParents = bioParents(data, fromNode);
      const sibParents = bioParents(data, sibNode);
      const shared = [...ownerParents].filter((x) => sibParents.has(x));
      const onlyForBoth = ownerParents.size === 1 && sibParents.size === 1 && shared.length === 1;
      if (shared.length === 1 && !onlyForBoth) {
        const sharedP = persons.get(shared[0]);
        const viaFather = sharedP?.gender !== 'female';
        const ownerIsSpouse = ownerInfo && (ownerInfo.phrase === 'مرات' + sfx || ownerInfo.phrase === 'جوز' + sfx);
        if (fromNode === startId) side = viaFather ? 'من الأب' : 'من الأم';
        else if (ownerIsSpouse) side = viaFather ? 'من أبوها' : 'من أمها';
        else side = viaFather ? 'من ناحية الأب' : 'من ناحية الأم';
      }
      const foster = !!(e.foster || path[i + 1].foster);
      info.set(sibNode, { phrase, term: termFor(phrase, sfx), side, foster });
      i += 2;
      continue;
    }

    if (e.kind === 'up') {
      const role = e.upGender === 'female' ? 'أم' : e.upGender === 'male' ? 'أبو' : 'والد';
      const prev = info.get(fromNode);
      const phrase = fromNode === startId || !prev ? role + sfx : role + ' ' + (prev.term?.comp ?? prev.phrase);
      info.set(toNode, { phrase, term: termFor(phrase, sfx), foster: e.foster });
    } else if (e.kind === 'down') {
      const child = persons.get(toNode);
      const role = child?.gender === 'female' ? 'بنت' : child?.gender === 'male' ? 'ابن' : 'طفل';
      const prev = info.get(fromNode);
      const phrase = fromNode === startId || !prev ? role + sfx : role + ' ' + (prev.term?.comp ?? prev.phrase);
      info.set(toNode, { phrase, term: termFor(phrase, sfx), foster: e.foster });
    } else {
      const role = e.spGender === 'female' ? 'مرات' : 'جوز';
      const prev = info.get(fromNode);
      const phrase = fromNode === startId || !prev ? role + sfx : role + ' ' + (prev.term?.comp ?? prev.phrase);
      const note = e.mStatus === 'divorced' ? 'زواج سابق' : e.mStatus === 'ended_death' ? 'انتهى بالوفاة' : undefined;
      info.set(toNode, { phrase, term: termFor(phrase, sfx), note });
    }
    i += 1;
  }

  const finalId = seq[seq.length - 1];
  const final = info.get(finalId) ?? { phrase: targetName };
  const pathLabels: string[] = [];
  for (let k = 1; k < seq.length; k++) {
    const n = info.get(seq[k]);
    if (n) pathLabels.push(n.term?.base ?? n.phrase);
  }
  return {
    phrase: final.phrase,
    term: final.term?.base,
    side: final.side,
    path: pathLabels.length ? pathLabels : [targetName],
    manual: false,
    note: final.note,
    foster: final.foster
  };
}

/* الواجهة الرئيسية: صلة شخص بمرجع. sfx: «ك» ليا، «ها» لزوجتي */
export function kinshipFor(
  data: KinshipInput,
  fromId: string,
  targetId: string,
  sfx: 'ك' | 'ها' = 'ك'
): { lines: KinshipLine[]; known: boolean } {
  if (fromId === targetId) {
    return { lines: [{ phrase: 'نفس الشخص', term: 'أنت', path: [] }], known: true };
  }
  const adj = buildAdj(data);
  const paths = allShortestPaths(adj, fromId, targetId);
  if (paths.length === 0) return { lines: [], known: false };

  const target = data.persons.find((p) => p.id === targetId);
  const results: KinshipLine[] = [];
  const seen = new Set<string>();
  const pushLine = (p: HEdge[]) => {
    const r = describePath(data, p, fromId, sfx, displayName(target));
    const key = r.phrase + '|' + (r.side ?? '') + '|' + (r.foster ? 'f' : '');
    if (seen.has(key)) return;
    seen.add(key);
    results.push({
      phrase: r.phrase,
      term: r.term,
      side: r.side || (r.foster ? 'بالكفالة' : undefined),
      path: r.path,
      manual: false
    });
  };
  for (const p of paths) pushLine(p);

  /* جواز الأقارب: لو الجوز/المرات قريب بالدم كمان، بنعرض السطرين مع بعض.
     بنشيل مسار «شريك أبو العيال» التلقائي (زي أم ابنك) لأنه مش معلومة جديدة، وبندور على صلة الدم الحقيقية */
  const isSpouse = data.marriages.some(
    (m) => (m.spouseA === fromId && m.spouseB === targetId) || (m.spouseB === fromId && m.spouseA === targetId)
  );
  if (isSpouse) {
    /* العيال المشتركين: نحذف حواف الصعود منهم للشريك عشان المسار يوصّل لصلة الدم مش للأبوة المشتركة */
    const fromKids = new Set(data.links.filter((l) => l.parent === fromId).map((l) => l.child));
    const targetKids = new Set(data.links.filter((l) => l.parent === targetId).map((l) => l.child));
    const commonKids = [...fromKids].filter((c) => targetKids.has(c));
    const bloodAdj = buildAdj(data, true);
    for (const kid of commonKids) {
      const edges = bloodAdj.get(kid);
      if (edges) bloodAdj.set(kid, edges.filter((e) => !(e.kind === 'up' && e.to === targetId)));
    }
    const bloodPaths = allShortestPaths(bloodAdj, fromId, targetId);
    for (const p of bloodPaths.slice(0, 2)) pushLine(p);
  }

  return { lines: results, known: results.length > 0 };
}

/* صلة مختصرة للعرض في القوائم — التصحيح اليدوي بيغلب الحساب */
export function kinshipLabel(
  data: KinshipInput,
  fromId: string,
  target: Person,
  sfx: 'ك' | 'ها' = 'ك'
): { line: string; known: boolean; manual: boolean } {
  const meId = data.persons.find((p) => p.isMe)?.id;
  const manual = fromId === meId ? target.kinOverrideMe : target.kinOverrideWife;
  if (manual) return { line: manual, known: true, manual: true };
  const res = kinshipFor(data, fromId, target.id, sfx);
  if (!res.known || res.lines.length === 0) {
    return { line: 'الصلة غير معروفة', known: false, manual: false };
  }
  const l = res.lines[0];
  const side = l.side ? ` (${l.side})` : '';
  const line = l.term ? `${l.term}${side} — ${l.phrase}` : `${l.phrase}${side}`;
  return { line, known: true, manual: false };
}

/* الواجهة: صلة شخص بمرجع — بسطرين لو قريب من الناحيتين */
export function kinshipBothRefs(
  data: KinshipInput,
  meId: string | undefined,
  wifeId: string | undefined,
  targetId: string
): { me: KinshipLine[]; wife: KinshipLine[] } {
  const me = meId ? kinshipFor(data, meId, targetId, 'ك').lines : [];
  const wife = wifeId ? kinshipFor(data, wifeId, targetId, 'ها').lines : [];
  return { me, wife };
}

/* أقرب مسافة بالقفزات — لترتيب قائمة العيلة */
export function hopDistance(adj: Map<string, HEdge[]>, from: string, to: string): number {
  if (from === to) return 0;
  const dist = new Map<string, number>([[from, 0]]);
  let frontier = [from];
  let d = 0;
  while (frontier.length && d < MAX_DEPTH) {
    d += 1;
    const next: string[] = [];
    for (const n of frontier) {
      for (const e of adj.get(n) ?? []) {
        if (dist.has(e.to)) continue;
        dist.set(e.to, d);
        if (e.to === to) return d;
        next.push(e.to);
      }
    }
    frontier = next;
  }
  return MAX_DEPTH + 1;
}
