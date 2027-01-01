import { Group } from 'three';
import { corners, CURRO, Spot } from '../data/map';
import { Herds, Walker } from './herds';
import { Person } from './models/person';
import { funnel } from './models/scenery';
import { ground, keepInside } from './terrain';

const FIELD = corners(0);
/** Boca del embudo: el caballo que llega aquí ya sabe el camino */
const MOUTH: Spot = { x: (funnel(-1, 0.85).x + funnel(1, 0.85).x) / 2, z: (funnel(-1, 0.85).z + funnel(1, 0.85).z) / 2 };
const CATCH = 5.4;
const gapTo = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

interface Runner {
  w: Walker;
  state: 'suelto' | 'embudo' | 'dentro';
  vx: number;
  vz: number;
  nerve: number;
}

/** El arreo de la Rapa: empujar a los caballos hacia el curro sin dispersarlos */
export class Roundup {
  readonly root = new Group();
  readonly me = new Person('#c9523a', 'vara');
  x = MOUTH.x;
  z = MOUTH.z + 6;
  left: number;
  /** Segundos hasta poder volver a gritar */
  rest = 0;
  private yaw = 0;
  private shout = 0;
  private readonly runners: Runner[];
  private readonly mates = [new Person('#4f7a94', 'vara'), new Person('#d9a441', 'vara', '#5b4636')].map((model, i) => ({ model, x: MOUTH.x + (i ? 12 : -12), z: MOUTH.z + 8, yaw: 0 }));

  constructor(private readonly herds: Herds, private readonly caught: () => void) {
    const n = herds.walkers.length;
    this.left = Math.min(110, 60 + n * 1.6);
    this.runners = herds.walkers.map((w, i) => {
      // Cuatro corrillos repartidos por el fondo de la parcela
      const a = i % 4;
      const at = { x: 63 + a * 11 + (Math.random() - 0.5) * 8, z: -66 + (a % 2) * 11 + (Math.random() - 0.5) * 8 };
      keepInside(FIELD, at, 3);
      Object.assign(w, at, { held: true, speed: 0, grazing: false });
      return { w, state: 'suelto', vx: 0, vz: 0, nerve: 0.85 + Math.random() * 0.35 };
    });
    this.root.add(this.me.root, ...this.mates.map((m) => m.model.root));
  }

  get total(): number {
    return this.runners.length;
  }
  get inside(): number[] {
    return this.runners.filter((r) => r.state !== 'suelto').map((r) => r.w.id);
  }
  get over(): boolean {
    return this.left <= 0 || this.runners.every((r) => r.state === 'dentro');
  }

  yell(): boolean {
    if (this.rest > 0) return false;
    this.shout = 0.9;
    this.rest = 4;
    this.me.swing = 1;
    return true;
  }

  update(dt: number, go: Spot | null): void {
    this.left = Math.max(0, this.left - dt);
    this.rest = Math.max(0, this.rest - dt);
    this.shout = Math.max(0, this.shout - dt);
    const pace = go ? 6.8 : 0;
    if (go) {
      this.x += go.x * pace * dt;
      this.z += go.z * pace * dt;
      const at = { x: this.x, z: this.z };
      keepInside(FIELD, at, 0.8);
      this.x = at.x;
      this.z = at.z;
      const yaw = Math.atan2(go.x, go.z);
      this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * Math.min(1, dt * 12);
    }
    this.stand(this.me, this.x, this.z, this.yaw, dt, pace);
    const loose = this.runners.filter((r) => r.state === 'suelto');
    this.mates.forEach((m, i) => this.help(m, i, loose, dt));

    const people = [{ x: this.x, z: this.z, fear: this.shout > 0 ? 15 : 7.5 }, ...this.mates.map((m) => ({ x: m.x, z: m.z, fear: 4.6 }))];
    for (const r of this.runners) this.run(r, loose, people, dt);
  }

  /** Los vecinos rodean por detrás al más rezagado de su lado y lo llevan con calma */
  private help(m: { model: Person; x: number; z: number; yaw: number }, side: number, loose: Runner[], dt: number): void {
    const mine = loose.filter((r) => r.w.x < MOUTH.x + 16 === (side === 0));
    const far = (mine.length ? mine : loose).reduce<Runner | null>((a, r) => (!a || gapTo(r.w, MOUTH) > gapTo(a.w, MOUTH) ? r : a), null);
    let pace = 0;
    if (far) {
      const d = gapTo(far.w, MOUTH) || 1;
      const goal = { x: far.w.x + ((far.w.x - MOUTH.x) / d) * 4, z: far.w.z + ((far.w.z - MOUTH.z) / d) * 4 };
      const long = gapTo(goal, m);
      if (long > 0.5) {
        pace = Math.min(2.5, long * 2);
        m.yaw = Math.atan2(goal.x - m.x, goal.z - m.z);
        m.x += Math.sin(m.yaw) * pace * dt;
        m.z += Math.cos(m.yaw) * pace * dt;
        keepInside(FIELD, m, 0.8);
      }
    }
    this.stand(m.model, m.x, m.z, m.yaw, dt, pace);
  }

