import { Group } from 'three';
import { CURRO, EDGE, FenceEdge, FRAGA, HOME, Spot, SUMMIT } from '../data/map';
import { Obstacle, OBSTACLES } from './flora';
import { JeepModel, jeepModel, WHEEL_R, WHEELS } from './models/jeep';
import { Gate, GATE_HALF } from './models/scenery';
import { ground, Surface, surfaceAt } from './terrain';

/** Agarre lateral, roce, velocidad punta y fuerza del motor en cada suelo */
const GROUND: Record<Surface, { grip: number; drag: number; top: number; power: number; shake: number }> = {
  asfalto: { grip: 7, drag: 0.25, top: 15, power: 10, shake: 0 },
  pista: { grip: 4.4, drag: 0.35, top: 13, power: 10, shake: 0.25 },
  hierba: { grip: 3.2, drag: 0.7, top: 9.5, power: 9, shake: 0.6 },
  matorral: { grip: 2.7, drag: 1.1, top: 7.5, power: 8.4, shake: 1 },
};
const GRAVITY = 13;
const BODY = 0.95;

export interface Controls {
  /** De -1 (freno y marcha atrás) a 1 */
  gas: number;
  /** De -1 (izquierda) a 1 */
  steer: number;
  brake: boolean;
}

export interface Barrier {
  edge: FenceEdge;
  gates: Gate[];
}

const BIG: Obstacle[] = [
  { x: SUMMIT.x - 0.6, z: SUMMIT.z, r: 1 }, { x: SUMMIT.x + 2.2, z: SUMMIT.z + 0.8, r: 1.6 }, { x: FRAGA.x - 5, z: FRAGA.z + 11, r: 1.5 },
];

/** El todoterreno. Lento y con peso: las cuestas frenan, las bajadas empujan y de lado se resbala. */
export class Jeep {
  readonly root: Group;
  x = HOME.x;
  z = HOME.z;
  y = 0;
  yaw = HOME.yaw;
  /** Velocidad hacia delante y de lado, con signo */
  forward = 0;
  side = 0;
  slope = 0;
  surface: Surface = 'pista';
  /** Lo fuerte del último golpe, para que suene; se pone a 0 al leerlo */
  bump = 0;
  barriers: Barrier[] = [];
  private vx = 0;
  private vz = 0;
  private wheel = 0;
  private roll = 0;
  private pitch = 0;
  private lean = 0;
  private dive = 0;
  private spin = 0;
  private rattle = 0;
  private readonly model: JeepModel = jeepModel();
  private readonly grid = new Map<string, Obstacle[]>();

