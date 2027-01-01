import { inject, Injectable, signal } from '@angular/core';
import { PersistenceService } from './persistence.service';

export const DETAILS = [
  { name: 'Baja', note: 'Menos árboles y sin sombras. Para móviles justos o ahorrar batería.' },
  { name: 'Media', note: 'Equilibrada: bosque casi entero y sombras. Va bien en casi todo.' },
  { name: 'Alta', note: 'Todo el bosque, formas suaves y sombras finas. Pide una buena gráfica.' },
] as const;
export type Detail = 0 | 1 | 2;

/** Calidad de los gráficos. Es cosa del aparato, no de la partida. */
@Injectable({ providedIn: 'root' })
export class DetailService {
  private readonly store = inject(PersistenceService);
  private readonly current = signal<Detail>(this.store.detail ?? 1);
  /** Nadie ha elegido aún: el juego puede bajarlo si va a tirones */
  private auto = this.store.detail === null;
  readonly level = this.current.asReadonly();

  /** Pasa a Baja si se puede. Devuelve si lo ha hecho. */
  relax(): boolean {
    if (!this.auto || this.current() === 0) return false;
    this.set(0);
    return true;
  }

  set(level: Detail): void {
    this.auto = false;
    this.current.set(level);
    this.store.detail = level;
  }
}
