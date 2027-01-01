import { BufferGeometry, Group, Mesh } from 'three';
import { coatOf, COATS } from '../../data/coats';
import { Horse } from '../../core/models';
import { PAINT, Shape } from './shape';

interface Parts {
  body: BufferGeometry;
  head: BufferGeometry;
  fore: BufferGeometry;
  hind: BufferGeometry;
  tail: BufferGeometry;
}
const cache = new Map<string, Parts>();
export const forgetHorses = () => cache.clear();

const HIP = 0.86;
/** Tamaño frente al coche: son ponis, de metro treinta a la cruz */
const SIZE = { adult: 0.8, stallion: 0.91, foal: 0.46 };

/** Cabalo galego: bajo, recio, mucha crin y algún bigote */
function parts(h: Horse, stallion: boolean, foal: boolean): Parts {
  const id = coatOf(h.genes);
  const mark = h.id % 3;
  const key = `${id}-${mark}-${stallion}-${foal}`;
  const known = cache.get(key);
  if (known) return known;
  const c = COATS[id];
  const pink = c.legs === '#f7f0e4';
  const nose = pink ? '#e3b9a5' : c.legs;
  const body = new Shape().loft([
    [1.2, -0.96, 0.1, 0.13], [1.19, -0.89, 0.27, 0.3], [1.17, -0.7, 0.38, 0.4], [1.14, -0.46, 0.41, 0.42], [1.08, -0.18, 0.42, 0.42],
    [1.05, 0.1, 0.43, 0.44], [1.08, 0.36, 0.4, 0.46], [1.13, 0.56, 0.36, 0.44], [1.12, 0.74, 0.29, 0.36], [1.1, 0.86, 0.15, 0.2],
  ], c.body);
  for (const x of [-1, 1]) {
    // Ancas, paletas y pecho
    body.ball(0.27, c.body, x * 0.17, 1.03, -0.58, { sx: 0.8, sy: 1.3, sz: 1.05 }).ball(0.24, c.body, x * 0.17, 1.01, 0.48, { sx: 0.8, sy: 1.4 }).ball(0.16, c.body, x * 0.1, 1.04, 0.72, { sy: 1.2 });
  }
  if (c.patch) body.ball(0.3, c.patch, 0.27, 1.22, -0.42, { sz: 1.3 }).ball(0.28, c.patch, -0.28, 1.1, 0.25, { sz: 1.4 }).ball(0.24, c.patch, 0.26, 1, 0.5).ball(0.2, c.patch, -0.1, 1.5, -0.3, { sy: 0.4, sz: 1.6 });
  // Ancas moteadas de los tordos
  if (id === 'tordo') for (let i = 0; i < 9; i++) body.ball(0.055 + (i % 3) * 0.012, '#e6e5e2', i % 2 ? 0.37 : -0.37, 1.05 + (i % 3) * 0.11, -0.74 + i * 0.1, { sx: 0.3 });

  // La cabeza gira sobre la cruz, en (0, 1.25, 0.66)
  const thick = stallion ? 1.15 : foal ? 0.82 : 1;
  const head = new Shape()
    .loft([[-0.14, -0.14, 0.23, 0.2], [0.04, 0, 0.21, 0.32], [0.24, 0.14, 0.165, 0.26], [0.48, 0.28, 0.13, 0.2], [0.68, 0.39, 0.115, 0.16], [0.76, 0.44, 0.08, 0.1]].map(([y, z, w, h]) => [y, z, w * thick, h * thick]), c.body)
    .loft([[0.78, 0.33, 0.07, 0.08], [0.76, 0.41, 0.13, 0.16], [0.71, 0.53, 0.15, 0.19], [0.64, 0.66, 0.13, 0.16], [0.57, 0.79, 0.1, 0.12], [0.52, 0.88, 0.095, 0.105]], c.body)
    .loft([[0.545, 0.84, 0.09, 0.1], [0.51, 0.9, 0.103, 0.112], [0.47, 0.97, 0.1, 0.1], [0.44, 1.02, 0.06, 0.06]], nose)
    // Belfo
    .ball(0.065, nose, 0, 0.405, 0.93, { sz: 1.2, sy: 0.7 });
  for (const x of [-1, 1]) {
    head.ball(0.12, c.body, x * 0.085, 0.62, 0.52, { sx: 0.55, sz: 1.1 });
    head.ball(0.042, '#1d1514', x * 0.136, 0.745, 0.61, { sx: 0.6 }).ball(0.012, '#ffffff', x * 0.158, 0.762, 0.622);
    head.ball(0.05, c.body, x * 0.118, 0.79, 0.6, { sx: 0.6, sy: 0.5, sz: 1.2 });
    head.ball(0.02, pink ? '#a8776a' : '#1d1514', x * 0.062, 0.505, 1.005, { sy: 1.3 });
    head.cone(0.062, 0.2, c.body, x * 0.085, 0.96, 0.4, { rz: -x * 0.16, rx: 0.1 }).cone(0.036, 0.14, '#5b4038', x * 0.088, 0.945, 0.43, { rz: -x * 0.16, rx: 0.1 });
  }
  // Crin: la cresta y los mechones, que caen todos al mismo lado; los potros la tienen corta y tiesa
  const side = h.id % 2 ? 1 : -1;
  head.loft([[0.9, 0.42, 0.03, 0.03], [0.85, 0.32, 0.055, 0.09], [0.65, 0.16, 0.06, 0.1], [0.42, 0, 0.062, 0.1], [0.2, -0.18, 0.06, 0.09], [0.12, -0.25, 0.02, 0.03]], c.mane);
  if (!foal) for (let i = 0; i < 7; i++) {
    const [y, z] = [0.86 - i * 0.105, 0.37 - i * 0.088];
    const fall = 0.36 + (i % 3) * 0.05;
    head.loft([[y, z - 0.02, 0.035, 0.05], [y - fall * 0.35, z + 0.03, 0.05, 0.085], [y - fall * 0.7, z + 0.05, 0.045, 0.08], [y - fall, z + 0.03, 0.01, 0.015]], c.mane, side * (0.115 + i * 0.016) * thick);
  }
  // Flequillo
  head.ball(0.07, c.mane, 0, 0.9, 0.46, { sz: 1.4, sy: 0.8 });
  if (!foal) for (const x of [-0.035, 0.035]) head.ball(0.05, c.mane, x, 0.85, 0.585, { sx: 0.7, sy: 1.9, sz: 0.6, rx: -0.75 });
  // Lucero o cordón
  if (mark === 0) head.loft([[0.845, 0.64, 0.02, 0.012], [0.81, 0.7, 0.045, 0.02], [0.735, 0.78, 0.03, 0.02], [0.655, 0.875, 0.025, 0.02], [0.61, 0.925, 0.012, 0.012]], '#fff6ea', 0, -0.005, 0);
  if (stallion) for (const x of [-1, 1]) head.ball(0.045, c.mane, x * 0.055, 0.44, 1.045, { sx: 1.5, rz: -x * 0.35 });

  // Las patas cuelgan de la cadera: rodilla o corvejón, caña, menudillo y casco
  const sock = mark === 1 ? '#f3ece0' : c.legs;
  const limb = (high: number[][], low: number[][], toe: number) =>
    new Shape().loft(high, c.body).loft(low, sock).ball(0.045, sock, 0, -0.72, toe - 0.09, { sy: 1.4 }).tube(0.07, 0.1, 0.11, '#4a3d36', 0, -0.805, toe).build();
  const fore = limb([[0.12, 0, 0.1, 0.15], [-0.08, 0, 0.105, 0.135], [-0.26, 0.005, 0.078, 0.09], [-0.38, 0.01, 0.068, 0.075]], [[-0.34, 0.01, 0.07, 0.078], [-0.41, 0.015, 0.076, 0.084], [-0.48, 0, 0.056, 0.06], [-0.63, 0, 0.05, 0.055], [-0.69, 0, 0.066, 0.07], [-0.77, 0.03, 0.06, 0.064]], 0.03);
  const hind = limb([[0.14, 0, 0.11, 0.2], [-0.08, 0.02, 0.112, 0.17], [-0.24, -0.02, 0.08, 0.11], [-0.35, -0.07, 0.066, 0.08]], [[-0.31, -0.055, 0.068, 0.085], [-0.39, -0.09, 0.07, 0.086], [-0.48, -0.08, 0.056, 0.064], [-0.63, -0.06, 0.05, 0.056], [-0.69, -0.055, 0.066, 0.07], [-0.77, -0.02, 0.06, 0.064]], -0.02);
  const tail = new Shape().loft([[0.05, 0.06, 0.05, 0.05], [0, -0.05, 0.075, 0.075], [-0.16, -0.13, 0.1, 0.09], [-0.4, -0.16, 0.125, 0.1], [-0.64, -0.14, 0.09, 0.08], [-0.84, -0.1, 0.02, 0.02]], c.mane);
  for (const x of [-1, 1]) tail.loft([[-0.08, -0.1, 0.03, 0.03], [-0.34, -0.19, 0.05, 0.05], [-0.56, -0.19, 0.045, 0.045], [-0.74 - x * 0.05, -0.15, 0.01, 0.01]], c.mane, x * 0.07);
  const built = { body: body.build(), head: head.build(), fore, hind, tail: tail.build() };
  cache.set(key, built);
  return built;
}

