import { BufferGeometry, Group, Mesh } from 'three';
import { coatOf, COATS } from '../../data/coats';
import { Horse } from '../../core/models';
import { PAINT, Shape } from './shape';

interface Parts {
  body: BufferGeometry;
  head: BufferGeometry;
  leg: BufferGeometry;
  tail: BufferGeometry;
}
const cache = new Map<string, Parts>();
export const forgetHorses = () => cache.clear();

const HIP = 0.86;
/** Tamaño frente al coche: son ponis, de metro treinta a la cruz */
const SIZE = { adult: 0.8, stallion: 0.91, foal: 0.46 };

/** Cabalo galego: bajo, recio, mucha crin y algún bigote */
function parts(h: Horse, stallion: boolean): Parts {
  const id = coatOf(h.genes);
  const mark = h.id % 3;
  const key = `${id}-${mark}-${stallion}`;
  const known = cache.get(key);
  if (known) return known;
  const c = COATS[id];
  const body = new Shape()
    .ball(0.5, c.body, 0, 1.08, 0, { sz: 1.5, sy: 0.92, sx: 0.86 })
    .ball(0.44, c.body, 0, 1.14, -0.5, { sx: 0.95 })
    .ball(0.41, c.body, 0, 1.12, 0.5, { sx: 0.9, sy: 1.05 });
  if (c.patch) body.ball(0.3, c.patch, 0.27, 1.22, -0.42, { sz: 1.3 }).ball(0.28, c.patch, -0.28, 1.1, 0.25, { sz: 1.4 }).ball(0.24, c.patch, 0.26, 1, 0.5).ball(0.2, c.patch, -0.1, 1.5, -0.3, { sy: 0.4, sz: 1.6 });
  // Ancas moteadas de los tordos
  if (id === 'tordo') for (let i = 0; i < 7; i++) body.ball(0.08, '#e6e5e2', i % 2 ? 0.34 : -0.34, 1.05 + (i % 3) * 0.13, -0.7 + i * 0.13, { sx: 0.5 });

  // La cabeza gira sobre la cruz, en (0, 1.25, 0.66)
  const head = new Shape()
    .tube(0.19, 0.33, 0.85, c.body, 0, 0.28, 0.2, { rx: 0.65 })
    .box(0.3, 0.34, 0.4, c.body, 0, 0.66, 0.5, 0.13)
    .box(0.24, 0.25, 0.4, c.body, 0, 0.55, 0.78, 0.1, { rx: 0.35 })
    .box(0.25, 0.2, 0.16, c.legs === '#f7f0e4' ? '#e3b9a5' : c.legs, 0, 0.47, 0.95, 0.07, { rx: 0.35 })
    .cone(0.075, 0.2, c.body, 0.1, 0.9, 0.42).cone(0.075, 0.2, c.body, -0.1, 0.9, 0.42)
    .ball(0.042, '#1d1514', 0.155, 0.69, 0.6).ball(0.042, '#1d1514', -0.155, 0.69, 0.6);
  for (let i = 0; i < 6; i++) head.ball(0.14, c.mane, i % 2 ? 0.05 : -0.05, 0.86 - i * 0.15, 0.3 - i * 0.095, { sy: 1.2, sx: 0.85 });
  head.ball(0.1, c.mane, 0, 0.84, 0.56, { sz: 1.5, sy: 0.7 });
  if (mark === 0) head.box(0.08, 0.3, 0.05, '#fff6ea', 0, 0.68, 0.73, 0.02, { rx: 0.25 });
  if (stallion) head.ball(0.05, c.mane, 0.06, 0.42, 1.03, { sx: 1.5 }).ball(0.05, c.mane, -0.06, 0.42, 1.03, { sx: 1.5 });

  // Las patas cuelgan de la cadera
  const leg = new Shape().tube(0.14, 0.095, 0.5, c.body, 0, -0.2, 0).tube(0.085, 0.085, 0.36, mark === 1 ? '#f3ece0' : c.legs, 0, -0.56, 0).tube(0.1, 0.12, 0.13, '#4a3d36', 0, -0.79, 0.015);
  const tail = new Shape().ball(0.13, c.mane, 0, -0.1, -0.07, { sy: 1.6 }).ball(0.14, c.mane, 0, -0.38, -0.13, { sy: 2 }).ball(0.09, c.mane, 0, -0.66, -0.12, { sy: 1.6 });
  const built = { body: body.build(), head: head.build(), leg: leg.build(), tail: tail.build() };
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
    const p = parts(horse, stallion);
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
    this.legs = LEGS.map(([x, z]) => mesh(p.leg, x, HIP, z));
    if (foal) {
      this.head.scale.setScalar(1.15);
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
