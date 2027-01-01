import { COVER, daysToRapa, FOALING, RAPA, seasonIndex, seasonOf, TIMBER, YEAR, yearOf } from '../data/calendar';
import { coatOf, COATS, FAIR } from '../data/coats';
import { entryFor, fenced, GORSE_FEEDS, GRASS_FEEDS, HAUNTS, PARCELS, perimeter, SPECIES } from '../data/map';
import { MILESTONES } from '../data/milestones';
import { ADULT, ageOf, between, breed, clamp, isAdult, kinship, makeHorse, pick, starsOf, TOO_CLOSE, wildGenes } from './genetics';
import { FenceState, Herd, Horse, LogEntry, Offer, Save, Species, Stand, Weather } from './models';

/** Por debajo de esto la valla puede ceder */
export const WEAK = 45;
/** Jornadas entre desparasitaciones: dos al año. A Rapa cuenta como una. */
export const DEWORM_EVERY = 16;
export const COST = { deworm: 8, hay: 3, neighbour: 15, repair: 90, stray: 20, /** Por punto de valla */ fence: 0.9, /** Entrada a la Rapa */ ticket: 2 };
/** Toxo con el que empieza cada parcela */
export const GORSE_START = 80;
/** Lo que paga el tratante fuera de la Rapa */
export const DEALER = 0.75;
const STAR_VALUE = [0.6, 1, 1.6, 2.7, 4.5];

export const note = (s: Save, text: string, tone: LogEntry['tone'] = 'info') => {
  s.log.push({ day: s.day, text, tone });
  if (s.log.length > 80) s.log.splice(0, s.log.length - 80);
};
export const horseById = (s: Save, id: number | null) => s.horses.find((h) => h.id === id);
export const isStallion = (s: Save, h: Horse) => s.herds.some((m) => m.stallion === h.id);
/** Yeguas que puede cubrir cada macho adulto */
export const MARES_PER_MALE = 20;

/** Yeguas de una manada que ya serán fértiles en la próxima monta */
function fertile(s: Save, herd: number): Horse[] {
  const wait = (COVER - (s.day % YEAR) + YEAR) % YEAR;
  return s.horses.filter((h) => h.herd === herd && h.sex === 'F' && ageOf(h, s.day) + wait >= ADULT);
}

/** Machos que cubren en una manada: el que manda y, si pasa de 20 yeguas, los mejores adultos que haya con él */
export function siresOf(s: Save, herd: Herd): Horse[] {
  const boss = horseById(s, herd.stallion);
  if (!boss) return [];
  const extra = Math.ceil(fertile(s, herd.id).length / MARES_PER_MALE) - 1;
  const others = s.horses.filter((h) => h.herd === herd.id && h.sex === 'M' && isAdult(h, s.day) && !isStallion(s, h));
  return [boss, ...others.sort((a, b) => b.casta - a.casta).slice(0, Math.max(0, extra))];
}

/** Qué macho cubrirá a cada yegua: el menos pariente que tenga sitio. Las que sobran se quedan sin él. */
export function pairs(s: Save, herd: Herd): { mare: Horse; sire: Horse | null }[] {
  const males = siresOf(s, herd).map((sire) => ({ sire, n: 0 }));
  return fertile(s, herd.id).map((mare) => {
    const free = males.filter((m) => m.n < MARES_PER_MALE).sort((a, b) => kinship(mare, a.sire) - kinship(mare, b.sire) || a.n - b.n)[0];
    if (free) free.n++;
    return { mare, sire: free?.sire ?? null };
  });
}

/** Machos adultos que no cubren en ninguna manada: riñen y empujan la valla */
export function spareMales(s: Save): Horse[] {
  const busy = new Set(s.herds.flatMap((m) => siresOf(s, m)).map((h) => h.id));
  return s.horses.filter((h) => h.sex === 'M' && isAdult(h, s.day) && !busy.has(h.id));
}

/** Lo que come un caballo frente a un adulto */
const mouth = (s: Save, h: Horse) => (ageOf(h, s.day) < YEAR / 2 ? 0.4 : ageOf(h, s.day) < YEAR ? 0.7 : 1);

/** Lo que come la cabaña frente a lo que da el monte, entre hierba y toxo; por debajo de 0,95 pierden carnes */
export function grazing(s: Save): { eat: number; feeds: number; ratio: number } {
  const eat = s.horses.reduce((n, h) => n + mouth(s, h), 0);
  const gorse = s.gorse.slice(0, s.parcels).reduce((n, g) => n + g / 100, 0);
  const feeds = s.parcels * GRASS_FEEDS * seasonOf(s.day).grass + gorse * GORSE_FEEDS;
  return { eat, feeds, ratio: feeds / Math.max(1, eat) };
}