const LEGS = [[0.2, 0.48, 0], [-0.2, 0.48, Math.PI], [0.2, -0.52, Math.PI], [-0.2, -0.52, 0]];

/** Un caballo que anda, trota y pace */
export class HorseModel {
  readonly root = new Group();
  private readonly trunk = new Group();
  private readonly head: Mesh;
  private readonly tail: Mesh;
  private readonly legs: Mesh[];
  private stride: number;
  private bow = 0;
  private time: number;

  constructor(readonly id: number, horse: Horse, stallion: boolean, foal: boolean) {
    const p = parts(horse, stallion, foal);
    const mesh = (geo: BufferGeometry, x: number, y: number, z: number) => {
      const m = new Mesh(geo, PAINT);
      m.castShadow = true;
      m.position.set(x, y, z);
      this.trunk.add(m);
      return m;
    };
    mesh(p.body, 0, 0, 0);
    this.head = mesh(p.head, 0, 1.25, 0.66);
    this.tail = mesh(p.tail, 0, 1.32, -0.9);
    this.legs = LEGS.map(([x, z], i) => mesh(i < 2 ? p.fore : p.hind, x, HIP, z));
    if (foal) {
      // Cabezón, zanquilargo y de cola corta
      this.head.scale.setScalar(1.15);
      this.tail.scale.setScalar(0.6);
      for (const leg of this.legs) leg.scale.set(0.85, 1, 0.85);
      this.trunk.scale.setScalar(SIZE.foal);
    } else this.trunk.scale.setScalar(stallion ? SIZE.stallion : SIZE.adult);
    this.root.add(this.trunk);
    this.stride = this.time = (horse.id * 1.7) % 6;
  }

