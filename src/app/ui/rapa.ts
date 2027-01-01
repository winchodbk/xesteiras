import { Component, computed, inject, signal } from '@angular/core';
import { GameStateService } from '../core/game-state.service';
import { ageOf, coat, isAdult, kinship, starsOf, TOO_CLOSE } from '../core/genetics';
import { Horse } from '../core/models';
import { COST, horseById, isStallion, repairCost, valueOf } from '../core/rules';
import { YEAR, yearOf } from '../data/calendar';
import { perimeter } from '../data/map';
import { GameService } from '../engine/game.service';
import { ageText } from './herd';
import { Portrait, Stars } from './portrait';
import { Sheet } from './sheet';

/** La fiesta: antes del arreo, la invitación; después, la taquilla y la venta */
@Component({
  selector: 'app-rapa',
  imports: [Portrait, Stars, Sheet],
  template: `
    @if (!penned()) {
      <app-sheet [heading]="'A Rapa, año ' + year()" note="Curro de Xesteiras, Cuntis" [closable]="false">
        <p>El monte se llena de gente. Hay que bajar a los caballos al curro: cuantos más entren, más entradas se venden y más podrás ofrecer.</p>
        <ul>
          <li>Ponte <b>detrás</b> de ellos y empújalos hacia el embudo de madera, al norte.</li>
          <li>Muévete con las flechas, WASD o dejando puesto el dedo o el ratón.</li>
          <li><b>¡Eeeh!</b> los espanta de golpe. Úsalo cuando se atasquen, no en medio del grupo.</li>
        </ul>
        <footer><button (click)="game.delegate()">Que arreen los vecinos</button><button class="main" (click)="game.startRoundup()">¡A arrear!</button></footer>
      </app-sheet>
    } @else {
      <app-sheet heading="Curro lleno" [note]="'Entraron ' + list().length + ' de ' + state.save().horses.length + ' caballos. Rapados y desparasitados.'" [closable]="false" [side]="true">
        <p class="gate"><span>{{ state.save().rapa.visitors }} entradas a {{ ticket }} €</span><strong>+{{ state.save().rapa.visitors * ticket }} €</strong></p>
        <div class="quick">
          <button (click)="choose('potros')">Potros machos</button><button (click)="choose('flojos')">Los más flojos</button><button (click)="picked.set([])">Ninguno</button>
        </div>
        @for (r of list(); track r.horse.id) {
          <label [class.on]="picked().includes(r.horse.id)" [class.boss]="r.boss">
            <input type="checkbox" [checked]="picked().includes(r.horse.id)" (change)="toggle(r.horse.id)" />
            <app-portrait [horse]="r.horse" />
            <span><b>{{ r.horse.name }}</b> <app-stars [horse]="r.horse" /><small>{{ r.line }}</small>@for (t of r.tags; track t) { <em [class.rare]="t === 'pieza rara'">{{ t }}</em> }</span>
            <strong>{{ r.price }} €</strong>
          </label>
        }
        <footer><button class="main" (click)="game.endRapa(picked())">{{ picked().length ? 'Vender ' + picked().length + ' por ' + total() + ' €' : 'No vender ninguno' }}</button></footer>
      </app-sheet>
    }
  `,
  styles: `
    ul { margin: 0; padding-left: 20px; display: grid; gap: 6px; font-size: 15px; }
    footer { display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end; } footer .main { min-height: 52px; font-size: 17px; }
    .gate { display: flex; justify-content: space-between; align-items: center; padding: 10px 16px; border-radius: 16px; background: #e3edc8; } .gate strong { font-size: 20px; color: #49703a; }
    .quick { display: flex; flex-wrap: wrap; gap: 6px; } .quick button { min-height: 38px; padding: 4px 13px; font-size: 14px; }
    label { display: flex; align-items: center; gap: 10px; padding: 7px 12px 7px 8px; border-radius: 18px; background: #fbefd8; cursor: pointer; } label.on { box-shadow: inset 0 0 0 3px #a34f1d; }
    label > span { flex: 1; min-width: 0; line-height: 1.3; } label small { display: block; font-size: 12px; color: var(--tenue); } app-portrait { width: 46px; height: 46px; } app-stars { font-size: 13px; }
    input { width: 20px; height: 20px; accent-color: #a34f1d; flex: none; } em { display: inline-block; margin-right: 4px; padding: 0 8px; border-radius: 8px; background: var(--papel-2); font-style: normal; font-size: 11px; } .rare { background: #f7dc9b; }
  `,
})
export class RapaPanel {
  protected readonly state = inject(GameStateService);
  protected readonly game = inject(GameService);
  protected readonly ticket = COST.ticket;
  protected readonly picked = signal<number[]>([]);
  protected readonly penned = computed(() => this.state.save().rapa.penned);
  protected readonly year = computed(() => yearOf(this.state.day()));
  protected readonly list = computed(() => {
    const s = this.state.save();
    const order = (h: Horse) => (isStallion(s, h) ? 3 : h.sex === 'M' ? 0 : ageOf(h, s.day) < YEAR * 2 ? 1 : 2);
    return s.horses
      .filter((h) => this.penned()?.includes(h.id))
      .sort((a, b) => order(a) - order(b) || valueOf(s, b) - valueOf(s, a))
      .map((horse) => {
        const boss = isStallion(s, horse);
        const sire = horseById(s, s.herds.find((m) => m.id === horse.herd)?.stallion ?? null);
        const tags = [
          boss && 'manda en su manada',
          horse.sex === 'M' && !boss && (isAdult(horse, s.day) ? 'macho de más' : 'potro macho'),
          coat(horse).rare && 'pieza rara',
          starsOf(horse) >= 4 && 'gran casta',
          horse.sex === 'F' && kinship(horse, sire) >= TOO_CLOSE && 'misma sangre que su macho',
          horse.due !== null && 'preñada',
        ].filter((t): t is string => !!t);
        return { horse, boss, price: valueOf(s, horse), line: `${ageText(horse, s.day)} · ${coat(horse).name.toLowerCase()}`, tags };
      });
  });
  protected readonly total = computed(() => this.list().reduce((n, r) => n + (this.picked().includes(r.horse.id) ? r.price : 0), 0));

