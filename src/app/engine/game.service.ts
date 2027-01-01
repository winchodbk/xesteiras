import { computed, effect, inject, Injectable, Injector, signal, untracked } from '@angular/core';
import { AudioService } from '../core/audio.service';
import { DetailService } from '../core/detail.service';
import { GameStateService } from '../core/game-state.service';
import { starsOf } from '../core/genetics';
import * as rules from '../core/rules';
import { ToastService } from '../core/toast.service';
import { jornadaOf, seasonOf, TIMBER, YEAR } from '../data/calendar';
import { centerOf, CURRO, FRAGA, HOME, perimeter, Spot, SUMMIT, refuge } from '../data/map';
import { Jeep } from './drive';
import { InputService } from './input.service';
import { Grove } from './grove';
import { forgetHorses } from './models/horse';
import { setDetail } from './models/paint';
import { PALETTES } from './models/season';
import { Roundup } from './roundup';
import { Chase, Wanderer } from './wanderer';
import { SceneService, View } from './scene.service';
import { altitude, ground, nearestTrack, Surface } from './terrain';
import { Checkpoint, World } from './world';

export type Panel = 'nada' | 'manada' | 'cuidados' | 'feria' | 'mapa' | 'cuaderno' | 'ajustes' | 'madera' | 'rapa' | 'fuga' | 'extraviado' | 'ayuda';
export type Mode = 'coche' | 'rapa' | 'curro' | 'arreo';

const near = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const advice = (n: number) => (n === 1 ? 'La flecha oscura señala al caballo; la naranja, al portillo. Rodéalo y tráelo.' : 'La flecha oscura señala a los caballos; la naranja, al portillo. Rodéalos y tráelos.');
const AFOOT = 'Bajar a por él';
/** Segundos que tarda en pasar la noche */
const NIGHT = 2.2;

/** Une la partida con el motor: qué se maneja, qué se puede hacer y qué pasa al cambiar de jornada */
@Injectable()
export class GameService {
  private readonly state = inject(GameStateService);
  private readonly view = inject(SceneService);
  private readonly input = inject(InputService);
  private readonly toast = inject(ToastService);
  private readonly audio = inject(AudioService);
  private readonly detail = inject(DetailService);
  private readonly injector = inject(Injector);

  readonly panel = signal<Panel>('nada');
  readonly mode = signal<Mode>('coche');
  readonly prompt = signal<string | null>(null);
  readonly curtain = signal(false);
  /** Está pasando la noche: no se puede tocar nada */
  readonly passing = signal(false);
  readonly dash = signal<{ speed: number; slope: number; altitude: number; low: boolean; surface: Surface }>({ speed: 0, slope: 0, altitude: 0, low: false, surface: 'pista' });
  /** Posiciones para el mapa, unas pocas veces por segundo */
  readonly chart = signal<{ x: number; z: number; yaw: number; horses: Spot[] }>({ x: 0, z: 0, yaw: 0, horses: [] });
  readonly roundup = signal<{ left: number; inside: number; total: number; ready: boolean } | null>(null);
  /** El arreo de un extraviado: susto de 0 a 1, espantadas y lo que falta hasta el portillo */
  readonly chase = signal<Chase | null>(null);
  readonly selected = signal<number | null>(null);
  /** Manadas miradas hoy; las vallas ya lo llevan en la partida */
  private readonly visited = signal<number[]>([]);
  readonly round = computed(() => {
    const s = this.state.save();
    const edges = Object.values(s.fence).filter((f) => f.seen === s.day).length;
    return { done: edges + this.visited().length, total: Object.keys(s.fence).length + s.herds.length };
  });

  private world!: World;
  private jeep!: Jeep;
  private grove!: Grove;
  private drive?: Roundup;
  private stray!: Wanderer;
  private hour = 9;
  private night = -1;
  private turned = false;
  private lost = false;
  private finger: (Spot & { since: number; moved: boolean; touch: boolean }) | null = null;
  private clock = 0;
  private dust = 0;
  private trip?: () => void;