  /** speed en unidades por segundo; pitch, la cuesta; browsing, comiendo de una mata y no del suelo */
  update(dt: number, speed: number, grazing: boolean, pitch: number, browsing = false): void {
    this.time += dt;
    this.stride += dt * (speed > 2.4 ? 11 : 2 + speed * 4.5);
    const moving = Math.min(1, speed / 0.5);
    const reach = (speed > 2.4 ? 0.75 : 0.42) * moving;
    this.legs.forEach((leg, i) => (leg.rotation.x = Math.sin(this.stride + LEGS[i][2] + (speed > 2.4 && i > 1 ? 0.8 : 0)) * reach));
    this.trunk.position.y = Math.abs(Math.sin(this.stride)) * (speed > 2.4 ? 0.13 : 0.03) * moving;
    this.trunk.rotation.x = pitch;
    const goal = grazing ? (browsing ? 1.05 : 1.45) + Math.sin(this.time * 2.4) * 0.05 : speed > 2.4 ? 0.3 : Math.sin(this.time * 0.7) * 0.07;
    this.bow += (goal - this.bow) * Math.min(1, dt * 3);
    this.head.rotation.x = this.bow;
    this.head.rotation.y = grazing ? 0 : Math.sin(this.time * 0.43) * 0.25 * (1 - moving);
    this.tail.rotation.x = speed > 2.4 ? 0.9 : 0.12;
    this.tail.rotation.z = Math.sin(this.time * 1.9) * (Math.sin(this.time * 0.3) > 0.3 ? 0.45 : 0.08);
  }
}
