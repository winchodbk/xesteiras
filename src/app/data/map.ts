import { Species } from '../core/models';
import { CLIFF, ENCLOSURES, GROUNDS } from './fences';

export interface Spot {
  x: number;
  z: number;
}

/** El mundo es un cuadrado de HALF a cada lado de MID; una unidad son 8 m de monte */
export const HALF = 162;
/** Centrado en el cierre, para que quepa entero */
export const MID: Spot = { x: 50, z: 0 };
/** Hasta dónde deja llegar el todoterreno */
export const EDGE = 156;
/** Lo que un punto se aleja del centro del mundo, por el eje en el que más */
export const reach = (p: Spot) => Math.max(Math.abs(p.x - MID.x), Math.abs(p.z - MID.z));

/** El curro de verdad: 42°41'21.5"N 8°34'26.6"W */
export const CURRO = { x: 60.8, z: -101.5, radius: 8, /** Hacia dónde mira la entrada (z crece al sur) */ gate: Math.PI * 0.03 };
/** Cumbre de Xesteiras, 715 m, con su radar meteorológico */
export const SUMMIT: Spot = { x: -63.2, z: 88 };
/** Los rodales de madera, en dos filas */
export const FRAGA = { x: 134, z: -137, radius: 17 };
export const WOODPILE: Spot = { x: 124, z: -123 };
export const HOME: Spot & { yaw: number } = { x: 45, z: -88, yaw: 0.15 };

/** Nombres reales de parajes, para el mapa: del nomenclátor y el mapa topográfico del IGN */
export const LANDMARKS: (Spot & { name: string })[] = [
  { name: 'Curro', x: CURRO.x, z: CURRO.z },
  { name: 'Fraga', x: FRAGA.x, z: FRAGA.z },
  { name: 'Alto de Xesteiras', ...SUMMIT },
  { name: 'Portela Xesteiras', x: -20.2, z: 15.3 },
  { name: 'Tres Leguiñas', x: -22, z: -18 },
  { name: 'Pedra da Auga', x: 87, z: -81 },
  { name: 'Foxo Vello', x: 71, z: 1 },
  { name: 'Curva do Muíño', x: 156, z: -31 },
  { name: 'Suas Lombas', x: 118, z: 42 },
  { name: 'Masteiro', x: 60.7, z: 66.4 },
  { name: 'Os Tallos', x: 105, z: 85 },
  { name: 'O Piñeiro', x: 191, z: 64 },
  { name: 'Mourigade', x: 136, z: 105 },
  { name: 'O Pazo', x: 177, z: 89 },
  { name: 'Couselo', x: 178, z: 116 },
  { name: 'Campos Longos', x: 159, z: -105 },
  { name: 'Alto da Espiñeira', x: 174, z: -123 },
  { name: 'Pedra Lobeira', x: 61, z: -133 },
  { name: 'Monte da Espiñeira', x: -20, z: -116 },
  { name: 'Pedra do Águila', x: -70, z: 59 },
  { name: 'Fiáns', x: -58.3, z: -41.1 },
];

export interface Parcel {
  name: string;
  /** Lo que cuesta cercarla */
  price: number;
}

/** Cada parcela es la querencia de una manada, y una sección del cierre original. Se cercan en este orden. */
export const PARCELS: Parcel[] = [
  { name: 'Pedra da Auga', price: 0 },
  { name: 'Tres Leguiñas', price: 700 },
  { name: 'Curva do Muíño', price: 1500 },
  { name: 'Masteiro', price: 2800 },
  { name: 'Suas Lombas', price: 4500 },
];
/** Caballos adultos que mantiene cada parcela: la hierba de un verano y lo que da el toxo, entero */
export const GRASS_FEEDS = 8.5;
export const GORSE_FEEDS = 4;
/** Con el toxo a medio comer, que es lo normal */
export const PARCEL_FEEDS = GRASS_FEEDS + GORSE_FEEDS / 2;