export function valueOf(s: Save, h: Horse): number {
  const age = ageOf(h, s.day);
  const base = age < YEAR ? 130 : age < YEAR * 2 ? 180 : h.sex === 'F' ? 240 : 210;
  const old = age > YEAR * 14 ? 0.5 : age > YEAR * 10 ? 0.8 : 1;
  const look = 0.65 + Math.min(h.condition, 90) / 200;
  const price = base * STAR_VALUE[starsOf(h) - 1] * COATS[coatOf(h.genes)].value * old * look * (1 + Math.min(40, s.prestige) / 100) * (h.inbred >= TOO_CLOSE ? 0.8 : 1);
  return Math.round(price / 5) * 5;
}

/** Yeguas que su macho no debería cubrir en la próxima monta */
export function closeMares(s: Save): Horse[] {
  return s.herds.flatMap((m) => pairs(s, m)).filter(({ mare, sire }) => sire && kinship(mare, sire) >= TOO_CLOSE).map(({ mare }) => mare);
}

/** Gasta aunque no haya: solo para lo que no se puede aplazar. El resto pasa por canPay. */
export const canPay = (s: Save, n: number) => s.money >= n;

function fences(s: Save): void {
  const old = s.fence;
  s.fence = {};
  for (const e of perimeter(s.parcels)) s.fence[e.id] = old[e.id] ?? { health: 100, known: 100, seen: s.day };
}

/** Lo plantado al empezar, con sus años: los dos primeros maduran justo para el primer otoño */
const START_WOODS: [Species | null, number][] = [['eucalipto', 2.5], ['pino', 4.5], ['carballo', 6], ['eucalipto', 1], ['pino', 2], [null, 0]];

export function freshSave(name = 'Xesteiras'): Save {
  const s: Save = {
    name, day: 0, money: 400, prestige: 0, weather: 'sol', horses: [], herds: [{ id: 1, parcel: 0, stallion: null }], parcels: 1, gorse: PARCELS.map(() => GORSE_START), fence: {}, escape: null, lost: null, lostNext: 7, claims: [],
    feeding: false, dewormed: -6, woods: START_WOODS.map(([kind, years]) => ({ kind, age: years * YEAR })), timber: null,
    market: [], rapa: { year: 0, penned: null, visitors: 0, done: false }, log: [], milestones: [], nextId: 1, lastRound: -1,
    tally: { sold: 0, earned: 0, born: 0, rapas: 0, stands: 0, strays: 0, returned: 0 },
  };
  fences(s);
  for (const f of Object.values(s.fence)) Object.assign(f, { health: Math.round(between(72, 88)), known: 80, seen: -1 });
  const sire = makeHorse(s, 'M', { name: 'Lobeiro', born: -YEAR * 6, casta: 46, herd: 1, genes: { E: [1, 1], A: [1, 0], C: [0, 0], G: [0, 0], R: [0, 0], D: [0, 0], T: [0, 0] } });
  s.horses.push(sire);
  s.herds[0].stallion = sire.id;
  for (let i = 0; i < 6; i++) {
    const mare = makeHorse(s, 'F', { born: -YEAR * (3 + i) - 30, casta: between(24, 46), herd: 1 });
    // Una yegua lleva crema escondida o a la vista: la primera pista de que hay colores que buscar
    if (i === 0) mare.genes = { E: [1, 1], A: [1, 1], C: [1, 0], G: [0, 0], R: [0, 0], D: [0, 0], T: [0, 0] };
    if (i < 4) {
      mare.due = 1 + i + (i > 1 ? 1 : 0);
      mare.by = sire.id;
    }
    s.horses.push(mare);
  }
  s.market = fair(s);
  note(s, `Lobeiro y sus seis yeguas pastan en Pedra da Auga. Cuatro están a punto de parir.`);
  return s;
}

/** Género de la feria: cambia cada estación y mejora con el prestigio */
export function fair(s: Save): Offer[] {
  return ['M', 'M', 'M', 'F', 'F'].map((sex) => {
    const horse = makeHorse(s, sex as 'M' | 'F', {
      born: s.day - YEAR * Math.round(between(3, 7)), genes: wildGenes(FAIR), casta: clamp(between(28, 60) + Math.min(45, s.prestige) * 0.55, 10, 92), condition: 85, parasites: 10,
    });
    return { horse, price: Math.round((valueOf(s, horse) * 1.3) / 10) * 10 };
  });
}

function rollWeather(day: number): Weather {
  const odds = seasonOf(day).weather;
  let roll = Math.random() * odds.reduce((n, [, w]) => n + w, 0);
  return odds.find(([, w]) => (roll -= w) < 0)?.[0] ?? 'sol';
}

