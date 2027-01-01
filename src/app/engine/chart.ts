import { HALF, MID } from '../data/map';
import { strokeTrack } from './ground';
import { ground, Land, landAt, tracks } from './terrain';

const TINTS: Record<Land, [number, number, number]> = {
  monte: [136, 166, 112], toxo: [188, 190, 122], helecho: [212, 168, 122], roza: [226, 212, 184], prado: [176, 212, 122], pasto: [196, 210, 128],
};

/** Dibuja el mapa del monte: tintas según lo que crece, sombreado, curvas de nivel y pistas */
export function drawChart(canvas: HTMLCanvasElement, size: number): void {
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const image = g.createImageData(size, size);
  const step = (HALF * 2) / size;
  const rows = Array.from({ length: size + 1 }, (_, r) => Float32Array.from({ length: size + 1 }, (_, c) => ground(c * step - HALF + MID.x, r * step - HALF + MID.z)));
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const y = rows[r][c];
      const shade = 1 + Math.max(-0.22, Math.min(0.16, ((rows[r][c + 1] - y) * 0.5 + (rows[r + 1][c] - y) * 0.5) / step)) * 0.9;
      // Curva cada 20 m de monte
      const line = Math.floor(y / 3.125) !== Math.floor(rows[r][c + 1] / 3.125) || Math.floor(y / 3.125) !== Math.floor(rows[r + 1][c] / 3.125);
      const tint = TINTS[landAt(c * step - HALF + MID.x, r * step - HALF + MID.z)];
      for (let k = 0; k < 3; k++) image.data[(r * size + c) * 4 + k] = tint[k] * shade * (line ? 0.87 : 1);
      image.data[(r * size + c) * 4 + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  const px = (v: number) => ((v + HALF) / (HALF * 2)) * size;
  g.translate((-MID.x * size) / (HALF * 2), (-MID.z * size) / (HALF * 2));
  g.lineCap = g.lineJoin = 'round';
  for (const [width, color] of [[4.4, '#8a6a4870'], [2.6, '#fff3da']] as const) {
    g.lineWidth = Math.max(1, (width * size) / (HALF * 2));
    for (const t of tracks) {
      g.strokeStyle = t.paved && width < 4 ? '#d7d0c6' : color;
      strokeTrack(g, t.points, px);
    }
  }
}