  constructor() {
    this.root = this.model.root;
    this.root.rotation.order = 'YXZ';
    for (const o of [...OBSTACLES, ...BIG]) {
      const key = `${Math.floor(o.x / 6)},${Math.floor(o.z / 6)}`;
      this.grid.set(key, [...(this.grid.get(key) ?? []), o]);
    }
    this.place(HOME.x, HOME.z, HOME.yaw);
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vz);
  }

  place(x: number, z: number, yaw: number): void {
    Object.assign(this, { x, z, yaw, vx: 0, vz: 0, wheel: 0 });
    this.y = ground(x, z);
    this.settle(1);
  }

  update(dt: number, c: Controls, wet: boolean): void {
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.surface = surfaceAt(this.x, this.z);
    const g = GROUND[this.surface];
    const slick = wet && this.surface !== 'asfalto' ? 0.72 : 1;

    // Cuesta a lo largo y a lo ancho del coche
    const along = (ground(this.x + fx, this.z + fz) - ground(this.x - fx, this.z - fz)) / 2;
    const across = (ground(this.x + fz, this.z - fx) - ground(this.x - fz, this.z + fx)) / 2;
    this.slope = along;

    let v = this.vx * fx + this.vz * fz;
    let s = this.vx * fz - this.vz * fx;
    const reverse = c.gas < 0 && v < 0.6;
    const push = c.gas > 0 ? c.gas * g.power * Math.max(0, 1 - v / g.top) : reverse ? c.gas * g.power * 0.75 * Math.max(0, 1 + v / 4.5) : 0;
    v += (push * (slick * 0.25 + 0.75) - GRAVITY * Math.sin(Math.atan(along))) * dt;
    // Sin gas, el motor retiene; y parado en cuesta suave, el freno aguanta
    const idle = Math.abs(c.gas) < 0.05;
    v *= Math.exp(-dt * (g.drag * 0.5 + (idle ? 0.7 : 0) + (c.brake ? 1.6 : 0)));
    if (c.gas < 0 && !reverse) v = Math.max(0, v + c.gas * 15 * dt);
    const parked = idle && Math.abs(v) < 0.8 && Math.abs(along) < 0.75;
    if (parked) v = 0;
    s -= GRAVITY * 0.35 * Math.sin(Math.atan(across)) * dt;
    s *= Math.exp(-dt * g.grip * slick * (c.brake ? 0.3 : 1));
    if (parked) s *= Math.exp(-dt * 30);

    this.wheel += (c.steer * (0.62 / (1 + Math.abs(v) * 0.055)) - this.wheel) * Math.min(1, dt * 7);
    // A la derecha es girar en sentido contrario al de los ángulos
    this.yaw -= ((v * Math.tan(this.wheel)) / 1.9) * (c.brake ? 1.35 : 1) * dt;
    this.forward = v;
    this.side = s;
    this.vx = fx * v + fz * s;
    this.vz = fz * v - fx * s;
    const from = { x: this.x, z: this.z };
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.collide(from);

    const k = Math.min(1, dt * 6);
    this.lean += (Math.max(-0.16, Math.min(0.16, -v * this.wheel * 0.035)) - this.lean) * k;
    this.dive += (Math.max(-0.07, Math.min(0.07, -push * 0.007 + (c.gas < 0 && v > 1 ? 0.07 : 0))) - this.dive) * k;
    this.rattle += dt * (4 + Math.abs(v) * 3.2);
    this.spin += (v * dt) / WHEEL_R;
    this.settle(Math.min(1, dt * 13), g.shake * Math.min(1, Math.abs(v) / 7));
  }

  /** Apoya las cuatro ruedas en el suelo y mece la carrocería */
  private settle(k: number, shake = 0): void {
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const h = WHEELS.map(([x, z]) => ground(this.x + cos * x + sin * z, this.z - sin * x + cos * z));
    const mid = (h[0] + h[1] + h[2] + h[3]) / 4;
    this.pitch += (-Math.atan((h[0] + h[1] - h[2] - h[3]) / 2 / 1.8) - this.pitch) * k;
    this.roll += (Math.atan((h[0] + h[2] - h[1] - h[3]) / 2 / 1.32) - this.roll) * k;
    this.y += (mid - this.y) * k;
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.set(this.pitch, this.yaw, this.roll);
    const { cabin, wheels } = this.model;
    cabin.rotation.set(this.dive + Math.sin(this.rattle * 1.3) * 0.014 * shake, 0, this.lean + Math.sin(this.rattle) * 0.022 * shake);
    cabin.position.y = Math.sin(this.rattle * 1.7) * 0.025 * shake;
    wheels.forEach((w, i) => {
      w.steer.rotation.y = i < 2 ? -this.wheel : 0;
      w.spin.rotation.x = this.spin;
      // Cada rueda busca su suelo, hasta donde da el muelle
      const [x, z] = WHEELS[i];
      const flat = this.y - Math.tan(this.pitch) * z + Math.tan(this.roll) * x;
      w.steer.position.y = WHEEL_R + Math.max(-0.16, Math.min(0.16, h[i] - flat));
    });
  }

  private collide(from: Spot): void {
    for (const axis of ['x', 'z'] as const) {
      if (Math.abs(this[axis]) <= EDGE) continue;
      this.hit(-Math.sign(this[axis]) * Number(axis === 'x'), -Math.sign(this[axis]) * Number(axis === 'z'), Math.abs(this[axis]) - EDGE);
    }
    const c = Math.floor(this.x / 6);
    const r = Math.floor(this.z / 6);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const o of this.grid.get(`${c + i},${r + j}`) ?? []) {
          const dx = this.x - o.x;
          const dz = this.z - o.z;
          const d = Math.hypot(dx, dz) || 0.01;
          if (d < o.r + BODY) this.hit(dx / d, dz / d, o.r + BODY - d);
        }
      }
    }
    // Muro del curro, menos la entrada
    const dx = this.x - CURRO.x;
    const dz = this.z - CURRO.z;
    const d = Math.hypot(dx, dz) || 0.01;
    const turn = Math.atan2(dx, dz) - CURRO.gate;
    if (Math.abs(d - CURRO.radius) < BODY + 0.4 && Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > GATE_HALF - 0.1) {
      const out = Math.hypot(from.x - CURRO.x, from.z - CURRO.z) > CURRO.radius ? 1 : -1;
      this.hit((dx / d) * out, (dz / d) * out, BODY + 0.4 - (d - CURRO.radius) * out);
    }
    // Vallas: se pasa solo por los pasos canadienses
    for (const { edge: e, gates } of this.barriers) {
      const long = Math.hypot(e.b.x - e.a.x, e.b.z - e.a.z);
      const t = ((this.x - e.a.x) * (e.b.x - e.a.x) + (this.z - e.a.z) * (e.b.z - e.a.z)) / long ** 2;
      if (t < 0 || t > 1 || gates.some((g) => Math.abs(g.t - t) * long < g.half - 0.5)) continue;
      const was = (from.x - e.a.x) * e.out.x + (from.z - e.a.z) * e.out.z < 0 ? -1 : 1;
      const now = ((this.x - e.a.x) * e.out.x + (this.z - e.a.z) * e.out.z) * was;
      if (now < BODY) this.hit(e.out.x * was, e.out.z * was, BODY - now);
    }
  }

  /** Empuja hacia fuera y se come la velocidad que iba contra el obstáculo */
  private hit(nx: number, nz: number, deep: number): void {
    this.x += nx * deep;
    this.z += nz * deep;
    const into = this.vx * nx + this.vz * nz;
    if (into >= 0) return;
    this.vx -= nx * into * 1.35;
    this.vz -= nz * into * 1.35;
    this.bump = Math.max(this.bump, -into);
  }
}
