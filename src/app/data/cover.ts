import { Spot } from './map';

/**
 * Qué crece de verdad en cada sitio del monte, calcado a mano de la ortofoto PNOA (© Instituto Geográfico Nacional, CC BY 4.0).
 * Lo que no sale aquí es monte arbolado: pinar con rodales de eucalipto.
 * Contornos en píxeles de la foto: 4 por unidad, desde la esquina noroeste de la primera hoja. Por el este sigue más allá de 1296.
 */
export type Cover = 'monte' | 'toxo' | 'helecho' | 'roza' | 'prado';

type Outline = [Cover, ...number[]];
/** Si dos se pisan, manda el último */
const OUTLINES: Outline[] = [
  // Toxo y matorral con peñas
  ['toxo', 470, 385, 640, 380, 640, 430, 600, 480, 560, 590, 470, 590, 435, 555, 520, 500, 500, 440],
  ['toxo', 595, 590, 680, 600, 755, 690, 770, 790, 650, 810, 560, 760],
  ['toxo', 300, 870, 400, 845, 490, 850, 500, 960, 660, 1040, 655, 1296, 400, 1296, 410, 1180, 300, 1110, 180, 1100, 0, 1085, 0, 955, 160, 1020, 350, 990],
  ['toxo', 1000, 570, 1055, 620, 1070, 765, 1005, 750],
  ['toxo', 1125, 180, 1296, 205, 1296, 330, 1240, 420, 1200, 410, 1140, 310, 1095, 265],
  ['toxo', 10, 885, 130, 850, 225, 830, 200, 925, 130, 970, 40, 930],
  ['toxo', 750, 15, 830, 40, 860, 110, 750, 130],
  ['toxo', 1130, 130, 1296, 80, 1296, 195, 1140, 175],
  ['toxo', 60, 1240, 200, 1240, 190, 1275, 90, 1285],
  // Helecho y brezo, rojizos
  ['helecho', 880, 0, 1010, 0, 1060, 60, 980, 135, 900, 120, 870, 60],
  ['helecho', 1010, 110, 1070, 60, 1120, 110, 1060, 150],
  ['helecho', 1115, 190, 1290, 210, 1270, 280, 1200, 320, 1110, 270],
  ['helecho', 365, 220, 385, 205, 450, 275, 420, 305],
  ['helecho', 400, 850, 480, 810, 490, 870, 420, 880],
  ['helecho', 425, 912, 468, 908, 485, 950, 430, 952],
  ['helecho', 660, 830, 760, 860, 812, 1000, 790, 1072, 700, 1050, 725, 970, 690, 900],
  ['helecho', 1296, 130, 1370, 60, 1410, 110, 1420, 215, 1425, 300, 1350, 310, 1296, 270],
  // Rozas, cortas recientes y peña viva
  ['roza', 610, 480, 690, 470, 745, 415, 805, 410, 800, 500, 770, 545, 690, 585, 610, 540],
  ['roza', 820, 350, 900, 310, 945, 440, 860, 400],
  ['roza', 555, 680, 590, 670, 635, 750, 610, 765, 550, 725],
  ['roza', 910, 870, 1010, 885, 1210, 985, 1130, 1000, 1010, 930, 910, 910],
  ['roza', 790, 935, 890, 945, 985, 990, 920, 985, 800, 965],
  ['roza', 0, 765, 90, 730, 150, 830, 220, 735, 300, 755, 295, 970, 245, 1000, 130, 970, 200, 925, 225, 830, 130, 850, 10, 885],
  ['roza', 365, 0, 400, 0, 395, 30, 365, 60],
  ['roza', 145, 300, 230, 275, 270, 300, 160, 335],
  ['roza', 320, 1010, 450, 1010, 430, 1060, 340, 1060],
  ['roza', 1080, 265, 1110, 280, 1200, 400, 1296, 560, 1290, 600, 1200, 430, 1120, 320],
  ['roza', 1310, 830, 1420, 800, 1445, 825, 1360, 835],
  // Prados de las aldeas
  ['prado', 50, 0, 270, 0, 235, 70, 240, 150, 255, 200, 120, 210, 60, 130, 30, 90, 55, 60],
  ['prado', 0, 390, 60, 420, 90, 490, 40, 570, 0, 560],
  ['prado', 80, 285, 135, 295, 110, 345, 80, 330],
  ['prado', 1215, 1000, 1296, 950, 1296, 1296, 1210, 1296, 1245, 1190, 1160, 1090, 1150, 1045, 1215, 1020],
  ['prado', 1290, 955, 1370, 975, 1470, 960, 1500, 1010, 1500, 1300, 1410, 1300, 1410, 1180, 1330, 1160, 1290, 1210],
];

const PER_UNIT = 4;
const MIDDLE = 648;
const SHAPES = OUTLINES.map(([cover, ...v]) => {
  const xs = v.filter((_, i) => i % 2 === 0).map((n) => (n - MIDDLE) / PER_UNIT);
  const zs = v.filter((_, i) => i % 2 === 1).map((n) => (n - MIDDLE) / PER_UNIT);
  return { cover, xs, zs, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
}).reverse();

export function coverOf(x: number, z: number): Cover {
  for (const s of SHAPES) {
    if (x < s.west || x > s.east || z < s.north || z > s.south) continue;
    let odd = false;
    for (let i = 0, j = s.xs.length - 1; i < s.xs.length; j = i++) {
      if (s.zs[i] > z !== s.zs[j] > z && x < ((s.xs[j] - s.xs[i]) * (z - s.zs[i])) / (s.zs[j] - s.zs[i]) + s.xs[i]) odd = !odd;
    }
    if (odd) return s.cover;
  }
  return 'monte';
}

/** Casas de las aldeas que se ven en la foto */
export const HOUSES: (Spot & { turn: number })[] = (
  [
    [107, 62, 0.1], [105, 152, 0.4], [135, 153, 0.2], [168, 186, 0.5], [183, 198, 0.9], [240, 216, 0.3], [122, 302, 0.7], [100, 330, 0.2],
    [52, 478, 0.6], [38, 496, 0.5], [15, 500, 1.1], [1190, 1062, 0.4], [1222, 1048, 0.5], [1258, 1128, 1.2], [1232, 1252, 0.2], [1200, 1284, 0.1],
    [1320, 988, 0.3], [1364, 1002, 0.9], [1322, 1020, 0.2], [1346, 1036, 0.6], [1382, 1040, 0.5], [1318, 1082, 0.3], [1306, 1118, 0.2], [1352, 1110, 0.8], [1330, 1128, 0.4], [1372, 1106, 0.2], [1276, 1148, 0.7], [1420, 1112, 0.5],
  ] as const
).map(([x, z, turn]) => ({ x: (x - MIDDLE) / PER_UNIT, z: (z - MIDDLE) / PER_UNIT, turn }));
