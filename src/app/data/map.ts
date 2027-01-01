import { Species } from '../core/models';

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
export const FRAGA = { x: 138, z: -130, radius: 12 };
export const HOME: Spot & { yaw: number } = { x: 46.5, z: -88, yaw: 0.4 };

/** Nombres reales de parajes de alrededor, para el mapa */
export const LANDMARKS: (Spot & { name: string })[] = [
  { name: 'Curro', x: CURRO.x, z: CURRO.z },
  { name: 'Fraga', x: FRAGA.x, z: FRAGA.z },
  { name: 'Alto de Xesteiras', ...SUMMIT },
  { name: 'Portela', x: -20.2, z: 15.3 },
  { name: 'Masteiro', x: 60.7, z: 66.4 },
  { name: 'Fiáns', x: -58.3, z: -41.1 },
];

/** Esquinas de las parcelas, puestas para que las pistas crucen cada linde pocas veces y lejos unas de otras */
const NODES: [number, number][] = [
  [2, -72], [52, -90], [99, -88], [144, -91],
  [-15, -25], [24, -31], [101, -25], [141, -25],
  [-20, 22], [31, 16], [109, 19],
];

export interface Parcel {
  name: string;
  nodes: number[];
  /** Lo que cuesta cercarla */
  price: number;
}

/** Cada parcela es la querencia de una manada. Se cercan en este orden. */
export const PARCELS: Parcel[] = [
  { name: 'Pedra da Auga', nodes: [1, 2, 6, 5], price: 0 },
  { name: 'O Castelo', nodes: [0, 1, 5, 4], price: 700 },
  { name: 'Foxo Vello', nodes: [5, 6, 10, 9], price: 1500 },
  { name: 'Campos Longos', nodes: [2, 3, 7, 6], price: 2800 },
  { name: 'Tres Leguiñas', nodes: [4, 5, 9, 8], price: 4500 },
];
/** Caballos adultos que mantiene cada parcela: la hierba de un verano y lo que da el toxo, entero */
export const GRASS_FEEDS = 8.5;
export const GORSE_FEEDS = 4;
/** Con el toxo a medio comer, que es lo normal */
export const PARCEL_FEEDS = GRASS_FEEDS + GORSE_FEEDS / 2;

const EDGE_NAMES: Record<string, string> = {
  '1-2': 'linde del curro', '2-6': 'linde de la Pedra da Auga', '5-6': 'linde del Foxo', '1-5': 'linde del Castelo',
  '0-1': 'cabecera del Castelo', '0-4': 'ladera de Fiáns', '4-5': 'linde de la Portela', '6-10': 'ladera del Foxo', '9-10': 'vaguada del Foxo',
  '5-9': 'regato del Foxo', '2-3': 'pista de Campos Longos', '3-7': 'linde de Portelacima', '6-7': 'ladera del Muíño', '8-9': 'ladera de Masteiro', '4-8': 'linde de las Leguiñas',
};

export interface FenceEdge {
  id: string;
  name: string;
  /** Parcela que cierra */
  parcel: number;
  a: Spot;
  b: Spot;
  /** Hacia fuera del cercado */
  out: Spot;
}

const spot = (i: number): Spot => ({ x: NODES[i][0], z: NODES[i][1] });
export const corners = (parcel: number): Spot[] => PARCELS[parcel].nodes.map(spot);
export const centerOf = (parcel: number): Spot => {
  const c = corners(parcel);
  return { x: c.reduce((s, p) => s + p.x, 0) / c.length, z: c.reduce((s, p) => s + p.z, 0) / c.length };
};

/** Vallas que cierran las primeras n parcelas: los lados que no comparten dos de ellas */
export function perimeter(n: number): FenceEdge[] {
  const sides = new Map<string, FenceEdge | null>();
  for (let parcel = 0; parcel < n; parcel++) {
    const { nodes } = PARCELS[parcel];
    const mid = centerOf(parcel);
    nodes.forEach((from, i) => {
      const to = nodes[(i + 1) % nodes.length];
      const id = from < to ? `${from}-${to}` : `${to}-${from}`;
      if (sides.has(id)) {
        sides.set(id, null);
        return;
      }
      const a = spot(from);
      const b = spot(to);
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      let out = { x: (b.z - a.z) / long, z: (a.x - b.x) / long };
      if ((a.x - mid.x) * out.x + (a.z - mid.z) * out.z < 0) out = { x: -out.x, z: -out.z };
      sides.set(id, { id, name: EDGE_NAMES[id] ?? 'linde', parcel, a, b, out });
    });
  }
  return [...sides.values()].filter((e): e is FenceEdge => !!e);
}

/** Árboles de la fraga que se pueden talar, alrededor de su centro */
export const TREES: (Spot & { kind: Species })[] = [
  [-8, -6, 'eucalipto'], [-4.5, -8.5, 'pino'], [0, -9.5, 'eucalipto'], [4.5, -8, 'carballo'], [8.5, -5.5, 'eucalipto'], [-10, -1, 'carballo'], [-5, -3, 'eucalipto'],
  [0, -4.5, 'pino'], [5, -2.5, 'eucalipto'], [10, 0, 'pino'], [-8, 4, 'pino'], [-2.5, 1, 'carballo'], [3, 3, 'eucalipto'], [8, 5, 'carballo'], [-4, 7, 'eucalipto'], [2.5, 8, 'pino'],
].map(([x, z, kind]) => ({ x: FRAGA.x + (x as number), z: FRAGA.z + (z as number), kind: kind as Species }));

export interface SpeciesDef {
  name: string;
  /** Golpes que aguanta adulto */
  hits: number;
  logs: number;
  price: number;
  /** Probabilidad de subir de fase cada jornada */
  grow: number;
}
export const SPECIES: Record<Species, SpeciesDef> = {
  eucalipto: { name: 'Eucalipto', hits: 3, logs: 2, price: 4, grow: 0.22 },
  pino: { name: 'Pino', hits: 4, logs: 3, price: 4.5, grow: 0.16 },
  carballo: { name: 'Carballo', hits: 6, logs: 5, price: 6, grow: 0.1 },
};
export const SPECIES_IDS: Species[] = ['eucalipto', 'pino', 'carballo'];
/** Golpes de hacha por jornada */
export const ENERGY = 14;