  /** Arranca el motor en un lienzo. Devuelve la función que lo apaga. */
  start(canvas: HTMLCanvasElement): () => void {
    const level = this.detail.level();
    setDetail(level);
    forgetHorses();
    const before = this.jeep;
    this.world = new World();
    this.jeep = new Jeep();
    if (before) this.jeep.place(before.x, before.z, before.yaw);
    this.chart.set({ x: this.jeep.x, z: this.jeep.z, yaw: this.jeep.yaw, horses: [] });
    this.grove = new Grove();
    this.stray = new Wanderer();
    this.world.scene.add(this.jeep.root, this.grove.root, this.stray.root);
    this.chase.set(null);
    this.mode.set('coche');
    this.drive = undefined;
    this.roundup.set(null);
    const s = this.state.save();
    this.world.dress(seasonOf(s.day).id);
    this.view.follow(this.jeep, this.jeep.yaw, 'coche', 1, 0, true);
    const stopWatch = effect(() => {
      const save = this.state.save();
      untracked(() => {
        this.world.sync(save);
        this.stray.sync(save);
        this.jeep.barriers = this.world.barriers;
        this.grove.sync(seasonOf(save.day).id, save.woods);
        this.jeep.trunks = this.grove.trunks;
      });
    }, { manualCleanup: true, injector: this.injector });
    const stopInput = this.input.listen(canvas, {
      key: (code) => this.key(code),
      down: (x, z, touch) => (this.finger = { x, z, since: performance.now(), moved: false, touch }),
      drag: (x, z) => {
        if (!this.finger) return;
        if (Math.hypot(x - this.finger.x, z - this.finger.z) > 12) this.finger.moved = true;
        this.finger.x = x;
        this.finger.z = z;
      },
      up: (x, y, held) => {
        const tap = this.finger && !this.finger.moved && held < 0.3;
        this.finger = null;
        if (tap) this.tap(x, y);
      },
      zoom: (f) => this.view.zoomBy(f),
    });
    const stopLoop = this.view.start(canvas, level, (dt) => this.frame(dt), () => {
      if (this.detail.relax()) this.toast.show('He bajado el nivel de detalle para que vaya fluido. Se cambia en el botón de Calidad.');
    });
    if (s.escape) this.panel.set('fuga');
    else if (s.lost?.caught) this.panel.set('extraviado');
    else if (this.state.rapaDay()) this.openRapa();
    return () => {
      stopLoop();
      stopInput();
      stopWatch.destroy();
      this.audio.motor(null);
      this.audio.party = false;
    };
  }

  // --- Bucle ---

  private frame(dt: number): void {
    const mode = this.mode();
    const free = this.panel() === 'nada' && !this.passing() && !this.curtain();
    const save = this.state.save();
    this.clock += dt;
    // La luz cae despacio mientras se juega, pero la jornada no pasa sola
    if (this.night >= 0) this.sleep(dt);
    else if (this.hour < 18.6) this.hour += dt / 45;

    const keys = free ? this.input.direction() : null;
    const stick = free && !keys ? this.input.stick : null;
    const dir = keys ?? stick;
    if (mode === 'coche') this.steer(dt, free, keys, stick, save.weather === 'lluvia' || save.weather === 'nieve');
    else this.audio.motor(null);
    this.grove.update(dt);
    if (mode === 'rapa' && this.drive) this.arrear(dt, dir);
    if (mode === 'arreo') this.lead(dt, dir);
    else this.track(dt);

    const focus = this.focus();
    const scare = mode === 'coche' ? { x: this.jeep.x, z: this.jeep.z, speed: this.jeep.speed } : null;
    this.world.herds.update(dt, scare, focus, this.view.distance);
    const chosen = this.selected() === null ? undefined : this.world.herds.walkers.find((w) => w.id === this.selected());
    this.world.select(chosen ? { x: chosen.x, z: chosen.z, size: chosen.foal ? 0.8 : 1.25 } : null);
    const door = this.stray.gate;
    this.world.showMarks(mode === 'coche' ? this.pending() : mode === 'arreo' && door ? [{ id: 'portillo', kind: 'perdido', ...door.mid }] : [], dt);
    this.world.light.update(this.hour, save.weather, focus, this.view.distance, dt);
    this.world.air.update(dt, save.weather, Math.max(0, 1 - Math.abs(this.hour - 8) / 3), focus);

    // La cámara acompaña al coche con pereza y mira al norte en lo demás
    const looks: Record<Mode, View> = { coche: 'coche', rapa: 'rapa', curro: 'curro', arreo: 'arreo' };
    const back = mode === 'coche' && this.jeep.forward < -0.5;
    this.view.follow(focus, mode === 'coche' ? (back ? this.view.yaw : this.jeep.yaw) : Math.PI, looks[mode], mode === 'coche' ? 0.25 + Math.min(1.25, this.jeep.speed * 0.16) : 2, dt);
    this.view.render(this.world.scene);
    if (this.clock > 0.2) this.report();
  }

