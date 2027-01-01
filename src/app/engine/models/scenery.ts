import { CanvasTexture, ConeGeometry, Group, IcosahedronGeometry, Mesh } from 'three';
import { cliff, CURRO, FenceEdge, Spot, SUMMIT, WOODPILE } from '../../data/map';
import { dice, ground } from '../terrain';
import { bake, Shape } from './shape';

const WOOD = '#a5805c';
const STONE = ['#c3bcae', '#aea799', '#d0c9ba', '#a19b90'];

/** Ángulo libre a cada lado de la entrada del curro */
export const GATE_HALF = 0.42;

/** El curro: muro redondo de piedra con la entrada abierta al sur, y el embudo de madera que lleva a ella */
export function curroModel(): Mesh[] {
  const s = new Shape();
  const wings = new Shape();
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
      for (const h of [0.5, 1]) rail(wings, q, p, 0.08, 0.12, WOOD, h, 0.02);
    }
  }
  // Grada para el público y banderines
  for (let i = 0; i < 3; i++) s.box(6.5, 0.36, 0.9, STONE[i], 0, 0.2 + i * 0.36, -CURRO.radius - 1.3 - i * 0.9, 0.08);
  for (const x of [-4, 4]) s.tube(0.05, 0.06, 3.6, WOOD, x, 1.8, -CURRO.radius - 3.8).box(0.9, 0.55, 0.04, x > 0 ? '#8fb9dc' : '#fff8ea', x + 0.48, 3.2, -CURRO.radius - 3.8, 0);
  const mesh = s.mesh();
  mesh.position.set(CURRO.x, base, CURRO.z);
  const root = wrap(mesh);
  root.add(wings.mesh());
  return bake([root], 400);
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

/** Leñera y tajo junto a los rodales */
export function woodpileModel(): Mesh {
  const s = new Shape();
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) s.tube(0.24, 0.24, 1.7, ['#a97b52', '#b98d60', '#94704f'][(i + r) % 3], (i - (4 - r) / 2) * 0.5, 0.24 + r * 0.43, 0, { rx: Math.PI / 2 }).tube(0.19, 0.19, 1.74, '#e3c495', (i - (4 - r) / 2) * 0.5, 0.24 + r * 0.43, 0, { rx: Math.PI / 2 });
  s.tube(0.42, 0.48, 0.55, '#94704f', 2.3, 0.25, 0.6).tube(0.36, 0.36, 0.04, '#e3c495', 2.3, 0.54, 0.6);
  const m = s.mesh();
  const { x, z } = WOODPILE;
  m.position.set(x, ground(x, z), z);
  return m;
}

/** Medio ancho del portillo que se abre para meter a un extraviado */
const DOOR = 2.6;
/** Medio ancho del paso canadiense */
const GATE = 2.5;

/** Reparte puntos a la misma distancia a lo largo de una línea */
function pace(line: Spot[], step: number): Spot[] {
  const long = line.reduce((n, p, i) => n + (i ? Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z) : 0), 0);
  const n = Math.max(1, Math.round(long / step));
  const out = [line[0]];
  let gone = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    while (out.length < n && (out.length * long) / n <= gone + d) {
      const t = ((out.length * long) / n - gone) / d;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    }
    gone += d;
  }
  out.push(line[line.length - 1]);
  return out;
}

/** Un larguero de un punto a otro del suelo, paralelo a la cuesta */
function rail(s: Shape, p: Spot, q: Spot, w: number, h: number, color: string, high: number, r = 0): void {
  const y1 = ground(p.x, p.z);
  const y2 = ground(q.x, q.z);
  const flat = Math.hypot(q.x - p.x, q.z - p.z);
  s.box(w, h, Math.hypot(flat, y2 - y1), color, (p.x + q.x) / 2, (y1 + y2) / 2 + high, (p.z + q.z) / 2, r, { ry: Math.atan2(q.x - p.x, q.z - p.z), rx: -Math.atan2(y2 - y1, flat), order: 'YXZ' });
}

