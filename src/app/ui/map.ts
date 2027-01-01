import { afterNextRender, Component, computed, ElementRef, inject, input, viewChild } from '@angular/core';
import { GameStateService } from '../core/game-state.service';
import { CURRO, FRAGA, LANDMARKS, PARCELS, perimeter, SUMMIT } from '../data/map';
import { WEAK } from '../core/rules';
import { drawChart } from '../engine/chart';
import { GameService } from '../engine/game.service';
import { Sheet } from './sheet';

/** El mapa, en pequeño o en grande. Las marcas van en SVG sobre el dibujo fijo. */
@Component({
  selector: 'app-chart',
  template: `
    <canvas #ground [style]="place()"></canvas>
    <svg [attr.viewBox]="box()" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      @for (e of edges(); track e.id) { <path [attr.d]="e.d" [attr.stroke]="e.color" [attr.stroke-width]="big() ? 2 : 2.6" stroke-linecap="round" [attr.stroke-dasharray]="e.dash" /> }
      @for (h of game.chart().horses; track $index) { <circle [attr.cx]="h.x" [attr.cy]="h.z" [attr.r]="big() ? 1.7 : 2.2" fill="#6b4226" /> }
      @for (p of marks; track p.name) { <circle [attr.cx]="p.x" [attr.cy]="p.z" [attr.r]="big() ? 3 : 4" fill="#fff8ea" stroke="#a34f1d" stroke-width="1.500" /> }
      @if (big()) { @for (p of names; track p.name) { <text [attr.x]="p.x" [attr.y]="p.z - 6">{{ p.name }}</text> } }
      <g [attr.transform]="car()"><path d="M0 9 6-7 0-3.500-6-7z" fill="#c9523a" stroke="#fff8ea" stroke-width="1.800" stroke-linejoin="round" /></g>
    </svg>
  `,
  styles: `
    :host { position: relative; display: block; overflow: hidden; background: #d9cf9a; }
    canvas, svg { position: absolute; inset: 0; width: 100%; height: 100%; }
    path { fill: none; }
    g path { fill: #c9523a; }
    text { font: 900 7.500px Nunito, sans-serif; fill: #5b4030; text-anchor: middle; paint-order: stroke; stroke: #fff3da; stroke-width: 2.500px; stroke-linejoin: round; }
  `,
  host: { '[class.big]': 'big()' },
})
export class Chart {
  readonly big = input(false);
  protected readonly game = inject(GameService);
  private readonly state = inject(GameStateService);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('ground');
  protected readonly marks = [{ name: 'curro', ...CURRO }, { name: 'fraga', ...FRAGA }, { name: 'cumbre', ...SUMMIT }];
  protected readonly names = LANDMARKS;
  /** En pequeño se ve una ventana centrada en el coche */
  private readonly half = 65;
  private readonly middle = computed(() => {
    const limit = 162 - this.half;
    const { x, z } = this.game.chart();
    return { x: Math.max(-limit, Math.min(limit, x)), z: Math.max(-limit, Math.min(limit, z)) };
  });
  protected readonly box = computed(() => (this.big() ? '-162 -162 324 324' : `${this.middle().x - this.half} ${this.middle().z - this.half} ${this.half * 2} ${this.half * 2}`));
  /** El dibujo se agranda y se corre para que case con esa ventana */
  protected readonly place = computed(() => {
    if (this.big()) return '';
    const size = (162 / this.half) * 100;
    const shift = (v: number) => -((v - this.half + 162) / (this.half * 2)) * 100;
    return `width: ${size}%; height: ${size}%; inset: ${shift(this.middle().z)}% auto auto ${shift(this.middle().x)}%`;
  });
  protected readonly car = computed(() => `translate(${this.game.chart().x} ${this.game.chart().z}) rotate(${(-this.game.chart().yaw * 180) / Math.PI}) scale(${this.big() ? 0.9 : 0.8})`);
  protected readonly edges = computed(() => {
    const s = this.state.save();
    return perimeter(s.parcels).map((e) => {
      const f = s.fence[e.id];
      const old = s.day - f.seen > 5;
      return { id: e.id, d: `M${e.a.x} ${e.a.z}L${e.b.x} ${e.b.z}`, color: f.known < WEAK ? '#c9402f' : f.known < 70 ? '#d98a2b' : '#7a5b3e', dash: old ? '5 5' : null };
    });
  });

  constructor() {
    afterNextRender(() => {
      const canvas = this.canvas().nativeElement;
      drawChart(canvas, this.big() ? 720 : 480);
    });
  }
}

/** Mapa grande, para orientarse e ir de un sitio a otro sin conducir */
@Component({
  selector: 'app-map',
  imports: [Chart, Sheet],
  template: `
    <app-sheet heading="Monte Xesteiras" note="Relieve y pistas de verdad. Toca un sitio para aparecer allí con el coche." (closed)="game.close()">
      <app-chart [big]="true" />
      <nav>
        <button (click)="game.travel('curro')">Curro</button>
        <button (click)="game.travel('fraga')">Fraga</button>
        <button (click)="game.travel('cumbre')">Alto de Xesteiras, 715 m</button>
        @for (p of parcels(); track p.i) { <button (click)="game.travel(p.i)">{{ p.name }}</button> }
      </nav>
      <p>Valla <b style="color: #7a5b3e">firme</b>, <b style="color: #c27518">gastada</b> o <b style="color: #c9402f">floja</b>, según la última vez que la miraste. A trazos, si hace más de cinco jornadas.</p>
    </app-sheet>
  `,
  styles: `
    app-chart { width: 100%; max-width: 470px; aspect-ratio: 1; margin: 0 auto; flex: none; border-radius: 18px; }
    nav { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
    button { font-size: 14px; padding: 6px 14px; }
    p { font-size: 13px; color: var(--tenue); text-align: center; }
  `,
})
export class MapPanel {
  protected readonly game = inject(GameService);
  private readonly state = inject(GameStateService);
  protected readonly parcels = computed(() => PARCELS.slice(0, this.state.save().parcels).map((p, i) => ({ i, name: p.name })));
}
