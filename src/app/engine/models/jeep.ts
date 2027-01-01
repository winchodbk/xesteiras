import { GreaterDepth, Group, Mesh, MeshBasicMaterial } from 'three';
import { Shape } from './shape';

const BODY = '#7f9a6b';
const ROOF = '#f4ead2';
const DARK = '#3f3a38';
const GLASS = '#a9c6c9';

export const WHEELS = [[0.66, 0.92], [-0.66, 0.92], [0.66, -0.88], [-0.66, -0.88]] as const;
export const WHEEL_R = 0.36;

export interface JeepModel {
  root: Group;
  /** Lo que se mece sobre la suspensión */
  cabin: Group;
  wheels: { steer: Group; spin: Mesh }[];
}

/** El todoterreno: cuadrado, viejo y de techo claro */
export function jeepModel(): JeepModel {
  const s = new Shape()
    .box(1.34, 0.46, 2.9, BODY, 0, 0.72, 0, 0.09)
    .box(1.3, 0.16, 1.02, BODY, 0, 1, 0.9, 0.06)
    .box(1.26, 0.52, 1.72, GLASS, 0, 1.2, -0.48, 0.05)
    .box(1.38, 0.13, 1.84, ROOF, 0, 1.5, -0.48, 0.05)
    .box(1.42, 0.14, 0.2, DARK, 0, 0.55, 1.52, 0.04).box(1.42, 0.14, 0.16, DARK, 0, 0.55, -1.5, 0.04)
    .box(0.8, 0.24, 0.06, DARK, 0, 0.8, 1.45, 0.02);
  for (const x of [-0.62, 0.62]) for (const z of [0.36, -0.42, -1.3]) s.box(0.07, 0.56, 0.09, BODY, x, 1.2, z, 0.02);
  for (const [x, z] of WHEELS) s.box(0.24, 0.12, 0.92, DARK, x * 1.06, 0.84, z, 0.05);
  for (const x of [-0.5, 0.5]) s.ball(0.12, '#fff3c4', x, 0.8, 1.45, { sz: 0.4 }).box(0.1, 0.16, 0.05, '#c9523a', x * 1.15, 0.78, -1.46, 0.02);
  // Baca con una paca de hierba y estacas para la valla
  s.box(1.1, 0.04, 1.4, DARK, 0, 1.6, -0.48, 0.01).box(0.52, 0.32, 0.72, '#dcb95e', -0.22, 1.78, -0.68, 0.05);
  for (let i = 0; i < 3; i++) s.tube(0.05, 0.05, 1.3, '#9a7150', 0.22 + i * 0.12, 1.66, -0.45, { rx: Math.PI / 2 });
  s.tube(0.33, 0.33, 0.2, DARK, 0, 0.98, -1.54, { rx: Math.PI / 2 }).tube(0.15, 0.15, 0.22, ROOF, 0, 0.98, -1.55, { rx: Math.PI / 2 });
  const cabin = new Group();
  const shell = s.mesh();
  shell.renderOrder = 2;
  // Silueta plana donde lo tapa un árbol o una loma: se pinta antes que el coche y solo detrás de algo
  const ghost = new Mesh(shell.geometry, new MeshBasicMaterial({ color: '#f1e3bd', depthFunc: GreaterDepth, depthWrite: false, fog: false }));
  ghost.renderOrder = 1;
  cabin.add(ghost, shell);
  const root = new Group();
  root.add(cabin);
  const tyre = new Shape().tube(WHEEL_R, WHEEL_R, 0.28, DARK, 0, 0, 0, { rz: Math.PI / 2 }).tube(0.17, 0.17, 0.3, ROOF, 0, 0, 0, { rz: Math.PI / 2 }).box(0.31, 0.07, 0.27, '#cfc2a6', 0, 0, 0, 0.01);
  const wheels = WHEELS.map(([x, z]) => {
    const steer = new Group();
    steer.position.set(x, WHEEL_R, z);
    const spin = tyre.mesh();
    spin.renderOrder = 2;
    steer.add(spin);
    root.add(steer);
    return { steer, spin };
  });
  return { root, cabin, wheels };
}
