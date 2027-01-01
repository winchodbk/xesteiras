import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';
import { GameStateService } from '../core/game-state.service';
import { dateText } from '../data/calendar';
import { COAT_IDS, COATS } from '../data/coats';
import { MILESTONES } from '../data/milestones';
import { GameService } from '../engine/game.service';
import { Quality } from './quality';
import { Sheet } from './sheet';

type Tab = 'bitacora' | 'hitos' | 'capas' | 'guia' | 'ajustes';

@Component({
  selector: 'app-notebook',
  imports: [Quality, Sheet],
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
          <p><b>Conducir.</b> Con la palanca de la pantalla: arriba acelera, a los lados gira y abajo frena y da marcha atrás. También con WASD o flechas; Espacio es el freno de mano. R te devuelve a la pista, H es el claxon y la rueda acerca y aleja.</p>
          <p><b>La ronda.</b> Pasa junto a los globos: así tensas las vallas, ves cómo están y descubres los potros. En el minimapa, los hitos naranjas marcan la valla que falta por mirar. No es obligatoria, pero a la semana sin mirar empiezan los sustos.</p>
          <p><b>El año.</b> Primavera, partos. Verano 1, monta. Verano 5, A Rapa. En invierno falta hierba.</p>
          <p><b>El toxo.</b> Los caballos también lo comen, sobre todo cuando escasea la hierba. Rebrota en primavera; con demasiados caballos, se acaba. En Cuidados ves cuánto queda.</p>
          <p><b>La madera.</b> El primer día del otoño viene el maderista y ofrece por los rodales maduros; su cuadrilla los corta. Luego replanta: el eucalipto crece pronto y vale poco, el pino va a medias y el carballo tarda, pero es el que más vale.</p>
          <p><b>La sangre.</b> A los dos años, las hijas de tu macho ya crían. Cámbialo antes del verano, desde Manadas o en la Feria. Hace falta un macho adulto por cada 20 yeguas: las que pasen se quedan sin cubrir.</p>
          <p><b>Los extraviados.</b> A veces un vecino ve un caballo suelto. Ve a la zona azul del mapa, sigue las huellas y el relincho, para lejos y baja a pie. Llévalo por detrás hasta el portillo: si lo aprietas mucho, se espanta. Si lleva marca, tiene dueño: devolverlo da fama; quedártelo, problemas en la Rapa. Si no la lleva, es sangre nueva. Los tuyos, cuando se escapan, se traen igual.</p>
          <p><b>La fiesta.</b> A Rapa se cobra por entradas. Más caballos, más fama y piezas raras traen más gente.</p>
        }
        @case ('ajustes') {
          <app-quality />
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
    footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; } small { color: var(--tenue); text-align: right; }
  `,
})
export class Notebook {
  protected readonly state = inject(GameStateService);
  protected readonly game = inject(GameService);
  private readonly router = inject(Router);
  readonly start = input<Tab>('bitacora');
  protected readonly tab = linkedSignal(() => this.start());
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

  protected leave(): void {
    this.router.navigateByUrl('/');
  }
}