/** Pasa una jornada. El monte se apaña solo: pace, pare, se desgasta y, a veces, se escapa. */
export function nextDay(s: Save, lost = false): void {
  s.day++;
  const t = s.day % YEAR;
  const season = seasonOf(s.day);
  s.weather = rollWeather(s.day);
  if (t % 8 === 0) {
    s.market = fair(s);
    note(s, `Empieza ${season.name === 'Primavera' ? 'la primavera' : `el ${season.name.toLowerCase()}`}. Hay género nuevo en la feria.`);
  }
  pasture(s);
  browse(s);
  if (t >= FOALING.from && t <= FOALING.to + 1) foaling(s);
  if (t === COVER) cover(s);
  losses(s);
  grow(s);
  wear(s, lost);
  wander(s);
  if (t === RAPA) {
    claim(s);
    s.rapa = { year: yearOf(s.day), penned: null, visitors: 0, done: false };
    for (const h of s.horses) h.seen = true;
    note(s, '¡Hoy es A Rapa! Todo Cuntis sube al curro.', 'bien');
  }
  checkMilestones(s);
}

function pasture(s: Save): void {
  const { ratio } = grazing(s);
  const hay = s.horses.length * COST.hay;
  let fed = false;
  if (s.feeding) {
    if (canPay(s, hay)) {
      s.money -= hay;
      fed = true;
    } else {
      s.feeding = false;
      note(s, 'No llega el dinero para la hierba seca.', 'mal');
    }
  }
  const wet = s.weather === 'lluvia' || s.weather === 'niebla' ? 1 : 0;
  for (const h of s.horses) {
    const sick = Math.max(0, h.parasites - 45) / 18;
    h.condition = clamp(h.condition + clamp((ratio - 0.95) * 7, -3.5, 2) + (fed ? 3 : 0) - sick);
    h.parasites = clamp(h.parasites + 2.4 + wet + Math.random());
  }
}

/** Cada manada ramonea el toxo de su parcela, que rebrota más cuanto más comido está */
function browse(s: Save): void {
  const { sprout, browse: bite } = seasonOf(s.day);
  for (const { id, parcel } of s.herds) {
    const mouths = s.horses.reduce((n, h) => n + (h.herd === id ? mouth(s, h) : 0), 0);
    const left = s.gorse[parcel];
    s.gorse[parcel] = clamp(left + sprout * (1 - left / 110) - mouths * bite);
  }
}

function foaling(s: Save): void {
  for (const dam of s.horses.filter((h) => h.due !== null && h.due <= s.day)) {
    const sire = horseById(s, dam.by) ?? dam.stud;
    delete dam.stud;
    dam.due = null;
    dam.by = null;
    if (!sire) continue;
    s.horses.push(breed(s, dam, sire));
    s.tally.born++;
  }
}

function cover(s: Save): void {
  let covered = 0;
  let close = 0;
  let alone = 0;
  for (const herd of s.herds) {
    for (const { mare, sire } of pairs(s, herd)) {
      if (!sire) {
        alone++;
        continue;
      }
      const age = ageOf(mare, s.day) / YEAR;
      const odds = 0.55 + mare.condition / 250 - Math.max(0, age - 14) * 0.1;
      if (Math.random() > odds) continue;
      covered++;
      if (kinship(mare, sire) >= TOO_CLOSE) close++;
      mare.due = s.day - COVER + YEAR + FOALING.from + Math.floor(Math.random() * (FOALING.to - FOALING.from + 1));
      mare.by = sire.id;
    }
  }
  note(s, `Monta: ${covered} ${covered === 1 ? 'yegua cubierta' : 'yeguas cubiertas'} para la primavera.`, 'bien');
  if (alone) note(s, `${alone} sin cubrir por falta de machos: hace falta uno adulto por cada ${MARES_PER_MALE}.`, 'mal');
  if (close) note(s, `${close} de ellas con un macho de su sangre. Saldrán potros más flojos.`, 'mal');
}

function losses(s: Save): void {
  for (const h of [...s.horses]) {
    const age = ageOf(h, s.day);
    let risk = 0;
    if (age <= 6) risk += (h.seen ? 0.002 : 0.012) + h.inbred * 0.12;
    if (h.condition < 12) risk += 0.05;
    if (age > YEAR * 17) risk += 0.02;
    if (Math.random() >= risk) continue;
    removeHorse(s, h.id);
    note(s, age <= 6 ? 'Un potro recién nacido no salió adelante.' : age > YEAR * 17 ? `${h.name} se ha ido, viejo y tranquilo, en su monte.` : `${h.name} no aguantó tan flaco.`, 'mal');
  }
  // Tarde o temprano alguien ve al potro
  for (const h of s.horses) if (!h.seen && ageOf(h, s.day) > 5) h.seen = true;
}

