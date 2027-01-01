import { Component, computed, inject, signal } from '@angular/core';
import { AudioService } from '../core/audio.service';
import { GameStateService } from '../core/game-state.service';
import { ageOf, coat, coatOdds, isAdult, isFoal, kinship, TOO_CLOSE } from '../core/genetics';
import { Horse } from '../core/models';
import { DEALER, horseById, isStallion, MARES_PER_MALE, moveHorse, pairs, sell, setStallion, siresOf, valueOf } from '../core/rules';
import { ToastService } from '../core/toast.service';
import { YEAR } from '../data/calendar';
import { COATS } from '../data/coats';
import { PARCELS } from '../data/map';
import { GameService } from '../engine/game.service';
import { Portrait, Stars } from './portrait';
import { Sheet } from './sheet';

export function ageText(h: Horse, day: number): string {
  const age = ageOf(h, day);
  const young = h.sex === 'M' ? 'potro' : 'potra';
  if (isFoal(h, day)) return age < 2 ? `${young}, recién nacid${h.sex === 'M' ? 'o' : 'a'}` : `${young}, ${age} jornadas`;
  const years = Math.floor(age / YEAR);
  return `${isAdult(h, day) ? (h.sex === 'M' ? 'macho' : 'yegua') : young}, ${years} ${years === 1 ? 'año' : 'años'}`;
}

/** Manadas y ficha de cada caballo */
@Component({
  selector: 'app-herd',
  imports: [Portrait, Stars, Sheet],
  template: `
    @if (horse(); as h) {
      <app-sheet [heading]="h.name" [note]="card().line" [side]="true" (closed)="game.close()">
        <div class="top"><app-portrait [horse]="h" /><div><app-stars [horse]="h" /><p><b>{{ card().coat }}</b>@if (card().rare) { <em>capa rara</em> }</p><p>{{ card().role }}</p></div></div>
        <dl>
          <div><dt>Carnes</dt><dd><i><b [style.width.%]="h.condition" [class.low]="h.condition < 40"></b></i></dd></div>
          <div><dt>Parásitos</dt><dd><i><b class="bad" [style.width.%]="h.parasites"></b></i></dd></div>
          <div><dt>Padre</dt><dd>{{ card().sire }}</dd></div>
          <div><dt>Madre</dt><dd>{{ card().dam }}</dd></div>
          @if (h.due !== null) { <div><dt>Preñada</dt><dd>{{ h.due <= state.day() + 1 ? 'a punto de parir' : 'pare en ' + (h.due - state.day()) + ' jornadas' }}</dd></div> }
        </dl>
        @if (card().odds.length) {
          <p class="odds">Con {{ card().mate }} daría: @for (o of card().odds; track o.name) { <span [class.rare]="o.rare">{{ o.name }} {{ o.p }} %</span> }</p>
          @if (card().close) { <p class="warn">Son de la misma sangre: el potro saldría flojo.</p> }
        }
        @if (h.inbred > 0) { <p class="warn">Hijo de parientes: pierde casta y vale menos.</p> }
        @if (h.sex === 'M' && card().adult) {
          @for (m of herds(); track m.id) {
            @if (m.stallion?.id !== h.id) { <button (click)="lead(m.id)">{{ card().leads ? 'Cambiar con ' + (m.stallion?.name ?? 'nadie') : 'Que mande' }} en {{ m.name }}{{ kin(h, m.id) }}</button> }
          }
        }
        @if (!card().leads) {
          @for (m of herds(); track m.id) { @if (m.id !== h.herd) { <button (click)="move(m.id)">Llevar a {{ m.name }}</button> } }
          @if (!sure()) { <button (click)="sure.set(true)">Vender al tratante por {{ card().price }} €</button> }
          @else { <button class="main" (click)="trade()">Sí, vender a {{ h.name }} por {{ card().price }} €</button> }
          <small>En la Rapa pagan {{ card().full }} €.</small>
        }
        <button class="link" (click)="game.selected.set(null)">Ver todas las manadas</button>
      </app-sheet>
    } @else {
      <app-sheet heading="Manadas" [note]="state.horses().length + ' caballos en ' + herds().length + (herds().length === 1 ? ' manada' : ' manadas')" (closed)="game.close()">
        @for (m of herds(); track m.id) {
          <h3>{{ m.name }} <small>{{ m.stallion ? 'manda ' + m.stallion.name : 'sin macho' }} · {{ m.mares }} {{ m.mares === 1 ? 'yegua' : 'yeguas' }} para {{ m.sires.length }} {{ m.sires.length === 1 ? 'macho' : 'machos' }}</small></h3>
          @if (m.stallion && m.left) { <p class="warn">{{ m.left }} se {{ m.left === 1 ? 'quedará' : 'quedarán' }} sin cubrir: hace falta un macho adulto por cada {{ perMale }} yeguas.</p> }
          @if (m.close) { <p class="warn">{{ m.close }} {{ m.close === 1 ? 'yegua es hija o hermana' : 'yeguas son hijas o hermanas' }} del macho que {{ m.close === 1 ? 'la' : 'las' }} cubre. Cámbialo antes del verano.</p> }
          <div class="grid">
            @for (h of m.horses; track h.id) {
              <button (click)="game.selected.set(h.id)"><app-portrait [horse]="h" /><span><b>{{ h.name }}{{ h.id === m.stallion?.id ? ' ♛' : m.sires.includes(h.id) ? ' ♂ cubre' : h.sex === 'M' ? ' ♂' : ' ♀' }}</b><app-stars [horse]="h" /><small>{{ coatName(h) }}{{ h.due !== null ? ' · preñada' : '' }}</small></span></button>
            }
          </div>
        }
      </app-sheet>
    }
  `,
  styles: `
    h3 { margin-top: 6px; } h3 small { font-weight: 700; color: var(--tenue); }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 8px; }
    .grid button { display: flex; align-items: center; gap: 9px; padding: 7px; border-radius: 18px; background: #fbefd8; text-align: left; }
    .grid span { display: grid; line-height: 1.25; min-width: 0; } .grid small { color: var(--tenue); font-weight: 600; font-size: 12px; } .grid app-stars { font-size: 14px; }
    .top { display: flex; gap: 13px; align-items: center; } .top app-portrait { width: 76px; height: 76px; } .top app-stars { font-size: 21px; }
    .top p { font-size: 14px; } em { margin-left: 7px; padding: 1px 9px; border-radius: 9px; background: #f7dc9b; font-style: normal; font-size: 12px; }
    dl { margin: 4px 0; display: grid; gap: 5px; font-size: 14px; } dl div { display: grid; grid-template-columns: 82px 1fr; align-items: center; } dt { color: var(--tenue); } dd { margin: 0; }
    dd i { display: block; height: 9px; border-radius: 9px; background: #e8d8bd; overflow: hidden; } dd b { display: block; height: 100%; border-radius: 9px; background: #7fae5c; } dd .low, dd .bad { background: #d98a4a; }
    .odds { font-size: 13px; color: var(--tenue); } .odds span { display: inline-block; margin: 2px 4px 2px 0; padding: 1px 9px; border-radius: 9px; background: var(--papel-2); color: var(--tinta); } .odds .rare { background: #f7dc9b; }
    .warn { font-size: 14px; color: #a33a26; } small { color: var(--tenue); text-align: center; } .link { background: none; text-decoration: underline; font-size: 14px; }
  `,
})
export class HerdPanel {
  protected readonly state = inject(GameStateService);
  protected readonly game = inject(GameService);
  private readonly toast = inject(ToastService);
  private readonly audio = inject(AudioService);
  protected readonly sure = signal(false);
  protected readonly perMale = MARES_PER_MALE;

