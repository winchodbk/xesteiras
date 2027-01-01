import { BufferGeometry, ConeGeometry, Group, IcosahedronGeometry, InstancedMesh, Object3D, OctahedronGeometry } from 'three';
import { SeasonId, Species } from '../core/models';
import { HOUSES } from '../data/cover';
import { CURRO, FRAGA, HALF, HOME, PARCELS, corners, Spot, SUMMIT } from '../data/map';
import { detail, Leafy, Paint } from './models/paint';
import { Palette, PALETTES } from './models/season';
import { Shape } from './models/shape';
import { altitude, dice, ground, inside, landAt, ripple, trackGap } from './terrain';

/** Algo contra lo que choca el coche */
export interface Obstacle extends Spot {
  r: number;
}

const ball = (r: number) => new IcosahedronGeometry(r, detail === 2 ? 2 : 1);
const SPECIES: Species[] = ['eucalipto', 'pino', 'carballo'];

/** Árboles de trazo sencillo: formas limpias y dos tonos */
export function treeShape(kind: Species, look: Palette): Shape {
  const [dark, light] = look.woods[SPECIES.indexOf(kind)];
  const s = new Shape();
  if (kind === 'eucalipto') {
    s.tube(0.13, 0.22, 4.6, '#cdbba3', 0, 2.2, 0);
    return s.add(ball(1.05), dark, 0.1, 4.6, 0, { sy: 1.5 }).add(ball(0.75), light, -0.35, 5.8, 0.2, { sy: 1.25 }).add(ball(0.6), dark, 0.6, 3.5, -0.2, { sy: 1.1 });
  }
  if (kind === 'pino') {
    // Pino bravo: tronco alto y limpio, y la copa arriba
    s.tube(0.13, 0.24, 3.4, '#8f6047', 0, 1.5, 0);
    for (let i = 0; i < 3; i++) s.add(new ConeGeometry(1.5 - i * 0.36, 1.6 - i * 0.15, [6, 8, 12][detail]), i === 2 ? light : dark, i === 1 ? 0.15 : 0, 3.3 + i * 0.95, 0, { ry: i });
    return s;
  }
  s.tube(0.26, 0.42, 1.9, '#7d6350', 0, 0.8, 0);
  return s.add(ball(1.55), dark, 0, 2.7, 0, { sy: 0.85 }).add(ball(1.05), dark, 1, 2.3, 0.4, { sy: 0.8 }).add(ball(1.1), light, -0.5, 3.4, 0.3, { sy: 0.8 });
}

type Shrub = 'toxo' | 'brezo' | 'helecho' | 'hierba';

function shrub(kind: Shrub, look: Palette): BufferGeometry {
  const s = new Shape();
  if (kind === 'helecho') {
    for (let i = 0; i < 5; i++) s.add(new ConeGeometry(0.16, 0.9, 3), look.fern, Math.cos(i * 1.257) * 0.28, 0.3, Math.sin(i * 1.257) * 0.28, { rz: -Math.cos(i * 1.257) * 0.9, rx: Math.sin(i * 1.257) * 0.9 });
    return s.build();
  }
  if (kind === 'hierba') {
    for (let i = 0; i < 4; i++) s.add(new ConeGeometry(0.07, 0.5, 3), look.lands.pasto[i % 3], Math.cos(i * 1.57) * 0.14, 0.2, Math.sin(i * 1.57) * 0.14, { rz: -Math.cos(i * 1.57) * 0.4, rx: Math.sin(i * 1.57) * 0.4 });
    return s.build();
  }
  const [leaf, flower] = kind === 'toxo' ? look.gorse : look.heath;
  s.add(new IcosahedronGeometry(0.62, 0), leaf, 0, 0.3, 0, { sy: 0.8 }).add(new IcosahedronGeometry(0.42, 0), leaf, 0.5, 0.2, 0.15);
  for (const [x, y, z] of [[0, 0.74, 0], [0.3, 0.6, 0.32], [-0.36, 0.56, 0.18], [0.56, 0.5, 0.1], [-0.1, 0.55, 0.45]]) s.add(new OctahedronGeometry(0.2, 0), flower, x, y, z);
  return s.build();
}

interface Plant extends Spot {
  size: number;
  turn: number;
  /** De 0 a 1: en los niveles bajos solo se plantan los primeros */
  rank: number;
}

/** Las casas que no pisan una pista */
export const houses = HOUSES.filter((h) => trackGap(h.x, h.z) > 2.6);