function grow(s: Save): void {
  for (const w of s.woods) if (w.kind) w.age++;
  const t = s.day % YEAR;
  if (t === TIMBER.from && s.woods.some(isRipe)) {
    s.timber = { eucalipto: between(0.8, 1.25), pino: between(0.8, 1.25), carballo: between(0.8, 1.25) };
    note(s, 'Ha venido el maderista a ver los rodales maduros. Espera hasta que acabe el otoño.', 'bien');
  } else if (t === TIMBER.to && s.timber) {
    s.timber = null;
    note(s, 'El maderista se ha ido. Volverá el otoño que viene.');
  }
}

function wear(s: Save, lost: boolean): void {
  const { eat, feeds } = grazing(s);
  const crowd = 1 + Math.max(0, eat / feeds - 1) * 0.6 + Math.min(4, spareMales(s).length) * 0.12;
  const storm = s.weather === 'lluvia' ? 1.2 : s.weather === 'nieve' ? 1.5 : 0;
  const edges = perimeter(s.parcels);
  for (const e of edges) s.fence[e.id].health = clamp(s.fence[e.id].health - (between(0.6, 2.2) + storm) * seasonOf(s.day).wear * crowd);
  // La jornada perdida en una fuga no trae otra; ni la víspera de la Rapa
  if (lost || s.escape || daysToRapa(s.day) === 0) return;
  for (const e of [...edges].sort(() => Math.random() - 0.5)) {
    const { health } = s.fence[e.id];
    if (health >= WEAK || Math.random() > ((WEAK - health) / WEAK) * 0.35) continue;
    const near = s.horses.filter((h) => h.seen && s.herds.find((m) => m.id === h.herd)?.parcel === e.parcel);
    if (!near.length) continue;
    const horses = near.sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 3)).map((h) => h.id);
    s.fence[e.id] = { health: 0, known: 0, seen: s.day };
    s.escape = { edge: e.id, horses };
    note(s, `¡Fuga! Cedió la valla de la ${e.name} y faltan ${horses.length}.`, 'mal');
    return;
  }
}

// --- Extraviados ---

const OWNERS = ['Manolo de Sabucedo', 'Carme da Portela', 'Os de Fiáns', 'Xosé de Masteiro', 'Dolores de Cequeril', 'O Chané de Moraña', 'Pilar de Couso', 'Os irmáns de Campo Lameiro'];
/** Lo que pide de multa el dueño si te encuentra con su caballo */
export const FINE = 120;
export const rewardOf = (s: Save, h: Horse) => Math.max(40, Math.round((valueOf(s, h) * 0.4) / 10) * 10);

/** Aparece uno cada tanto, aguanta unas jornadas y, si nadie va, sigue su camino */
function wander(s: Save): void {
  if (s.lost) {
    if (s.lost.caught || s.day <= s.lost.until) return;
    note(s, `Nadie volvió a ver al caballo que andaba ${s.lost.where}.`);
    dismiss(s);
    return;
  }
  if (s.day < s.lostNext || s.escape || daysToRapa(s.day) < 4) return;
  const spot = pick(HAUNTS.filter((h) => !fenced(s.parcels, h) && entryFor(s.parcels, h)));
  if (!spot) return;
  const a = Math.random() * Math.PI * 2;
  const owner = Math.random() < 0.45 ? pick(OWNERS) : null;
  s.lost = { horse: lostHorse(s), owner, x: spot.x, z: spot.z, hint: { x: spot.x + Math.sin(a) * 8, z: spot.z + Math.cos(a) * 8 }, where: spot.where, until: s.day + 3, away: -1, caught: false };
  note(s, `Un vecino vio un caballo suelto ${spot.where}. Andará por ahí unas jornadas.`, 'bien');
}

/** Flaco y con bichos, pero de otra sangre. De vez en cuando, una joya. */
function lostHorse(s: Save): Horse {
  const sex = Math.random() < 0.6 ? 'F' : 'M';
  const horse = makeHorse(s, sex, { born: s.day - YEAR * Math.round(between(3, 8)), casta: between(30, 62), condition: between(25, 42), parasites: between(55, 80) });
  const luck = Math.random();
  if (luck < 0.14) horse.genes[pick(['R', 'D', 'T'] as const)][0] = 1;
  else if (luck < 0.24) horse.genes.C = [1, 0];
  else if (luck < 0.36) horse.casta = between(70, 86);
  else if (sex === 'F') {
    const t = s.day % YEAR;
    // Que no le toque parir mientras anda perdida
    if (luck > 0.7 || (t > FOALING.to - 3 && t <= COVER)) return horse;
    horse.stud = makeHorse(s, 'M', { casta: between(40, 75) });
    horse.by = horse.stud.id;
    horse.due = Math.max(s.day + 4, t > COVER ? s.day - t + YEAR + FOALING.from + Math.floor(Math.random() * 5) : 0);
  }
  return horse;
}

