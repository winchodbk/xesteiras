import { afterNextRender, Component, computed, ElementRef, inject, input, viewChild } from '@angular/core';
import { GameStateService } from '../core/game-state.service';
import { cliff, CURRO, FRAGA, HALF, LANDMARKS, MID, PARCELS, perimeter, SUMMIT } from '../data/map';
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
      @if (rocky()) { <path [attr.d]="scarp" stroke="#4b3a2c" [attr.stroke-width]="big() ? 3 : 3.4" stroke-linecap="round" stroke-dasharray="0 5" /> }
      @for (e of edges(); track e.id) { <path [attr.d]="e.d" [attr.stroke]="e.color" [attr.stroke-width]="big() ? 2 : 2.6" stroke-linecap="round" [attr.stroke-dasharray]="e.dash" /> }
      @for (h of game.chart().horses; track $index) { <circle [attr.cx]="h.x" [attr.cy]="h.z" [attr.r]="big() ? 1.7 : 2.2" fill="#6b4226" /> }
      @for (p of marks; track p.name) { <circle [attr.cx]="p.x" [attr.cy]="p.z" [attr.r]="big() ? 3 : 4" fill="#fff8ea" stroke="#a34f1d" stroke-width="1.500" /> }
      @if (big()) { @for (p of names; track p.name) { <text [attr.x]="p.x" [attr.y]="p.z - 6">{{ p.name }}</text> } }
      @if (rumour(); as r) {
        <circle class="zone" [attr.cx]="r.x" [attr.cy]="r.z" r="17" />
        <g class="pin lost" [class.far]="r.far" [attr.transform]="r.at"><path d="M0 0C-3-5-6-7-6-11a6 6 0 1 1 12 0c0 4-3 6-6 11z" /><path class="mark" d="M-1.800-13a1.900 1.900 0 1 1 2.600 1.900c-.6.3-.8.7-.8 1.400M0-7.400v.1" /></g>
      }
      @for (p of pins(); track p.id) {
        <g class="pin" [class.far]="p.far" [attr.transform]="p.at"><path d="M0 0C-3-5-6-7-6-11a6 6 0 1 1 12 0c0 4-3 6-6 11z" /><path class="mark" d="M0-14.500v4.500M0-7.600v.1" /></g>
      }
      <g class="car" [attr.transform]="car()"><path d="M0 9 6-7 0-3.500-6-7z" fill="#c9523a" stroke="#fff8ea" stroke-width="1.800" stroke-linejoin="round" /></g>
    </svg>
  `,
  styles: `
    :host { position: relative; display: block; overflow: hidden; background: #d9cf9a; }
    canvas, svg { position: absolute; inset: 0; width: 100%; height: 100%; }
    path { fill: none; }
    .car path { fill: #c9523a; }
    .pin path { fill: #e0782a; stroke: #fff8ea; stroke-width: 1.600; } .pin .mark { fill: none; stroke: #fff; stroke-width: 2.200; stroke-linecap: round; } .far { opacity: .8; }
    .pin.lost path { fill: #3f7fa8; } .pin.lost .mark { fill: none; stroke-width: 1.700; } .zone { fill: #3f7fa833; stroke: #3f7fa8; stroke-width: 1.500; stroke-dasharray: 4 3; }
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
  protected readonly scarp = 'M' + cliff.map((p) => `${p.x} ${p.z}`).join('L');
  /** El risco cierra la parcela de Masteiro */
  protected readonly rocky = computed(() => this.state.save().parcels >= 4);
  /** En pequeño se ve una ventana centrada en el coche */
  private readonly half = 65;
  private readonly middle = computed(() => {
    const limit = HALF - this.half;
    const { x, z } = this.game.chart();
    return { x: Math.max(MID.x - limit, Math.min(MID.x + limit, x)), z: Math.max(MID.z - limit, Math.min(MID.z + limit, z)) };
  });
  protected readonly box = computed(() => (this.big() ? `${MID.x - HALF} ${MID.z - HALF} ${HALF * 2} ${HALF * 2}` : `${this.middle().x - this.half} ${this.middle().z - this.half} ${this.half * 2} ${this.half * 2}`));
  /** El dibujo se agranda y se corre para que case con esa ventana */
  protected readonly place = computed(() => {
    if (this.big()) return '';
    const size = (HALF / this.half) * 100;
    const shift = (v: number) => -((v - this.half + HALF) / (this.half * 2)) * 100;
    return `width: ${size}%; height: ${size}%; inset: ${shift(this.middle().z - MID.z)}% auto auto ${shift(this.middle().x - MID.x)}%`;
  });
  protected readonly car = computed(() => `translate(${this.game.chart().x} ${this.game.chart().z}) rotate(${(-this.game.chart().yaw * 180) / Math.PI}) scale(${this.big() ? 0.9 : 0.8})`);
  protected readonly edges = computed(() => {
    const s = this.state.save();
    return perimeter(s.parcels).map((e) => {
      const f = s.fence[e.id];
      const old = s.day - f.seen > 5;
      return { id: e.id, d: e.lines.map((l) => 'M' + l.map((p) => `${p.x} ${p.z}`).join('L')).join(''), color: f.known < WEAK ? '#c9402f' : f.known < 70 ? '#d98a2b' : '#7a5b3e', dash: old ? '5 5' : null };
    });
  });

  /** Hitos en los tramos que faltan por mirar hoy. En pequeño, los que caen fuera se asoman por el borde. */
  protected readonly pins = computed(() => {
    const s = this.state.save();
    const scale = this.big() ? 0.95 : 1.25;
    return perimeter(s.parcels).filter((e) => s.fence[e.id]?.seen !== s.day).map(({ id, mid }) => ({ id, ...this.pin(mid, scale) }));
  });
  /** Zona en la que alguien vio al caballo perdido */
  protected readonly rumour = computed(() => {
    const { lost, day } = this.state.save();
    return lost && !lost.caught && lost.away !== day ? { ...lost.hint, ...this.pin(lost.hint, this.big() ? 1.2 : 1.5) } : null;
  });

  private pin(p: { x: number; z: number }, scale: number): { far: boolean; at: string } {
    if (this.big()) return { far: false, at: `translate(${p.x} ${p.z}) scale(${scale})` };
    const { x, z } = this.middle();
    const d = Math.hypot(p.x - x, p.z - z);
    const reach = this.half - 9;
    const far = d > reach;
    const k = far ? reach / d : 1;
    // La punta marca el sitio; asomado, se centra en el borde
    return { far, at: `translate(${x + (p.x - x) * k} ${z + (p.z - z) * k + (far ? 7 : 0)}) scale(${far ? scale * 0.72 : scale})` };
  }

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
      <p>Valla <b style="color: #7a5b3e">firme</b>, <b style="color: #c27518">gastada</b> o <b style="color: #c9402f">floja</b>, según la última vez que la miraste. Los hitos naranjas son los tramos sin revisar hoy; el círculo azul, donde vieron un caballo perdido. A trazos, si hace más de cinco jornadas. Los puntos son el risco, que no lleva valla.</p>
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
