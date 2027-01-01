import { GreaterDepth, Group, Mesh, MeshBasicMaterial } from 'three';
import { Shape } from './shape';

const BODY = '#d9c49a';
const SHADE = '#c6ae80';
const ROOF = '#f3ead6';
const DARK = '#3f3a38';
const STEEL = '#aeb0ab';
const GLASS = '#9dbcc2';

export const WHEELS = [[0.66, 0.92], [-0.66, 0.92], [0.66, -0.88], [-0.66, -0.88]] as const;
export const WHEEL_R = 0.36;

export interface JeepModel {
  root: Group;
  /** Lo que se mece sobre la suspensión */
  cabin: Group;
  wheels: { steer: Group; spin: Mesh }[];
}

/** Un Land Rover Santana corto, beige: chapa plana, aletas cuadradas con los faros, rejilla y rueda de repuesto en el capó */
export function jeepModel(): JeepModel {
  const s = new Shape()
    // Caja recta, con el quiebro a media altura, y capó entre las dos aletas
    .box(1.36, 0.3, 1.95, BODY, 0, 0.66, -0.5, 0.03).box(1.4, 0.24, 1.95, BODY, 0, 0.88, -0.5, 0.05)
    .box(0.84, 0.5, 0.98, BODY, 0, 0.76, 0.92, 0.03).box(0.86, 0.07, 0.98, SHADE, 0, 1.03, 0.92, 0.02)
    // Parabrisas de pie, casi vertical, cristales y techo claro con vierteaguas
    .box(1.26, 0.46, 0.05, GLASS, 0, 1.24, 0.38, 0.01).box(1.3, 0.07, 0.09, BODY, 0, 1.03, 0.4, 0.01).box(1.3, 0.07, 0.09, BODY, 0, 1.47, 0.38, 0.01)
    .box(1.28, 0.42, 1.72, GLASS, 0, 1.22, -0.52, 0.02)
    .box(1.36, 0.1, 1.94, ROOF, 0, 1.52, -0.52, 0.04).box(1.4, 0.04, 1.98, SHADE, 0, 1.47, -0.52, 0)
    // Parachoques de acero, rejilla y matrícula
    .box(1.5, 0.13, 0.13, STEEL, 0, 0.53, 1.56, 0.02).box(0.3, 0.13, 0.12, STEEL, 0.55, 0.53, -1.52, 0.02).box(0.3, 0.13, 0.12, STEEL, -0.55, 0.53, -1.52, 0.02)
    .box(0.62, 0.36, 0.05, DARK, 0, 0.8, 1.42, 0.01).box(0.42, 0.1, 0.03, '#f6f1e4', 0, 0.6, 1.63, 0);
  for (let i = 0; i < 3; i++) s.box(0.6, 0.025, 0.07, STEEL, 0, 0.71 + i * 0.09, 1.43, 0);
  for (const x of [-1, 1]) {
    // Aletas, faros, intermitentes, pilotos y retrovisor
    s.box(0.27, 0.44, 1.02, BODY, x * 0.56, 0.8, 0.92, 0.04);
    s.ball(0.115, '#fff3c4', x * 0.56, 0.86, 1.43, { sz: 0.4 }).ball(0.045, '#e58a2e', x * 0.56, 0.68, 1.44, { sz: 0.5 });
    s.box(0.1, 0.1, 0.04, '#c9523a', x * 0.6, 0.86, -1.49, 0).box(0.14, 0.11, 0.04, DARK, x * 0.72, 1.16, 0.5, 0);
    // Montantes, junta de la puerta, manilla y aletines
    for (const z of [0.34, -0.38, -1.38]) s.box(0.06, 0.46, 0.09, BODY, x * 0.64, 1.24, z, 0.01);
    for (const z of [0.36, -0.38]) s.box(0.02, 0.46, 0.025, SHADE, x * 0.7, 0.78, z, 0);
    s.box(0.03, 0.03, 0.12, DARK, x * 0.71, 0.94, -0.28, 0);
  }
  for (const [x, z] of WHEELS) s.box(0.22, 0.1, 0.9, DARK, x * 1.04, 0.79, z, 0.02);
  // Rueda de repuesto tumbada en el capó
  s.tube(0.31, 0.31, 0.17, DARK, 0, 1.14, 0.94).tube(0.15, 0.15, 0.19, BODY, 0, 1.14, 0.94);
  // Baca con una paca de hierba y estacas para la valla
  s.box(1.1, 0.04, 1.4, DARK, 0, 1.6, -0.48, 0.01).box(0.52, 0.32, 0.72, '#dcb95e', -0.22, 1.78, -0.68, 0.05);
  for (let i = 0; i < 3; i++) s.tube(0.05, 0.05, 1.3, '#9a7150', 0.22 + i * 0.12, 1.66, -0.45, { rx: Math.PI / 2 });
  // Portón trasero, con su ventanilla
  s.box(0.6, 0.62, 0.03, SHADE, 0, 0.84, -1.48, 0).box(0.5, 0.3, 0.04, GLASS, 0, 1.25, -1.4, 0);
  const cabin = new Group();
  const shell = s.mesh();
  shell.renderOrder = 2;
  // Silueta plana donde lo tapa un árbol o una loma: se pinta antes que el coche y solo detrás de algo
  const ghost = new Mesh(shell.geometry, new MeshBasicMaterial({ color: '#f1e3bd', depthFunc: GreaterDepth, depthWrite: false, fog: false }));
  ghost.renderOrder = 1;
  cabin.add(ghost, shell);
  const root = new Group();
  root.add(cabin);
  const tyre = new Shape().tube(WHEEL_R, WHEEL_R, 0.28, DARK, 0, 0, 0, { rz: Math.PI / 2 }).tube(0.19, 0.19, 0.3, BODY, 0, 0, 0, { rz: Math.PI / 2 }).box(0.31, 0.06, 0.26, SHADE, 0, 0, 0, 0.01);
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