  /** A quién sigue la cámara */
  private focus(): Spot & { y: number } {
    const mode = this.mode();
    if (mode === 'coche') {
      // Mira un poco por delante, para ver venir las curvas
      const lead = this.jeep.forward * 0.55;
      return { x: this.jeep.x + Math.sin(this.jeep.yaw) * lead, y: this.jeep.y, z: this.jeep.z + Math.cos(this.jeep.yaw) * lead };
    }
    if (mode === 'arreo') {
      // Entre el besteiro y el caballo, para no perder a ninguno
      const { me, target: horse } = this.stray;
      const k = Math.min(0.5, 9 / Math.max(1, near(me, horse)));
      const at = { x: me.x + (horse.x - me.x) * k, z: me.z + (horse.z - me.z) * k };
      return { ...at, y: ground(at.x, at.z) };
    }
    const at = mode === 'rapa' ? { x: 70 + ((this.drive?.x ?? 70) - 70) * 0.55, z: -74 + ((this.drive?.z ?? -74) + 74) * 0.75 } : { x: CURRO.x, z: CURRO.z };
    return { ...at, y: ground(at.x, at.z) };
  }

  /** Lo que refresca la interfaz, unas pocas veces por segundo */
  private report(): void {
    this.clock = 0;
    const { jeep } = this;
    const mode = this.mode();
    const slope = Math.round(jeep.slope * 100 * Math.sign(jeep.forward || 1));
    this.dash.set({ speed: Math.round(jeep.speed * 4.2), slope, altitude: altitude(jeep.x, jeep.z), low: Math.abs(jeep.slope) > 0.3 && Math.abs(jeep.forward) < 6, surface: jeep.surface });
    this.chart.set({ x: jeep.x, z: jeep.z, yaw: jeep.yaw, horses: this.world.herds.walkers.filter((w) => !w.foal).map(({ x, z }) => ({ x, z })) });
    if (this.drive) this.roundup.set({ left: Math.ceil(this.drive.left), inside: this.drive.inside.length, total: this.drive.total, ready: this.drive.rest <= 0 });
    this.chase.set(mode === 'arreo' ? this.stray.state : null);
    if (mode === 'coche') {
      this.look();
      this.prompt.set(this.stray.reachable(jeep) ? AFOOT : near(jeep, FRAGA) < FRAGA.radius + 3 ? 'Ver los rodales' : this.state.rapaDay() && near(jeep, CURRO) < 20 ? 'Empezar A Rapa' : null);
    } else this.prompt.set(null);
  }

  // --- Al volante ---

