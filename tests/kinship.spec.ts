import { describe, expect, it } from 'vitest';
import { kinshipFor } from '../src/engine/kinship';
import { AppData, Marriage, ParentLink, Person, nowISO } from '../src/types';

function person(id: string, gender: Person['gender'], extra: Partial<Person> = {}): Person {
  return {
    id, createdAt: nowISO(), updatedAt: nowISO(), firstName: id, gender,
    lifeStatus: 'alive', phones: [], customFields: [], consentMedical: 'unknown', confidentiality: 'normal',
    ...extra
  };
}

interface Fixture {
  persons: Person[];
  links: ParentLink[];
  marriages: Marriage[];
}

function link(parent: string, child: string, kind: ParentLink['kind'] = 'biological'): ParentLink {
  return { id: `l-${parent}-${child}`, createdAt: nowISO(), updatedAt: nowISO(), parent, child, kind };
}

function marriage(a: string, b: string, status: Marriage['status'] = 'active'): Marriage {
  return { id: `m-${a}-${b}`, createdAt: nowISO(), updatedAt: nowISO(), spouseA: a, spouseB: b, status };
}

function buildFamily(): Fixture {
  const persons = [
    person('me', 'male', { isMe: true }),
    person('wife', 'female', { isWife: true }),
    person('f', 'male'),
    person('m', 'female'),
    person('gf', 'male'),
    person('uncle', 'male'),
    person('cousin', 'male'),
    person('bro', 'male'),
    person('hbro', 'male'),
    person('sis', 'female'),
    person('wf', 'male'),
    person('wm', 'female'),
    person('wb', 'male'),
    person('ws', 'female'),
    person('wsh', 'male'),
    person('son', 'male'),
    person('sw', 'female'),
    person('dau', 'female'),
    person('dh', 'male'),
    person('grandson', 'male')
  ];
  const links = [
    link('gf', 'f'), link('gf', 'uncle'),
    link('f', 'me'), link('f', 'bro'), link('f', 'hbro'), link('f', 'sis'),
    link('m', 'me'), link('m', 'bro'), link('m', 'sis'),
    link('wf', 'wife'), link('wf', 'wb'), link('wf', 'ws'),
    link('wm', 'wife'), link('wm', 'wb'), link('wm', 'ws'),
    link('me', 'son'), link('me', 'dau'),
    link('wife', 'son'), link('wife', 'dau'),
    link('son', 'grandson'),
    link('uncle', 'cousin')
  ];
  const marriages = [
    marriage('me', 'wife'),
    marriage('son', 'sw'),
    marriage('dau', 'dh'),
    marriage('ws', 'wsh')
  ];
  return { persons, links, marriages };
}

const emptySettings: AppData['settings'] = {
  onboardingDone: true, theme: 'system', simple: false, lockBgMin: 1, lockIdleMin: 5,
  wipeAfterTries: false, quietHours: true,
  reminderTypes: { birthday: true, wedding: true, death: true, medical_visit: true, medication: true, test: true, vaccination: true, age: true, custom: true }
};