/** Tramos de valla. Los nombres, en femenino: «la linde de…». Las alambradas son provisionales: se quitan al cercar lo de detrás. */
const SIDE_NAMES: Record<string, string> = {
  p0a: 'bajada del curro', p0b: 'linde de O Castelo', p0c: 'pista de la Pedra da Auga', p0d: 'alambrada de Tres Leguiñas', p0e: 'alambrada del Foxo Vello', p0f: 'alambrada del Muíño',
  p1a: 'linde de Tres Leguiñas', p1b: 'alambrada del medio', p1c: 'alambrada de la Portela', p1d: 'alambrada del Foxo', p2a: 'Curva do Muíño', p2b: 'alambrada de Suas Lombas',
  p3a: 'linde de la Portela', p3b: 'pista de Masteiro', p3c: 'hondonada de Masteiro', p3d: 'alambrada de Masteiro', p4a: 'esquina de Suas Lombas', p4b: 'linde de Suas Lombas', p4c: 'pista de Mourigade',
};

/** Paso canadiense: atraviesa el camino, que va hacia yaw */
export interface Gate extends Spot {
  yaw: number;
}

export interface FenceEdge {
  id: string;
  name: string;
  /** Parcela que cierra */
  parcel: number;
  /** Por dónde va la valla; se corta en los pasos */
  lines: Spot[][];
  gates: Gate[];
  /** Dónde se mira en la ronda */
  mid: Spot;
  /** Hacia fuera del cercado */
  out: Spot;
}

const spots = (v: number[]): Spot[] => Array.from({ length: v.length / 2 }, (_, i) => ({ x: v[i * 2], z: v[i * 2 + 1] }));
const OUTLINES = GROUNDS.map(spots);
/** El risco del suroeste: nunca llevó valla, pero por ahí no pasa nadie */
export const cliff: Spot[] = spots(CLIFF);
/** Contorno de una parcela, por dentro de la valla */
export const outline = (parcel: number): Spot[] => OUTLINES[parcel];
export const centerOf = (parcel: number): Spot => {
  const c = outline(parcel);
  return { x: c.reduce((s, p) => s + p.x, 0) / c.length, z: c.reduce((s, p) => s + p.z, 0) / c.length };
};

const PERIMETERS: FenceEdge[][] = ENCLOSURES.map((sides) =>
  sides.map(({ id, lines, gates, mid, out }) => ({
    id, name: SIDE_NAMES[id] ?? 'linde', parcel: Number(id[1]), lines: lines.map(spots), gates: gates.map(([x, z, yaw]) => ({ x, z, yaw })), mid: { x: mid[0], z: mid[1] }, out: { x: out[0], z: out[1] },
  })),
);
/** Vallas que cierran las primeras n parcelas juntas */
export const perimeter = (n: number): FenceEdge[] => PERIMETERS[n - 1];

/** Dentro de un polígono cualquiera */
export function inside(poly: Spot[], x: number, z: number): boolean {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) odd = !odd;
  }
  return odd;
}

