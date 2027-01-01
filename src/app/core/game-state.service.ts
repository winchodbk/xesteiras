import { computed, inject, Injectable, signal } from '@angular/core';
import { daysToRapa, jornadaOf, seasonOf, YEAR, yearOf } from '../data/calendar';
import { entryFor, fenced, PARCEL_FEEDS, PARCELS, perimeter, SPECIES } from '../data/map';
import { Herd, Horse, Save, Species } from './models';
import { PersistenceService } from './persistence.service';
import { alertsOf, freshSave, GORSE_START, grazing, horseById } from './rules';

const num = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? v : or);

/** Completa una partida guardada con lo que le falte, y descarta lo que no cuadre */
function repair(raw: Partial<Save>): Save {
  const base = freshSave();
  const s: Save = { ...base, ...raw };
  s.parcels = Math.min(PARCELS.length, Math.max(1, num(raw.parcels, 1)));
  s.herds = (Array.isArray(raw.herds) && raw.herds.length ? raw.herds : base.herds).filter((h: Herd) => h.parcel < s.parcels);
  const homes = new Set(s.herds.map((h) => h.id));
  const sane = (h: Horse) => h && h.genes && Array.isArray(h.genes.T) && typeof h.casta === 'number';
  s.horses = (Array.isArray(raw.horses) ? raw.horses.filter(sane) : base.horses).map((h) => ({ ...h, sire: h.sire ?? null, dam: h.dam ?? null, herd: homes.has(h.herd) ? h.herd : s.herds[0].id }));
  for (const m of s.herds) if (!horseById(s, m.stallion)) m.stallion = null;
  s.gorse = PARCELS.map((_, i) => Math.min(100, Math.max(0, num(raw.gorse?.[i], GORSE_START))));
  s.fence = {};
  for (const e of perimeter(s.parcels)) s.fence[e.id] = { health: 80, known: 80, seen: s.day, ...raw.fence?.[e.id] };
  if (s.escape && !s.fence[s.escape.edge]) s.escape = null;
  s.lost = raw.lost && sane(raw.lost.horse) && (raw.lost.caught || (!fenced(s.parcels, raw.lost) && entryFor(s.parcels, raw.lost))) ? raw.lost : null;
  s.lostNext = num(raw.lostNext, s.day + 2);
  s.claims = Array.isArray(raw.claims) ? raw.claims : [];
  s.woods = base.woods.map((w, i) => {
    const old = raw.woods?.[i];
    return old ? { kind: old.kind && old.kind in SPECIES ? old.kind : null, age: Math.max(0, num(old.age, 0)) } : w;
  });
  s.timber = raw.timber ?? null;
  // Partidas de cuando se talaba a mano: los troncos apilados se cobran y lo demás sobra
  const before = s as Save & { logs?: Partial<Record<Species, number>>; trees?: unknown; energy?: unknown };
  if (before.logs) s.money += Math.round(num(before.logs.eucalipto, 0) * 4 + num(before.logs.pino, 0) * 4.5 + num(before.logs.carballo, 0) * 6);
  delete before.logs;
  delete before.trees;
  delete before.energy;
  s.rapa = { ...base.rapa, ...raw.rapa };
  s.tally = { ...base.tally, ...raw.tally };
  s.log = Array.isArray(raw.log) ? raw.log : [];
  s.milestones = Array.isArray(raw.milestones) ? raw.milestones : [];
  s.market = (Array.isArray(raw.market) ? raw.market : []).filter((o) => o && sane(o.horse));
  s.nextId = Math.max(num(raw.nextId, 1), ...s.horses.map((h) => h.id + 1), ...s.market.map((o) => o.horse.id + 1), ...(s.lost ? [s.lost.horse.id + 1] : []));
  return s;
}

/** Fuente única de verdad de la partida. Las reglas están en rules.ts; aquí solo se aplican y se guardan. */
@Injectable({ providedIn: 'root' })
export class GameStateService {
  private readonly store = inject(PersistenceService);
  private readonly current = signal<Save>(freshSave());
  readonly save = this.current.asReadonly();
  readonly hasSave = signal(false);

  readonly day = computed(() => this.save().day);
  readonly season = computed(() => seasonOf(this.day()));
  readonly jornada = computed(() => jornadaOf(this.day()));
  readonly year = computed(() => yearOf(this.day()));
  readonly toRapa = computed(() => daysToRapa(this.day()));
  /** Es el día de la Rapa y aún no se ha celebrado */
  readonly rapaDay = computed(() => this.toRapa() === 0 && !this.save().rapa.done);
  readonly alerts = computed(() => alertsOf(this.save()));
  /** Los que se conocen: un potro recién nacido no cuenta hasta que alguien lo ve */
  readonly horses = computed(() => this.save().horses.filter((h) => h.seen));
  readonly capacity = computed(() => Math.floor(this.save().parcels * PARCEL_FEEDS));
  readonly grazing = computed(() => grazing(this.save()));
  readonly yearDay = computed(() => this.day() % YEAR);

  constructor() {
    const saved = this.store.load();
    if (!saved) return;
    this.hasSave.set(true);
    this.current.set(repair(saved));
  }

  newGame(name: string): void {
    this.hasSave.set(true);
    this.current.set(freshSave(name.trim().slice(0, 16) || 'Xesteiras'));
    this.store.save(this.current());
  }

  /** Aplica una regla sobre una copia, la publica y la guarda. Devuelve lo que devuelva la regla. */
  change<T>(rule: (s: Save) => T): T {
    const next = structuredClone(this.current());
    const result = rule(next);
    this.current.set(next);
    this.store.save(next);
    return result;
  }
}
