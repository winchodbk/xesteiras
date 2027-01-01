import { Color, DirectionalLight, Fog, HemisphereLight, Scene } from 'three';
import { Weather } from '../core/models';
import { Spot } from '../data/map';
import { detail } from './models/paint';

/** [hora, cielo, sol, fuerza del sol, ambiente arriba, ambiente abajo, fuerza del ambiente] */
type Key = [number, string, string, number, string, string, number];
const KEYS: Key[] = [
  [0, '#2b3561', '#93a8ee', 1, '#7484cc', '#4a5280', 1.8],
  [5, '#3a4070', '#a4adee', 1, '#8490cc', '#55587f', 1.8],
  [7, '#f4c6a6', '#ffb888', 2.1, '#efcfc4', '#a58d78', 1.6],
  [9.5, '#f1e3c6', '#ffe6bd', 2.7, '#ecf0ea', '#b9b088', 1.6],
  [16, '#f0e0c2', '#ffe2b0', 2.8, '#ecece0', '#bfb088', 1.6],
  [19, '#f5b795', '#ff9f60', 2.5, '#f3c7ae', '#a3826f', 1.5],
  [21, '#6c5f96', '#b79fd6', 1.1, '#9a8cc6', '#5a4f70', 1.5],
  [24, '#2b3561', '#93a8ee', 1, '#7484cc', '#4a5280', 1.8],
];
const COLORS = KEYS.map((k) => ({ sky: new Color(k[1]), sun: new Color(k[2]), up: new Color(k[4]), down: new Color(k[5]) }));

/** Cuánto sol queda, dónde empieza y acaba la bruma (en distancias de cámara) y de qué color se pone todo */
const SKIES: Record<Weather, { sun: number; near: number; far: number; tint: Color; mix: number }> = {
  sol: { sun: 1, near: 1.15, far: 3.4, tint: new Color('#f6e6c8'), mix: 0 },
  nubes: { sun: 0.72, near: 1.05, far: 2.9, tint: new Color('#dfe0dc'), mix: 0.5 },
  lluvia: { sun: 0.42, near: 0.85, far: 2.3, tint: new Color('#b4bfc6'), mix: 0.8 },
  niebla: { sun: 0.5, near: 0.72, far: 1.75, tint: new Color('#e9e6dd'), mix: 0.85 },
  nieve: { sun: 0.6, near: 0.85, far: 2.3, tint: new Color('#e3ebf1'), mix: 0.85 },
};

/** Sol, cielo y bruma según la hora y el tiempo que haga */
export class Daylight {
  readonly sun = new DirectionalLight();
  readonly ambient = new HemisphereLight();
  readonly sky = new Color();
  private readonly fog = new Fog(this.sky, 40, 120);
  private readonly now = { ...SKIES.sol, tint: new Color('#f6e6c8') };

  constructor(scene: Scene) {
    scene.background = this.sky;
    // Fog copia el color que se le da: hay que compartirlo para que la bruma siga al cielo
    this.fog.color = this.sky;
    scene.fog = this.fog;
    const { shadow } = this.sun;
    this.sun.castShadow = true;
    shadow.mapSize.setScalar(detail === 2 ? 4096 : 2048);
    Object.assign(shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 150 });
    shadow.normalBias = 0.06;
    shadow.bias = -0.0005;
    shadow.radius = 3;
    scene.add(this.sun, this.sun.target, this.ambient);
  }

  /** view es la distancia de la cámara: la bruma se mide con ella para que el zoom no la cambie */
  update(hour: number, weather: Weather, focus: Spot & { y: number }, view: number, dt: number): void {
    let i = 0;
    while (i < KEYS.length - 2 && hour >= KEYS[i + 1][0]) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const t = Math.min(1, Math.max(0, (hour - a[0]) / (b[0] - a[0])));
    const k = 1 - Math.exp(-dt * 1.2);
    const goal = SKIES[weather];
    for (const key of ['sun', 'near', 'far', 'mix'] as const) this.now[key] += (goal[key] - this.now[key]) * k;
    this.now.tint.lerp(goal.tint, k);
    const day = Math.min(1, a[3] + (b[3] - a[3]) * t - 1);
    this.sky.lerpColors(COLORS[i].sky, COLORS[i + 1].sky, t).lerp(this.now.tint, this.now.mix * Math.max(0, day));
    this.sun.color.lerpColors(COLORS[i].sun, COLORS[i + 1].sun, t);
    this.sun.intensity = (a[3] + (b[3] - a[3]) * t) * this.now.sun;
    this.ambient.color.lerpColors(COLORS[i].up, COLORS[i + 1].up, t);
    this.ambient.groundColor.lerpColors(COLORS[i].down, COLORS[i + 1].down, t);
    this.ambient.intensity = (a[6] + (b[6] - a[6]) * t) * (1 + (1 - this.now.sun) * 0.45);
    this.fog.near = view * this.now.near;
    this.fog.far = view * this.now.far;

    const up = hour >= 6 && hour < 20.5;
    const arc = up ? (hour - 6) / 14.5 : ((hour + 3.5) % 24) / 9.5;
    const x = Math.cos(Math.PI * arc) * (up ? 42 : -42);
    const y = 26 + Math.sin(Math.PI * arc) * 30;
    // El foco avanza a saltos para que las sombras no tiemblen al andar
    const fx = Math.round(focus.x / 3) * 3;
    const fy = Math.round(focus.y / 3) * 3;
    const fz = Math.round(focus.z / 3) * 3;
    this.sun.position.set(fx + x, fy + y, fz + 24);
    this.sun.target.position.set(fx, fy, fz);
  }
}