  protected readonly horse = computed(() => this.state.horses().find((h) => h.id === this.game.selected()));
  protected readonly herds = computed(() => {
    const s = this.state.save();
    return s.herds.map((m) => {
      const stallion = horseById(s, m.stallion);
      const horses = this.state.horses().filter((h) => h.herd === m.id).sort((a, b) => Number(b.id === m.stallion) - Number(a.id === m.stallion) || a.born - b.born);
      const couples = pairs(s, m);
      const close = couples.filter(({ mare, sire }) => sire && kinship(mare, sire) >= TOO_CLOSE).length;
      return { id: m.id, name: PARCELS[m.parcel].name, stallion, horses, close, mares: couples.length, left: couples.filter((c) => !c.sire).length, sires: siresOf(s, m).map((h) => h.id) };
    });
  });
  protected readonly card = computed(() => {
    const h = this.horse()!;
    const s = this.state.save();
    const leads = isStallion(s, h);
    const adult = isAdult(h, s.day);
    const name = (id: number | null) => (id === null ? 'del monte' : (horseById(s, id)?.name ?? 'ya no está'));
    const herd = s.herds.find((m) => m.id === h.herd);
    const couple = herd && pairs(s, herd).find((c) => c.mare.id === h.id);
    // Las que aún no crían se miran con el que manda
    const boss = h.sex === 'F' ? (couple ? couple.sire ?? undefined : horseById(s, herd?.stallion ?? null)) : undefined;
    return {
      line: ageText(h, s.day), coat: coat(h).name, rare: coat(h).rare, leads, adult, sire: name(h.sire), dam: name(h.dam),
      role: leads ? `Manda en ${PARCELS[s.herds.find((m) => m.stallion === h.id)!.parcel].name}` : `Pasta en ${PARCELS[s.herds.find((m) => m.id === h.herd)?.parcel ?? 0].name}`,
      price: Math.round(valueOf(s, h) * DEALER), full: valueOf(s, h),
      mate: boss?.name ?? '', close: kinship(h, boss) >= TOO_CLOSE,
      odds: boss ? coatOdds(h, boss).slice(0, 5).map(([id, p]) => ({ name: COATS[id].name.toLowerCase(), rare: COATS[id].rare, p: Math.max(1, Math.round(p * 100)) })) : [],
    };
  });
  protected readonly coatName = (h: Horse) => coat(h).name;

  /** Aviso de parentesco con las yeguas de una manada */
  protected kin(h: Horse, herd: number): string {
    const n = this.state.horses().filter((o) => o.herd === herd && o.sex === 'F' && kinship(o, h) >= TOO_CLOSE).length;
    return n ? ` (${n} de su sangre)` : '';
  }

  protected lead(herd: number): void {
    const { id, name } = this.horse()!;
    this.state.change((s) => setStallion(s, herd, id));
    this.audio.play('relincho');
    this.toast.show(`${name} tiene nueva manada.`);
  }

  protected move(herd: number): void {
    const { id } = this.horse()!;
    this.state.change((s) => moveHorse(s, id, herd));
    this.audio.play('relincho');
  }

  protected trade(): void {
    const { id, name } = this.horse()!;
    const got = this.state.change((s) => sell(s, [id], DEALER));
    this.sure.set(false);
    this.game.selected.set(null);
    if (!got) return;
    this.audio.play('moneda');
    this.toast.show(`${name}, vendido: +${got} €.`);
  }
}
