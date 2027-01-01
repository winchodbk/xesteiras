import { CanvasTexture, ConeGeometry, Group, Mesh } from 'three';
import { CURRO, FenceEdge, FRAGA, SUMMIT } from '../../data/map';
import { dice, ground, tracks } from '../terrain';
import { bake, Shape } from './shape';

const WOOD = '#a5805c';
const STONE = ['#c3bcae', '#aea799', '#d0c9ba', '#a19b90'];

/** Ángulo libre a cada lado de la entrada del curro */
export const GATE_HALF = 0.42;

/** El curro: muro redondo de piedra con la entrada abierta al sur, y el embudo de madera que lleva a ella */
export function curroModel(): Mesh[] {
  const s = new Shape();
  const rnd = dice(5);
  const base = ground(CURRO.x, CURRO.z);
  const n = 44;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const off = Math.atan2(Math.sin(a - CURRO.gate), Math.cos(a - CURRO.gate));
    if (Math.abs(off) < GATE_HALF) continue;
    const x = Math.sin(a) * CURRO.radius;
    const z = Math.cos(a) * CURRO.radius;
    s.box(1.25, 1.1 + rnd() * 0.16, 0.62, STONE[i % 4], x, 0.5, z, 0.1, { ry: a + (rnd() - 0.5) * 0.08 });
    s.box(1.12, 0.2, 0.78, STONE[(i + 2) % 4], x, 1.18 + rnd() * 0.05, z, 0.07, { ry: a });
  }
  for (const side of [-1, 1]) {
    const a = CURRO.gate + side * GATE_HALF;
    s.box(0.7, 1.9, 0.8, STONE[1], Math.sin(a) * CURRO.radius, 0.8, Math.cos(a) * CURRO.radius, 0.1, { ry: a });
    for (let i = 0; i < 5; i++) {
      const p = funnel(side, i / 4);
      const y = ground(p.x, p.z) - base;
      s.tube(0.09, 0.11, 1.5, WOOD, p.x - CURRO.x, y + 0.6, p.z - CURRO.z);
      if (!i) continue;
      const q = funnel(side, (i - 1) / 4);
      const long = Math.hypot(p.x - q.x, p.z - q.z);
      for (const h of [0.5, 1]) s.box(0.08, 0.12, long, WOOD, (p.x + q.x) / 2 - CURRO.x, (y + ground(q.x, q.z) - base) / 2 + h, (p.z + q.z) / 2 - CURRO.z, 0.02, { ry: Math.atan2(p.x - q.x, p.z - q.z) });
    }
  }
  // Grada para el público y banderines
  for (let i = 0; i < 3; i++) s.box(6.5, 0.36, 0.9, STONE[i], 0, 0.2 + i * 0.36, -CURRO.radius - 1.3 - i * 0.9, 0.08);
  for (const x of [-4, 4]) s.tube(0.05, 0.06, 3.6, WOOD, x, 1.8, -CURRO.radius - 3.8).box(0.9, 0.55, 0.04, x > 0 ? '#8fb9dc' : '#fff8ea', x + 0.48, 3.2, -CURRO.radius - 3.8, 0);
  const mesh = s.mesh();
  mesh.position.set(CURRO.x, base, CURRO.z);
  return bake([wrap(mesh)], 400);
}

/** Punto del embudo: t de 0 (entrada) a 1 (boca ancha) */
export function funnel(side: number, t: number): { x: number; z: number } {
  const a = CURRO.gate + side * GATE_HALF;
  const out = CURRO.gate + side * 0.72;
  return { x: CURRO.x + Math.sin(a) * CURRO.radius + Math.sin(out) * 7 * t, z: CURRO.z + Math.cos(a) * CURRO.radius + Math.cos(out) * 7 * t };
}

const wrap = (m: Mesh) => {
  const g = new Group();
  g.add(m);
  return g;
};

