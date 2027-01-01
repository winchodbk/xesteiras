import { coatOf, COATS } from './coats';
import { starsOf } from '../core/genetics';
import { Save } from '../core/models';

export interface Milestone {
  id: string;
  name: string;
  note: string;
  /** Prestigio que da */
  prestige: number;
  done: (s: Save) => boolean;
}

export const MILESTONES: Milestone[] = [
  { id: 'potro', name: 'Patas largas', note: 'Ver nacer el primer potro', prestige: 1, done: (s) => s.tally.born > 0 && s.horses.some((h) => h.born >= 0 && h.seen) },
  { id: 'rapa', name: 'Besteiro', note: 'Completar una Rapa', prestige: 2, done: (s) => s.tally.rapas > 0 },
  { id: 'leña', name: 'Buena madera', note: 'Vender seis rodales al maderista', prestige: 1, done: (s) => s.tally.stands >= 6 },
  { id: 'rara', name: 'Rareza del monte', note: 'Criar un potro de capa rara', prestige: 3, done: (s) => s.horses.some((h) => h.born >= 0 && h.seen && COATS[coatOf(h.genes)].rare) },
  { id: 'dos', name: 'Cada uno en su monte', note: 'Tener dos manadas con macho', prestige: 2, done: (s) => s.herds.filter((h) => h.stallion !== null).length >= 2 },
  { id: 'perdido', name: 'Sangre nueva', note: 'Acoger a un caballo extraviado', prestige: 1, done: (s) => s.tally.strays > 0 },
  { id: 'honrado', name: 'Palabra de besteiro', note: 'Devolver un caballo con marca a su dueño', prestige: 2, done: (s) => s.tally.returned > 0 },
  { id: 'cuatro', name: 'De buena casta', note: 'Criar un caballo de 4 estrellas', prestige: 3, done: (s) => s.horses.some((h) => h.born >= 0 && h.seen && starsOf(h) >= 4) },
  { id: 'ventas', name: 'Trato hecho', note: 'Ganar 5.000 € vendiendo caballos', prestige: 3, done: (s) => s.tally.earned >= 5000 },
  { id: 'perla', name: 'Perla de Xesteiras', note: 'Criar un potro perla', prestige: 6, done: (s) => s.horses.some((h) => h.born >= 0 && h.seen && coatOf(h.genes) === 'perla') },
  { id: 'cinco', name: 'Leyenda viva', note: 'Criar un caballo de 5 estrellas', prestige: 6, done: (s) => s.horses.some((h) => h.born >= 0 && h.seen && starsOf(h) === 5) },
  { id: 'monte', name: 'Todo el monte', note: 'Cercar las cinco parcelas', prestige: 6, done: (s) => s.parcels >= 5 },
];
