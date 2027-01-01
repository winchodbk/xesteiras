import { Cover, coverOf } from '../data/cover';
import { CURRO, EDGE, HALF, HOME, inStand, outline, PARCELS, Spot, SUMMIT } from '../data/map';
import { RELIEF, TRACKS } from '../data/relief';

/** Lado de cada casilla del suelo, y casillas por lado */
export const CELL = 1.5;
export const CELLS = (HALF * 2) / CELL;
const N = CELLS + 1;
/** Una unidad son 8 m; las cuestas se exageran un poco, que es lo que divierte */
const SCALE = 1.25 / 8;

export const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Aleatorio con semilla: el monte es siempre el mismo */
export function dice(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ondas suaves entre -1 y 1, para manchas de bosque y baches */
export const ripple = (x: number, z: number) =>
  (Math.sin(x * 0.071 + 1.3) * Math.cos(z * 0.083 - 0.6) + Math.sin(x * 0.19 - z * 0.13) * 0.55 + Math.cos(x * 0.041 + z * 0.23 + 2) * 0.45) / 2;

// --- Relieve ---

const samples = (() => {
  const bytes = Uint8Array.from(atob(RELIEF.data), (c) => c.charCodeAt(0));
  return new Uint16Array(bytes.buffer);
})();

const cubic = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Altura del monte de verdad, sin pistas ni explanadas */
function relief(x: number, z: number): number {
  const n = RELIEF.size;
  const u = Math.min(n - 1.001, Math.max(0, ((x + 162.5) / 325) * (n - 1)));
  const v = Math.min(n - 1.001, Math.max(0, ((z + 162.5) / 325) * (n - 1)));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const at = (c: number, r: number) => samples[Math.min(n - 1, Math.max(0, r)) * n + Math.min(n - 1, Math.max(0, c))];
  const row = (r: number) => cubic(at(i - 1, r), at(i, r), at(i + 1, r), at(i + 2, r), u - i);
  return cubic(row(j - 1), row(j), row(j + 1), row(j + 2), v - j) * 0.02 * SCALE;
}

// --- Pistas ---

export interface Track {
  paved: boolean;
  points: Spot[];
}
export const tracks: Track[] = TRACKS.map(([kind, ...v]) => ({
  paved: kind === 1,
  points: Array.from({ length: v.length / 2 }, (_, i) => ({ x: v[i * 2], z: v[i * 2 + 1] })),
}));

/** Punto más cercano de una pista a cada vértice, hasta REACH unidades */
const REACH = 7;
const gap = new Float32Array(N * N).fill(99);
const paved = new Uint8Array(N * N);
const nearX = new Float32Array(N * N);
const nearZ = new Float32Array(N * N);
const col = (x: number) => (x + HALF) / CELL;
for (const t of tracks) {
  t.points.forEach((b, k) => {
    if (!k) return;
    const a = t.points[k - 1];
    const long = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1;
    const from = (p: number, q: number) => Math.max(0, Math.floor(col(Math.min(p, q) - REACH)));
    const to = (p: number, q: number) => Math.min(N - 1, Math.ceil(col(Math.max(p, q) + REACH)));
    for (let r = from(a.z, b.z); r <= to(a.z, b.z); r++) {
      for (let c = from(a.x, b.x); c <= to(a.x, b.x); c++) {
        const x = c * CELL - HALF;
        const z = r * CELL - HALF;
        const s = Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / long));
        const px = a.x + (b.x - a.x) * s;
        const pz = a.z + (b.z - a.z) * s;
        const d = Math.hypot(x - px, z - pz);
        const i = r * N + c;
        if (d >= gap[i]) continue;
        gap[i] = d;
        nearX[i] = px;
        nearZ[i] = pz;
        paved[i] = t.paved ? 1 : 0;
      }
    }
  });
}

const FLATS = [
  { ...CURRO, r: 11, soft: 22, y: relief(CURRO.x, CURRO.z) },
  { ...SUMMIT, r: 5, soft: 10, y: relief(SUMMIT.x, SUMMIT.z) },
];

const heights = new Float32Array(N * N);
for (let r = 0; r < N; r++) {
  for (let c = 0; c < N; c++) {
    const i = r * N + c;
    const x = c * CELL - HALF;
    const z = r * CELL - HALF;
    // Baches campo a través; las pistas van lisas y cortan la ladera a nivel
    let y = relief(x, z) + ripple(x * 5.3, z * 5.3) * 0.16;
    if (gap[i] < 5) y += (relief(nearX[i], nearZ[i]) - 0.08 - y) * (1 - smoothstep(1.9, 4.6, gap[i]));
    for (const f of FLATS) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < f.soft) y += (f.y - y) * (1 - smoothstep(f.r, f.soft, d));
    }
    heights[i] = y;
  }
}

export const heightAt = (c: number, r: number) => heights[Math.min(N - 1, Math.max(0, r)) * N + Math.min(N - 1, Math.max(0, c))];

/** Altura exacta de la malla que se ve: cada casilla son dos triángulos */
export function ground(x: number, z: number): number {
  const u = Math.min(CELLS - 0.001, Math.max(0, col(x)));
  const v = Math.min(CELLS - 0.001, Math.max(0, col(z)));
  const c = Math.floor(u);
  const r = Math.floor(v);
  const s = u - c;
  const t = v - r;
  const a = heightAt(c, r);
  const b = heightAt(c + 1, r);
  const d = heightAt(c, r + 1);
  const e = heightAt(c + 1, r + 1);
  return s + t <= 1 ? a + (b - a) * s + (d - a) * t : e + (d - e) * (1 - s) + (b - e) * (1 - t);
}