/** Radar meteorológico de la cumbre, repetidor y vértice geodésico */
export function summitModel(): Mesh {
  const s = new Shape();
  s.box(2.4, 1.5, 2, '#efe7da', 2.2, 0.7, 0.8, 0.08).box(2.6, 0.18, 2.2, '#b9624a', 2.2, 1.5, 0.8, 0.05);
  s.tube(0.5, 0.75, 6, '#f2ece0', -0.6, 3, 0).tube(1, 0.55, 0.5, '#d9d2c5', -0.6, 6.1, 0).ball(1.35, '#ffffff', -0.6, 7.3, 0);
  s.tube(0.05, 0.14, 7, '#c9605a', 3.8, 3.5, -1.6);
  for (let i = 0; i < 4; i++) s.box(0.5, 0.06, 0.06, '#f6efe2', 3.8, 3 + i, -1.6, 0);
  s.tube(0.22, 0.3, 1.2, '#fffaf0', -2.8, 0.6, 1.8).box(1, 0.3, 1, '#d4cdbf', -2.8, 0.1, 1.8, 0.04);
  const m = s.mesh();
  m.position.set(SUMMIT.x, ground(SUMMIT.x, SUMMIT.z), SUMMIT.z);
  return m;
}

/** Casa de aldea: piedra encalada y teja */
export function houseModel(x: number, z: number, turn: number): Mesh {
  const s = new Shape();
  s.box(3.4, 1.7, 2.5, '#f1e9da', 0, 0.6, 0, 0.05).box(3.44, 0.35, 2.54, STONE[1], 0, 0, 0, 0);
  s.add(new ConeGeometry(2.55, 1.1, 4, 1, false, Math.PI / 4), '#b9624a', 0, 1.98, 0, { sx: 1.05, sz: 0.8 });
  s.box(0.35, 0.8, 0.35, STONE[2], 0.9, 2.1, 0.2, 0).box(0.5, 0.95, 0.06, '#7a5238', -0.2, 0.5, 1.26, 0);
  for (const at of [-1.1, 0.8]) s.box(0.45, 0.45, 0.06, '#6d8a96', at, 0.85, 1.26, 0);
  const m = s.mesh();
  m.rotation.y = turn;
  m.position.set(x, ground(x, z), z);
  return m;
}

/** Leñera y tajo de la fraga */
export function woodpileModel(): Mesh {
  const s = new Shape();
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) s.tube(0.24, 0.24, 1.7, ['#a97b52', '#b98d60', '#94704f'][(i + r) % 3], (i - (4 - r) / 2) * 0.5, 0.24 + r * 0.43, 0, { rx: Math.PI / 2 }).tube(0.19, 0.19, 1.74, '#e3c495', (i - (4 - r) / 2) * 0.5, 0.24 + r * 0.43, 0, { rx: Math.PI / 2 });
  s.tube(0.42, 0.48, 0.55, '#94704f', 2.3, 0.25, 0.6).tube(0.36, 0.36, 0.04, '#e3c495', 2.3, 0.54, 0.6);
  const m = s.mesh();
  const x = FRAGA.x - 5;
  const z = FRAGA.z + 11;
  m.position.set(x, ground(x, z), z);
  return m;
}

export interface Gate {
  /** Dónde cae a lo largo del lado, de 0 a 1 */
  t: number;
  half: number;
  /** La boca del curro no lleva rejilla */
  grid: boolean;
}
const GATE = 2.3;

