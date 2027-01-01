import { CircleGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Save } from '../core/models';
import { cliff, crosses, CURRO, entryFor, FenceEdge, HALF, MID, perimeter, Spot } from '../data/map';
import { obstaclesNear } from './flora';
import { Walker } from './herds';
import { HorseModel } from './models/horse';
import { Person } from './models/person';
import { Shape } from './models/shape';
import { dice, ground, nearestTrack, nearOn } from './terrain';

const near = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);
/** Lo que un caballo se aparta de la valla */
const CLEAR = 1.3;
const SPOOKS = 3;

export interface Chase {
  fear: number;
  spooks: number;
  gap: number;
  ready: boolean;
  inside: number;
  total: number;
}
export type Event = 'susto' | 'huida' | 'relincho' | 'dentro' | null;

/** Caballo que se arrea: el perdido, con modelo propio, o uno de la manada que se ha escapado */
interface Beast extends Spot {
  yaw: number;
  vx: number;
  vz: number;
  speed: number;
  grazing: boolean;
  fear: number;
  bolt: number;
  state: 'fuera' | 'portillo' | 'dentro';
  seed: number;
  walker?: Walker;
}
const beast = (at: Spot, seed: number, walker?: Walker): Beast => ({ x: at.x, z: at.z, yaw: seed % 6, vx: 0, vz: 0, speed: 0, grazing: true, fear: 0, bolt: 0, state: 'fuera', seed, walker });

/** Caballos fuera del cierre. El perdido pace por su claro y huye del coche; a pie, tanto él como los fugados se dejan llevar si no se les aprieta. */
export class Wanderer {
  readonly root = new Group();
  /** Tramo por el que entraría el perdido */
  door?: FenceEdge;
  readonly me = { x: 0, z: 0, yaw: 0 };
  /** El perdido */
  horse = beast({ x: 0, z: 0 }, 0);
  /** Los que se están arreando, y el tramo por el que entran */
  party: Beast[] = [];
  gate?: FenceEdge;
  private model?: HorseModel;
  private id = -1;
  private readonly person = new Person('#c9523a', 'vara');
  private readonly mate = new Person('#4f7a94', 'vara');
  private readonly arrow = new Shape().cone(0.42, 0.95, '#e0782a', 0, 0, 0, { rx: Math.PI / 2 }).mesh();
  /** Hacia el caballo, cuando queda lejos */
  private readonly lead = new Shape().cone(0.3, 0.7, '#5b4030', 0, 0, 0, { rx: Math.PI / 2 }).mesh();
  private prints?: Mesh;
  private walls: [Spot, Spot][] = [];
  private home: Spot = { x: 0, z: 0 };
  private goal: Spot = { x: 0, z: 0 };
  private here = false;
  private spooks = 0;
  private day = -1;
  private rest = 0;
  private shout = 0;
  private wait = 0;
  private call = 3;
  private time = 0;

  constructor() {
    this.root.add(this.person.root, this.mate.root, this.arrow, this.lead);
    this.show(false);
  }

  private get loose(): Beast[] {
    return this.party.filter((b) => b.state === 'fuera');
  }
  /** El que queda fuera más cerca del besteiro */
  get target(): Beast {
    const list = this.loose.length ? this.loose : this.party;
    return list.reduce((a, b) => (near(b, this.me) < near(a, this.me) ? b : a));
  }
  /** Los de la manada que ya han entrado */
  get returned(): number[] {
    return this.party.filter((b) => b.state !== 'fuera' && b.walker).map((b) => b.walker!.id);
  }
  get state(): Chase {
    return { fear: Math.max(...this.party.map((b) => b.fear)), spooks: this.spooks, gap: Math.round(near(this.target, this.gate!.mid) * 8), ready: this.rest <= 0, inside: this.party.length - this.loose.length, total: this.party.length };
  }

  private show(afoot: boolean): void {
    this.person.root.visible = this.mate.root.visible = this.arrow.visible = this.lead.visible = afoot;
  }

  sync(s: Save): void {
    const { lost } = s;
    this.here = !!lost && !lost.caught && lost.away !== s.day;
    if (this.day !== s.day) {
      this.day = s.day;
      this.spooks = 0;
    }
    // Para un caballo el paso canadiense también es valla
    const pairs = (l: Spot[]) => l.slice(1).map((q, i): [Spot, Spot] => [l[i], q]);
    this.walls = perimeter(s.parcels).flatMap((e) => [
      ...e.lines.flatMap(pairs),
      ...e.gates.map((g): [Spot, Spot] => [{ x: g.x - Math.cos(g.yaw) * 2.5, z: g.z + Math.sin(g.yaw) * 2.5 }, { x: g.x + Math.cos(g.yaw) * 2.5, z: g.z - Math.sin(g.yaw) * 2.5 }]),
    ]).concat(pairs(cliff));
    if (lost && lost.horse.id !== this.id) {
      if (this.model) this.root.remove(this.model.root);
      this.id = lost.horse.id;
      this.model = new HorseModel(this.id, lost.horse, false, false);
      this.root.add(this.model.root);
      this.home = { x: lost.x, z: lost.z };
      this.goal = { ...this.home };
      this.horse = beast(this.home, this.id);
      this.trail();
    }
    if (this.model) this.model.root.visible = this.here;
    if (this.prints) this.prints.visible = this.here;
    this.door = lost ? entryFor(s.parcels, lost) : undefined;
  }