/** Dónde crece cada cosa. Los sitios no cambian con la estación. */
const sites = (() => {
  const rnd = dice(21);
  const clear = (x: number, z: number, gap: number) =>
    trackGap(x, z) > gap && Math.hypot(x - CURRO.x, z - CURRO.z) > 21 && Math.hypot(x - HOME.x, z - HOME.z) > 6 && Math.hypot(x - SUMMIT.x, z - SUMMIT.z) > 9 && Math.hypot(x - FRAGA.x, z - FRAGA.z - 3) > 15 && houses.every((h) => Math.hypot(x - h.x, z - h.z) > 4);
  /** Recorre el monte en cuadrícula, con cada punto movido al azar: reparte sin amontonar */
  const sow = (step: number, gap: number, put: (x: number, z: number) => void) => {
    for (let x = step / 2 - HALF; x < HALF; x += step) {
      for (let z = step / 2 - HALF; z < HALF; z += step) {
        const px = x + (rnd() - 0.5) * step * 0.65;
        const pz = z + (rnd() - 0.5) * step * 0.65;
        if (Math.max(Math.abs(px), Math.abs(pz)) < HALF - 1 && clear(px, pz, gap)) put(px, pz);
      }
    }
  };
  const plant = (x: number, z: number, size: number): Plant => ({ x, z, size, turn: rnd() * 6, rank: rnd() });

  const woods: Plant[][] = [[], [], []];
  sow(4, 2.9, (x, z) => {
    const land = landAt(x, z);
    if (land === 'monte') {
      // Pinar, con rodales de eucalipto y carballos en lo bajo
      const oak = altitude(x, z) < 430 && rnd() < 0.14;
      const gum = ripple(x * 0.7 + 80, z * 0.7) > 0.22 ? rnd() < 0.85 : rnd() < 0.08;
      woods[oak ? 2 : gum ? 0 : 1].push(plant(x, z, 0.75 + rnd() * 0.5));
    } else if (land === 'toxo' && rnd() < 0.05) woods[1].push(plant(x, z, 0.5 + rnd() * 0.4));
    // Pinos nuevos en las cortas
    else if (land === 'roza' && rnd() < 0.3) woods[1].push(plant(x, z, 0.25 + rnd() * 0.2));
    else if (land === 'prado' && rnd() < 0.04) woods[2].push(plant(x, z, 0.8 + rnd() * 0.4));
  });
  // La orla de la fraga
  for (let i = 0, tries = 0; i < 60 && tries < 900; tries++) {
    const a = rnd() * Math.PI * 2;
    const d = 16 + rnd() * 11;
    const x = FRAGA.x + Math.sin(a) * d;
    const z = FRAGA.z + 3 + Math.cos(a) * d;
    if (trackGap(x, z) > 3.2 && z < FRAGA.z + 14 && Math.max(Math.abs(x), Math.abs(z)) < HALF - 1) woods[i++ % 3].push(plant(x, z, 0.85 + rnd() * 0.5));
  }

  const rocks: Plant[] = [];
  sow(5, 3, (x, z) => {
    const land = landAt(x, z);
    const odds = land === 'roza' ? 0.16 : land === 'toxo' ? 0.13 : land === 'monte' || land === 'pasto' ? 0.03 : 0;
    if (rnd() < odds * (altitude(x, z) > 560 ? 1.8 : 1)) rocks.push(plant(x, z, 0.45 + rnd() ** 2 * 1.4));
  });

  const shrubs: Record<Shrub, Plant[]> = { toxo: [], brezo: [], helecho: [], hierba: [] };
  /** Toxo de cada parcela, el que comen los caballos */
  const gorse: Plant[][] = PARCELS.map(() => []);
  const fields = PARCELS.map((_, i) => corners(i));
  sow(2.1, 2.3, (x, z) => {
    const land = landAt(x, z);
    const roll = rnd();
    const size = 0.7 + rnd() * 0.8;
    if (land === 'toxo') {
      if (roll > 0.82) return;
      const parcel = fields.findIndex((f) => inside(f, x, z, 0.8));
      if (roll > 0.68) shrubs.brezo.push(plant(x, z, size));
      else if (parcel >= 0) gorse[parcel].push(plant(x, z, size));
      else shrubs.toxo.push(plant(x, z, size));
    } else if (land === 'helecho') {
      if (roll < 0.7) shrubs[roll < 0.5 ? 'helecho' : 'brezo'].push(plant(x, z, size));
    } else if (land === 'monte') {
      if (roll < 0.2) shrubs[roll < 0.08 ? 'toxo' : 'helecho'].push(plant(x, z, size * 0.9));
    } else if (land === 'roza') {
      if (roll < 0.1) shrubs.toxo.push(plant(x, z, size * 0.7));
    } else if (roll < (land === 'pasto' ? 0.3 : 0.12)) shrubs.hierba.push(plant(x, z, size));
  });
  for (const list of gorse) list.sort((a, b) => a.rank - b.rank);
  return { woods, rocks, shrubs, gorse };
})();