function dismiss(s: Save): void {
  s.lost = null;
  s.lostNext = s.day + Math.round(between(13, 21));
}

/** Manada que lo acoge: la de la parcela por la que entra */
const hostOf = (s: Save) => {
  const parcel = entryFor(s.parcels, s.lost!)?.parcel ?? s.parcels - 1;
  return s.herds.find((m) => m.parcel === parcel) ?? s.herds[0];
};

export function keepLost(s: Save): void {
  if (!s.lost) return;
  const { horse, owner } = s.lost;
  const herd = hostOf(s);
  horse.herd = herd.id;
  s.horses.push(horse);
  s.tally.strays++;
  if (owner) s.claims.push({ id: horse.id, name: horse.name, owner, value: valueOf(s, horse) });
  note(s, `${horse.name} se queda en ${PARCELS[herd.parcel].name}.${owner ? ` Lleva la marca de ${owner}.` : ' Sangre nueva.'}`, 'bien');
  if (herd.stallion === null && horse.sex === 'M') setStallion(s, herd.id, horse.id);
  dismiss(s);
  checkMilestones(s);
}

/** Lo entrega a su dueño, o lo suelta si no lo tiene */
export function returnLost(s: Save): number {
  if (!s.lost) return 0;
  const { horse, owner } = s.lost;
  const reward = owner ? rewardOf(s, horse) : 0;
  if (owner) {
    s.money += reward;
    s.prestige += 2;
    s.tally.returned++;
    note(s, `${owner} recoge a su caballo: ${reward} € de gratificación y 2 de fama.`, 'bien');
  } else note(s, 'El caballo perdido vuelve al monte.');
  dismiss(s);
  checkMilestones(s);
  return reward;
}

/** En la Rapa se juntan todos los besteiros, y más de uno reconoce su marca */
function claim(s: Save): void {
  for (const c of s.claims) {
    if (Math.random() > 0.65) {
      note(s, `${c.owner} no vino a la Rapa. Nadie pregunta por ${c.name}.`);
      continue;
    }
    const here = !!horseById(s, c.id);
    const cost = FINE + (here ? 0 : c.value);
    removeHorse(s, c.id);
    s.money -= cost;
    s.prestige = Math.max(0, s.prestige - 3);
    note(s, `${c.owner} reconoció su marca${here ? ` y se lleva a ${c.name}` : ` en los papeles de ${c.name}`}: ${cost} € y 3 de fama perdidos.`, 'mal');
  }
  s.claims = [];
}

export const repairCost = (s: Save) => (s.escape ? COST.repair + COST.stray * s.escape.horses.length : 0);

/** Los que se han vuelto a meter a pie. Si no falta ninguno, basta con pagar la valla y no se pierde la jornada. */
export function bringBack(s: Save, ids: number[], spooked: boolean): boolean {
  if (!s.escape) return false;
  const { edge } = s.escape;
  s.escape.horses = s.escape.horses.filter((id) => !ids.includes(id));
  s.escape.tried ||= spooked;
  if (s.escape.horses.length) return false;
  s.money -= COST.repair;
  s.fence[edge] = { health: 100, known: 100, seen: s.day };
  s.escape = null;
  note(s, `Fugados de vuelta a pie y valla rehecha: ${COST.repair} €, sin perder la jornada.`, 'bien');
  return true;
}

/** Arregla la valla y trae a los fugados. Cuesta dinero, aunque haya que dejarlo a deber, y la jornada entera. */
export function repairEscape(s: Save): void {
  if (!s.escape) return;
  const { edge, horses } = s.escape;
  const cost = repairCost(s);
  s.money -= cost;
  s.fence[edge] = { health: 100, known: 100, seen: s.day };
  s.escape = null;
  note(s, `Valla rehecha y ${horses.length === 1 ? 'el fugado, de vuelta' : 'los fugados, de vuelta'}: ${cost} € y una jornada perdida.`);
  nextDay(s, true);
}

/** Pasar junto a un tramo: se ve cómo está y se tensa el alambre */
export function inspectFence(s: Save, id: string): boolean {
  const f = s.fence[id];
  if (!f || f.seen === s.day) return false;
  f.health = clamp(f.health + 9);
  f.known = f.health;
  f.seen = s.day;
  s.lastRound = s.day;
  return true;
}