  /** Huellas desde la pista más cercana hasta el claro */
  private trail(): void {
    if (this.prints) {
      this.root.remove(this.prints);
      this.prints.geometry.dispose();
    }
    const from = nearestTrack(this.home.x, this.home.z);
    const d = near(from, this.home);
    const yaw = Math.atan2(this.home.x - from.x, this.home.z - from.z);
    const rnd = dice(this.id * 13);
    const marks = Array.from({ length: Math.round(d / 0.62) }, (_, i) => {
      const t = i * 0.62;
      const off = Math.sin(t * 0.35) * 1.4 + (i % 2 ? 0.24 : -0.24) + (rnd() - 0.5) * 0.12;
      const x = from.x + Math.sin(yaw) * t + Math.cos(yaw) * off;
      const z = from.z + Math.cos(yaw) * t - Math.sin(yaw) * off;
      return new CircleGeometry(0.17, 8).scale(0.8, 1.15, 1).rotateX(-Math.PI / 2).rotateY(yaw).translate(x, ground(x, z) + 0.07, z);
    });
    this.prints = new Mesh(mergeGeometries(marks), new MeshBasicMaterial({ color: '#4a3324', transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.root.add(this.prints);
  }

  /** Se le puede bajar a buscar: cerca, con el coche parado y sin espantarlo */
  reachable(car: Spot & { speed: number }): boolean {
    return this.here && !!this.door && car.speed < 2 && near(car, this.horse) < 32 && !this.walls.some(([a, b]) => crosses(a, b, car, this.horse));
  }

  /** Mientras se va en coche */
  graze(dt: number, car: (Spot & { speed: number }) | null): Event {
    if (!this.here) return null;
    const h = this.horse;
    this.time += dt;
    h.bolt = Math.max(0, h.bolt - dt);
    let event: Event = null;
    if (car && h.bolt <= 0 && near(car, h) < 7 + car.speed * 0.6) event = this.startle(h, car);
    if (h.bolt <= 0) {
      this.wait -= dt;
      if (this.wait < 0) {
        const a = Math.random() * Math.PI * 2;
        this.goal = { x: this.home.x + Math.sin(a) * 4, z: this.home.z + Math.cos(a) * 4 };
        this.wait = 8 + Math.random() * 8;
      }
      const d = near(h, this.goal);
      const pace = d > 0.5 ? Math.min(d > 8 ? 2.2 : 0.9, d) : 0;
      h.vx += (((this.goal.x - h.x) / (d || 1)) * pace - h.vx) * Math.min(1, dt * 3);
      h.vz += (((this.goal.z - h.z) / (d || 1)) * pace - h.vz) * Math.min(1, dt * 3);
    }
    this.move(h, dt);
    this.call -= dt;
    if (!event && car && this.call < 0) {
      this.call = 5 + Math.random() * 4;
      if (near(car, h) < 62) event = 'relincho';
    }
    return event;
  }

  /** Sale disparado. A la tercera se pierde por hoy. */
  private startle(h: Beast, from: Spot): 'susto' | 'huida' {
    let a = Math.atan2(h.x - from.x, h.z - from.z);
    // Nunca contra el cierre: gira hasta tener campo por delante
    for (let i = 0; i < 12; i++) {
      const b = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5;
      const to = { x: h.x + Math.sin(b) * 15, z: h.z + Math.cos(b) * 15 };
      if (this.walls.some(([p, q]) => crosses(p, q, h, to))) continue;
      a = b;
      break;
    }
    h.vx = Math.sin(a) * 9;
    h.vz = Math.cos(a) * 9;
    h.bolt = 1.3;
    h.fear = 0.25;
    this.spooks++;
    return this.spooks >= SPOOKS ? 'huida' : 'susto';
  }

  /** Empieza el arreo, desde el coche, hacia un tramo del cierre. Sin lista, va a por el perdido. */
  begin(car: Spot & { yaw: number }, gate: FenceEdge, walkers?: Walker[]): void {
    this.gate = gate;
    this.party = walkers ? walkers.map((w) => beast(w, w.id, w)) : [this.horse];
    for (const b of this.party) Object.assign(b, { fear: 0, bolt: 0, state: 'fuera' });
    for (const w of walkers ?? []) Object.assign(w, { held: true, bush: null });
    Object.assign(this.me, { x: car.x + Math.cos(car.yaw) * 1.7, z: car.z - Math.sin(car.yaw) * 1.7 });
    this.me.yaw = Math.atan2(this.target.x - car.x, this.target.z - car.z);
    const { mid, out } = gate;
    const x = mid.x - out.z * 4.2 + out.x * 0.6;
    const z = mid.z + out.x * 4.2 + out.z * 0.6;
    this.mate.root.position.set(x, ground(x, z), z);
    this.mate.root.rotation.y = Math.atan2(out.x, out.z);
    this.rest = this.shout = 0;
    this.show(true);
    this.stand(0, 0);
  }

  end(): void {
    this.show(false);
    for (const { walker } of this.party) if (walker) Object.assign(walker, { held: false, wait: 0 });
    if (this.party.includes(this.horse)) {
      this.home = { x: this.horse.x, z: this.horse.z };
      this.goal = { ...this.home };
    }
  }

  yell(): boolean {
    if (this.rest > 0) return false;
    this.shout = 0.8;
    this.rest = 4;
    this.person.swing = 1;
    for (const b of this.loose) if (near(this.me, b) < 13) b.fear += 0.3;
    return true;
  }

  /** A pie */
  update(dt: number, go: Spot | null): Event {
    const { me } = this;
    this.time += dt;
    this.rest = Math.max(0, this.rest - dt);
    this.shout = Math.max(0, this.shout - dt);
    const push = go ? Math.hypot(go.x, go.z) || 1 : 1;
    const pace = go ? 6.4 * Math.min(1, push) : 0;
    if (go) {
      const was = { x: me.x, z: me.z };
      me.x += (go.x / push) * pace * dt;
      me.z += (go.z / push) * pace * dt;
      this.fend(me, was, 0.5);
      me.yaw = turn(me.yaw, Math.atan2(go.x, go.z), dt * 12);
    }
    this.stand(dt, pace);
    let event: Event = null;
    for (const b of this.party) {
      if (b.state === 'fuera') event = this.flee(b, dt) ?? event;
      else this.enter(b, dt);
    }
    return this.party.every((b) => b.state === 'dentro') ? 'dentro' : event;
  }

  /** Cruza el portillo y se para dentro */
  private enter(h: Beast, dt: number): void {
    const { mid, out } = this.gate!;
    h.fear = 0;
    const into = { x: mid.x - out.x * 6, z: mid.z - out.z * 6 };
    const outside = (h.x - mid.x) * out.x + (h.z - mid.z) * out.z > 1.5 && near(h, mid) > 1.6;
    const to = outside ? { x: mid.x + out.x, z: mid.z + out.z } : into;
    const l = near(h, to) || 1;
    if (near(h, into) < 1) h.state = 'dentro';
    const pace = h.state === 'dentro' ? 0 : 4;
    h.vx = ((to.x - h.x) / l) * pace;
    h.vz = ((to.z - h.z) / l) * pace;
    this.move(h, dt, false);
  }

  private flee(h: Beast, dt: number): 'susto' | 'huida' | null {
    const { me } = this;
    const { mid, out } = this.gate!;
    const gap = near(h, mid);
    if (gap < 4.2) {
      h.state = 'portillo';
      return null;
    }
    h.bolt = Math.max(0, h.bolt - dt);
    const d = near(h, me) || 0.1;
    if (h.bolt <= 0) {
      // Apretarlo lo asusta; con aire, se calma
      h.fear = Math.max(0, h.fear + (d < 5 ? (5 - d) * 0.42 + 0.08 : d > 6 ? -0.2 : -0.05) * dt);
      if (h.fear >= 1) return this.startle(h, me);
      let ax = 0;
      let az = 0;
      let top = 0.5;
      const reach = this.shout > 0 ? 14 : 10;
      if (d < reach) {
        const k = 1 - d / reach;
        ax += ((h.x - me.x) / d) * (k * 26 + 6);
        az += ((h.z - me.z) / d) * (k * 26 + 6);
        top = 1.3 + k * k * 8.5;
        // Algo de querencia por la manada que huele al otro lado, más cuanto más cerca
        const pull = 1 + 34 / (gap + 4);
        ax += ((mid.x + out.x * 2 - h.x) / gap) * pull;
        az += ((mid.z + out.z * 2 - h.z) / gap) * pull;
      }
      // Si son varios, procuran ir juntos sin pisarse
      for (const o of this.loose) {
        const l = near(h, o);
        if (o === h || l < 0.01) continue;
        const k = l < 1.8 ? -7 : l > 3 && l < 20 ? 2.5 : 0;
        ax += ((o.x - h.x) / l) * k;
        az += ((o.z - h.z) / l) * k;
        if (k > 0) top = Math.max(top, 1.4);
      }
      // No va recto: se abre a un lado y a otro, y hay que irle corrigiendo
      const veer = Math.sin(this.time * 0.55 + h.seed) * 6 * Math.min(1, h.speed / 2);
      ax += (h.vz / (h.speed || 1)) * veer;
      az -= (h.vx / (h.speed || 1)) * veer;
      h.vx += ax * dt;
      h.vz += az * dt;
      const v = Math.hypot(h.vx, h.vz);
      const cap = v > top ? Math.max(top, v - 45 * dt) / v : d < reach ? 1 : Math.max(0, 1 - dt * 2);
      h.vx *= cap;
      h.vz *= cap;
    }
    this.move(h, dt);
    return null;
  }

  private move(h: Beast, dt: number, solid = true): void {
    const was = { x: h.x, z: h.z };
    h.x += h.vx * dt;
    h.z += h.vz * dt;
    if (solid) this.fend(h, was, CLEAR);
    h.speed = Math.hypot(h.vx, h.vz);
    h.grazing = h.speed < 0.3 && h.fear < 0.3;
    if (h.speed > 0.3) h.yaw = turn(h.yaw, Math.atan2(h.vx, h.vz), dt * 9);
    // A los de la manada los pinta la manada
    if (h.walker) {
      Object.assign(h.walker, { x: h.x, z: h.z, yaw: h.yaw, speed: h.speed, grazing: h.grazing });
      return;
    }
    const y = ground(h.x, h.z);
    const ahead = ground(h.x + Math.sin(h.yaw) * 0.6, h.z + Math.cos(h.yaw) * 0.6);
    this.model!.root.position.set(h.x, y, h.z);
    this.model!.root.rotation.y = h.yaw;
    this.model!.update(dt, h.speed, h.grazing, -Math.atan((ahead - y) / 0.6) * 0.8);
  }

  /** Ni vallas, ni árboles, ni curro: resbala por el borde */
  private fend(p: Spot, was: Spot, clear: number): void {
    for (const o of obstaclesNear(p.x, p.z)) {
      const gap = near(p, o) || 0.01;
      const deep = o.r + 0.4 - gap;
      if (deep <= 0) continue;
      // Un poco de lado también, para no quedarse clavado de frente
      const nx = (p.x - o.x) / gap;
      const nz = (p.z - o.z) / gap;
      p.x += (nx + nz * 0.7) * deep;
      p.z += (nz - nx * 0.7) * deep;
    }
    const wall = near(p, CURRO) || 0.01;
    if (wall < CURRO.radius + 1.4) {
      p.x = CURRO.x + ((p.x - CURRO.x) / wall) * (CURRO.radius + 1.4);
      p.z = CURRO.z + ((p.z - CURRO.z) / wall) * (CURRO.radius + 1.4);
    }
    for (let round = 0; round < 2; round++) {
      for (const [a, b] of this.walls) {
        const q = nearOn(a, b, p.x, p.z);
        const d = near(p, q);
        if (d >= clear || d < 0.01) continue;
        p.x = q.x + ((p.x - q.x) / d) * clear;
        p.z = q.z + ((p.z - q.z) / d) * clear;
      }
    }
    p.x = Math.max(MID.x - HALF + 2, Math.min(MID.x + HALF - 2, p.x));
    p.z = Math.max(MID.z - HALF + 2, Math.min(MID.z + HALF - 2, p.z));
    if (this.walls.some(([a, b]) => crosses(a, b, was, p))) Object.assign(p, { x: was.x, z: was.z });
  }

  private stand(dt: number, speed: number): void {
    const { me, gate } = this;
    this.person.root.position.set(me.x, ground(me.x, me.z), me.z);
    this.person.root.rotation.y = me.yaw;
    this.person.update(dt, speed);
    this.mate.update(dt, 0);
    // Dos flechas a los pies: la naranja señala el portillo; la oscura, al caballo si está lejos
    this.point(this.arrow, gate!.mid);
    this.point(this.lead, this.target);
    this.lead.visible = near(me, this.target) > 11;
  }
  private point(arrow: Mesh, to: Spot): void {
    const { me } = this;
    const a = Math.atan2(to.x - me.x, to.z - me.z);
    const at = { x: me.x + Math.sin(a) * 1.9, z: me.z + Math.cos(a) * 1.9 };
    arrow.position.set(at.x, ground(at.x, at.z) + 0.35, at.z);
    arrow.rotation.y = a;
  }
}
