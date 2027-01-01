import { Group, Mesh, Object3D } from 'three';
import { SeasonId, Species } from '../core/models';
import { FRAGA, Spot, SPECIES, TREES } from '../data/map';
import { treeShape } from './flora';
import { Person } from './models/person';
import { PALETTES } from './models/season';
import { PAINT, Shape } from './models/shape';
import { ground } from './terrain';

/** Tamaño de la copa según la fase; el tocón no tiene */
const SIZE = [0, 0.3, 0.62, 1];
const near = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

interface Trunk {
  root: Group;
  tree: Mesh;
  hits: number;
  shake: number;
  /** Segundos desde que empezó a caer */
  falling: number;
  away: number;
}
interface Bit extends Spot {
  mesh: Mesh;
  y: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  log: boolean;
}

export interface LoggingHooks {
  /** Gasta un golpe; falso si no quedan fuerzas */
  spend: () => boolean;
  chop: (last: boolean) => void;
  fell: (tree: number) => number;
  gather: () => void;
}

/** La fraga: hacha, astillas y troncos que vienen a la mano */
export class Logging {
  readonly root = new Group();
  readonly me = new Person('#c9523a', 'hacha');
  x = FRAGA.x;
  z = FRAGA.z + 9;
  /** Árbol al que se va o al que se pega */
  target: number | null = null;
  private yaw = Math.PI;
  private readonly trunks: Trunk[];
  private bits: Bit[] = [];
  private blow = 0;
  private stages: number[] = [];
  private look = '';
  private readonly chip = new Shape().box(0.16, 0.05, 0.11, '#e3c495').build();
  private readonly log = new Shape().tube(0.2, 0.2, 0.95, '#a97b52', 0, 0, 0, { rz: Math.PI / 2 }).tube(0.16, 0.16, 0.98, '#e9cda0', 0, 0, 0, { rz: Math.PI / 2 }).build();

  constructor(private readonly hooks: LoggingHooks) {
    const stump = new Shape().tube(0.3, 0.38, 0.4, '#8f6c4d', 0, 0.15, 0).tube(0.25, 0.25, 0.04, '#e3c495', 0, 0.36, 0).build();
    this.trunks = TREES.map((t) => {
      const root = new Group();
      root.position.set(t.x, ground(t.x, t.z), t.z);
      const base = new Mesh(stump, PAINT);
      const tree = new Mesh(stump, PAINT);
      tree.castShadow = base.receiveShadow = true;
      root.add(base, tree);
      this.root.add(root);
      return { root, tree, hits: 0, shake: 0, falling: 0, away: 0 };
    });
    this.me.root.visible = false;
    this.root.add(this.me.root);
  }

  get targets(): Object3D[] {
    return this.trunks.map((t) => t.root);
  }

  dress(season: SeasonId, stages: number[]): void {
    const shapes = new Map<Species, ReturnType<Shape['build']>>();
    if (season !== this.look) {
      this.look = season;
      this.trunks.forEach((t, i) => {
        const { kind } = TREES[i];
        if (!shapes.has(kind)) shapes.set(kind, treeShape(kind, PALETTES[season]).build());
        t.tree.geometry = shapes.get(kind)!;
      });
    }
    this.stages = [...stages];
    this.trunks.forEach((t, i) => {
      if (t.falling) return;
      if (stages[i] < 3) t.hits = 0;
      t.tree.visible = stages[i] > 0;
      t.tree.scale.setScalar(SIZE[stages[i]] || 0.01);
      t.tree.rotation.set(0, i * 1.9, 0);
    });
  }

  enter(): void {
    Object.assign(this, { x: FRAGA.x, z: FRAGA.z + 9, yaw: Math.PI, target: null });
    this.me.root.visible = true;
  }

  leave(): void {
    this.target = null;
    this.me.root.visible = false;
  }

  /** Árbol adulto más cercano */
  nearest(reach: number): number | null {
    let best: number | null = null;
    TREES.forEach((t, i) => {
      if (this.stages[i] === 3 && !this.trunks[i].falling && near(t, this) < (best === null ? reach : near(TREES[best], this))) best = i;
    });
    return best;
  }

  stageOf(tree: number): number {
    return this.stages[tree];
  }

  /** Índice del árbol al que pertenece un objeto pinchado */
  find(hit: Object3D): number | null {
    for (let o: Object3D | null = hit; o; o = o.parent) {
      const i = this.trunks.findIndex((t) => t.root === o);
      if (i >= 0) return i;
    }
    return null;
  }

  /** Un hachazo al árbol que se tenga a mano */
  strike(): void {
    const i = this.target ?? this.nearest(3);
    if (i === null || this.me.swing > 0.12 || this.blow > 0) return;
    if (near(TREES[i], this) > 2) {
      this.target = i;
      return;
    }
    if (!this.hooks.spend()) return;
    this.target = i;
    this.yaw = Math.atan2(TREES[i].x - this.x, TREES[i].z - this.z);
    this.me.swing = 1;
    this.blow = 0.22;
  }

