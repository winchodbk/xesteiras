import { Species } from '../core/models';
import { ENCLOSURES, GROUNDS } from './fences';

export interface Spot {
  x: number;
  z: number;
}

/** El mundo va de -HALF a HALF en los dos ejes; una unidad son 8 m de monte */
export const HALF = 162;
/** Hasta dónde deja llegar el todoterreno */
export const EDGE = 156;

/** El curro de verdad: 42°41'21.5"N 8°34'26.6"W */
export const CURRO = { x: 60.8, z: -101.5, radius: 8, /** Hacia dónde mira la entrada (z crece al sur) */ gate: Math.PI * 0.03 };
/** Cumbre de Xesteiras, 715 m, con su radar meteorológico */
export const SUMMIT: Spot = { x: -63.2, z: 88 };
/** Los rodales de madera, en dos filas */
export const FRAGA = { x: 134, z: -137, radius: 17 };
export const WOODPILE: Spot = { x: 124, z: -123 };
export const HOME: Spot & { yaw: number } = { x: 45, z: -88, yaw: 0.15 };

/** Nombres reales de parajes de alrededor, para el mapa */
export const LANDMARKS: (Spot & { name: string })[] = [
  { name: 'Curro', x: CURRO.x, z: CURRO.z },
  { name: 'Fraga', x: FRAGA.x, z: FRAGA.z },
  { name: 'Alto de Xesteiras', ...SUMMIT },
  { name: 'Portela', x: -20.2, z: 15.3 },
  { name: 'Masteiro', x: 60.7, z: 66.4 },
  { name: 'Fiáns', x: -58.3, z: -41.1 },
];

export interface Parcel {
  name: string;
  /** Lo que cuesta cercarla */
  price: number;
}

/** Cada parcela es la querencia de una manada. Se cercan en este orden. */
export const PARCELS: Parcel[] = [
  { name: 'Pedra da Auga', price: 0 },
  { name: 'O Castelo', price: 700 },
  { name: 'Foxo Vello', price: 1500 },
  { name: 'Campos Longos', price: 2800 },
  { name: 'Tres Leguiñas', price: 4500 },
];
/** Caballos adultos que mantiene cada parcela: la hierba de un verano y lo que da el toxo, entero */
export const GRASS_FEEDS = 8.5;
export const GORSE_FEEDS = 4;
/** Con el toxo a medio comer, que es lo normal */
export const PARCEL_FEEDS = GRASS_FEEDS + GORSE_FEEDS / 2;

/** Tramos de valla, por el borde de las pistas. Los nombres, en femenino: «la linde de…» */
const SIDE_NAMES: Record<string, string> = {
  p0a: 'pista de la Pedra', p0b: 'linde del curro', p0c: 'cabecera del curro', p0d: 'pista de la Auga', p0e: 'linde del Muíño', p0f: 'senda de la Auga',
  p1a: 'vuelta del curro', p1d: 'pista del Castelo', p1e: 'vaguada del Castelo', p1f: 'pista de la Portela', p1g: 'ladera de Fiáns',
  p2b: 'pista del Foxo', p2c: 'hondonada del Foxo', p2d: 'ladera de Masteiro', p2e: 'ribera del Foxo',
  p3b: 'cabecera de Campos Longos', p3c: 'linde de Portelacima', p3d: 'bajada de Campos Longos', p4b: 'pista de las Leguiñas', p4c: 'linde de las Leguiñas',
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