  protected toggle(id: number): void {
    this.picked.update((p) => (p.includes(id) ? p.filter((o) => o !== id) : [...p, id]));
  }

  protected choose(what: 'potros' | 'flojos'): void {
    const free = this.list().filter((r) => !r.boss);
    const some = what === 'potros' ? free.filter((r) => r.horse.sex === 'M') : free.sort((a, b) => a.horse.casta - b.horse.casta).slice(0, Math.ceil(free.length / 4));
    this.picked.update((p) => [...new Set([...p, ...some.map((r) => r.horse.id)])]);
  }
}

/** Fuga: no se puede dejar para mañana */
@Component({
  selector: 'app-escape',
  imports: [Portrait, Sheet],
  template: `
    <app-sheet heading="¡Se escaparon!" [note]="'Cedió la valla de la ' + where()" [closable]="false">
      <div class="row">@for (h of gone(); track h.id) { <span><app-portrait [horse]="h" />{{ h.name }}</span> }</div>
      @if (state.save().escape?.tried) {
        <p>Se han desperdigado. Los vecinos los traen y rehacen la valla, pero se va la jornada entera.</p>
      } @else {
        <p>Si los traes tú a pie, solo pagas la valla y no pierdes la jornada. A la tercera espantada se desperdigan. Los vecinos no fallan, pero cobran y se va el día.</p>
      }
      @if (state.save().money < cost()) { <p>No te llega el dinero; el vecino adelanta las estacas y lo quedas a deber.</p> }
      <footer>
        <button [class.main]="state.save().escape?.tried" (click)="game.repair()">Llamar a los vecinos: {{ cost() }} € y la jornada</button>
        @if (!state.save().escape?.tried) { <button class="main" (click)="game.seek()">Salir a buscarlos: {{ fence }} €</button> }
      </footer>
    </app-sheet>
  `,
  styles: `.row { display: flex; gap: 14px; } .row span { display: grid; justify-items: center; font-size: 14px; } footer { display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end; } footer button { min-height: 52px; }`,
})
export class EscapePanel {
  protected readonly state = inject(GameStateService);
  protected readonly game = inject(GameService);
  protected readonly fence = COST.repair;
  protected readonly cost = computed(() => repairCost(this.state.save()));
  protected readonly where = computed(() => perimeter(this.state.save().parcels).find((e) => e.id === this.state.save().escape?.edge)?.name ?? '');
  protected readonly gone = computed(() => this.state.save().horses.filter((h) => this.state.save().escape?.horses.includes(h.id)));
}
