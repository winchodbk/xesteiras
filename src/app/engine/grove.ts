import { BufferGeometry, Group, InstancedMesh, Object3D } from 'three';
import { SeasonId, Species, Stand } from '../core/models';
import { YEAR } from '../data/calendar';
import { SPECIES, STANDS } from '../data/map';
import { Obstacle, treeShape } from './flora';
import { Leafy } from './models/paint';
import { PALETTES } from './models/season';
import { PAINT, Shape } from './models/shape';
import { dice, ground } from './terrain';

/** Segundos que tarda la cuadrilla en tumbar un rodal, y cada árbol en caer */
const FELLING = 2.6;
const FALL = 1.1;

interface Plot {
  trees?: InstancedMesh;
  stumps?: InstancedMesh;
  kind: Species | null;
  size: number;
  look: string;
  /** Segundos desde que empezó la corta; -1 si no la hay */
  falling: number;
}

/** Árboles de cada rodal, en hileras no del todo rectas */
const SPOTS = (() => {
  const rnd = dice(33);
  return STANDS.map((s) => Array.from({ length: 12 }, (_, i) => ({ x: s.x + ((i % 4) - 1.5) * 2.9 + (rnd() - 0.5) * 0.7, z: s.z + (Math.floor(i / 4) - 1) * 3.4 + (rnd() - 0.5) * 0.7, turn: rnd() * 6, k: 0.88 + rnd() * 0.24 })));
})();

/** Los rodales de madera: crecen con los años, caen cuando se venden y dejan tocones hasta que se replanta */
export class Grove {
  readonly root = new Group();
  trunks: Obstacle[] = [];
  private readonly plots: Plot[] = STANDS.map(() => ({ kind: null, size: 0, look: '', falling: -1 }));
  private readonly leafy = new Leafy({ vertexColors: true });
  private readonly stump = new Shape().tube(0.24, 0.32, 0.4, '#8f6c4d', 0, 0.12, 0).tube(0.2, 0.2, 0.04, '#e3c495', 0, 0.33, 0).build();
  private readonly shapes = new Map<Species, BufferGeometry>();
  private season?: SeasonId;
  private readonly at = new Object3D();

  sync(season: SeasonId, woods: Stand[]): void {
    if (season !== this.season) {
      this.season = season;
      this.shapes.clear();
    }
    woods.forEach((w, i) => {
      const p = this.plots[i];
      // El tamaño va a saltos de media estación: no hace falta rehacerlo a cada cambio de la partida
      const grown = w.kind ? Math.floor(w.age / 4) * 4 / (SPECIES[w.kind].years * YEAR) : 0;
      const look = `${w.kind}-${grown}-${season}`;
      if (look === p.look) return;
      const sold = !w.kind && !!p.kind;
      p.look = look;
      p.kind = w.kind;
      if (sold) {
        p.falling = 0;
        return;
      }
      if (!w.kind && p.falling >= 0) return;
      p.falling = -1;
      p.size = w.kind ? 0.22 + 0.83 * Math.min(1, grown) + 0.06 * Math.min(3, Math.max(0, grown - 1) * 3) : 0;
      this.build(i);
    });
    this.trunks = this.plots.flatMap((p, i) => (p.kind && p.size > 0.45 ? SPOTS[i].map((t) => ({ x: t.x, z: t.z, r: 0.28 * p.size })) : []));
  }

  update(dt: number): void {
    this.plots.forEach((p, i) => {
      if (p.falling < 0) return;
      p.falling += dt;
      if (p.falling < FELLING + FALL) this.pose(i);
      else {
        p.falling = -1;
        this.build(i);
      }
    });
  }

  private build(i: number): void {
    const p = this.plots[i];
    for (const mesh of [p.trees, p.stumps]) {
      if (!mesh) continue;
      this.root.remove(mesh);
      mesh.dispose();
    }
    p.trees = p.stumps = undefined;
    const n = SPOTS[i].length;
    if (!p.kind) {
      p.stumps = new InstancedMesh(this.stump, PAINT, n);
      SPOTS[i].forEach((t, k) => this.put(p.stumps!, k, t, 1, 0, 0));
      p.stumps.computeBoundingSphere();
      this.root.add(p.stumps);
      return;
    }
    let shape = this.shapes.get(p.kind);
    if (!shape) this.shapes.set(p.kind, (shape = treeShape(p.kind, PALETTES[this.season!]).build()));
    p.trees = new InstancedMesh(shape, this.leafy, n);
    p.trees.castShadow = true;
    this.pose(i);
    p.trees.computeBoundingSphere();
    this.root.add(p.trees);
  }

  /** Coloca los árboles de un rodal, en pie o cayendo uno tras otro ladera abajo */
  private pose(i: number): void {
    const p = this.plots[i];
    if (!p.trees) return;
    SPOTS[i].forEach((t, k) => {
      const since = p.falling < 0 ? 0 : Math.min(FALL, Math.max(0, p.falling - (k / SPOTS[i].length) * FELLING));
      const tilt = Math.min(1.5, (since / FALL) ** 2 * 1.5);
      this.put(p.trees!, k, t, since >= FALL ? 0.001 : p.size * t.k, tilt, 0.1);
    });
    p.trees.instanceMatrix.needsUpdate = true;
  }

  private put(mesh: InstancedMesh, k: number, t: { x: number; z: number; turn: number }, size: number, tilt: number, sink: number): void {
    this.at.position.set(t.x, ground(t.x, t.z) - sink, t.z);
    this.at.rotation.set(tilt, t.turn, 0, 'XYZ');
    this.at.scale.setScalar(size);
    this.at.updateMatrix();
    mesh.setMatrixAt(k, this.at.matrix);
  }
}
