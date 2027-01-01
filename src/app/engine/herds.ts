import { Group } from 'three';
import { ageOf, isAdult, isFoal } from '../core/genetics';
import { Save } from '../core/models';
import { centerOf, outline, perimeter, Spot } from '../data/map';
import { HorseModel } from './models/horse';
import { bushes, obstaclesNear } from './flora';
import { border, ground, inside, keepInside, landAt } from './terrain';

export interface Walker extends Spot {
  id: number;
  herd: number;
  model: HorseModel;
  look: string;
  yaw: number;
  speed: number;
  goal: Spot;
  wait: number;
  grazing: boolean;
  /** Mata de toxo de la que come */
  bush: Spot | null;
  foal: boolean;
  male: boolean;
  dam: number | null;
  /** Escapado: tramo por el que salió */
  stray: string | null;
  /** Lo mueve otro (el arreo) */
  held: boolean;
}

interface Group_ extends Spot {
  id: number;
  parcel: number;
  stallion: number | null;
  goal: Spot;
  wait: number;
}

const near = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const turnTo = (w: { yaw: number }, yaw: number, k: number) => (w.yaw += Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw)) * Math.min(1, k));

/** Las manadas a su aire: cada una ronda su querencia detrás del macho, pace y se aparta del coche */
export class Herds {
  readonly root = new Group();
  readonly walkers: Walker[] = [];
  private groups: Group_[] = [];
  private gorse: number[] = [];
  /** Con quién se cruza cada caballo solo se mira de vez en cuando */
  private turn = 0;

