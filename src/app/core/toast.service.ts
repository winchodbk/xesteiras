import { Injectable, signal } from '@angular/core';

/** Avisos breves que se van solos */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<{ id: number; text: string }[]>([]);
  private next = 1;

  show(text: string): void {
    const id = this.next++;
    this.toasts.update((all) => [...all.slice(-2), { id, text }]);
    setTimeout(() => this.toasts.update((all) => all.filter((t) => t.id !== id)), 3200);
  }
}