/** Parte de las plantas que se ponen en cada nivel de calidad: árboles, matas y hierba */
const SHARE = [
  { trees: 0.55, shrubs: 0.4, grass: 0 },
  { trees: 0.85, shrubs: 0.8, grass: 0.6 },
  { trees: 1, shrubs: 1, grass: 1 },
];
const some = (list: Plant[], share: number) => list.filter((p) => p.rank < share);

/** Matas de toxo que quedan en pie en una parcela, según lo comido que esté */
export const bushes = (parcel: number, left: number): Plant[] => {
  const list = some(sites.gorse[parcel], SHARE[detail].shrubs);
  return list.slice(0, Math.ceil(list.length * (0.12 + (0.88 * left) / 100)));
};

// --- Obstáculos ---

const ZONE = 6;
let grid = new Map<string, Obstacle[]>();
let gridDetail = -1;

/** Troncos, peñas y casas que hay cerca de un punto. Se rehace al cambiar de calidad: nadie choca con un árbol que no se ve. */
export function obstaclesNear(x: number, z: number): Obstacle[] {
  if (gridDetail !== detail) {
    gridDetail = detail;
    grid = new Map();
    const all: Obstacle[] = [
      ...sites.woods.flatMap((list, i) => some(list, SHARE[detail].trees).filter((t) => t.size > 0.45).map((t) => ({ x: t.x, z: t.z, r: [0.22, 0.24, 0.42][i] * t.size }))),
      ...sites.rocks.filter((r) => r.size > 0.8).map((r) => ({ x: r.x, z: r.z, r: r.size * 0.85 })),
      ...houses.map((h) => ({ x: h.x, z: h.z, r: 1.9 })),
    ];
    for (const o of all) {
      const key = `${Math.floor(o.x / ZONE)},${Math.floor(o.z / ZONE)}`;
      const zone = grid.get(key);
      if (zone) zone.push(o);
      else grid.set(key, [o]);
    }
  }
  const c = Math.floor(x / ZONE);
  const r = Math.floor(z / ZONE);
  const found: Obstacle[] = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) found.push(...(grid.get(`${c + i},${r + j}`) ?? []));
  return found;
}

// --- Mallas ---

export interface Flora {
  root: Group;
  /** Quita o pone matas de toxo en cada parcela según lo que quede, de 0 a 100 */
  graze: (left: number[]) => void;
}

export function flora(season: SeasonId): Flora {
  const look = PALETTES[season];
  const share = SHARE[detail];
  const root = new Group();
  const paint = new Paint({ vertexColors: true });
  // Los árboles se abren para dejar ver el coche
  const leafy = new Leafy({ vertexColors: true });
  const at = new Object3D();
  const plot = (geo: BufferGeometry, list: Plant[], material: Paint, shadow: boolean, sink: number) => {
    const mesh = new InstancedMesh(geo, material, list.length);
    list.forEach((p, i) => {
      at.position.set(p.x, ground(p.x, p.z) - sink, p.z);
      at.rotation.set(0, p.turn, 0);
      at.scale.setScalar(p.size);
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
    });
    mesh.castShadow = shadow;
    mesh.computeBoundingSphere();
    root.add(mesh);
    return mesh;
  };
  const scatter = (geo: BufferGeometry, list: Plant[], material: Paint, shadow: boolean, sink: number) => {
    const zones = new Map<string, Plant[]>();
    for (const p of list) {
      const key = `${Math.floor(p.x / 30)},${Math.floor(p.z / 30)}`;
      const zone = zones.get(key);
      if (zone) zone.push(p);
      else zones.set(key, [p]);
    }
    for (const zone of zones.values()) plot(geo, zone, material, shadow, sink);
  };
  SPECIES.forEach((kind, i) => scatter(treeShape(kind, look).build(), some(sites.woods[i], share.trees), leafy, true, 0.15));
  const rock = new Shape().add(new IcosahedronGeometry(1, 0), look.rock, 0, 0.3, 0, { sy: 0.7, sx: 1.15 }).add(new IcosahedronGeometry(0.6, 0), look.rock, 0.8, 0.15, 0.5, { sy: 0.7, ry: 1 });
  scatter(rock.build(), sites.rocks, paint, true, 0.1);
  for (const kind of ['toxo', 'brezo', 'helecho', 'hierba'] as const) {
    scatter(shrub(kind, look), some(sites.shrubs[kind], kind === 'hierba' ? share.grass : share.shrubs), paint, detail === 2 && kind === 'toxo', 0.05);
  }
  const edible = shrub('toxo', look);
  const plots = PARCELS.map((_, i) => plot(edible, bushes(i, 100), paint, detail === 2, 0.05));
  return { root, graze: (left) => plots.forEach((mesh, i) => (mesh.count = bushes(i, left[i] ?? 100).length)) };
}