/** Pasar junto a una manada: aparecen los potros nuevos. Devuelve los recién descubiertos. */
export function visitHerd(s: Save, id: number): Horse[] {
  s.lastRound = s.day;
  const found = s.horses.filter((h) => h.herd === id && !h.seen);
  for (const h of found) {
    h.seen = true;
    note(s, `Nueva cría: ${h.name}, ${h.sex === 'M' ? 'potro' : 'potra'} ${COATS[coatOf(h.genes)].name.toLowerCase()} de ${starsOf(h)}★.`, 'bien');
  }
  checkMilestones(s);
  return found;
}

/** El vecino hace la ronda entera por ti */
export function hireRound(s: Save): boolean {
  if (!canPay(s, COST.neighbour)) return false;
  s.money -= COST.neighbour;
  for (const id of Object.keys(s.fence)) inspectFence(s, id);
  for (const m of s.herds) visitHerd(s, m.id);
  return true;
}

export const reinforceCost = (f: FenceState) => Math.ceil((100 - f.known) * COST.fence);
export function reinforce(s: Save, id: string): boolean {
  const f = s.fence[id];
  const cost = reinforceCost(f);
  if (!canPay(s, cost) || s.escape) return false;
  s.money -= cost;
  s.fence[id] = { health: 100, known: 100, seen: s.day };
  return true;
}

export function deworm(s: Save): boolean {
  const cost = s.horses.length * COST.deworm;
  if (!canPay(s, cost)) return false;
  s.money -= cost;
  s.dewormed = s.day;
  for (const h of s.horses) h.parasites = 5;
  note(s, `Cabaña desparasitada: ${cost} €.`);
  return true;
}

export function removeHorse(s: Save, id: number): void {
  s.horses = s.horses.filter((h) => h.id !== id);
  for (const m of s.herds) if (m.stallion === id) m.stallion = null;
  if (s.escape) s.escape.horses = s.escape.horses.filter((h) => h !== id);
  if (s.rapa.penned) s.rapa.penned = s.rapa.penned.filter((h) => h !== id);
}

/** Vende y devuelve lo cobrado. rate es la parte del precio que se paga. */
export function sell(s: Save, ids: number[], rate: number): number {
  let total = 0;
  for (const id of ids) {
    const h = horseById(s, id);
    if (!h || s.escape?.horses.includes(id)) continue;
    const price = Math.round(valueOf(s, h) * rate);
    total += price;
    s.tally.sold++;
    s.prestige += (starsOf(h) >= 5 ? 3 : starsOf(h) === 4 ? 1 : 0) + (COATS[coatOf(h.genes)].rare ? 1 : 0);
    removeHorse(s, id);
  }
  s.money += total;
  s.tally.earned += total;
  checkMilestones(s);
  return total;
}

/** Pone a un macho al frente de una manada. Si ya mandaba en otra, los dos se cambian. */
export function setStallion(s: Save, herdId: number, id: number): void {
  const herd = s.herds.find((m) => m.id === herdId);
  const horse = horseById(s, id);
  if (!herd || !horse || horse.sex !== 'M' || herd.stallion === id) return;
  const other = s.herds.find((m) => m.stallion === id);
  const before = horseById(s, herd.stallion);
  if (other) {
    other.stallion = before?.id ?? null;
    if (before) before.herd = other.id;
  }
  herd.stallion = id;
  horse.herd = herdId;
  note(s, `${horse.name} manda ahora en ${PARCELS[herd.parcel].name}.`);
  checkMilestones(s);
}

export function buy(s: Save, index: number, herdId: number): boolean {
  const offer = s.market[index];
  if (!offer || !canPay(s, offer.price)) return false;
  s.money -= offer.price;
  s.market.splice(index, 1);
  const horse = { ...offer.horse, herd: herdId };
  s.horses.push(horse);
  note(s, `${horse.name} llega de la feria por ${offer.price} €.`);
  if (horse.sex === 'M') setStallion(s, herdId, horse.id);
  return true;
}

