import { inject, Injectable, signal } from '@angular/core';
import { PersistenceService } from './persistence.service';

export const DETAILS = [
  { name: 'Bajo', note: 'Formas sencillas y sin sombras. Para móviles justos o ahorrar batería.' },
  { name: 'Medio', note: 'Equilibrado. Va bien en casi todo.' },
  { name: 'Alto', note: 'Formas muy suaves, sombras finas y más hierba. Pide una buena gráfica.' },
] as const;
export type Detail = 0 | 1 | 2;

/** Nivel de detalle de los gráficos. Es cosa del aparato, no de la partida. */
@Injectable({ providedIn: 'root' })
export class DetailService {
  private readonly store = inject(PersistenceService);
  private readonly current = signal<Detail>(this.store.detail ?? 1);
  /** Nadie ha elegido aún: el juego puede bajarlo si va a tirones */
  private auto = this.store.detail === null;
  readonly level = this.current.asReadonly();

  /** Pasa a Bajo si se puede. Devuelve si lo ha hecho. */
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
