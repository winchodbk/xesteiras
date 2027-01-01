import { BufferAttribute, BufferGeometry, Color, Group, LineBasicMaterial, LineSegments, Points, PointsMaterial, Sprite, SpriteMaterial } from 'three';
import { Weather } from '../core/models';
import { Spot } from '../data/map';
import { softDot } from './models/scenery';
import { detail } from './models/paint';
import { ground } from './terrain';

const DROPS = 420;
const BOX = 46;
const HIGH = 26;

interface Puff {
  sprite: Sprite;
  age: number;
  life: number;
  size: number;
  vx: number;
  vz: number;
}

/** Lluvia, nieve, jirones de niebla y el polvo del coche */
export class Atmosphere {
  readonly root = new Group();
  private readonly dot = softDot();
  private readonly seeds = Float32Array.from({ length: DROPS * 3 }, () => Math.random());
  private readonly rain: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly snow: Points<BufferGeometry, PointsMaterial>;
  private readonly mist: { sprite: Sprite; x: number; z: number; k: number }[];
  private readonly puffs: Puff[] = [];
  private next = 0;
  private time = 0;
  private thick = 0.2;

  constructor() {
    const lines = new BufferGeometry();
    lines.setAttribute('position', new BufferAttribute(new Float32Array(DROPS * 6), 3));
    this.rain = new LineSegments(lines, new LineBasicMaterial({ color: '#e8f0f4', transparent: true, opacity: 0.42, fog: false }));
    const flakes = new BufferGeometry();
    flakes.setAttribute('position', new BufferAttribute(new Float32Array(DROPS * 3), 3));
    this.snow = new Points(flakes, new PointsMaterial({ map: this.dot, color: '#ffffff', size: 0.55, transparent: true, depthWrite: false, fog: false }));
    this.rain.frustumCulled = this.snow.frustumCulled = false;
    this.mist = Array.from({ length: [6, 9, 16][detail] }, (_, i) => {
      const sprite = new Sprite(new SpriteMaterial({ map: this.dot, color: '#fff8ec', transparent: true, depthWrite: false, opacity: 0, fog: false }));
      sprite.scale.set(34 + (i % 4) * 9, 9 + (i % 3) * 3, 1);
      this.root.add(sprite);
      return { sprite, x: (Math.random() - 0.5) * 110, z: (Math.random() - 0.5) * 110, k: 0.5 + Math.random() * 0.5 };
    });
    for (let i = 0; i < 44; i++) {
      const sprite = new Sprite(new SpriteMaterial({ map: this.dot, transparent: true, depthWrite: false, opacity: 0 }));
      sprite.visible = false;
      this.root.add(sprite);
      this.puffs.push({ sprite, age: 1, life: 1, size: 1, vx: 0, vz: 0 });
    }
    this.root.add(this.rain, this.snow);
  }

  /** Una nubecilla de polvo o de barro */
  puff(x: number, z: number, color: Color | string, size: number, vx = 0, vz = 0): void {
    const p = this.puffs[this.next++ % this.puffs.length];
    Object.assign(p, { age: 0, life: 0.8 + Math.random() * 0.7, size, vx, vz });
    p.sprite.material.color.set(color);
    p.sprite.position.set(x, ground(x, z) + 0.25, z);
    p.sprite.visible = true;
  }

  update(dt: number, weather: Weather, morning: number, focus: Spot & { y: number }): void {
    this.time += dt;
    const goal = weather === 'niebla' ? 0.34 : weather === 'lluvia' || weather === 'nieve' ? 0.16 : 0.05 + morning * 0.15;
    this.thick += (goal - this.thick) * Math.min(1, dt);
    for (const m of this.mist) {
      m.x += dt * (0.5 + m.k);
      // Se recicla alrededor de la cámara, apareciendo y yéndose poco a poco
      const wrap = (v: number, c: number) => ((((v - c + 55) % 110) + 110) % 110) - 55;
      const dx = wrap(m.x, focus.x);
      const dz = wrap(m.z, focus.z);
      const x = focus.x + dx;
      const z = focus.z + dz;
      const opacity = this.thick * m.k * Math.max(0, 1 - Math.hypot(dx, dz) / 55);
      // Tan grandes, pintarlos sin que se vean sale caro
      m.sprite.visible = opacity > 0.025;
      m.sprite.position.set(x, ground(x, z) + 2.4, z);
      m.sprite.material.opacity = opacity;
    }
    for (const p of this.puffs) {
      if (!p.sprite.visible) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.sprite.visible = false;
        continue;
      }
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.z += p.vz * dt;
      p.sprite.position.y += dt * 0.7;
      p.sprite.scale.setScalar(p.size * (0.6 + t * 1.9));
      p.sprite.material.opacity = 0.5 * (1 - t);
    }
    this.rain.visible = weather === 'lluvia';
    this.snow.visible = weather === 'nieve';
    if (!this.rain.visible && !this.snow.visible) return;
    const geo = this.rain.visible ? this.rain.geometry : this.snow.geometry;
    const at = geo.getAttribute('position') as BufferAttribute;
    const fall = this.rain.visible ? 30 : 4.5;
    for (let i = 0; i < DROPS; i++) {
      const [a, b, c] = [this.seeds[i * 3], this.seeds[i * 3 + 1], this.seeds[i * 3 + 2]];
      const x = focus.x + (a - 0.5) * BOX * 1.4 + (this.rain.visible ? 0 : Math.sin(this.time + i) * 0.8);
      const z = focus.z + (b - 0.5) * BOX * 1.4;
      const y = focus.y + HIGH - ((c * HIGH + this.time * fall) % HIGH) - 3;
      if (this.rain.visible) {
        at.setXYZ(i * 2, x, y, z);
        at.setXYZ(i * 2 + 1, x + 0.16, y + 1.1, z);
      } else at.setXYZ(i, x, y, z);
    }
    at.needsUpdate = true;
  }
}