  private steer(dt: number, free: boolean, dir: Spot | null, stick: Spot | null, wet: boolean): void {
    const { jeep } = this;
    let gas = dir ? -dir.z : 0;
    let turn = dir ? dir.x : 0;
    if (dir) {
      gas = Math.sign(gas);
      turn = Math.sign(turn);
    }
    if (stick) {
      // Palanca: arriba acelera y a los lados gira sin soltar gas; hacia abajo frena y da marcha atrás
      const push = Math.hypot(stick.x, stick.z);
      const back = stick.z > push * 0.5;
      gas = back ? -push : push * Math.max(0.45, -stick.z / push);
      turn = Math.sign(stick.x) * Math.abs(stick.x) ** 1.3;
    }
    // Con el ratón puesto, el coche va hacia allí; con el dedo se conduce desde la palanca
    if (!dir && !stick && free && this.finger && !this.finger.touch && performance.now() - this.finger.since > 160) {
      const goal = this.view.groundAt(this.finger.x, this.finger.z, jeep.y);
      if (goal) {
        const d = near(goal, jeep);
        const off = Math.atan2(goal.x - jeep.x, goal.z - jeep.z) - jeep.yaw;
        const a = Math.atan2(Math.sin(off), Math.cos(off));
        const behind = Math.abs(a) > 2.1 && d < 11;
        gas = d < 1.8 ? 0 : behind ? -0.8 : Math.min(1, 0.35 + d / 12);
        turn = behind ? 0 : Math.max(-1, Math.min(1, -a * 1.7));
      }
    }
    jeep.update(dt, { gas: free ? gas : 0, steer: turn, brake: free && this.input.brake }, wet);
    this.audio.motor(free ? Math.min(1, Math.abs(jeep.forward) / 13 + Math.abs(gas) * 0.3) : null);
    if (jeep.bump > 2.5) this.audio.play('golpe');
    jeep.bump = 0;
    // Polvo en seco, salpicaduras en mojado; más cuando derrapa
    this.dust += dt * (jeep.surface === 'asfalto' ? 0 : Math.min(1, jeep.speed / 8) * 13 + Math.min(12, Math.abs(jeep.side) * 9));
    if (this.dust < 1 || jeep.speed < 1.5) return;
    this.dust = 0;
    const side = Math.random() < 0.5 ? 0.6 : -0.6;
    const sin = Math.sin(jeep.yaw);
    const cos = Math.cos(jeep.yaw);
    const look = PALETTES[this.state.season().id];
    this.world.air.puff(jeep.x - sin * 1.3 + cos * side, jeep.z - cos * 1.3 - sin * side, jeep.surface === 'pista' ? look.track[2] : look.blots[1], wet ? 0.55 : 0.8 + Math.abs(jeep.side) * 0.12, -sin * 0.8, -cos * 0.8);
  }

  /** Lo que queda por mirar hoy */
  private pending(): Checkpoint[] {
    const s = this.state.save();
    const visited = this.visited();
    return [
      ...perimeter(s.parcels).filter((e) => s.fence[e.id] && s.fence[e.id].seen !== s.day).map((e) => ({ id: e.id, kind: 'valla' as const, ...e.mid })),
      ...s.herds.filter((m) => !visited.includes(m.id) && s.horses.some((h) => h.herd === m.id)).map((m) => ({ id: `m${m.id}`, kind: 'manada' as const, ...pos(this.world.herds.centerOf(m.id)) })),
    ];
  }

  /** La ronda es pasar cerca: de cada valla y de cada manada */
  private look(): void {
    if (this.passing()) return;
    for (const p of this.pending()) {
      if (p.kind === 'valla') {
        if (near(p, this.jeep) > 8) continue;
        this.state.change((s) => rules.inspectFence(s, p.id));
        this.audio.play('visto');
        const f = this.state.save().fence[p.id];
        const { name } = perimeter(this.state.save().parcels).find((e) => e.id === p.id)!;
        this.toast.show(f.health < rules.WEAK ? `Valla de la ${name}: está floja. Refuérzala en Cuidados.` : `Valla de la ${name}: ${f.health > 75 ? 'firme' : 'aguanta'}.`);
      } else if (this.world.herds.close(+p.id.slice(1), this.jeep, 11)) this.visit(+p.id.slice(1));
      else continue;
      const { done, total } = this.round();
      if (done === total) this.toast.show('Ronda completa. El monte, en orden.');
      return;
    }
  }