  update(dt: number, go: Spot | null, playing: boolean): void {
    if (playing) this.walk(dt, go);
    this.trunks.forEach((t, i) => this.settle(t, i, dt));
    this.bits = this.bits.filter((b) => this.fly(b, dt));
  }

  private walk(dt: number, go: Spot | null): void {
    let dir = go;
    if (go) this.target = null;
    else if (this.target !== null) {
      const t = TREES[this.target];
      const d = near(t, this);
      if (d > 1.5) dir = { x: (t.x - this.x) / d, z: (t.z - this.z) / d };
    }
    const pace = dir && this.me.swing <= 0 ? 5 : 0;
    if (dir && pace) {
      this.x += dir.x * pace * dt;
      this.z += dir.z * pace * dt;
      const yaw = Math.atan2(dir.x, dir.z);
      this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * Math.min(1, dt * 12);
      for (const t of TREES) {
        const d = near(t, this) || 0.01;
        if (d < 0.9) {
          this.x += ((this.x - t.x) / d) * (0.9 - d);
          this.z += ((this.z - t.z) / d) * (0.9 - d);
        }
      }
      const out = near(FRAGA, this);
      if (out > FRAGA.radius + 2) {
        this.x = FRAGA.x + ((this.x - FRAGA.x) / out) * (FRAGA.radius + 2);
        this.z = FRAGA.z + ((this.z - FRAGA.z) / out) * (FRAGA.radius + 2);
      }
    }
    if (this.blow > 0) {
      this.blow -= dt;
      if (this.blow <= 0 && this.target !== null) this.land(this.target);
    }
    this.me.root.position.set(this.x, ground(this.x, this.z), this.z);
    this.me.root.rotation.y = this.yaw;
    this.me.update(dt, pace);
  }

  private land(i: number): void {
    const t = this.trunks[i];
    if (this.stages[i] < 3 || t.falling) return;
    t.hits++;
    t.shake = 0.35;
    const last = t.hits >= SPECIES[TREES[i].kind].hits;
    this.hooks.chop(last);
    for (let n = 0; n < (last ? 12 : 6); n++) this.toss(this.chip, TREES[i], 0.9, 2.4, false);
    if (!last) return;
    t.falling = 0.001;
    t.away = Math.atan2(TREES[i].x - this.x, TREES[i].z - this.z);
    this.target = null;
  }

  private settle(t: Trunk, i: number, dt: number): void {
    if (t.shake > 0) {
      t.shake = Math.max(0, t.shake - dt);
      t.tree.rotation.z = Math.sin(t.shake * 50) * t.shake * 0.16;
    }
    if (!t.falling) return;
    t.falling += dt;
    const a = Math.min(1.5, t.falling * t.falling * 1.25);
    t.tree.rotation.set(Math.cos(t.away) * a, 0, -Math.sin(t.away) * a);
    if (t.falling < 1.35) return;
    t.falling = 0;
    t.hits = 0;
    t.tree.visible = false;
    this.stages[i] = 0;
    const logs = this.hooks.fell(i);
    for (let n = 0; n < logs; n++) {
      const d = 1 + n * 0.9;
      this.toss(this.log, { x: TREES[i].x + Math.sin(t.away) * d, z: TREES[i].z + Math.cos(t.away) * d }, 0.5, 1.5, true);
    }
  }

  private toss(geo: Mesh['geometry'], at: Spot, up: number, force: number, log: boolean): void {
    const mesh = new Mesh(geo, PAINT);
    mesh.castShadow = log;
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, log ? 0 : Math.random() * 3);
    this.root.add(mesh);
    const a = Math.random() * Math.PI * 2;
    this.bits.push({ mesh, x: at.x, z: at.z, y: ground(at.x, at.z) + up, vx: Math.sin(a) * force * Math.random(), vz: Math.cos(a) * force * Math.random(), vy: 2.5 + Math.random() * 2.5, age: 0, log });
  }

  /** Las astillas caen y desaparecen; los troncos botan y luego vuelan a la mano */
  private fly(b: Bit, dt: number): boolean {
    b.age += dt;
    const floor = ground(b.x, b.z) + 0.15;
    if (b.log && b.age > 0.9) {
      const d = near(b, this);
      const k = Math.min(1, (dt * (6 + b.age * 6)) / Math.max(0.1, d));
      b.x += (this.x - b.x) * k;
      b.z += (this.z - b.z) * k;
      b.y += (ground(this.x, this.z) + 1 - b.y) * Math.min(1, dt * 8);
      if (d < 0.7) {
        this.hooks.gather();
        this.root.remove(b.mesh);
        return false;
      }
    } else {
      b.vy -= 12 * dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.y += b.vy * dt;
      if (b.y < floor) {
        b.y = floor;
        b.vy *= -0.35;
        b.vx *= 0.5;
        b.vz *= 0.5;
      }
    }
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.rotation.x += dt * (b.y > floor ? 6 : 0);
    if (b.log || b.age < 1.3) return true;
    this.root.remove(b.mesh);
    return false;
  }
}
