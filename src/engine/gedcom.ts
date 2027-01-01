/* استيراد GEDCOM 5.5.1 — استيراد اختياري مرة واحدة. بنعرض معاينة بالأعداد قبل ما ننفذ.
   ملاحظة: ملفات نسخة «شجرة عائلتي» الاحتياطية ليها صيغة خاصة — محتاجين عينة ملف عشان نضيف دعمها. */
import { Gender, Marriage, ParentLink, Person, LifeStatus, makeId, nowISO } from '../types';

export interface GedcomParseResult {
  persons: Person[];
  marriages: Marriage[];
  links: ParentLink[];
  counts: { persons: number; marriages: number; links: number };
  warnings: string[];
}

interface GedcomLine {
  level: number;
  xref?: string;
  tag: string;
  value?: string;
}

function parseLines(text: string): GedcomLine[] {
  const out: GedcomLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(/^(\d+)\s+(?:(@[^@]+@)\s+)?(\w+)(?:\s(.*))?$/);
    if (m) {
      out.push({ level: parseInt(m[1], 10), xref: m[2], tag: m[3].toUpperCase(), value: m[4] });
    }
  }
  return out;
}

const MONTHS: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12
};

/* تحويل تاريخ GEDCOM لتاريخ جزئي — ممنوع نكمل الناقص من عندنا */
function parseGedDate(v?: string): { kind: 'full' | 'month-year' | 'year' | 'approx' | 'unknown'; y?: number; m?: number; d?: number } {
  if (!v) return { kind: 'unknown' };
  const s = v.trim().toUpperCase();
  const approx = /^(ABT|EST|CAL|ABOUT)\s+/.test(s);
  const clean = s.replace(/^(ABT|EST|CAL|ABOUT)\s+/, '');
  const m = clean.match(/^(\d{1,2})\s+([A-Z]{3})\s+(\d{4})$/);
  if (m && MONTHS[m[2]]) {
    return { kind: 'full', d: parseInt(m[1], 10), m: MONTHS[m[2]], y: parseInt(m[3], 10) };
  }
  const my = clean.match(/^([A-Z]{3})\s+(\d{4})$/);
  if (my && MONTHS[my[1]]) return { kind: 'month-year', m: MONTHS[my[1]], y: parseInt(my[2], 10) };
  const y = clean.match(/^(\d{4})$/);
  if (y) return { kind: approx ? 'approx' : 'year', y: parseInt(y[1], 10) };
  return { kind: 'unknown' };
}

export function parseGedcom(text: string): GedcomParseResult {
  const lines = parseLines(text);
  const warnings: string[] = [];
  const persons: Person[] = [];
  const marriages: Marriage[] = [];
  const links: ParentLink[] = [];

  interface IndiRaw {
    xref: string;
    name?: { given?: string; surname?: string };
    sex?: string;
    birth?: ReturnType<typeof parseGedDate>;
    death?: ReturnType<typeof parseGedDate>;
  }
  interface FamRaw {
    xref: string;
    husb?: string;
    wife?: string;
    chil: string[];
    marr?: ReturnType<typeof parseGedDate>;
  }
  const indis: IndiRaw[] = [];
  const fams: FamRaw[] = [];

  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (l.level === 0 && l.xref && l.tag === 'INDI') {
      const indi: IndiRaw = { xref: l.xref, chil: [] } as IndiRaw;
      i++;
      while (i < lines.length && lines[i].level > 0) {
        const sub = lines[i];
        if (sub.level === 1) {
          if (sub.tag === 'NAME' && sub.value) {
            const nm = sub.value.match(/^(.*?)\s*\/(.*?)\/\s*(.*)$/);
            if (nm) {
              indi.name = { given: nm[1].trim() || undefined, surname: nm[2].trim() || undefined };
            } else {
              indi.name = { given: sub.value.trim() };
            }
          } else if (sub.tag === 'SEX') {
            indi.sex = sub.value?.trim().toUpperCase();
          } else if (sub.tag === 'BIRT') {
            const d = lines[i + 1];
            if (d && d.level === 2 && d.tag === 'DATE') indi.birth = parseGedDate(d.value);
          } else if (sub.tag === 'DEAT') {
            const d = lines[i + 1];
            if (d && d.level === 2 && d.tag === 'DATE') indi.death = parseGedDate(d.value);
          }
        }
        i++;
      }
      indis.push(indi);
      continue;
    }
    if (l.level === 0 && l.xref && l.tag === 'FAM') {
      const fam: FamRaw = { xref: l.xref, chil: [] };
      while (i < lines.length && lines[i].level > 0) {
        const sub = lines[i];
        if (sub.level === 1) {
          if (sub.tag === 'HUSB') fam.husb = sub.value;
          else if (sub.tag === 'WIFE') fam.wife = sub.value;
          else if (sub.tag === 'CHIL' && sub.value) fam.chil.push(sub.value);
          else if (sub.tag === 'MARR') {
            const d = lines[i + 1];
            if (d && d.level === 2 && d.tag === 'DATE') fam.marr = parseGedDate(d.value);
          }
        }
        i++;
      }
      fams.push(fam);
      continue;
    }
    i++;
  }

  const xrefToId = new Map<string, string>();
  for (const indi of indis) {
    const id = makeId();
    xrefToId.set(indi.xref, id);
    const firstName = indi.name?.given || 'بدون اسم';
    if (!indi.name?.given) warnings.push(`فيه شخص من غير اسم في الملف (معرفه ${indi.xref})`);
    const person: Person = {
      id,
      createdAt: nowISO(),
      updatedAt: nowISO(),
      firstName,
      familyName: indi.name?.surname,
      gender: indi.sex === 'F' ? 'female' : indi.sex === 'M' ? 'male' : 'unknown',
      birthDate: indi.birth && indi.birth.kind !== 'unknown' ? indi.birth : undefined,
      lifeStatus: (indi.death ? 'deceased' : 'alive') as LifeStatus,
      deathDate: indi.death && indi.death.kind !== 'unknown' ? indi.death : undefined,
      phones: [],
      customFields: [],
      consentMedical: 'unknown',
      confidentiality: 'normal'
    };
    persons.push(person);
  }

  for (const fam of fams) {
    const a = fam.husb && xrefToId.get(fam.husb);
    const b = fam.wife && xrefToId.get(fam.wife);
    if (a && b) {
      marriages.push({
        id: makeId(),
        createdAt: nowISO(),
        updatedAt: nowISO(),
        spouseA: a,
        spouseB: b,
        status: 'unknown',
        date: fam.marr && fam.marr.kind !== 'unknown' ? fam.marr : undefined
      });
    }
    for (const ch of fam.chil) {
      const childId = xrefToId.get(ch);
      if (!childId) continue;
      if (a) links.push({ id: makeId(), createdAt: nowISO(), updatedAt: nowISO(), parent: a, child: childId, kind: 'biological' });
      if (b) links.push({ id: makeId(), createdAt: nowISO(), updatedAt: nowISO(), parent: b, child: childId, kind: 'biological' });
    }
  }

  return {
    persons,
    marriages,
    links,
    counts: { persons: persons.length, marriages: marriages.length, links: links.length },
    warnings
  };
}