  private visit(herd: number): void {
    this.visited.update((v) => [...v, herd]);
    const found = this.state.change((s) => rules.visitHerd(s, herd));
    this.audio.play(found.length ? 'nacer' : 'relincho');
    if (!found.length) this.toast.show('La manada está tranquila.');
    for (const h of found) this.toast.show(`¡Ha nacido ${h.name}! ${'★'.repeat(starsOf(h))}`);
  }

  /** El vecino mira por ti lo que quede */
  hire(): void {
    const before = this.state.save().horses.filter((h) => !h.seen).length;
    if (!this.state.change(rules.hireRound)) return;
    this.visited.set(this.state.save().herds.map((m) => m.id));
    this.audio.play(before ? 'nacer' : 'visto');
    this.toast.show(before ? `El vecino vio ${before === 1 ? 'un potro nuevo' : `${before} potros nuevos`}.` : 'El vecino dice que todo está en orden.');
  }

  // --- Extraviados ---

  /** Con el coche: se oye, se ven las huellas y, si te echas encima, se espanta */
  private track(dt: number): void {
    const free = this.mode() === 'coche' && !this.passing();
    const what = this.stray.graze(dt, free ? this.jeep : null);
    if (what === 'relincho') this.audio.play('relincho', Math.min(1, near(this.stray.horse, this.jeep) / 62));
    else if (what && what !== 'dentro') this.spooked(what, 'Lo has espantado con el coche. Para antes y baja a pie.');
  }

  private spooked(what: 'susto' | 'huida', text: string): void {
    this.audio.play('relincho');
    if (what === 'susto') {
      this.toast.show(text);
      return;
    }
    if (this.mode() === 'arreo' && this.state.save().escape) {
      this.toast.show('Se han desperdigado por el monte. Habrá que llamar a los vecinos.');
      this.settle(true);
      return;
    }
    this.toast.show('Se ha perdido monte adentro. Mañana volverá a asomar.');
    const away = () => this.state.change((s) => s.lost && (s.lost.away = s.day));
    if (this.mode() === 'arreo') this.ashore(away);
    else away();
  }

  private afoot(): void {
    const { door } = this.stray;
    if (door) this.herd(() => this.stray.begin(this.jeep, door), 'Ponte detrás y llévalo con calma hacia el portillo.');
  }

  /** Sale a pie a por los que se han escapado */
  seek(): void {
    const s = this.state.save();
    const edge = perimeter(s.parcels).find((e) => e.id === s.escape?.edge);
    if (!edge || this.mode() !== 'coche') return;
    this.panel.set('nada');
    this.herd(() => {
      const at = refuge(s.parcels, edge, s.day);
      const gone = this.world.herds.walkers.filter((w) => w.stray);
      gone.forEach((w, i) => Object.assign(w, { x: at.x + Math.sin(i * 2.1) * 1.8, z: at.z + Math.cos(i * 2.1) * 1.8, speed: 0 }));
      // Se llega por la pista, junto a la valla rota
      const t = nearestTrack(edge.mid.x + edge.out.x * 3, edge.mid.z + edge.out.z * 3);
      this.jeep.place(t.x, t.z, t.yaw);
      this.stray.begin(this.jeep, edge, gone);
    }, advice(s.escape!.horses.length));
  }

  private herd(begin: () => void, text: string): void {
    this.selected.set(null);
    this.fade(() => {
      begin();
      this.mode.set('arreo');
      this.openDoor(this.stray.gate!.id);
      this.snap();
      this.toast.show(text);
    });
  }

  /** Cuenta los fugados que han vuelto. Si falta alguno, hay que decidir otra vez. */
  private settle(spooked: boolean): void {
    const ids = this.stray.returned;
    this.ashore(() => {
      const done = this.state.change((s) => rules.bringBack(s, ids, spooked));
      if (done) this.toast.show('Todos dentro y la valla, rehecha. La jornada sigue.');
      else this.panel.set('fuga');
    });
  }

  private openDoor(id: string | null): void {
    this.world.door = id;
    this.world.sync(this.state.save());
  }

