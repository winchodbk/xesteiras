import { BufferGeometry, ConeGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Object3D, OctahedronGeometry } from 'three';
import { SeasonId, Species } from '../core/models';
import { CURRO, FRAGA, HALF, HOME, Spot, SUMMIT } from '../data/map';
import { detail, Paint } from './models/paint';
import { Palette, PALETTES } from './models/season';
import { Shape } from './models/shape';
import { altitude, dice, ground, inParcels, ripple, trackGap } from './terrain';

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
    s.tube(0.16, 0.26, 1.8, '#8a6248', 0, 0.8, 0);
    for (let i = 0; i < 3; i++) s.add(new ConeGeometry(1.5 - i * 0.38, 1.9, [6, 8, 12][detail]), i === 2 ? light : dark, 0, 2.3 + i * 1.15, 0, { ry: i });
    return s;
  }
  s.tube(0.26, 0.42, 1.9, '#7d6350', 0, 0.8, 0);
  return s.add(ball(1.55), dark, 0, 2.7, 0, { sy: 0.85 }).add(ball(1.05), dark, 1, 2.3, 0.4, { sy: 0.8 }).add(ball(1.1), light, -0.5, 3.4, 0.3, { sy: 0.8 });
}

function shrub(kind: 'toxo' | 'brezo' | 'helecho', look: Palette): BufferGeometry {
  const s = new Shape();
  if (kind === 'helecho') {
    for (let i = 0; i < 5; i++) s.add(new ConeGeometry(0.16, 0.9, 3), look.fern, Math.cos(i * 1.257) * 0.28, 0.3, Math.sin(i * 1.257) * 0.28, { rz: -Math.cos(i * 1.257) * 0.9, rx: Math.sin(i * 1.257) * 0.9 });
    return s.build();
  }
  const [leaf, flower] = kind === 'toxo' ? look.gorse : look.heath;
  s.add(new IcosahedronGeometry(0.62, 0), leaf, 0, 0.3, 0, { sy: 0.8 }).add(new IcosahedronGeometry(0.42, 0), leaf, 0.5, 0.2, 0.15);
  for (const [x, y, z] of [[0, 0.74, 0], [0.3, 0.6, 0.32], [-0.36, 0.56, 0.18], [0.56, 0.5, 0.1], [-0.1, 0.55, 0.45]]) s.add(new OctahedronGeometry(0.2, 0), flower, x, y, z);
  return s.build();
}

/** Dónde crece cada cosa. Los sitios no cambian con la estación, así que los obstáculos tampoco. */
const sites = (() => {
  const rnd = dice(21);
  const spread = (amount: number, ok: (x: number, z: number) => boolean, size: () => number) => {
    const list: { x: number; z: number; size: number; turn: number }[] = [];
    for (let tries = 0; list.length < amount && tries < amount * 12; tries++) {
      const x = (rnd() - 0.5) * (HALF * 2 - 4);
      const z = (rnd() - 0.5) * (HALF * 2 - 4);
      if (ok(x, z)) list.push({ x, z, size: size(), turn: rnd() * 6 });
    }
    return list;
  };
  const clear = (x: number, z: number, gap: number) =>
    trackGap(x, z) > gap && Math.hypot(x - CURRO.x, z - CURRO.z) > 24 && Math.hypot(x - HOME.x, z - HOME.z) > 7 && Math.hypot(x - SUMMIT.x, z - SUMMIT.z) > 9 && Math.hypot(x - FRAGA.x, z - FRAGA.z - 3) > 15;
  // Bosque en las laderas bajas y en manchas; las cumbres, peladas
  const wooded = (x: number, z: number) => ripple(x, z) + (520 - altitude(x, z)) / 260 > 0.35;
  const woods = [430, 620, 300].map((n, i) => spread(n, (x, z) => clear(x, z, 3.4) && !inParcels(x, z, 5) && wooded(x + i * 37, z - i * 23), () => 0.8 + rnd() * 0.6));
  const aroundFraga = spread(2600, (x, z) => {
    const d = Math.hypot(x - FRAGA.x, z - FRAGA.z - 3);
    return d > 16 && d < 27 && trackGap(x, z) > 3.2 && z < FRAGA.z + 14;
  }, () => 0.85 + rnd() * 0.5);
  aroundFraga.slice(0, 60).forEach((t, i) => woods[i % 3].push(t));
  const lone = spread(16, (x, z) => inParcels(x, z, -6) && clear(x, z, 4), () => 0.9 + rnd() * 0.4);
  return {
    woods: [woods[0], woods[1], [...woods[2], ...lone]],
    rocks: spread(230, (x, z) => clear(x, z, 3) && (altitude(x, z) > 480 || rnd() < 0.25), () => 0.5 + rnd() ** 2 * 1.3),
    shrubs: [1100, 900, 700].map((n, i) => spread(n, (x, z) => clear(x, z, 2.6) && (inParcels(x, z) ? rnd() < 0.12 : ripple(x * 2 + i * 50, z * 2) > -0.35), () => 0.7 + rnd() * 0.8)),
  };
})();

export const OBSTACLES: Obstacle[] = [
  ...sites.woods.flatMap((list, i) => list.map(({ x, z, size }) => ({ x, z, r: [0.25, 0.32, 0.45][i] * size }))),
  ...sites.rocks.filter((r) => r.size > 0.8).map(({ x, z, size }) => ({ x, z, r: size * 0.85 })),
];

export function flora(season: SeasonId): Group {
  const look = PALETTES[season];
  const root = new Group();
  const paint = new Paint({ vertexColors: true });
  const at = new Object3D();
  const scatter = (geo: BufferGeometry, list: { x: number; z: number; size: number; turn: number }[], shadow: boolean, sink = 0) => {
    const zones = new Map<string, Matrix4[]>();
    for (const p of list) {
      at.position.set(p.x, ground(p.x, p.z) - sink, p.z);
      at.rotation.set(0, p.turn, 0);
      at.scale.setScalar(p.size);
      at.updateMatrix();
      const key = `${Math.floor(p.x / 30)},${Math.floor(p.z / 30)}`;
      const zone = zones.get(key);
      if (zone) zone.push(at.matrix.clone());
      else zones.set(key, [at.matrix.clone()]);
    }
    for (const spots of zones.values()) {
      const mesh = new InstancedMesh(geo, paint, spots.length);
      spots.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = shadow;
      root.add(mesh);
    }
  };
  SPECIES.forEach((kind, i) => scatter(treeShape(kind, look).build(), sites.woods[i], true, 0.15));
  const rock = new Shape().add(new IcosahedronGeometry(1, 0), look.rock, 0, 0.3, 0, { sy: 0.7, sx: 1.15 }).add(new IcosahedronGeometry(0.6, 0), look.rock, 0.8, 0.15, 0.5, { sy: 0.7, ry: 1 });
  scatter(rock.build(), sites.rocks, true, 0.1);
  const few = [0.45, 1, 1][detail];
  (['toxo', 'brezo', 'helecho'] as const).forEach((kind, i) => scatter(shrub(kind, look), sites.shrubs[i].slice(0, sites.shrubs[i].length * few), false, 0.05));
  return root;
}