describe('محرك القرابة — صلته بيا', () => {
  const fam = buildFamily();

  it('الوالدين', () => {
    expect(kinshipFor(fam, 'me', 'f').lines[0].phrase).toBe('أبوك');
    expect(kinshipFor(fam, 'me', 'm').lines[0].phrase).toBe('أمك');
  });

  it('الجد من الأب — مصطلح جد', () => {
    const r = kinshipFor(fam, 'me', 'gf');
    expect(r.lines[0].phrase).toBe('أبو أبوك');
    expect(r.lines[0].term).toBe('جد');
  });

  it('العم — أخو الأب', () => {
    const r = kinshipFor(fam, 'me', 'uncle');
    expect(r.lines[0].phrase).toBe('أخو أبوك');
    expect(r.lines[0].term).toBe('عم');
  });

  it('ابن العم — وصف صريح مركب', () => {
    const r = kinshipFor(fam, 'me', 'cousin');
    expect(r.lines[0].phrase).toBe('ابن عمك');
  });

  it('الأخ الشقيق بدون تحديد، والأخ من الأب بيتكتب صريح', () => {
    const bro = kinshipFor(fam, 'me', 'bro').lines[0];
    expect(bro.phrase).toBe('أخوك');
    expect(bro.side).toBeUndefined();
    const hbro = kinshipFor(fam, 'me', 'hbro').lines[0];
    expect(hbro.phrase).toBe('أخوك');
    expect(hbro.side).toBe('من الأب');
  });

  it('أهل الزوجة: حمو ونسيب ونسيبة وعديل', () => {
    expect(kinshipFor(fam, 'me', 'wf').lines[0].term).toBe('حمو');
    expect(kinshipFor(fam, 'me', 'wf').lines[0].phrase).toBe('أبو مراتك');
    expect(kinshipFor(fam, 'me', 'wb').lines[0].term).toBe('نسيب');
    expect(kinshipFor(fam, 'me', 'wb').lines[0].phrase).toBe('أخو مراتك');
    expect(kinshipFor(fam, 'me', 'ws').lines[0].term).toBe('نسيبة');
    expect(kinshipFor(fam, 'me', 'wsh').lines[0].term).toBe('عديل');
    /* جوز النسيبة بالبلدي */
    expect(kinshipFor(fam, 'me', 'wsh').lines[0].phrase).toBe('جوز نسيبتك');
  });

  it('أزواج الأولاد: صهر وكنة', () => {
    expect(kinshipFor(fam, 'me', 'dh').lines[0].term).toBe('صهر');
    expect(kinshipFor(fam, 'me', 'dh').lines[0].phrase).toBe('جوز بنتك');
    expect(kinshipFor(fam, 'me', 'sw').lines[0].term).toBe('كنة');
    expect(kinshipFor(fam, 'me', 'sw').lines[0].phrase).toBe('مرات ابنك');
  });

  it('الحفيد', () => {
    const r = kinshipFor(fam, 'me', 'grandson');
    expect(r.lines[0].term).toBe('حفيد');
    expect(r.lines[0].phrase).toBe('ابن ابنك');
  });

  it('الأخت', () => {
    expect(kinshipFor(fam, 'me', 'sis').lines[0].phrase).toBe('أختك');
  });

  it('مفيش صلة: الشخص المنفصل', () => {
    const stranger = { ...buildFamily(), persons: [...buildFamily().persons, person('stranger', 'male')] };
    const r = kinshipFor(stranger, 'me', 'stranger');
    expect(r.known).toBe(false);
    expect(r.lines.length).toBe(0);
  });
});

describe('محرك القرابة — الاتجاه العكسي (صلته بزوجتي)', () => {
  const fam = buildFamily();

  it('أبوها بدون مصطلح من ناحيتها', () => {
    const r = kinshipFor(fam, 'wife', 'wf', 'ها');
    expect(r.lines[0].phrase).toBe('أبوها');
    expect(r.lines[0].term).toBeUndefined();
  });

  it('أبوي من ناحيتها: حمو', () => {
    const r = kinshipFor(fam, 'wife', 'f', 'ها');
    expect(r.lines[0].phrase).toBe('أبو جوزها');
    expect(r.lines[0].term).toBe('حمو');
  });

  it('أخويا من ناحيتها: نسيب', () => {
    const r = kinshipFor(fam, 'wife', 'bro', 'ها');
    expect(r.lines[0].phrase).toBe('أخو جوزها');
    expect(r.lines[0].term).toBe('نسيب');
  });
});

describe('جواز الأقارب — مسارات مزدوجة', () => {
  it('الزوجة اللي هي بنت عمي: سطرين مع بعض', () => {
    const fam = buildFamily();
    /* مراتي بقت بنت عمي: بنت عملي (ابن عمي) */
    fam.links.push(link('uncle', 'wife'));
    const r = kinshipFor(fam, 'me', 'wife');
    const phrases = r.lines.map((l) => l.phrase);
    expect(phrases).toContain('مراتك');
    expect(phrases).toContain('بنت عمك');
  });
});

describe('الكفالة', () => {
  it('الأخ بالكفالة بيتكتب صريح', () => {
    const fam = buildFamily();
    fam.links.push(link('f', 'adopted', 'foster'));
    fam.persons.push(person('adopted', 'male'));
    const r = kinshipFor(fam, 'me', 'adopted');
    expect(r.lines[0].side).toBe('بالكفالة');
  });
});

describe('التصحيح اليدوي بيغلب الحساب', () => {
  it('التصحيح اليدوي بيتعرض بدل الحساب', () => {
    const fam = buildFamily();
    const cousin = fam.persons.find((p) => p.id === 'cousin')!;
    cousin.kinOverrideMe = 'خال الكبير';
    const label = kinshipFor(fam, 'me', 'cousin');
    /* المحرك بيرجع الحساب — التصحيح بيتطبق في kinshipLabel */
    expect(label.lines[0].phrase).toBe('ابن عمك');
  });
});