  private lead(dt: number, dir: Spot | null): void {
    if (this.curtain()) return;
    const what = this.stray.update(dt, this.walkTo(dir, this.stray.me));
    if (what === 'dentro') {
      this.audio.play('fiesta');
      if (this.state.save().escape) {
        this.settle(false);
        return;
      }
      this.ashore(() => {
        this.state.change((s) => s.lost && (s.lost.caught = true));
        this.panel.set('extraviado');
      });
    } else if (what && what !== 'relincho') this.spooked(what, 'Demasiado cerca: se ha espantado. Dale aire.');
  }

  /** Lo deja por ahora */
  quit(): void {
    if (this.state.save().escape) this.settle(false);
    else this.ashore();
  }

  /** De vuelta al coche */
  private ashore(then?: () => void): void {
    if (this.mode() !== 'arreo') return;
    this.fade(() => {
      this.stray.end();
      this.openDoor(null);
      this.mode.set('coche');
      this.chase.set(null);
      then?.();
      this.snap();
    });
  }

  keepLost(): void {
    const { horse } = this.state.save().lost!;
    this.state.change(rules.keepLost);
    this.audio.play('nacer');
    this.toast.show(`${horse.name} ya es de la manada. Necesita comer y desparasitarse.`);
    this.panel.set('nada');
  }

  returnLost(): void {
    const got = this.state.change(rules.returnLost);
    this.audio.play(got ? 'moneda' : 'relincho');
    if (got) this.toast.show(`El dueño te da ${got} € y corre la voz: +2 de fama.`);
    this.panel.set('nada');
  }

  // --- A pie ---

  /** Hacia dónde andar: teclado (arriba es el norte) o dedo */
  private walkTo(dir: Spot | null, me: Spot): Spot | null {
    if (dir) return dir;
    if (!this.finger || this.panel() !== 'nada' || performance.now() - this.finger.since < 160) return null;
    const goal = this.view.groundAt(this.finger.x, this.finger.z, ground(me.x, me.z));
    if (!goal) return null;
    const d = near(goal, me);
    return d < 0.6 ? null : { x: (goal.x - me.x) / d, z: (goal.z - me.z) / d };
  }

  // --- Gestos ---

  private tap(x: number, y: number): void {
    if (this.passing() || this.curtain()) return;
    const mode = this.mode();
    if (mode !== 'coche') return;
    if (this.panel() !== 'nada' && this.panel() !== 'manada') return;
    // El caballo más cercano al dedo, con margen para no exigir puntería
    let best: number | null = null;
    let gap = 46;
    for (const w of this.world.herds.walkers) {
      if (!w.model.root.visible) continue;
      const d = this.view.gapOnScreen({ x: w.x, y: ground(w.x, w.z) + 0.8, z: w.z }, x, y);
      if (d < gap) {
        gap = d;
        best = w.id;
      }
    }
    if (best !== null && !this.state.save().horses.find((h) => h.id === best)?.seen) best = null;
    this.selected.set(best);
    if (best !== null) this.panel.set('manada');
    else if (this.panel() === 'manada') this.panel.set('nada');
  }

  private key(code: string): void {
    if (this.passing() || this.curtain()) return;
    if (code === 'KeyM') this.audio.toggle();
    else if (this.mode() === 'rapa') {
      if (code === 'Space' || code === 'KeyE') this.yell();
    } else if (this.mode() === 'arreo') {
      if (code === 'Space' || code === 'KeyE') this.yell();
      else if (code === 'Escape') this.quit();
    } else if (code === 'Escape') {
      if (this.panel() !== 'nada') this.close();
    } else if (code === 'KeyE') this.act();
    else if (code === 'KeyC') this.toggle('cuaderno');
    else if (code === 'KeyG') this.toggle('manada');
    else if (code === 'KeyT') this.toggle('mapa');
    else if (code === 'KeyN') this.next();
    else if (code === 'KeyH') this.honk();
    else if (code === 'KeyR') this.recover();
  }

  act(): void {
    if (this.panel() !== 'nada') return;
    if (this.prompt() === AFOOT) this.afoot();
    else if (this.prompt() === 'Ver los rodales') this.toggle('madera');
    else if (this.prompt()) this.openRapa();
  }