  /** Pone al día los modelos con la partida */
  sync(s: Save): void {
    this.gorse = s.gorse;
    this.groups = s.herds.map((m) => {
      const old = this.groups.find((g) => g.id === m.id);
      if (old) return Object.assign(old, { stallion: m.stallion });
      const p = this.spot(m.parcel, 10);
      return { ...p, id: m.id, parcel: m.parcel, stallion: m.stallion, goal: this.spot(m.parcel, 10), wait: 10 };
    });
    const alive = new Set(s.horses.map((h) => h.id));
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      if (alive.has(this.walkers[i].id)) continue;
      this.root.remove(this.walkers[i].model.root);
      this.walkers.splice(i, 1);
    }
    for (const h of s.horses) {
      const stallion = s.herds.some((m) => m.stallion === h.id);
      const foal = isFoal(h, s.day);
      const look = `${stallion}-${foal}`;
      let w = this.walkers.find((o) => o.id === h.id);
      if (!w) {
        const g = this.groups.find((o) => o.id === h.herd) ?? this.groups[0];
        const mother = foal ? this.walkers.find((o) => o.id === h.dam) : undefined;
        const at = mother ?? { x: g.x + (Math.random() - 0.5) * 14, z: g.z + (Math.random() - 0.5) * 14 };
        w = { id: h.id, herd: h.herd, model: undefined as unknown as HorseModel, look: '', x: at.x + 1, z: at.z + 1, yaw: Math.random() * 6, speed: 0, goal: { x: at.x, z: at.z }, wait: Math.random() * 6, grazing: true, bush: null, foal, male: false, dam: h.dam, stray: null, held: false };
        this.walkers.push(w);
      }
      if (w.look !== look) {
        if (w.model) this.root.remove(w.model.root);
        w.model = new HorseModel(h.id, h, stallion, foal);
        w.look = look;
        this.root.add(w.model.root);
      }
      w.herd = h.herd;
      w.foal = foal && ageOf(h, s.day) < 24;
      w.male = h.sex === 'M' && isAdult(h, s.day) && !stallion;
      w.stray = s.escape?.horses.includes(h.id) ? s.escape.edge : null;
    }
    this.strays = s.escape ? perimeter(s.parcels).find((e) => e.id === s.escape!.edge) : undefined;
  }
  private strays?: ReturnType<typeof perimeter>[number];

  centerOf(herd: number): Spot {
    const lead = this.groups.find((g) => g.id === herd)?.stallion;
    return this.walkers.find((w) => w.id === lead) ?? this.groups.find((g) => g.id === herd) ?? { x: 0, z: 0 };
  }

  /** Alguno de la manada anda cerca de aquí */
  close(herd: number, at: Spot, reach: number): boolean {
    return this.walkers.some((w) => w.herd === herd && !w.stray && near(w, at) < reach);
  }

  update(dt: number, scare: (Spot & { speed: number }) | null, focus: Spot, view: number): void {
    for (const g of this.groups) {
      g.wait -= dt;
      const d = near(g, g.goal);
      if (d > 0.5) {
        const step = Math.min(d, dt * 0.45);
        g.x += ((g.goal.x - g.x) / d) * step;
        g.z += ((g.goal.z - g.z) / d) * step;
      } else if (g.wait < 0) {
        g.goal = this.spot(g.parcel, 10);
        g.wait = 20 + Math.random() * 30;
      }
    }
    this.turn++;
    for (const [i, w] of this.walkers.entries()) {
      if (!w.held) this.roam(w, dt, scare, i);
      const root = w.model.root;
      root.visible = near(w, focus) < view * 1.5;
      if (!root.visible) continue;
      const y = ground(w.x, w.z);
      const ahead = ground(w.x + Math.sin(w.yaw) * 0.6, w.z + Math.cos(w.yaw) * 0.6);
      root.position.set(w.x, y, w.z);
      root.rotation.y = w.yaw;
      w.model.update(dt, w.speed, w.grazing, -Math.atan((ahead - y) / 0.6) * 0.8, !!w.bush);
    }
  }

  private roam(w: Walker, dt: number, scare: (Spot & { speed: number }) | null, i: number): void {
    const g = this.groups.find((o) => o.id === w.herd);
    if (!g) return;
    let fast = false;
    if (scare && near(w, scare) < 4 + scare.speed * 0.55) {
      const a = Math.atan2(w.x - scare.x, w.z - scare.z) + Math.sin(w.id) * 0.5;
      w.goal = { x: w.x + Math.sin(a) * 7, z: w.z + Math.cos(a) * 7 };
      w.wait = 2 + Math.random() * 2;
      w.bush = null;
      fast = true;
    }
    w.wait -= dt;
    const mother = w.foal ? this.walkers.find((o) => o.id === w.dam && o.herd === w.herd) : undefined;
    if (w.wait < 0) {
      // Las crías, pegadas a la madre; los machos sueltos, a cierta distancia del que manda
      const hub = mother ?? (w.stray && this.strays ? { x: this.strays.mid.x + this.strays.out.x * 13, z: this.strays.mid.z + this.strays.out.z * 13 } : g);
      const wide = mother ? 2 : w.id === g.stallion ? 3 : w.male ? 15 : 9;
      // Mejor en un claro que entre los pinos
      for (let tries = 0; tries < 4; tries++) {
        const a = Math.random() * Math.PI * 2;
        const r = (w.male ? 0.6 + Math.random() * 0.4 : Math.sqrt(Math.random())) * wide;
        w.goal = { x: hub.x + Math.sin(a) * r, z: hub.z + Math.cos(a) * r };
        if (landAt(w.goal.x, w.goal.z) !== 'monte') break;
      }
      w.bush = null;
      // Casi la mitad de las veces, a por una mata de toxo
      if (!w.foal && !w.stray && Math.random() < 0.45) {
        const list = bushes(g.parcel, this.gorse[g.parcel]).filter((b) => near(b, w.goal) < 5);
        const b = list[Math.floor(Math.random() * list.length)];
        if (b) {
          const d = near(w, b) || 1;
          const off = 0.95 + b.size * 0.45;
          w.bush = b;
          w.goal = { x: b.x + ((w.x - b.x) / d) * off, z: b.z + ((w.z - b.z) / d) * off };
        }
      }
      w.wait = mother ? 3 + Math.random() * 5 : 7 + Math.random() * 14;
    }
    if (!w.stray) keepInside(outline(g.parcel), w.goal, 2);
    const d = near(w, w.goal);
    const pace = d < 0.4 ? 0 : fast || d > 14 ? 4.6 : mother && d > 4 ? 3 : 0.9;
    w.speed += (pace - w.speed) * Math.min(1, dt * 3);
    if (pace) turnTo(w, Math.atan2(w.goal.x - w.x, w.goal.z - w.z), dt * (pace > 2 ? 6 : 2.5));
    else if (w.bush) turnTo(w, Math.atan2(w.bush.x - w.x, w.bush.z - w.z), dt * 2.5);
    w.x += Math.sin(w.yaw) * w.speed * dt;
    w.z += Math.cos(w.yaw) * w.speed * dt;
    w.grazing = w.speed < 0.15 && Math.sin(w.wait + w.id) > -0.55;
    if ((this.turn + i) % 3 === 0) {
      for (const o of obstaclesNear(w.x, w.z)) {
        const gap = near(w, o) || 0.01;
        const deep = o.r + 0.5 - gap;
        if (deep <= 0) continue;
        w.x += ((w.x - o.x) / gap) * deep;
        w.z += ((w.z - o.z) / gap) * deep;
      }
      for (const o of this.walkers) {
        const gap = near(w, o);
        if (o === w || gap > 1.35 || gap < 0.01) continue;
        w.x += ((w.x - o.x) / gap) * dt * 1.5;
        w.z += ((w.z - o.z) / gap) * dt * 1.5;
      }
    }
    if (!w.stray) keepInside(outline(g.parcel), w, 1.4);
  }

  private spot(parcel: number, margin: number): Spot {
    const poly = outline(parcel);
    const xs = poly.map((q) => q.x);
    const zs = poly.map((q) => q.z);
    const [west, north] = [Math.min(...xs), Math.min(...zs)];
    const p = centerOf(parcel);
    for (let tries = 0; tries < 30; tries++) {
      const x = west + Math.random() * (Math.max(...xs) - west);
      const z = north + Math.random() * (Math.max(...zs) - north);
      if (inside(poly, x, z) && border(poly, x, z).d > margin) return { x, z };
    }
    keepInside(poly, p, 4);
    return p;
  }
}