/** Peñas del risco: aquí no hizo falta valla */
export function cliffModel(): Mesh {
  const s = new Shape();
  const rnd = dice(11);
  for (const p of pace(cliff, 1.5)) {
    const [x, z] = [p.x + (rnd() - 0.5) * 0.8, p.z + (rnd() - 0.5) * 0.8];
    const size = 0.9 + rnd() * 0.7;
    s.add(new IcosahedronGeometry(size, 0), STONE[Math.floor(rnd() * 4)], x, ground(x, z) + size * 0.2, z, { sy: 0.8 + rnd() * 0.5, ry: rnd() * 6 });
  }
  return s.mesh();
}

/** Estacas y alambre de un tramo del cercado. Cuanto peor está, más torcido. */
export function fenceModel(e: FenceEdge, health: number, open = false): Group {
  const s = new Shape();
  const rnd = dice(e.mid.x * 31 + e.mid.z * 17);
  const tired = Math.max(0, 1 - health / 70);
  const color = health < 45 ? '#8d7f70' : '#a98560';
  const longest = e.lines.reduce((a, b) => (b.length > a.length ? b : a));
  for (const line of e.lines) {
    const posts = pace(line, 2.2);
    // Valla rota: un hueco a un cuarto del tramo
    const broken = (i: number) => health <= 0 && line === longest && Math.abs(i / posts.length - 0.28) < 0.06;
    const door = (p: Spot) => open && Math.hypot(p.x - e.mid.x, p.z - e.mid.z) < DOOR;
    posts.forEach((p, i) => {
      if (door(p)) return;
      const fallen = broken(i);
      s.box(0.17, 1.25, 0.17, color, p.x, ground(p.x, p.z) + (fallen ? 0.12 : 0.5), p.z, 0.03, fallen ? { rx: 1.5, ry: rnd() * 3 } : { rx: (rnd() - 0.5) * 0.7 * tired, rz: (rnd() - 0.5) * 0.7 * tired });
      const q = posts[i + 1];
      if (!q || fallen || broken(i + 1) || door(q)) return;
      for (const h of [0.45, 0.9]) {
        if (tired > 0.4 && rnd() < tired * 0.35) continue;
        rail(s, p, q, 0.05, 0.06, '#d8cdb8', h - tired * 0.2 * rnd());
      }
    });
  }
  const root = new Group();
  if (open) {
    // Portillo: dos postes altos con un trapo y la cancilla abierta hacia dentro
    const side = { x: -e.out.z, z: e.out.x };
    for (const k of [-1, 1]) {
      const p = { x: e.mid.x + side.x * DOOR * k, z: e.mid.z + side.z * DOOR * k };
      const y = ground(p.x, p.z);
      s.box(0.26, 2.3, 0.26, WOOD, p.x, y + 0.95, p.z, 0.04).box(0.34, 0.3, 0.34, '#e0782a', p.x, y + 2, p.z, 0.03);
      const q = { x: p.x - e.out.x * 2.3, z: p.z - e.out.z * 2.3 };
      for (const h of [0.35, 0.7, 1.05]) rail(s, p, q, 0.07, 0.1, WOOD, h);
    }
  }
  for (const g of e.gates) {
    // Barras atravesadas: el eje z de la rejilla cruza el camino
    const grid = new Shape();
    for (let i = -3; i <= 3; i++) grid.box(0.13, 0.1, GATE * 2 - 0.4, '#8b8680', i * 0.24, 0.05, 0, 0.02);
    for (const side of [-1, 1]) grid.box(0.3, 1.5, 0.3, '#f4ead2', 0, 0.55, side * GATE, 0.04).box(0.32, 0.22, 0.32, '#c9605a', 0, 1.2, side * GATE, 0.03);
    const m = grid.mesh();
    const yaw = g.yaw + Math.PI / 2;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const across = (ground(g.x + sin, g.z + cos) - ground(g.x - sin, g.z - cos)) / 2;
    const along = (ground(g.x + cos, g.z - sin) - ground(g.x - cos, g.z + sin)) / 2;
    m.rotation.set(-Math.atan(across), yaw, Math.atan(along), 'YXZ');
    m.position.set(g.x, ground(g.x, g.z), g.z);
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