/** Cerca la parcela siguiente. Se forma manada propia, aún sin macho, con las yeguas que más falta hacía mover. */
export function expand(s: Save): boolean {
  const next = PARCELS[s.parcels];
  if (!next || !canPay(s, next.price) || s.escape) return false;
  s.money -= next.price;
  const herd = { id: Math.max(...s.herds.map((m) => m.id)) + 1, parcel: s.parcels, stallion: null };
  s.parcels++;
  s.herds.push(herd);
  fences(s);
  // Si el perdido andaba justo por aquí, se queda dentro
  if (s.lost && fenced(s.parcels, s.lost)) s.lost.caught = true;
  note(s, `Cercada ${next.name}. Falta un macho que la haga suya.`, 'bien');
  // El mejor macho joven que sobre se queda con ella y se lleva unas cuantas yeguas que no sean de su sangre
  const heir = spareMales(s).sort((a, b) => b.casta - a.casta)[0];
  if (heir) setStallion(s, herd.id, heir.id);
  const close = new Set(closeMares(s).map((h) => h.id));
  const mares = s.horses.filter((h) => h.sex === 'F' && h.seen && isAdult(h, s.day) && !(heir && kinship(h, heir) >= TOO_CLOSE));
  mares.sort((a, b) => Number(close.has(b.id)) - Number(close.has(a.id)) || herdSize(s, b.herd) - herdSize(s, a.herd));
  for (const mare of mares.slice(0, Math.floor(mares.length / (s.parcels + 0.5)))) moveHorse(s, mare.id, herd.id);
  checkMilestones(s);
  return true;
}

const herdSize = (s: Save, id: number) => s.horses.filter((h) => h.herd === id).length;

/** Cambia de manada. Con una madre va el potro del año. */
export function moveHorse(s: Save, id: number, herdId: number): void {
  const horse = horseById(s, id);
  if (!horse || isStallion(s, horse)) return;
  horse.herd = herdId;
  if (horse.sex === 'F') for (const h of s.horses) if (h.dam === id && ageOf(h, s.day) < YEAR) h.herd = herdId;
}

// --- Madera ---

/** Años que lleva plantado un rodal */
const yearsOf = (w: Stand) => w.age / YEAR;
export const isRipe = (w: Stand) => !!w.kind && yearsOf(w) >= SPECIES[w.kind].years;

/** Lo que vale un rodal maduro con precios normales; cada año de más suma, hasta un tope */
export function standValue(w: Stand): number {
  if (!w.kind || !isRipe(w)) return 0;
  const { years, value, gain, late } = SPECIES[w.kind];
  return value * (1 + gain * Math.min(late, Math.floor(yearsOf(w) - years)));
}

/** Lo que ofrece hoy el maderista; 0 si no está o aún no se puede cortar */
export const timberOffer = (s: Save, i: number) => {
  const w = s.woods[i];
  return s.timber && w.kind ? Math.round((standValue(w) * s.timber[w.kind]) / 5) * 5 : 0;
};

/** Acepta la oferta: la cuadrilla corta el rodal entero. Devuelve lo cobrado. */
export function sellStand(s: Save, i: number): number {
  const price = timberOffer(s, i);
  if (!price) return 0;
  const { kind } = s.woods[i];
  s.money += price;
  s.tally.stands++;
  s.woods[i] = { kind: null, age: 0 };
  note(s, `Vendido un rodal de ${SPECIES[kind!].name.toLowerCase()}: ${price} €.`, 'bien');
  checkMilestones(s);
  return price;
}

export function plantStand(s: Save, i: number, kind: Species): boolean {
  const { cost, name } = SPECIES[kind];
  if (s.woods[i].kind || !canPay(s, cost)) return false;
  s.money -= cost;
  s.woods[i] = { kind, age: 0 };
  note(s, `Rodal plantado de ${name.toLowerCase()}.`);
  return true;
}

/** Público de la Rapa: poco al principio; crece con la fama, los caballos reunidos y las piezas vistosas */
export function crowd(s: Save, ids: number[]): number {
  const inside = s.horses.filter((h) => ids.includes(h.id));
  const show = inside.reduce((n, h) => n + 5 + (COATS[coatOf(h.genes)].rare ? 12 : 0) + Math.max(0, starsOf(h) - 2) * 6, 0);
  return Math.round((35 + s.prestige * 10 + show) * (0.6 + 0.4 * (ids.length / Math.max(1, s.horses.length))));
}

/** Cierra el arreo: se cobran las entradas, y los del curro quedan rapados y desparasitados. Devuelve la taquilla. */
export function pen(s: Save, ids: number[]): number {
  const inside = new Set(ids);
  const visitors = crowd(s, ids);
  const takings = visitors * COST.ticket;
  s.rapa.penned = ids;
  s.rapa.visitors = visitors;
  for (const h of s.horses) if (inside.has(h.id)) h.parasites = 5;
  if (ids.length >= s.horses.length * 0.6) s.dewormed = s.day;
  s.money += takings;
  note(s, `${visitors} personas en el curro: ${takings} € en entradas.`, 'bien');
  return takings;
}

