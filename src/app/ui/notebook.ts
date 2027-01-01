import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Detail, DETAILS, DetailService } from '../core/detail.service';
import { GameStateService } from '../core/game-state.service';
import { dateText } from '../data/calendar';
import { COAT_IDS, COATS } from '../data/coats';
import { MILESTONES } from '../data/milestones';
import { GameService } from '../engine/game.service';
import { Sheet } from './sheet';

type Tab = 'bitacora' | 'hitos' | 'capas' | 'guia' | 'ajustes';

@Component({
  selector: 'app-notebook',
  imports: [Sheet],
  template: `
    <app-sheet [heading]="'Cuaderno de ' + state.save().name" (closed)="game.close()">
      <nav>@for (t of tabs; track t.id) { <button [class.main]="tab() === t.id" [attr.aria-pressed]="tab() === t.id" (click)="tab.set(t.id)">{{ t.label }}</button> }</nav>
      @switch (tab()) {
        @case ('bitacora') { @for (d of days(); track d.day) { <h3>{{ d.title }}</h3>@for (l of d.list; track $index) { <p class="entry" [class]="l.tone">{{ l.text }}</p> } } }
        @case ('hitos') { @for (m of milestones(); track m.id) { <section [class.off]="!m.done"><span>{{ m.done ? '★' : '☆' }}</span><div><h3>{{ m.name }}</h3><p>{{ m.note }} · +{{ m.prestige }} de fama</p></div></section> } }
        @case ('capas') {
          <p>Cada potro recibe un gen de su padre y otro de su madre. Un gen puede ir escondido: el crema de un negro ahumado o de un bayo, repetido por los dos lados, da un perla.</p>
          <div class="coats">@for (c of coats; track c.name) { <section><i [style.background]="c.body" [style.borderColor]="c.mane"></i><div><h3>{{ c.name }}</h3><p>×{{ c.value.toLocaleString('es') }}{{ c.rare ? ' · rara' : '' }}</p></div></section> }</div>
        }
        @case ('guia') {
          <p><b>Conducir.</b> WASD o flechas; Espacio es el freno de mano. También vale dejar puesto el ratón o el dedo hacia donde quieras ir. R te devuelve a la pista, H es el claxon y la rueda acerca y aleja.</p>
          <p><b>La ronda.</b> Pasa junto a los globos: así tensas las vallas, ves cómo están y descubres los potros. No es obligatoria, pero a la semana sin mirar empiezan los sustos.</p>
          <p><b>El año.</b> Primavera, partos. Verano 1, monta. Verano 5, A Rapa. En invierno falta hierba.</p>
          <p><b>La sangre.</b> A los dos años, las hijas de tu macho ya crían. Cámbialo antes del verano, desde Manadas o en la Feria.</p>
          <p><b>La fiesta.</b> A Rapa se cobra por entradas. Más caballos, más fama y piezas raras traen más gente.</p>
        }
        @case ('ajustes') {
          <h3>Nivel de detalle</h3>
          @for (d of details; track d.name) { <button class="level" [class.on]="detail.level() === $index" [attr.aria-pressed]="detail.level() === $index" (click)="setDetail($index)"><strong>{{ d.name }}</strong><span>{{ d.note }}</span></button> }
        }
      }
      <footer><button (click)="leave()">Volver a la portada</button><small>Se guarda solo en este navegador</small></footer>
    </app-sheet>
  `,
  styles: `
    nav { display: flex; gap: 6px; flex-wrap: wrap; } nav button { flex: 1 0 auto; padding: 6px 10px; }
    p { font-size: 15px; } .entry { padding: 6px 12px; border-radius: 12px; background: #fbefd8; border-left: 4px solid #cdbb98; font-size: 14px; } .bien { border-color: #7fae5c; } .mal { border-color: #c9624a; }
    section { display: flex; gap: 12px; align-items: center; padding: 9px 14px; border-radius: 16px; background: #fbefd8; } section p { font-size: 14px; color: var(--tenue); } section > span { font-size: 26px; color: #d8932a; } .off { opacity: .65; }
    .coats { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px; } i { width: 34px; height: 34px; border-radius: 12px; border: 6px solid; flex: none; }
    .level { display: grid; gap: 2px; padding: 11px 16px; border-radius: 16px; background: #fbefd8; text-align: left; } .level span { font-size: 14px; font-weight: 600; color: var(--tenue); } .level.on { box-shadow: inset 0 0 0 3px #a34f1d; }
    footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; } small { color: var(--tenue); text-align: right; }
  `,
})
export class Notebook {
  protected readonly state = inject(GameStateService);
  protected readonly game = inject(GameService);
  protected readonly detail = inject(DetailService);
  private readonly router = inject(Router);
  protected readonly details = DETAILS;
  protected readonly tab = signal<Tab>('bitacora');
  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'bitacora', label: 'Bitácora' }, { id: 'hitos', label: 'Hitos' }, { id: 'capas', label: 'Capas' }, { id: 'guia', label: 'Guía' }, { id: 'ajustes', label: 'Ajustes' },
  ];
  protected readonly coats = COAT_IDS.map((id) => COATS[id]);
  protected readonly milestones = computed(() => MILESTONES.map((m) => ({ ...m, done: this.state.save().milestones.includes(m.id) })));
  protected readonly days = computed(() => {
    const days = new Map<number, { text: string; tone: string }[]>();
    for (const l of [...this.state.save().log].reverse()) days.set(l.day, [...(days.get(l.day) ?? []), l]);
    return [...days].map(([day, list]) => ({ day, title: dateText(day), list }));
  });

  protected setDetail(level: number): void {
    this.detail.set(level as Detail);
  }

  protected leave(): void {
    this.router.navigateByUrl('/');
  }
}
