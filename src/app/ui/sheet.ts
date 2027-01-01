import { Component, input, output } from '@angular/core';
import { Icon } from './icon';

/** Hoja con título y cierre, común a todos los paneles */
@Component({
  selector: 'app-sheet',
  imports: [Icon],
  template: `
    <article class="panel" role="dialog" [attr.aria-label]="heading()" [class.side]="side()">
      <header>
        <div><h2>{{ heading() }}</h2>@if (note()) { <p>{{ note() }}</p> }</div>
        @if (closable()) { <button class="round" (click)="closed.emit()" aria-label="Cerrar"><app-icon name="cerrar" /></button> }
      </header>
      <div class="page"><ng-content /></div>
      <ng-content select="footer" />
    </article>
  `,
  styles: `
    :host { position: absolute; inset: 0; z-index: 3; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom)); background: #4a392c40; }
    :host(.side) { place-items: center end; background: none; pointer-events: none; }
    article { pointer-events: auto; width: min(580px, 100%); max-height: min(680px, 100%); display: flex; flex-direction: column; gap: 12px; padding: 16px; animation: abre .2s ease-out; }
    :host(.side) article { width: min(400px, 100%); }
    @keyframes abre { from { opacity: 0; transform: translateY(12px); } }
    header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    header p { font-size: 14px; color: var(--tenue); }
    header .round { width: 44px; height: 44px; flex: none; background: var(--papel-2); box-shadow: none; }
    .page { min-height: 0; overflow-y: auto; touch-action: pan-y; display: flex; flex-direction: column; gap: 8px; }
    @media (max-width: 700px) { :host(.side) { place-items: end center; } :host(.side) article { width: 100%; max-height: 62%; } }
  `,
  host: { '[class.side]': 'side()' },
})
export class Sheet {
  readonly heading = input.required<string>();
  readonly note = input('');
  readonly closable = input(true);
  /** A un lado, dejando ver el monte */
  readonly side = input(false);
  readonly closed = output();
}
