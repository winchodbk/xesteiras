import { SeasonId, Weather } from '../core/models';

/** Jornadas por estación */
export const SEASON = 8;
export const YEAR = SEASON * 4;
/** A Rapa es la jornada 5 del verano: el segundo fin de semana de agosto, como el curro de verdad */
export const RAPA = SEASON + 4;
/** Partos: jornadas 2 a 7 de la primavera */
export const FOALING = { from: 1, to: 6 };
/** El maderista pasa el primer día del otoño y espera lo que dure la estación */
export const TIMBER = { from: SEASON * 2, to: SEASON * 3 };
/** Monta: primera jornada del verano */
export const COVER = SEASON;

export interface SeasonDef {
  id: SeasonId;
  name: string;
  color: string;
  note: string;
  /** Cuánta hierba da el monte; 1 es lo que come justo una manada que llena su parcela */
  grass: number;
  /** Lo que rebrota el toxo cada jornada, y lo que ramonea cada caballo: más cuanta menos hierba hay */
  sprout: number;
  browse: number;
  /** Desgaste de las vallas */
  wear: number;
  weather: [Weather, number][];
}

export const SEASONS: SeasonDef[] = [
  { id: 'primavera', name: 'Primavera', color: '#8bb055', note: 'Paridera. El toxo está en flor y sobra hierba.', grass: 1.3, sprout: 3, browse: 0.05, wear: 1, weather: [['sol', 4], ['nubes', 3], ['lluvia', 2], ['niebla', 1]] },
  { id: 'verano', name: 'Verano', color: '#dfa63c', note: 'Monta el primer día y A Rapa el quinto.', grass: 1, sprout: 2.2, browse: 0.08, wear: 0.8, weather: [['sol', 7], ['nubes', 2], ['niebla', 1]] },
  { id: 'otono', name: 'Otoño', color: '#c4703a', note: 'Llueve, hay barro y las vallas sufren. El primer día viene el maderista.', grass: 0.85, sprout: 1.5, browse: 0.12, wear: 1.25, weather: [['lluvia', 4], ['nubes', 3], ['niebla', 3], ['sol', 2]] },
  { id: 'invierno', name: 'Invierno', color: '#7f9fb8', note: 'Poca hierba: vigila las carnes y da hierba seca si hace falta.', grass: 0.6, sprout: 0.5, browse: 0.2, wear: 1.45, weather: [['lluvia', 4], ['niebla', 3], ['nubes', 2], ['nieve', 2], ['sol', 1]] },
];

export const WEATHER: Record<Weather, string> = { sol: 'Despejado', nubes: 'Nubes', lluvia: 'Lluvia', niebla: 'Niebla', nieve: 'Nieve' };

export const seasonIndex = (day: number) => Math.floor((day % YEAR) / SEASON);
export const seasonOf = (day: number) => SEASONS[seasonIndex(day)];
export const jornadaOf = (day: number) => (day % SEASON) + 1;
export const yearOf = (day: number) => Math.floor(day / YEAR) + 1;
/** Jornadas que faltan para la próxima Rapa; 0 si es hoy */
export const daysToRapa = (day: number) => (RAPA - (day % YEAR) + YEAR) % YEAR;
export const dateText = (day: number) => `${seasonOf(day).name} ${jornadaOf(day)}, año ${yearOf(day)}`;
