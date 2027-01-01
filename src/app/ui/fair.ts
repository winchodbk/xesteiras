import { Component, computed, inject, signal } from '@angular/core';
import { AudioService } from '../core/audio.service';
import { GameStateService } from '../core/game-state.service';
import { coat } from '../core/genetics';
import { buy } from '../core/rules';
import { ToastService } from '../core/toast.service';
import { SEASON } from '../data/calendar';
import { PARCELS } from '../data/map';
import { GameService } from '../engine/game.service';
import { ageText } from './herd';
import { Portrait, Stars } from './portrait';
import { Sheet } from './sheet';

/** La feria: sangre nueva para la cabaña */
@Component({
  selector: 'app-fair',
  imports: [Portrait, Stars, Sheet],
  template: `
    <app-sheet heading="Feria" [note]="note()" (closed)="game.close()">
      @if (herds().length > 1) {
        <nav aria-label="Manada de destino">Para @for (m of herds(); track m.id) { <button [class.main]="m.id === target()" [attr.aria-pressed]="m.id === target()" (click)="chosen.set(m.id)">{{ m.name }}</button> }</nav>
      }
      @for (o of offers(); track o.horse.id) {
        <section><app-portrait [horse]="o.horse" /><div><h3>{{ o.horse.name }} <app-stars [horse]="o.horse" /></h3><p>{{ o.age }} · {{ o.coat }}@if (o.rare) { <em>rara</em> }</p></div>
          <button [disabled]="state.save().money < o.price" (click)="take($index)">{{ o.horse.sex === 'M' ? 'Traer' : 'Comprar' }}<small>{{ o.price }} €</small></button></section>
      } @empty { <p class="empty">Ya no queda nada. Vuelve la próxima estación.</p> }
      <p class="empty">Un macho comprado manda desde hoy; el anterior se queda de más y puedes venderlo o darle otra manada.</p>
    </app-sheet>
  `,
  styles: `
    section { display: flex; gap: 12px; align-items: center; padding: 9px 12px; border-radius: 18px; background: #fbefd8; } section div { flex: 1; min-width: 0; } section p { font-size: 14px; color: var(--tenue); } app-stars { font-size: 14px; }
    section button { flex: none; display: grid; justify-items: center; line-height: 1.2; } small { font-size: 13px; }
    em { margin-left: 6px; padding: 1px 8px; border-radius: 9px; background: #f7dc9b; color: var(--tinta); font-style: normal; font-size: 12px; }
    nav { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; } nav button { min-height: 38px; padding: 4px 13px; font-size: 14px; } .empty { font-size: 14px; color: var(--tenue); text-align: center; padding: 4px 10px; }
  `,
})
export class FairPanel {
  protected readonly state = inject(GameStateService);
  protected readonly game = inject(GameService);
  private readonly toast = inject(ToastService);
  private readonly audio = inject(AudioService);
  protected readonly chosen = signal<number | null>(null);
  protected readonly herds = computed(() => this.state.save().herds.map((m) => ({ id: m.id, name: PARCELS[m.parcel].name, empty: m.stallion === null })));
  /** Si no se elige, la manada sin macho */
  protected readonly target = computed(() => this.chosen() ?? (this.herds().find((m) => m.empty) ?? this.herds()[0]).id);
  protected readonly note = computed(() => `Cambia cada estación: quedan ${SEASON + 1 - this.state.jornada()} jornadas. Cuanta más fama, mejor género.`);
  protected readonly offers = computed(() => this.state.save().market.map((o) => ({ ...o, age: ageText(o.horse, this.state.day()), coat: coat(o.horse).name.toLowerCase(), rare: coat(o.horse).rare })));

  protected take(i: number): void {
    const { horse } = this.state.save().market[i];
    if (!this.state.change((s) => buy(s, i, this.target()))) return;
    this.audio.play('relincho');
    this.toast.show(`${horse.name} ya está en el monte.`);
  }
}
