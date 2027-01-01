import { Group, Mesh } from 'three';
import { Shape } from './shape';

const SKIN = '#e9b58f';

/** Besteiro con boina. Lleva hacha o vara en la mano derecha. */
export class Person {
  readonly root = new Group();
  private readonly arms: Mesh[];
  private readonly legs: Mesh[];
  private readonly trunk = new Group();
  private stride = 0;
  /** De 1 a 0 mientras dura el golpe o el grito */
  swing = 0;

  constructor(shirt: string, tool: 'hacha' | 'vara' | 'nada', beret = '#39323a') {
    const body = new Shape()
      .box(0.5, 0.62, 0.32, shirt, 0, 1.02, 0, 0.13).box(0.52, 0.1, 0.34, '#f4ead2', 0, 1, 0, 0.04)
      .ball(0.27, SKIN, 0, 1.58, 0.02).ball(0.3, beret, 0, 1.74, -0.02, { sy: 0.42 }).ball(0.04, beret, 0, 1.88, -0.02)
      .ball(0.035, '#2b2220', 0.1, 1.6, 0.27).ball(0.035, '#2b2220', -0.1, 1.6, 0.27).ball(0.05, '#dd9a78', 0, 1.53, 0.29);
    this.trunk.add(body.mesh());
    this.arms = [1, -1].map((side) => {
      const s = new Shape().tube(0.09, 0.08, 0.5, shirt, 0, -0.2, 0).ball(0.085, SKIN, 0, -0.48, 0);
      if (side < 0 && tool === 'hacha') s.tube(0.035, 0.035, 1, '#a97b52', 0, -0.5, 0.35, { rx: Math.PI / 2 }).box(0.07, 0.34, 0.2, '#b9c2c6', 0, -0.58, 0.78, 0.03);
      if (side < 0 && tool === 'vara') s.tube(0.03, 0.035, 2.1, '#c49a6c', 0, -0.42, 0.4, { rx: 1.15 });
      const arm = s.mesh();
      arm.position.set(side * 0.32, 1.26, 0);
      this.trunk.add(arm);
      return arm;
    });
    this.legs = [1, -1].map((side) => {
      const leg = new Shape().tube(0.12, 0.1, 0.55, '#5f6c86', 0, -0.26, 0).box(0.19, 0.16, 0.3, '#6b4a35', 0, -0.62, 0.05, 0.06).mesh();
      leg.position.set(side * 0.14, 0.72, 0);
      this.trunk.add(leg);
      return leg;
    });
    this.root.add(this.trunk);
  }

  update(dt: number, speed: number): void {
    this.stride += dt * speed * 3.1;
    const reach = Math.min(1, speed / 2) * 0.75;
    const step = Math.sin(this.stride) * reach;
    this.legs[0].rotation.x = step;
    this.legs[1].rotation.x = -step;
    this.arms[0].rotation.x = -step;
    this.swing = Math.max(0, this.swing - dt * 2.9);
    // Sube despacio y baja de golpe
    const s = this.swing;
    const blow = s > 0.45 ? -2.5 * Math.sin(((1 - s) / 0.55) * (Math.PI / 2)) : s > 0 ? -2.5 + 2.6 * Math.min(1, (0.45 - s) / 0.18) : step;
    this.arms[1].rotation.x = blow;
    this.trunk.rotation.y = s > 0 ? Math.sin(s * Math.PI) * 0.45 : 0;
    this.trunk.position.y = Math.abs(Math.sin(this.stride)) * 0.06 * Math.min(1, speed);
  }
}
