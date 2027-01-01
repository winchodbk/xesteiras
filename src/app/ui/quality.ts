import { Component, inject } from '@angular/core';
import { Detail, DETAILS, DetailService } from '../core/detail.service';

/** Los tres niveles de calidad, para elegir de un toque */
@Component({
  selector: 'app-quality',
  template: `
    <h3>Calidad gráfica</h3>
    <div role="group" aria-label="Calidad gráfica">
      @for (d of details; track d.name) { <button type="button" [class.main]="detail.level() === $index" [attr.aria-pressed]="detail.level() === $index" (click)="set($index)">{{ d.name }}</button> }
    </div>
    <p>{{ details[detail.level()].note }}</p>
  `,
  styles: `
    :host { display: grid; gap: 6px; }
    div { display: flex; gap: 4px; padding: 4px; border-radius: 999px; background: var(--papel-2); } button { flex: 1; padding: 6px 18px; }
    h3 { font-size: 15px; text-align: center; }
    p { margin: 0; font-size: 14px; color: var(--tenue); text-align: center; }
  `,
})
export class Quality {
  protected readonly detail = inject(DetailService);
  protected readonly details = DETAILS;

  protected set(level: number): void {
    this.detail.set(level as Detail);
  }
}