export function finishRapa(s: Save, ids: number[]): number {
  const inside = ids.filter((id) => s.rapa.penned?.includes(id));
  const total = sell(s, inside, 1);
  s.rapa.done = true;
  s.tally.rapas++;
  note(s, inside.length ? `A Rapa: ${inside.length} vendidos por ${total} €.` : 'A Rapa: este año no se vendió ninguno.', 'bien');
  checkMilestones(s);
  return total;
}

export function checkMilestones(s: Save): void {
  for (const m of MILESTONES) {
    if (s.milestones.includes(m.id) || !m.done(s)) continue;
    s.milestones.push(m.id);
    s.prestige += m.prestige;
    note(s, `Hito: ${m.name}. +${m.prestige} de fama.`, 'bien');
  }
}

export type AlertId = 'fuga' | 'rapa' | 'valla' | 'paridera' | 'desparasitar' | 'sangre' | 'carnes' | 'macho' | 'machos' | 'ronda' | 'deuda' | 'madera' | 'extraviado';
export interface Alert {
  id: AlertId;
  text: string;
  detail: string;
  urgent: boolean;
}

/** Lo que conviene saber hoy, de más a menos urgente */
export function alertsOf(s: Save): Alert[] {
  const list: Alert[] = [];
  const add = (id: AlertId, urgent: boolean, text: string, detail: string) => list.push({ id, urgent, text, detail });
  const t = s.day % YEAR;
  if (s.escape) add('fuga', true, `Fuga: faltan ${s.escape.horses.length}`, 'Hay que rehacer la valla y salir a buscarlos.');
  if (t === RAPA && !s.rapa.done) add('rapa', true, '¡Hoy es A Rapa!', 'Toca juntar a los caballos en el curro.');
  if (s.money < 0) add('deuda', true, 'Debes dinero', 'Vende algún caballo para ponerte al día.');
  const weak = Object.values(s.fence).filter((f) => f.known < WEAK && !(s.escape && f.health === 0)).length;
  if (weak) add('valla', true, weak === 1 ? 'Valla floja' : `${weak} vallas flojas`, 'Refuérzala antes de que ceda.');
  const due = s.horses.filter((h) => h.due !== null && h.due - s.day <= 3).length;
  const unseen = s.horses.some((h) => !h.seen);
  if (unseen) add('paridera', false, 'Paridera: hay movimiento', 'Alguna yegua ha debido de parir. Acércate a verla.');
  else if (due && t < COVER) add('paridera', false, `Paridera: ${due} por parir`, 'Nacerán en las próximas jornadas.');
  const late = s.day - s.dewormed - DEWORM_EVERY;
  if (late >= 0) add('desparasitar', late > 5, 'Toca desparasitar', `Van ${s.day - s.dewormed} jornadas desde la última vez.`);
  const close = closeMares(s).length;
  if (close) add('sangre', seasonIndex(s.day) === 0, `Consanguinidad: ${close}`, 'Yeguas de la misma sangre que su macho. Cambia de macho antes del verano.');
  const thin = s.horses.filter((h) => h.condition < 40).length;
  if (thin) add('carnes', s.horses.some((h) => h.condition < 20), `${thin} flacos`, 'Dales hierba seca, desparasita o aligera la cabaña.');
  const alone = s.herds.filter((m) => m.stallion === null).length;
  const left = s.herds.filter((m) => m.stallion !== null).reduce((n, m) => n + pairs(s, m).filter((p) => !p.sire).length, 0);
  if (!alone && left) add('macho', false, `Faltan machos: ${left} sin cubrir`, `Hace falta un macho adulto por cada ${MARES_PER_MALE} yeguas. Trae otro a esa manada.`);
  if (alone) add('macho', false, 'Manada sin macho', 'Sin macho no habrá potros. Búscale uno.');
  if (s.timber && s.woods.some(isRipe)) add('madera', false, 'Espera el maderista', 'Compra los rodales maduros hasta que acabe el otoño.');
  if (s.lost?.caught) add('extraviado', true, 'Caballo recogido', 'Decide qué haces con él.');
  else if (s.lost) {
    const days = s.lost.until - s.day;
    add('extraviado', false, s.lost.away === s.day ? 'Extraviado: mañana será' : 'Caballo extraviado', `Lo vieron ${s.lost.where}. ${days ? `Quedan ${days + 1} jornadas` : 'Es la última jornada'} para dar con él.`);
  }
  const spare = spareMales(s).length;
  if (spare > 1) add('machos', false, `${spare} machos de más`, 'Riñen y castigan la valla. Véndelos.');
  const idle = s.day - s.lastRound;
  if (idle >= 5) add('ronda', false, `${idle} jornadas sin ronda`, 'Sal con el todoterreno a echar un ojo.');
  return list;
}