  private run(r: Runner, loose: Runner[], people: (Spot & { fear: number })[], dt: number): void {
    const { w } = r;
    let ax = 0;
    let az = 0;
    let top = 1.1;
    if (r.state === 'suelto') {
      for (const p of people) {
        const d = gapTo(w, p) || 0.1;
        const reach = p.fear * r.nerve;
        if (d > reach) continue;
        const k = (1 - d / reach) * 26 + 6;
        ax += ((w.x - p.x) / d) * k;
        az += ((w.z - p.z) / d) * k;
        top = Math.max(top, 3 + (1 - d / reach) * 5);
      }
      let n = 0;
      let cx = 0;
      let cz = 0;
      for (const o of loose) {
        const d = gapTo(w, o.w);
        if (o === r || d > 11) continue;
        n++;
        cx += o.w.x;
        cz += o.w.z;
        if (d < 1.7 && d > 0.01) {
          ax += ((w.x - o.w.x) / d) * 9;
          az += ((w.z - o.w.z) / d) * 9;
        }
      }
      if (n) {
        ax += (cx / n - w.x) * 0.5;
        az += (cz / n - w.z) * 0.5;
      }
      // Asustado, tira un poco hacia el hueco del embudo: es la única salida
      const home = gapTo(w, MOUTH);
      if (top > 1.5) {
        ax += ((MOUTH.x - w.x) / home) * 4.5;
        az += ((MOUTH.z - w.z) / home) * 4.5;
      }
      ax += Math.sin(this.left * 0.9 + w.id * 2.1) * 1.3;
      az += Math.cos(this.left * 0.7 + w.id * 1.3) * 1.3;
      if (home < CATCH) {
        r.state = 'embudo';
        this.caught();
      }
    } else {
      const a = w.id * 2.4;
      const deep = { x: CURRO.x + Math.sin(a) * (1.5 + (w.id % 5)), z: CURRO.z + Math.cos(a) * (1.5 + (w.id % 5)) - 0.5 };
      // Primero enfila la entrada; luego busca sitio
      const goal = r.state === 'embudo' && w.z > CURRO.z + CURRO.radius - 2.5 ? { x: CURRO.x + (w.z - CURRO.z) * 0.09, z: w.z - 4 } : deep;
      const d = gapTo(w, goal);
      if (d < 1 && goal === deep) r.state = 'dentro';
      top = r.state === 'dentro' ? 0 : goal === deep ? 2.4 : 5;
      if (d > 0.1) {
        ax = ((goal.x - w.x) / d) * 22;
        az = ((goal.z - w.z) / d) * 22;
      }
      if (goal !== deep && Math.abs(w.x - goal.x) > 1.6) az *= 0.35;
    }
    r.vx += ax * dt;
    r.vz += az * dt;
    const v = Math.hypot(r.vx, r.vz);
    const cap = v > top ? Math.max(top, v - 14 * dt) / v : 1;
    r.vx *= cap;
    r.vz *= cap;
    w.x += r.vx * dt;
    w.z += r.vz * dt;
    if (r.state === 'suelto') {
      const was = { x: w.x, z: w.z };
      keepInside(FIELD, w, 1.2);
      // Contra la valla resbala a lo largo en vez de quedarse clavado
      if (was.x !== w.x) r.vx *= 0.6;
      if (was.z !== w.z) r.vz *= 0.6;
    }
    w.speed = Math.hypot(r.vx, r.vz);
    w.grazing = r.state === 'suelto' && w.speed < 0.25;
    if (w.speed > 0.3) w.yaw += Math.atan2(Math.sin(Math.atan2(r.vx, r.vz) - w.yaw), Math.cos(Math.atan2(r.vx, r.vz) - w.yaw)) * Math.min(1, dt * 9);
  }

  private stand(p: Person, x: number, z: number, yaw: number, dt: number, speed: number): void {
    p.root.position.set(x, ground(x, z), z);
    p.root.rotation.y = yaw;
    p.update(dt, speed);
  }

  /** Deja a los caballos libres otra vez */
  release(): void {
    for (const { w } of this.runners) w.held = false;
  }
}