/** Huecos por los que pasa el coche: un paso canadiense donde cruza una pista o, si no cruza ninguna, en mitad del lado */
export function gatesOf(e: FenceEdge): Gate[] {
  const long = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z);
  const gates: Gate[] = [];
  const dx = e.b.x - e.a.x;
  const dz = e.b.z - e.a.z;
  for (const { points } of tracks) {
    points.forEach((q, i) => {
      if (!i) return;
      const p = points[i - 1];
      const rx = q.x - p.x;
      const rz = q.z - p.z;
      const det = dx * rz - dz * rx;
      if (Math.abs(det) < 1e-6) return;
      const t = ((p.x - e.a.x) * rz - (p.z - e.a.z) * rx) / det;
      const u = ((p.x - e.a.x) * dz - (p.z - e.a.z) * dx) / det;
      if (t > 0.02 && t < 0.98 && u >= 0 && u <= 1 && gates.every((g) => Math.abs(g.t - t) * long > 6)) gates.push({ t, half: GATE, grid: true });
    });
  }
  // El embudo del curro se abre a la primera parcela, y por ahí también pasa el coche
  if (e.id === '1-2') {
    const mouth = { t: (CURRO.x + 0.4 - e.a.x) / dx, half: 5.6, grid: false };
    return [mouth, ...gates.filter((g) => Math.abs(g.t - mouth.t) * long > 8)];
  }
  return gates.length ? gates : [{ t: 0.5, half: GATE, grid: true }];
}

/** Estacas y alambre de un lado del cercado. Cuanto peor está, más torcido. */
export function fenceModel(e: FenceEdge, gates: Gate[], health: number): Group {
  const s = new Shape();
  const rnd = dice(e.a.x * 31 + e.b.z * 17);
  const long = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z);
  const yaw = Math.atan2(e.b.x - e.a.x, e.b.z - e.a.z);
  const at = (t: number) => ({ x: e.a.x + (e.b.x - e.a.x) * t, z: e.a.z + (e.b.z - e.a.z) * t });
  const free = (t: number) => gates.some((g) => Math.abs(g.t - t) * long < g.half);
  const posts = Math.round(long / 2.2);
  const tired = Math.max(0, 1 - health / 70);
  const color = health < 45 ? '#8d7f70' : '#a98560';
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    if (free(t)) continue;
    const p = at(t);
    const y = ground(p.x, p.z);
    // Valla rota: un hueco a un cuarto del lado
    const fallen = health <= 0 && Math.abs(t - 0.28) < 0.06;
    s.box(0.17, 1.25, 0.17, color, p.x, y + (fallen ? 0.12 : 0.5), p.z, 0.03, fallen ? { rx: 1.5, ry: rnd() * 3 } : { rx: (rnd() - 0.5) * 0.7 * tired, rz: (rnd() - 0.5) * 0.7 * tired });
    const u = (i + 1) / posts;
    if (i === posts || free(u) || fallen || (health <= 0 && Math.abs(u - 0.28) < 0.06)) continue;
    const q = at(u);
    const y2 = ground(q.x, q.z);
    const span = Math.hypot(q.x - p.x, y2 - y, q.z - p.z);
    for (const h of [0.45, 0.9]) {
      if (tired > 0.4 && rnd() < tired * 0.35) continue;
      s.box(0.05, 0.06, span, '#d8cdb8', (p.x + q.x) / 2, (y + y2) / 2 + h - tired * 0.2 * rnd(), (p.z + q.z) / 2, 0, { ry: yaw, rx: -Math.atan2(y2 - y, span) });
    }
  }
  const root = new Group();
  for (const { t: g } of gates.filter((o) => o.grid)) {
    const p = at(g);
    const grid = new Shape();
    for (let i = -3; i <= 3; i++) grid.box(0.13, 0.1, GATE * 2 - 0.4, '#8b8680', i * 0.24, 0.04, 0, 0.02);
    for (const side of [-1, 1]) grid.box(0.3, 1.5, 0.3, '#f4ead2', 0, 0.55, side * GATE, 0.04).box(0.32, 0.22, 0.32, '#c9605a', 0, 1.2, side * GATE, 0.03);
    const m = grid.mesh();
    const rise = Math.atan2(ground(at(g + 1 / long).x, at(g + 1 / long).z) - ground(at(g - 1 / long).x, at(g - 1 / long).z), 2);
    m.rotation.set(-rise, yaw, 0, 'YXZ');
    m.position.set(p.x, ground(p.x, p.z), p.z);
    root.add(m);
  }
  root.add(s.mesh());
  return root;
}

/** Mancha redonda y difusa para polvo, niebla y copos */
export function softDot(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.35, 'rgba(255,255,255,.55)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}