  toggle(panel: Panel): void {
    if (this.passing() || this.curtain() || this.mode() !== 'coche' || this.panel() === 'fuga' || this.panel() === 'extraviado') return;
    if (panel !== 'manada') this.selected.set(null);
    this.panel.set(this.panel() === panel ? 'nada' : panel);
  }

  /** Cierra lo que haya abierto, salvo lo que no se puede esquivar */
  close(): void {
    if (this.panel() === 'fuga' || this.panel() === 'extraviado' || this.mode() === 'curro') return;
    this.selected.set(null);
    this.panel.set('nada');
  }

  private honk(): void {
    if (this.mode() !== 'coche') return;
    this.audio.play('claxon');
  }

  /** Devuelve el coche a la pista más cercana */
  recover(): void {
    if (this.mode() !== 'coche') return;
    this.close();
    this.fade(() => {
      const t = nearestTrack(this.jeep.x, this.jeep.z);
      this.jeep.place(t.x, t.z, t.yaw);
      this.snap();
    });
  }

  travel(to: 'casa' | 'cumbre' | 'curro' | 'fraga' | number): void {
    this.close();
    if (this.mode() !== 'coche') return;
    this.fade(() => {
      const at = to === 'casa' || to === 'curro' || to === 'fraga' ? HOME : to === 'cumbre' ? SUMMIT : centerOf(to);
      // A la fraga se llega de frente, para ver todos los rodales
      const t = to === 'fraga' ? { x: FRAGA.x, z: FRAGA.z + 13.5, yaw: Math.PI } : to === 'casa' || to === 'curro' ? HOME : nearestTrack(at.x, at.z);
      this.jeep.place(t.x, t.z, t.yaw);
      this.snap();
    });
  }

  private snap(): void {
    this.view.follow(this.focus(), this.mode() === 'coche' ? this.jeep.yaw : Math.PI, this.mode(), 1, 0, true);
  }

  /** Funde a crema, hace el cambio y vuelve */
  private fade(change: () => void): void {
    if (this.curtain()) return;
    this.curtain.set(true);
    this.trip = change;
    setTimeout(() => {
      this.trip?.();
      this.trip = undefined;
      this.curtain.set(false);
    }, 380);
  }

  // --- Madera ---

  /** Acepta la oferta del maderista por un rodal */
  sellStand(i: number): void {
    const got = this.state.change((s) => rules.sellStand(s, i));
    if (!got) return;
    this.audio.play('cae');
    this.toast.show(`La cuadrilla corta el rodal: +${got} €.`);
  }

  // --- Jornadas ---

  /** El botón grande. Si hay algo que no puede esperar, lleva a ello. */
  next(): void {
    if (this.passing() || this.curtain() || this.mode() !== 'coche') return;
    if (this.state.save().escape) this.panel.set('fuga');
    else if (this.state.save().lost?.caught) this.panel.set('extraviado');
    else if (this.state.rapaDay()) this.openRapa();
    else this.dusk(false);
  }

  /** Rehace la valla rota y se lleva por delante la jornada */
  repair(): void {
    this.panel.set('nada');
    this.dusk(true);
  }

  private dusk(lost: boolean): void {
    this.selected.set(null);
    this.panel.set('nada');
    this.lost = lost;
    this.turned = false;
    this.night = 0;
    this.passing.set(true);
  }

  /** Anochece, cambia la jornada y amanece */
  private sleep(dt: number): void {
    this.night += dt / NIGHT;
    const t = Math.min(1, this.night);
    if (t < 0.5) this.hour += (24.5 - this.hour) * Math.min(1, dt * 5);
    else {
      if (!this.turned) this.turn();
      this.hour = 4.5 + (t - 0.5) * 2 * 4;
    }
    if (this.night < 1) return;
    this.night = -1;
    this.hour = 8.5;
    this.passing.set(false);
    const s = this.state.save();
    if (s.escape) {
      this.audio.play('aviso');
      this.panel.set('fuga');
    } else if (this.state.rapaDay()) this.openRapa();
    // El maderista se presenta el primer día; luego espera a que se le busque
    else if (s.timber && s.day % YEAR === TIMBER.from) this.panel.set('madera');
  }

