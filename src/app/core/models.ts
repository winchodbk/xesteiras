export type SeasonId = 'primavera' | 'verano' | 'otono' | 'invierno';
export type Weather = 'sol' | 'nubes' | 'lluvia' | 'niebla' | 'nieve';
export type Species = 'eucalipto' | 'pino' | 'carballo';
export type Sex = 'M' | 'F';
/** Genes de la capa: E negro, A castaño, C crema, G tordo, R ruano, D lobero, T pío */
export type Locus = 'E' | 'A' | 'C' | 'G' | 'R' | 'D' | 'T';
export type Genes = Record<Locus, [number, number]>;
export type CoatId =
  | 'castano' | 'negro' | 'alazan' | 'tordo' | 'ahumado' | 'bayo' | 'ruano' | 'palomino' | 'pio' | 'lobero' | 'perla';
export type Tone = 'bien' | 'mal' | 'info';

export interface Horse {
  id: number;
  name: string;
  sex: Sex;
  /** Jornada en que nació; negativa si ya vivía antes de empezar */
  born: number;
  genes: Genes;
  /** 0 a 100. De aquí salen las estrellas. */
  casta: number;
  /** Consanguinidad propia, de 0 a 1 */
  inbred: number;
  /** Carnes, de 0 a 100 */
  condition: number;
  /** Carga de parásitos, de 0 a 100 */
  parasites: number;
  herd: number;
  /** Padre y madre, si se conocen. No se guarda más familia que esa. */
  sire: number | null;
  dam: number | null;
  /** Jornada del parto, si está preñada */
  due: number | null;
  /** Macho que la cubrió */
  by: number | null;
  /** Falso mientras nadie haya visto al potro */
  seen: boolean;
  /** Yegua recogida ya preñada: el padre, que nadie conoce */
  stud?: Horse;
}

export interface Herd {
  id: number;
  /** Índice en PARCELS: su querencia */
  parcel: number;
  stallion: number | null;
}

export interface FenceState {
  health: number;
  /** Cómo estaba la última vez que se miró, y cuándo */
  known: number;
  seen: number;
}

export interface Offer {
  horse: Horse;
  price: number;
}

export interface Stand {
  /** null si está cortado y sin plantar */
  kind: Species | null;
  /** Jornadas desde que se plantó */
  age: number;
}

export interface LogEntry {
  day: number;
  text: string;
  tone: Tone;
}

export interface Escape {
  edge: string;
  horses: number[];
  /** Ya se salió a buscarlos y se espantaron: ahora toca llamar a los vecinos */
  tried?: boolean;
}

/** Caballo perdido fuera del cierre */
export interface Lost {
  horse: Horse;
  /** De quién es la marca; null si no lleva */
  owner: string | null;
  x: number;
  z: number;
  /** Centro de la zona que señala el vecino: cerca, pero no clavado */
  hint: { x: number; z: number };
  where: string;
  /** Última jornada que anda por aquí */
  until: number;
  /** Jornada en que se asustó y ya no se deja ver */
  away: number;
  /** Ya está dentro del cierre, a falta de decidir */
  caught: boolean;
}

/** Caballo con marca ajena que te quedaste */
export interface Claim {
  id: number;
  name: string;
  owner: string;
  value: number;
}

export interface Rapa {
  /** Año al que corresponde lo demás */
  year: number;
  /** Los que han entrado al curro; null si aún no se ha arreado */
  penned: number[] | null;
  /** Entradas vendidas */
  visitors: number;
  done: boolean;
}

/** La partida entera. Es un objeto plano: se guarda tal cual. */
export interface Save {
  name: string;
  /** Jornadas desde el principio; la primera es la 0 */
  day: number;
  money: number;
  prestige: number;
  weather: Weather;
  horses: Horse[];
  herds: Herd[];
  /** Cuántas parcelas están cercadas, en el orden de PARCELS */
  parcels: number;
  /** Toxo que queda en cada parcela, de 0 a 100, en el orden de PARCELS */
  gorse: number[];
  fence: Record<string, FenceState>;
  escape: Escape | null;
  lost: Lost | null;
  /** Jornada desde la que puede aparecer el siguiente */
  lostNext: number;
  claims: Claim[];
  /** Hierba seca cada jornada mientras haya dinero */
  feeding: boolean;
  dewormed: number;
  /** Rodales de madera, en el orden de STANDS */
  woods: Stand[];
  /** Mientras el maderista espera respuesta: lo que paga este año por cada madera, 1 es lo normal */
  timber: Record<Species, number> | null;
  market: Offer[];
  rapa: Rapa;
  log: LogEntry[];
  milestones: string[];
  nextId: number;
  /** Última ronda en la que se miró algo */
  lastRound: number;
  /** Potros vendidos, años de rapa y demás cuentas para los hitos */
  tally: { sold: number; earned: number; born: number; rapas: number; stands: number; strays: number; returned: number };
}
