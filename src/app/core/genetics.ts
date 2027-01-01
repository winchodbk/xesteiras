import { coatOf, COATS, WILD } from '../data/coats';
import { MARES, STALLIONS } from '../data/names';
import { YEAR } from '../data/calendar';
import { CoatId, Genes, Horse, Locus, Save, Sex } from './models';

const LOCI: Locus[] = ['E', 'A', 'C', 'G', 'R', 'D', 'T'];
/** Casta necesaria para 2, 3, 4 y 5 estrellas */
export const STARS = [30, 50, 68, 84];
/** Edad de cría, en jornadas: dos años */
export const ADULT = YEAR * 2;
/** Parentesco desde el que se avisa: medio hermanos o más */
export const TOO_CLOSE = 0.1;

export const clamp = (v: number, min = 0, max = 100) => Math.min(max, Math.max(min, v));
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
export const between = (a: number, b: number) => a + Math.random() * (b - a);
/** Campana de media 0 y desviación 1, más o menos */
const bell = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73;

export const starsOf = (h: Horse) => 1 + STARS.filter((s) => h.casta >= s).length;
export const coat = (h: Horse) => COATS[coatOf(h.genes)];
export const ageOf = (h: Horse, day: number) => day - h.born;
export const isAdult = (h: Horse, day: number) => ageOf(h, day) >= ADULT;
export const isFoal = (h: Horse, day: number) => ageOf(h, day) < YEAR;

export function wildGenes(odds: Record<Locus, number> = WILD): Genes {
  return Object.fromEntries(LOCI.map((l) => [l, [Math.random() < odds[l] ? 1 : 0, Math.random() < odds[l] ? 1 : 0]])) as Genes;
}

/** Un alelo de cada progenitor, al azar */
export const mixGenes = (a: Genes, b: Genes) => Object.fromEntries(LOCI.map((l) => [l, [pick(a[l]), pick(b[l])]])) as Genes;

export function freeName(s: Save, sex: Sex): string {
  const used = new Set([...s.horses, ...s.market.map((o) => o.horse)].map((h) => h.name));
  const list = sex === 'F' ? MARES : STALLIONS;
  const free = list.filter((n) => !used.has(n));
  if (free.length) return pick(free);
  const base = pick(list);
  let n = 2;
  while (used.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

export function makeHorse(s: Save, sex: Sex, over: Partial<Horse>): Horse {
  return {
    id: s.nextId++, name: freeName(s, sex), sex, born: s.day - ADULT, genes: wildGenes(), casta: 35, inbred: 0,
    condition: 75, parasites: 20, herd: 0, sire: null, dam: null, due: null, by: null, seen: true, ...over,
  };
}

type Kin = Pick<Horse, 'id' | 'sire' | 'dam'>;
/** Parentesco entre dos caballos mirando solo a sus padres: 0,25 padre e hija o hermanos, 0,125 medio hermanos, 0 los demás */
export function kinship(a: Kin | undefined, b: Kin | undefined): number {
  if (!a || !b) return 0;
  if (a.sire === b.id || a.dam === b.id || b.sire === a.id || b.dam === a.id) return 0.25;
  const same = Number(a.sire !== null && a.sire === b.sire) + Number(a.dam !== null && a.dam === b.dam);
  return same * 0.125;
}

/** Potro de una yegua y un macho. La casta es la media de los padres, con suerte, y se resiente con la consanguinidad. */
export function breed(s: Save, dam: Horse, sire: Horse): Horse {
  const inbred = kinship(dam, sire);
  const sex: Sex = Math.random() < 0.5 ? 'M' : 'F';
  const care = (dam.condition - 60) / 15;
  return makeHorse(s, sex, {
    born: s.day, genes: mixGenes(dam.genes, sire.genes), inbred, herd: dam.herd, seen: false, parasites: 5,
    casta: clamp((dam.casta + sire.casta) / 2 + 3 + bell() * 9 + care - inbred * 90, 3, 99),
    condition: clamp(dam.condition - inbred * 100, 25, 90),
    sire: sire.id, dam: dam.id,
  });
}

/** Capas posibles del potro de dos caballos, con su probabilidad. Cada progenitor pone uno de sus dos genes. */
export function coatOdds(a: Horse, b: Horse): [CoatId, number][] {
  let mixes: { genes: Partial<Genes>; p: number }[] = [{ genes: {}, p: 1 }];
  for (const l of LOCI) {
    const pa = (a.genes[l][0] + a.genes[l][1]) / 2;
    const pb = (b.genes[l][0] + b.genes[l][1]) / 2;
    const odds: [[number, number], number][] = [[[0, 0], (1 - pa) * (1 - pb)], [[1, 0], pa * (1 - pb) + (1 - pa) * pb], [[1, 1], pa * pb]];
    mixes = mixes.flatMap((m) => odds.filter(([, p]) => p > 0).map(([pair, p]) => ({ genes: { ...m.genes, [l]: pair }, p: m.p * p })));
  }
  const sum = new Map<CoatId, number>();
  for (const m of mixes) {
    const id = coatOf(m.genes as Genes);
    sum.set(id, (sum.get(id) ?? 0) + m.p);
  }
  return [...sum].sort((x, y) => y[1] - x[1]);
}