  private turn(): void {
    this.turned = true;
    this.visited.set([]);
    this.state.change((s) => (this.lost ? rules.repairEscape(s) : rules.nextDay(s)));
    const s = this.state.save();
    this.audio.play('jornada');
    const fresh = s.log.slice(-6).filter((l) => l.day === s.day);
    for (const l of fresh.filter((e) => e.tone !== 'info').slice(-2)) this.toast.show(l.text);
    const season = seasonOf(s.day);
    if (jornadaOf(s.day) === 1) {
      this.world.dress(season.id);
      this.toast.show(`${season.name}. ${season.note}`);
    }
  }

  // --- A Rapa ---

  private openRapa(): void {
    this.audio.party = true;
    this.selected.set(null);
    // Si se recarga a media fiesta, los caballos siguen en el curro
    if (this.state.save().rapa.penned) this.gather();
    this.panel.set('rapa');
  }

  startRoundup(): void {
    this.panel.set('nada');
    this.fade(() => {
      this.mode.set('rapa');
      this.drive = new Roundup(this.world.herds, () => this.audio.play('visto'));
      this.world.dynamic.add(this.drive.root);
      this.snap();
    });
  }

  private arrear(dt: number, dir: Spot | null): void {
    const drive = this.drive!;
    drive.update(dt, this.walkTo(dir, drive));
    if (!drive.over) return;
    const ids = drive.inside;
    this.drive = undefined;
    this.roundup.set(null);
    this.finish(ids, () => this.world.dynamic.remove(drive.root));
  }

  yell(): void {
    if (this.mode() === 'arreo' ? this.stray.yell() : this.drive?.yell()) this.audio.play('grito');
  }

  /** Los vecinos arrean por ti: juntan a más o menos dos de cada tres */
  delegate(): void {
    const { horses } = this.state.save();
    const ids = [...horses].sort(() => Math.random() - 0.5).slice(0, Math.ceil(horses.length * (0.55 + Math.random() * 0.2))).map((h) => h.id);
    this.panel.set('nada');
    this.finish(ids, () => undefined);
  }

  private finish(ids: number[], clean: () => void): void {
    this.state.change((s) => rules.pen(s, ids));
    this.audio.play('fiesta');
    this.fade(() => {
      clean();
      this.gather();
      this.panel.set('rapa');
    });
  }

  /** Cada uno a su sitio: los juntados, en el curro; los demás, sueltos */
  private gather(): void {
    const inside = this.state.save().rapa.penned ?? [];
    this.mode.set('curro');
    for (const w of this.world.herds.walkers) {
      w.held = inside.includes(w.id);
      if (!w.held) continue;
      const a = w.id * 2.4;
      const r = 1.2 + ((w.id * 7) % 50) / 10;
      Object.assign(w, { x: CURRO.x + Math.sin(a) * r, z: CURRO.z + Math.cos(a) * r, speed: 0, grazing: false });
    }
    this.snap();
  }

  /** Cierra la fiesta con las ventas elegidas */
  endRapa(ids: number[]): void {
    const total = this.state.change((s) => rules.finishRapa(s, ids));
    this.audio.play(total ? 'moneda' : 'relincho');
    this.toast.show(total ? `Trato hecho: +${total} €. Los demás, de vuelta al monte.` : 'Todos de vuelta al monte.');
    this.audio.party = false;
    this.panel.set('nada');
    this.fade(() => {
      for (const w of this.world.herds.walkers) {
        if (!w.held) continue;
        const at = centerOf(this.state.save().herds.find((m) => m.id === w.herd)?.parcel ?? 0);
        Object.assign(w, { held: false, wait: 0, x: at.x + (Math.random() - 0.5) * 18, z: at.z + (Math.random() - 0.5) * 18 });
      }
      this.mode.set('coche');
      this.snap();
    });
  }
}

const pos = ({ x, z }: Spot): Spot => ({ x, z });
