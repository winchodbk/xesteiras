import { Component, computed, inject } from '@angular/core';
import { AudioService } from '../core/audio.service';
import { GameStateService } from '../core/game-state.service';
import { Save } from '../core/models';
import * as rules from '../core/rules';
import { ToastService } from '../core/toast.service';
import { PARCEL_FEEDS, PARCELS, perimeter } from '../data/map';
import { GameService } from '../engine/game.service';
import { Sheet } from './sheet';

/** Sanidad, comida, vallas, ampliación y madera: todo lo que se paga o se cobra en el monte */
@Component({
  selector: 'app-care',
  imports: [Sheet],
  template: `
    <app-sheet heading="Cuidados" note="Pastan solos. Esto es para cuando conviene echar una mano." (closed)="game.close()">
      <section><div><h3>Hierba seca</h3><p>{{ food() }}</p></div><button [class.main]="s().feeding" [attr.aria-pressed]="s().feeding" (click)="feed()">{{ s().feeding ? 'Dejar de dar' : 'Dar cada jornada' }}<small>{{ s().horses.length * cost.hay }} € / jornada</small></button></section>
      <section class="gorse"><div><h3>Toxo</h3><p>Lo ramonean cuando la hierba no llega, y rebrota sobre todo en primavera.</p>
        @for (g of gorse(); track g.name) { <p>{{ g.name }}: queda un {{ g.left }} %</p><i><b [style.width.%]="g.left" [class.low]="g.left < 20" [class.mid]="g.left >= 20 && g.left < 45"></b></i> }</div></section>
      <section><div><h3>Desparasitar</h3><p>Hace {{ s().day - s().dewormed }} jornadas. Toca cada {{ every }}; la Rapa también cuenta.</p></div><button [disabled]="s().money < dewormCost()" (click)="run(deworm, 'Cabaña desparasitada.')">Desparasitar<small>{{ dewormCost() }} €</small></button></section>
      <section><div><h3>Madera</h3><p>{{ wood() ? 'Hay troncos apilados en la fraga.' : 'No hay troncos. En la fraga se talan.' }} {{ state.season().wood > 1 ? 'La leña está cara.' : '' }}</p></div><button [disabled]="!wood()" (click)="sellWood()">Vender<small>{{ wood() }} €</small></button></section>
      <section><div><h3>Ronda del vecino</h3><p>Mira vallas y manadas por ti esta jornada.</p></div><button [disabled]="s().money < cost.neighbour || done()" (click)="hire()">{{ done() ? 'Hecha' : 'Encargar' }}<small>{{ cost.neighbour }} €</small></button></section>
      <h3>Vallas</h3>
      @for (e of edges(); track e.id) {
        <section class="edge"><div><p>{{ e.name }} <small>{{ e.when }}</small></p><i><b [style.width.%]="e.known" [class.low]="e.known < 45" [class.mid]="e.known >= 45 && e.known < 70"></b></i></div>
          <button [disabled]="e.known > 95 || s().money < e.cost || !!s().escape" (click)="reinforce(e.id)">Reforzar<small>{{ e.cost }} €</small></button></section>
      }
      @if (next(); as p) {
        <h3>Ampliar el cercado</h3>
        <section><div><h3>{{ p.name }}</h3><p>Otra querencia: pasto para {{ feeds }} caballos más y sitio para otra manada con su macho.</p></div><button [disabled]="s().money < p.price || !!s().escape" (click)="expand()">Cercar<small>{{ p.price }} €</small></button></section>
      }
    </app-sheet>
  `,
  styles: `
    section { display: flex; gap: 12px; align-items: center; justify-content: space-between; padding: 10px 14px; border-radius: 16px; background: #fbefd8; }
    section p { font-size: 14px; color: var(--tenue); } section > div { flex: 1; min-width: 0; }
    button { flex: none; display: grid; justify-items: center; line-height: 1.2; min-width: 116px; } button small { font-size: 12px; opacity: .8; }
    .edge { padding: 7px 14px; } .edge p::first-letter { text-transform: uppercase; } .edge p { color: var(--tinta); } .edge small { color: var(--tenue); }
    i { display: block; height: 8px; border-radius: 9px; background: #e8d8bd; overflow: hidden; margin-top: 4px; } b { display: block; height: 100%; border-radius: 9px; background: #7fae5c; } .mid { background: #e0a445; } .low { background: #c9523a; }
    section .main small { color: #fff; }
  `,
})
export class CarePanel {
  protected readonly state = inject(GameStateService);
  protected readonly game = inject(GameService);
  private readonly toast = inject(ToastService);
  private readonly audio = inject(AudioService);
  protected readonly cost = rules.COST;
  protected readonly every = rules.DEWORM_EVERY;
  protected readonly feeds = Math.floor(PARCEL_FEEDS);
  protected readonly deworm = rules.deworm;
  protected readonly s = this.state.save;
  protected readonly dewormCost = computed(() => this.s().horses.length * rules.COST.deworm);
  protected readonly wood = computed(() => rules.woodValue(this.s()));
  protected readonly next = computed(() => PARCELS[this.s().parcels]);
  protected readonly done = computed(() => this.game.round().done >= this.game.round().total);
  protected readonly food = computed(() => {
    const { ratio } = this.state.grazing();
    return ratio > 1.2 ? 'Sobra pasto: engordan solos.' : ratio > 0.95 ? 'El monte da lo justo.' : ratio > 0.7 ? 'Falta hierba: van perdiendo carnes.' : 'El monte está pelado: adelgazan deprisa.';
  });
  protected readonly gorse = computed(() => PARCELS.slice(0, this.s().parcels).map((p, i) => ({ name: p.name, left: Math.round(this.s().gorse[i]) })));
  protected readonly edges = computed(() =>
    perimeter(this.s().parcels).map((e) => {
      const f = this.s().fence[e.id];
      const ago = this.s().day - f.seen;
      return { id: e.id, name: e.name, known: f.known, cost: rules.reinforceCost(f), when: ago ? `vista hace ${ago} ${ago === 1 ? 'jornada' : 'jornadas'}` : 'vista hoy' };
    }),
  );

  protected feed(): void {
    this.state.change((s) => (s.feeding = !s.feeding));
  }

  protected run(rule: (s: Save) => boolean, text: string): void {
    if (!this.state.change(rule)) return;
    this.audio.play('visto');
    this.toast.show(text);
  }

  protected reinforce(id: string): void {
    this.run((s) => rules.reinforce(s, id), 'Estacas nuevas y alambre tenso.');
  }

  protected expand(): void {
    const { name } = this.next();
    if (!this.state.change(rules.expand)) return;
    this.audio.play('fiesta');
    this.toast.show(`${name}: cercado y listo para otra manada.`);
  }

  protected hire(): void {
    this.game.hire();
  }

  protected sellWood(): void {
    const got = this.state.change(rules.sellWood);
    this.audio.play('moneda');
    this.toast.show(`Madera vendida: +${got} €.`);
  }
}
