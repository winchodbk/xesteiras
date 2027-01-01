import { CanvasTexture, Group, Mesh, MeshBasicMaterial, Object3D, RingGeometry, Scene, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import { Save, SeasonId } from '../core/models';
import { FenceEdge, perimeter, Spot } from '../data/map';
import { Daylight } from './daylight';
import { Flora, flora, houses } from './flora';
import { groundMesh, groundPaint } from './ground';
import { Herds } from './herds';
import { bake } from './models/shape';
import { cliffModel, curroModel, fenceModel, houseModel, summitModel, woodpileModel } from './models/scenery';
import { ground } from './terrain';
import { Atmosphere } from './weather';

/** Etiqueta flotante de la ronda */
function badge(text: string, color: string): SpriteMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff8ea';
  g.beginPath();
  g.arc(48, 42, 34, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(34, 68);
  g.lineTo(48, 92);
  g.lineTo(62, 68);
  g.fill();
  g.fillStyle = color;
  g.font = '900 50px Nunito, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 48, 45);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new SpriteMaterial({ map, depthTest: false, transparent: true, fog: false });
}

export interface Checkpoint extends Spot {
  id: string;
  kind: 'valla' | 'manada' | 'perdido';
}

/** El monte que se ve: suelo, plantas, vallas, curro y manadas */
export class World {
  readonly scene = new Scene();
  readonly light = new Daylight(this.scene);
  readonly herds = new Herds();
  readonly air = new Atmosphere();
  readonly dynamic = new Group();
  barriers: FenceEdge[] = [];
  /** Tramo con el portillo abierto */
  door: string | null = null;
  private readonly soil = groundMesh();
  private plants?: Flora;
  private gorse: number[] = [];
  private season?: SeasonId;
  private readonly fences = new Map<string, { root: Group; look: string }>();
  private readonly marks = new Map<string, Sprite>();
  private readonly fenceMark = badge('!', '#c4703a');
  private readonly doorMark = badge('↓', '#e0782a');
  private readonly herdMark = badge('?', '#6f9a5c');
  private readonly ring = new Mesh(new RingGeometry(0.75, 1, 28).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#fff8ea', transparent: true, opacity: 0.85, depthTest: false, fog: false }));
  private time = 0;

  constructor() {
    this.scene.add(this.soil.root, ...curroModel(), ...bake([wrap(summitModel(), woodpileModel(), cliffModel())], 400), ...bake([wrap(...houses.map((h) => houseModel(h.x, h.z, h.turn)))], 60), this.herds.root, this.air.root, this.dynamic, this.ring);
    this.ring.visible = false;
    this.ring.renderOrder = 4;
  }

  /** Viste el monte de estación. Solo trabaja cuando cambia. */
  dress(season: SeasonId): void {
    if (season === this.season) return;
    this.season = season;
    groundPaint(season).forEach((map, i) => {
      const material = this.soil.materials[i];
      material.map?.dispose();
      material.map = map;
      material.needsUpdate = true;
    });
    if (this.plants) this.scene.remove(this.plants.root);
    this.plants = flora(season);
    this.plants.graze(this.gorse);
    this.scene.add(this.plants.root);
  }

  sync(s: Save): void {
    this.herds.sync(s);
    this.gorse = s.gorse;
    this.plants?.graze(s.gorse);
    const edges = perimeter(s.parcels);
    for (const [id, f] of this.fences) {
      if (edges.some((e) => e.id === id)) continue;
      this.scene.remove(f.root);
      this.fences.delete(id);
    }
    this.barriers = edges;
    for (const edge of edges) {
      const { health } = s.fence[edge.id];
      // Se rehace solo cuando el desgaste se nota, o al ampliar: cambian los remates y los pasos
      const look = `${s.parcels}-${edge.id === this.door}-` + (health <= 0 ? 0 : 1 + Math.floor(health / 12));
      const old = this.fences.get(edge.id);
      if (old?.look !== look) {
        if (old) {
          this.scene.remove(old.root);
          old.root.traverse((o) => o instanceof Mesh && o.geometry.dispose());
        }
        const root = new Group();
        root.add(...bake([fenceModel(edge, health, edge.id === this.door)], 400));
        this.scene.add(root);
        this.fences.set(edge.id, { root, look });
      }
    }
  }

  /** Globos sobre lo que falta por mirar hoy */
  showMarks(points: Checkpoint[], dt: number): void {
    this.time += dt;
    const live = new Set(points.map((p) => p.id));
    for (const [id, sprite] of this.marks) if (!live.has(id)) sprite.visible = false;
    for (const p of points) {
      let sprite = this.marks.get(p.id);
      if (!sprite) {
        sprite = new Sprite(p.kind === 'manada' ? this.herdMark : p.kind === 'valla' ? this.fenceMark : this.doorMark);
        sprite.scale.setScalar(1.9);
        sprite.renderOrder = 5;
        this.scene.add(sprite);
        this.marks.set(p.id, sprite);
      }
      sprite.visible = true;
      sprite.position.set(p.x, ground(p.x, p.z) + 3.6 + Math.sin(this.time * 2.2 + p.x) * 0.15, p.z);
    }
  }

  /** Aro en el suelo bajo lo elegido */
  select(at: (Spot & { size: number }) | null): void {
    this.ring.visible = !!at;
    if (!at) return;
    this.ring.position.set(at.x, ground(at.x, at.z) + 0.15, at.z);
    this.ring.scale.setScalar(at.size);
  }
}

const wrap = (...list: Object3D[]) => {
  const g = new Group();
  g.add(...list);
  return g;
};
