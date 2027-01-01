import { CoatId, Genes } from '../core/models';

export interface Coat {
  name: string;
  /** Por cuánto multiplica el precio */
  value: number;
  rare: boolean;
  body: string;
  mane: string;
  legs: string;
  patch?: string;
}

export const COATS: Record<CoatId, Coat> = {
  castano: { name: 'Castaño', value: 1, rare: false, body: '#8a5130', mane: '#2b1d18', legs: '#35231b' },
  negro: { name: 'Negro', value: 1.1, rare: false, body: '#3b3235', mane: '#211b1e', legs: '#2b2427' },
  alazan: { name: 'Alazán', value: 1.1, rare: false, body: '#b4683a', mane: '#c98a50', legs: '#a65c33' },
  tordo: { name: 'Tordo', value: 1.3, rare: false, body: '#c3c2c0', mane: '#77757a', legs: '#8a888b' },
  ahumado: { name: 'Negro ahumado', value: 1.5, rare: false, body: '#56453d', mane: '#2e2523', legs: '#3a2f2b' },
  bayo: { name: 'Bayo', value: 1.8, rare: true, body: '#d8ab62', mane: '#2f211a', legs: '#3b2a20' },
  ruano: { name: 'Ruano', value: 1.9, rare: true, body: '#a88480', mane: '#4a3330', legs: '#4d3734' },
  palomino: { name: 'Palomino', value: 2, rare: true, body: '#e0b25c', mane: '#fbf1da', legs: '#e6c582' },
  pio: { name: 'Pío', value: 2.1, rare: true, body: '#93562f', mane: '#35231b', legs: '#f7f0e4', patch: '#f7f0e4' },
  lobero: { name: 'Lobero', value: 2.4, rare: true, body: '#9c9384', mane: '#3b3433', legs: '#4c4542' },
  perla: { name: 'Perla', value: 3.4, rare: true, body: '#f7e9d3', mane: '#fffaf0', legs: '#f3dfc6' },
};
export const COAT_IDS = Object.keys(COATS) as CoatId[];

/** Qué capa se ve según los genes. Las raras mandan sobre las corrientes. */
export function coatOf(g: Genes): CoatId {
  const n = (l: keyof Genes) => g[l][0] + g[l][1];
  if (n('C') === 2) return 'perla';
  if (n('T')) return 'pio';
  if (n('D')) return 'lobero';
  if (n('R')) return 'ruano';
  if (n('G')) return 'tordo';
  if (n('C')) return !n('E') ? 'palomino' : n('A') ? 'bayo' : 'ahumado';
  return !n('E') ? 'alazan' : n('A') ? 'castano' : 'negro';
}

/** Frecuencia de cada gen en el monte y en la feria */
export const WILD = { E: 0.68, A: 0.6, C: 0.03, G: 0.07, R: 0.006, D: 0.006, T: 0.006 };
export const FAIR = { E: 0.6, A: 0.55, C: 0.1, G: 0.1, R: 0.03, D: 0.025, T: 0.03 };
