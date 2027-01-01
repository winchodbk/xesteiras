import { BufferAttribute, BufferGeometry, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh } from 'three';
import { SeasonId } from '../core/models';
import { CURRO, HALF, MID, WOODPILE } from '../data/map';
import { detail, Paint } from './models/paint';
import { PALETTES } from './models/season';
import { mapSpace } from './models/shape';
import { CELL, CELLS, dice, eastOf, heightAt, landAt, southOf, tracks } from './terrain';

/** Losas por lado: la cámara solo pinta las que ve */
const TILES = 8;

/** El monte entero, en losas. Cada cuarto lleva su textura: más de 2048 píxeles de lado, hay gráficas que las suben mal. */
export function groundMesh(): { root: Group; materials: Paint[] } {
  const root = new Group();
  const materials = [0, 1, 2, 3].map(() => new Paint());
  const n = CELLS / TILES;
  for (let tr = 0; tr < TILES; tr++) {
    for (let tc = 0; tc < TILES; tc++) {
      const pos: number[] = [];
      const normal: number[] = [];
      const uv: number[] = [];
      const index: number[] = [];
      for (let r = tr * n; r <= tr * n + n; r++) {
        for (let c = tc * n; c <= tc * n + n; c++) {
          const nx = heightAt(c - 1, r) - heightAt(c + 1, r);
          const nz = heightAt(c, r - 1) - heightAt(c, r + 1);
          const long = Math.hypot(nx, 2 * CELL, nz);
          pos.push(eastOf(c), heightAt(c, r), southOf(r));
          normal.push(nx / long, (2 * CELL) / long, nz / long);
          uv.push((c / CELLS) * 2 - Math.floor((tc * 2) / TILES), 1 - ((r / CELLS) * 2 - Math.floor((tr * 2) / TILES)));
        }
      }
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const i = r * (n + 1) + c;
          index.push(i, i + n + 1, i + 1, i + 1, i + n + 1, i + n + 2);
        }
      }
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
      geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(index);
      const mesh = new Mesh(geo, materials[Math.floor((tr * 2) / TILES) * 2 + Math.floor((tc * 2) / TILES)]);
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }
  return { root, materials };
}

/** Traza una pista con curvas suaves */
export function strokeTrack(g: CanvasRenderingContext2D, points: { x: number; z: number }[], px: (v: number) => number): void {
  g.beginPath();
  points.forEach((p, i) => {
    const prev = points[i - 1];
    if (!prev) g.moveTo(px(p.x), px(p.z));
    else g.quadraticCurveTo(px(prev.x), px(prev.z), px((prev.x + p.x) / 2), px((prev.z + p.z) / 2));
  });
  const end = points[points.length - 1];
  g.lineTo(px(end.x), px(end.z));
  g.stroke();
}

/** Suelo pintado para una estación, en cuatro cuartos */
export function groundPaint(season: SeasonId): DataTexture[] {
  const look = PALETTES[season];
  const size = [2048, 3072, 4096][detail];
  const S = size / (HALF * 2);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  // Por software: con miles de trazos a este tamaño, algunas gráficas se dejan la mitad
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  const px = (v: number) => (v + HALF) * S;
  const rnd = dice(7);
  const blot = (x: number, z: number, r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(px(x), px(z), r * S, r * S * (0.6 + rnd() * 0.4), rnd() * 3, 0, Math.PI * 2);
    g.fill();
  };
  const any = (mid: number) => mid + (rnd() - 0.5) * HALF * 2;
  g.fillStyle = look.grass;
  g.fillRect(0, 0, size, size);
  // De aquí en adelante se pinta en coordenadas del monte
  g.translate(-MID.x * S, -MID.z * S);
  // El color de cada sitio sale de lo que crece en él; primero una capa que lo cubre todo y luego manchas sueltas
  for (let x = MID.x - HALF; x <= MID.x + HALF; x += 2) for (let z = MID.z - HALF; z <= MID.z + HALF; z += 2) blot(x, z, 2, look.lands[landAt(x, z)][0]);
  for (let i = 0; i < 16000; i++) {
    const x = any(MID.x);
    const z = any(MID.z);
    blot(x, z, 0.5 + rnd() ** 2 * 1.5, look.lands[landAt(x, z)][i % 3]);
  }
  g.lineCap = g.lineJoin = 'round';
  for (const [width, color] of [[4.1, look.track[0]], [3, look.track[1]], [2.2, look.track[2]]] as const) {
    for (const t of tracks) {
      g.lineWidth = width * S;
      g.strokeStyle = t.paved && width < 4 ? look.paved : color;
      strokeTrack(g, t.points, px);
    }
  }
  // Lomo de hierba entre las rodadas
  g.lineWidth = 0.4 * S;
  g.strokeStyle = look.track[1];
  for (const t of tracks) if (!t.paved) strokeTrack(g, t.points, px);
  // Tierra pisada en el curro y junto a la leñera
  for (const [x, z, r] of [[CURRO.x, CURRO.z, CURRO.radius], [CURRO.x, CURRO.z + CURRO.radius + 2, 5], [WOODPILE.x, WOODPILE.z, 2.6]]) {
    blot(x, z, r + 0.6, look.track[1]);
    blot(x, z, r, look.track[2]);
  }
  for (let i = 0; i < 15000; i++) {
    const x = any(MID.x);
    const z = any(MID.z);
    blot(x, z, 0.1 + rnd() * 0.16, i % 5 ? look.blots[i % 3] : look.motes[i % 3]);
  }
  const half = size / 2;
  return [0, 1, 2, 3].map((i) => {
    const map = new DataTexture(new Uint8Array(g.getImageData((i % 2) * half, Math.floor(i / 2) * half, half, half).data.buffer), half, half);
    map.flipY = true;
    map.magFilter = LinearFilter;
    map.minFilter = LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.colorSpace = mapSpace();
    map.anisotropy = detail ? 4 : 1;
    map.needsUpdate = true;
    return map;
  });
}
