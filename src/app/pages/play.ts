import { Component, DestroyRef, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AudioService } from '../core/audio.service';
import { DetailService } from '../core/detail.service';
import { ToastService } from '../core/toast.service';
import { GameService } from '../engine/game.service';
import { InputService } from '../engine/input.service';
import { SceneService } from '../engine/scene.service';
import { CarePanel } from '../ui/care';
import { FairPanel } from '../ui/fair';
import { HerdPanel } from '../ui/herd';
import { Hud } from '../ui/hud';
import { MapPanel } from '../ui/map';
import { Notebook } from '../ui/notebook';
import { EscapePanel, RapaPanel } from '../ui/rapa';
import { LostPanel } from '../ui/lost';
import { TimberPanel } from '../ui/timber';

@Component({
  selector: 'app-play',
  imports: [RouterLink, Hud, CarePanel, FairPanel, HerdPanel, LostPanel, MapPanel, Notebook, EscapePanel, RapaPanel, TimberPanel],
  // El motor vive lo que vive esta pantalla
  providers: [GameService, SceneService, InputService],
  template: `
    <!-- Un lienzo por nivel de detalle: al cambiarlo, el motor arranca de nuevo -->
    @for (level of [detail.level()]; track level) { <canvas #world aria-label="El monte" (contextmenu)="$event.preventDefault()"></canvas> }
    @if (failed()) {
      <div class="fail"><p>Este navegador no puede mostrar gráficos 3D. Prueba a activar la aceleración gráfica o abre el juego en otro.</p><a routerLink="/">Volver</a></div>
    } @else {
      <app-hud />
      @switch (game.panel()) {
        @case ('manada') { <app-herd /> }
        @case ('cuidados') { <app-care /> }
        @case ('feria') { <app-fair /> }
        @case ('madera') { <app-timber /> }
        @case ('mapa') { <app-map /> }
        @case ('cuaderno') { <app-notebook /> }
        @case ('ajustes') { <app-notebook start="ajustes" /> }
        @case ('rapa') { <app-rapa /> }
        @case ('extraviado') { <app-lost /> }
        @case ('fuga') { <app-escape /> }
      }
      <div class="toasts" role="status">@for (t of toast.toasts(); track t.id) { <p>{{ t.text }}</p> }</div>
      <div class="curtain" [class.on]="game.curtain()"></div>
    }
  `,
  styles: `
    :host { position: fixed; inset: 0; overflow: hidden; }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; outline: none; }
    .toasts { position: absolute; z-index: 4; top: calc(max(12px, env(safe-area-inset-top)) + 4px); left: 0; right: 0; display: grid; justify-items: center; gap: 6px; padding: 0 16px; pointer-events: none; }
    .toasts p { max-width: 440px; padding: 8px 18px; border-radius: 22px; background: #5b4030e8; color: #fff8ea; font-size: 15px; text-align: center; animation: baja .25s ease-out; }
    @media (max-width: 1000px) { .toasts { top: calc(max(12px, env(safe-area-inset-top)) + 118px); } }
    @keyframes baja { from { opacity: 0; transform: translateY(-10px); } }
    .curtain { position: absolute; inset: 0; z-index: 2; background: #f6e6c9; opacity: 0; pointer-events: none; transition: opacity .32s; }
    .curtain.on { opacity: 1; pointer-events: auto; }
    .fail { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 16px; padding: 24px; text-align: center; background: var(--papel); }
  `,
})
export class Play {
  protected readonly game = inject(GameService);
  protected readonly toast = inject(ToastService);
  protected readonly detail = inject(DetailService);
  protected readonly failed = signal(false);
  private readonly world = viewChild<ElementRef<HTMLCanvasElement>>('world');

  constructor() {
    inject(DestroyRef).onDestroy(inject(AudioService).start());
    effect((cleanup) => {
      const canvas = this.world()?.nativeElement;
      if (!canvas) return;
      try {
        cleanup(untracked(() => this.game.start(canvas)));
      } catch (err) {
        console.error(err);
        this.failed.set(true);
      }
    });
  }
}