/** Claros por los que asoma algún caballo perdido, siempre fuera de lo cercado */
export const HAUNTS: (Spot & { where: string })[] = [
  { x: 97, z: -114, where: 'al norte del curro' }, { x: -10, z: -80, where: 'cara a Fiáns' }, { x: 122, z: -102, where: 'por Campos Longos' }, { x: 150, z: -72, where: 'por encima de la Curva do Muíño' },
  { x: 182, z: -18, where: 'por el camino del Muíño' }, { x: -46, z: -6, where: 'por detrás de Tres Leguiñas' }, { x: 62, z: 70, where: 'por Masteiro' }, { x: 108, z: 84, where: 'por Os Tallos' },
  { x: 21, z: -8, where: 'por Tres Leguiñas' }, { x: 74, z: -14, where: 'por el Foxo Vello' }, { x: 132, z: -20, where: 'por la Curva do Muíño' }, { x: 17, z: 60, where: 'por debajo de la Portela' },
  { x: 58, z: 42, where: 'por encima de Masteiro' }, { x: 138, z: 46, where: 'por Suas Lombas' },
];
const turnOf = (p: Spot, q: Spot, r: Spot) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
export const crosses = (a: Spot, b: Spot, c: Spot, d: Spot) => turnOf(a, b, c) * turnOf(a, b, d) < 0 && turnOf(c, d, a) * turnOf(c, d, b) < 0;
export const fenced = (n: number, p: Spot) => OUTLINES.slice(0, n).some((o) => inside(o, p.x, p.z));
/** Sitio abierto al que van a parar los que se escapan por un tramo: lejos, pero con el camino de vuelta despejado */
export function refuge(n: number, e: FenceEdge, turn: number): Spot {
  const lines = [...perimeter(n).flatMap((f) => f.lines), cliff];
  const door = { x: e.mid.x + e.out.x * 1.5, z: e.mid.z + e.out.z * 1.5 };
  const base = Math.atan2(e.out.x, e.out.z);
  for (const d of [32, 26, 20, 14]) {
    for (let i = 0; i < 15; i++) {
      const a = base + ((i + turn) % 15 - 7) * 0.17;
      const p = { x: door.x + Math.sin(a) * d, z: door.z + Math.cos(a) * d };
      const clear = reach(p) < 150 && Math.hypot(p.x - CURRO.x, p.z - CURRO.z) > CURRO.radius + 6 && !fenced(n, p);
      if (clear && !lines.some((l) => l.some((q, k) => k > 0 && (crosses(l[k - 1], q, door, p) || Math.hypot(q.x - p.x, q.z - p.z) < 6)))) return p;
    }
  }
  return { x: door.x + e.out.x * 8, z: door.z + e.out.z * 8 };
}
/** Tramo por el que meter a un caballo que está fuera: el más cercano al que se llega sin otra valla por medio */
export function entryFor(n: number, p: Spot): FenceEdge | undefined {
  const gap = (e: FenceEdge) => Math.hypot(e.mid.x - p.x, e.mid.z - p.z);
  const clear = (e: FenceEdge) => {
    const door = { x: e.mid.x + e.out.x * 1.5, z: e.mid.z + e.out.z * 1.5 };
    return ![...perimeter(n).flatMap((f) => f.lines), cliff].some((l) => l.some((q, i) => i > 0 && crosses(l[i - 1], q, door, p)));
  };
  return perimeter(n).filter(clear).sort((a, b) => gap(a) - gap(b)).find((e) => gap(e) < 62);
}

/** Medio lado de cada rodal */
const STAND = { x: 5.6, z: 5.2 };
/** Centro de cada rodal */
export const STANDS: Spot[] = [-6.2, 6.2].flatMap((z) => [-13, 0, 13].map((x) => ({ x: FRAGA.x + x, z: FRAGA.z + z })));
export const inStand = (x: number, z: number, margin = 0) => STANDS.some((s) => Math.abs(x - s.x) < STAND.x + margin && Math.abs(z - s.z) < STAND.z + margin);

export interface SpeciesDef {
  name: string;
  /** Años hasta que se puede cortar */
  years: number;
  /** Lo que se paga un rodal recién maduro */
  value: number;
  /** Lo que gana cada año de más, en tanto por uno, y cuántos años sigue ganando */
  gain: number;
  late: number;
  /** Lo que cuesta plantar un rodal */
  cost: number;
}
export const SPECIES: Record<Species, SpeciesDef> = {
  eucalipto: { name: 'Eucalipto', years: 3, value: 260, gain: 0.08, late: 3, cost: 25 },
  pino: { name: 'Pino', years: 5, value: 520, gain: 0.1, late: 5, cost: 40 },
  carballo: { name: 'Carballo', years: 9, value: 1250, gain: 0.12, late: 10, cost: 80 },
};
export const SPECIES_IDS: Species[] = ['eucalipto', 'pino', 'carballo'];
