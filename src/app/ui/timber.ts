import { Component, computed, inject } from '@angular/core';
import { AudioService } from '../core/audio.service';
import { GameStateService } from '../core/game-state.service';
import { Species } from '../core/models';
import { isRipe, plantStand, standValue, timberOffer } from '../core/rules';
import { ToastService } from '../core/toast.service';
import { TIMBER, YEAR } from '../data/calendar';
import { SPECIES, SPECIES_IDS } from '../data/map';
import { GameService } from '../engine/game.service';
import { Sheet } from './sheet';

const plural = (n: number) => `${n} ${n === 1 ? 'año' : 'años'}`;

/** Los rodales: lo que ofrece el maderista cada otoño y qué plantar después */
@Component({
  selector: 'app-timber',
  imports: [Sheet],
  template: `
    <app-sheet heading="Madera" [note]="note()" (closed)="game.close()">
      @if (prices(); as list) {
        <p class="prices">Este año paga @for (p of list; track p.name) { <span [class.up]="p.diff > 4" [class.down]="p.diff < -4">{{ p.name }} {{ p.diff > 0 ? '+' : '' }}{{ p.diff }} %</span> }</p>
      }
      @for (w of stands(); track w.i) {
        <section>
          <div><h3>{{ w.title }}</h3><p>{{ w.text }}</p>@if (w.kind) { <i><b [style.width.%]="w.grown" [class.ripe]="w.ripe"></b></i> }</div>
          @if (!w.kind) {
            <nav>@for (k of kinds; track k.id) { <button [disabled]="state.save().money < k.cost" (click)="plant(w.i, k.id)">{{ k.name }}<small>{{ k.cost }} €</small></button> }</nav>
          } @else if (w.offer) { <button class="main" (click)="game.sellStand(w.i)">Vender<small>{{ w.offer }} €</small></button> }
        </section>
      }
      <ul>@for (k of kinds; track k.id) { <li><b>{{ k.name }}</b>: se corta a los {{ k.years }} años y vale unos {{ k.value }} €. Si esperas, gana un {{ k.gain }} % al año durante {{ k.late }} más.</li> }</ul>
    </app-sheet>
  `,
  styles: `
    section { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; justify-content: space-between; padding: 10px 14px; border-radius: 16px; background: #fbefd8; } section > div { flex: 1 1 170px; min-width: 0; } section p { font-size: 14px; color: var(--tenue); }
    button { display: grid; justify-items: center; line-height: 1.2; } section > button { min-width: 108px; } small { font-size: 12px; opacity: .85; }
    nav { display: flex; gap: 6px; } nav button { padding: 6px 12px; font-size: 14px; }
    i { display: block; height: 8px; margin-top: 5px; border-radius: 9px; background: #e8d8bd; overflow: hidden; } i b { display: block; height: 100%; border-radius: 9px; background: #b9a86a; } i .ripe { background: #7fae5c; }
    .prices { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 14px; } .prices span { padding: 2px 10px; border-radius: 10px; background: var(--papel-2); font-weight: 800; } .prices .up { background: #dcebc8; color: #3f6530; } .prices .down { background: #f6d8cd; color: #96351f; }
    ul { margin: 4px 0 0; padding: 0 6px 0 22px; font-size: 13px; color: var(--tenue); }
  `,
})
export class TimberPanel {
  protected readonly state = inject(GameStateService);
  protected readonly game = inject(GameService);
  private readonly audio = inject(AudioService);
  private readonly toast = inject(ToastService);
  protected readonly kinds = SPECIES_IDS.map((id) => ({ id, ...SPECIES[id], gain: Math.round(SPECIES[id].gain * 100) }));
  protected readonly note = computed(() => {
    const s = this.state.save();
    if (s.timber) return `El maderista compra lo maduro y su cuadrilla lo corta. Se va en ${TIMBER.to - (s.day % YEAR)} jornadas; si no vendes, sigue creciendo.`;
    return 'El maderista viene el primer día de cada otoño, si hay algún rodal maduro.';
  });
  protected readonly prices = computed(() => {
    const { timber } = this.state.save();
    return timber && SPECIES_IDS.map((k) => ({ name: SPECIES[k].name, diff: Math.round((timber[k] - 1) * 100) }));
  });
  protected readonly stands = computed(() => {
    const s = this.state.save();
    return s.woods.map((w, i) => {
      const title = w.kind ? `Rodal ${i + 1}: ${SPECIES[w.kind].name.toLowerCase()}` : `Rodal ${i + 1}: sin plantar`;
      if (!w.kind) return { i, kind: w.kind, title, text: 'Elige qué plantar.', grown: 0, ripe: false, offer: 0 };
      const ripe = isRipe(w);
      const need = SPECIES[w.kind].years * YEAR;
      const left = need - w.age;
      const age = Math.floor(w.age / YEAR);
      const text = ripe ? `Maduro, ${plural(age)}. Vale unos ${Math.round(standValue(w) / 5) * 5} €.` : left < YEAR ? `Maduro en ${left} ${left === 1 ? 'jornada' : 'jornadas'}.` : `Le faltan ${(left / YEAR).toLocaleString('es', { maximumFractionDigits: 1 })} años.`;
      return { i, kind: w.kind, title, text, grown: Math.min(100, (w.age / need) * 100), ripe, offer: timberOffer(s, i) };
    });
  });

  protected plant(i: number, kind: Species): void {
    if (!this.state.change((s) => plantStand(s, i, kind))) return;
    this.audio.play('visto');
    this.toast.show(`Plantado de ${SPECIES[kind].name.toLowerCase()}: se podrá cortar en ${plural(SPECIES[kind].years)}.`);
  }
}