/** Metros sobre el mar */
export const altitude = (x: number, z: number) => Math.round(RELIEF.base + ground(x, z) / SCALE);

/** Distancia a la pista más cercana (como mucho, REACH) */
export function trackGap(x: number, z: number): number {
  const u = Math.min(CELLS - 0.001, Math.max(0, col(x)));
  const v = Math.min(CELLS - 0.001, Math.max(0, col(z)));
  const i = Math.floor(v) * N + Math.floor(u);
  const s = u % 1;
  const t = v % 1;
  return (gap[i] * (1 - s) + gap[i + 1] * s) * (1 - t) + (gap[i + N] * (1 - s) + gap[i + N + 1] * s) * t;
}

export type Surface = 'asfalto' | 'pista' | 'hierba' | 'matorral';
export function surfaceAt(x: number, z: number): Surface {
  if (trackGap(x, z) < 1.7) return paved[Math.round(col(z)) * N + Math.round(col(x))] ? 'asfalto' : 'pista';
  const land = landAt(x, z);
  return land === 'monte' || land === 'toxo' ? 'matorral' : 'hierba';
}

/** Punto de pista más cercano, para volver a ella */
export function nearestTrack(x: number, z: number): Spot & { yaw: number } {
  let best = { ...HOME, d: Infinity };
  for (const t of tracks) {
    t.points.forEach((b, i) => {
      if (!i) return;
      const a = t.points[i - 1];
      const s = Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1)));
      const p = { x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s };
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < best.d && Math.max(Math.abs(p.x), Math.abs(p.z)) < EDGE - 2) best = { ...p, yaw: Math.atan2(b.x - a.x, b.z - a.z), d };
    });
  }
  return best;
}

// --- Zonas ---

/** Punto del borde de un polígono más cercano, y a qué distancia */
export function border(poly: Spot[], x: number, z: number): Spot & { d: number } {
  let best = { x, z, d: Infinity };
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j];
    const b = poly[i];
    const q = nearOn(a, b, x, z);
    const d = Math.hypot(x - q.x, z - q.z);
    if (d < best.d) best = { ...q, d };
  }
  return best;
}

/** Punto de un segmento más cercano a otro */
export function nearOn(a: Spot, b: Spot, x: number, z: number): Spot {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return { x: a.x + dx * t, z: a.z + dz * t };
}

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

/** Mete un punto en el polígono, a cierta distancia del borde */
export function keepInside(poly: Spot[], p: Spot, margin: number): void {
  const q = border(poly, p.x, p.z);
  const sign = inside(poly, p.x, p.z) ? 1 : -1;
  if (sign > 0 && q.d >= margin) return;
  const d = q.d || 0.01;
  p.x = q.x + ((p.x - q.x) / d) * margin * sign;
  p.z = q.z + ((p.z - q.z) / d) * margin * sign;
  if (inside(poly, p.x, p.z)) return;
  // En una punta estrecha se sale por el otro lado: hacia el centro hasta volver a entrar
  const c = { x: poly.reduce((n, v) => n + v.x, 0) / poly.length, z: poly.reduce((n, v) => n + v.z, 0) / poly.length };
  const far = Math.hypot(c.x - p.x, c.z - p.z);
  for (let t = 0.5; t <= far; t += 0.5) {
    const at = { x: p.x + ((c.x - p.x) / far) * t, z: p.z + ((c.z - p.z) / far) * t };
    if (!inside(poly, at.x, at.z) || border(poly, at.x, at.z).d < margin) continue;
    Object.assign(p, at);
    return;
  }
}

const LANDS = PARCELS.map((_, i) => {
  const poly = outline(i);
  const xs = poly.map((p) => p.x);
  const zs = poly.map((p) => p.z);
  return { poly, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
});
const inParcels = (x: number, z: number) => LANDS.some((l) => x > l.west && x < l.east && z > l.north && z < l.south && inside(l.poly, x, z));
/** Distancia a la valla más cercana, haya parcela o todavía no */
export const fenceGap = (x: number, z: number) => Math.min(...LANDS.map((l) => (x < l.west - 3 || x > l.east + 3 || z < l.north - 3 || z > l.south + 3 ? 99 : border(l.poly, x, z).d)));

/** Lo que cubre el suelo: lo de la foto y, en los cercados, además el pasto que abren los caballos */
export type Land = Cover | 'pasto';
export const LAND_KINDS: Land[] = ['monte', 'toxo', 'helecho', 'roza', 'prado', 'pasto'];

function survey(x: number, z: number): Land {
  if (Math.hypot(x - CURRO.x, z - CURRO.z) < 20) return 'pasto';
  if (inStand(x, z, 1.5)) return 'monte';
  // Lindes deshilachadas: nada crece en línea recta
  const real = coverOf(x + ripple(x * 6, z * 6) * 1.6, z + ripple(z * 6 + 40, x * 6) * 1.6);
  if (!inParcels(x, z)) return real;
  // Dentro del cercado, mosaico de pinos, toxo y claros
  const patch = ripple(x * 1.9 + 9, z * 1.9 - 4);
  if (real === 'monte') return patch > 0.2 ? 'monte' : patch > -0.12 ? 'toxo' : 'pasto';
  return patch > (real === 'toxo' ? 0 : 0.25) ? 'toxo' : 'pasto';
}
const lands = Uint8Array.from({ length: N * N }, (_, i) => LAND_KINDS.indexOf(survey((i % N) * CELL - HALF, Math.floor(i / N) * CELL - HALF)));
const cell = (v: number) => Math.min(N - 1, Math.max(0, Math.round(col(v))));
export const landAt = (x: number, z: number): Land => LAND_KINDS[lands[cell(z) * N + cell(x)]];
