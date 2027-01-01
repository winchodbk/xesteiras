import { Injectable } from '@angular/core';
import { Spot } from '../data/map';

export interface PointerHandlers {
  key: (code: string) => void;
  /** touch: con el dedo, no con el ratón */
  down: (x: number, y: number, touch: boolean) => void;
  /** Con el dedo o el botón puestos; held = segundos desde que se pulsó */
  drag: (x: number, y: number) => void;
  up: (x: number, y: number, held: number) => void;
  zoom: (factor: number) => void;
}

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

/** Teclado, ratón y dedos, traducidos a gestos del juego */
@Injectable()
export class InputService {
  private readonly held = new Set<string>();
  /** Palanca de la pantalla: x a la derecha, z hacia abajo, como mucho 1 de largo */
  stick: Spot | null = null;

  listen(canvas: HTMLCanvasElement, on: PointerHandlers): () => void {
    const stop = new AbortController();
    const { signal } = stop;
    const fingers = new Map<number, Spot>();
    let main = -1;
    let since = 0;
    let spread = 0;
    const gap = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a.x - b.x, a.z - b.z);
    };

    addEventListener('keydown', (e) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
      // Con un botón enfocado, Espacio e Intro son suyos
      if (el.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return;
      if (e.code in MOVE || e.code === 'Space') e.preventDefault();
      if (e.code in MOVE || e.code === 'Space') this.held.add(e.code);
      if (!e.repeat) on.key(e.code);
    }, { signal });
    addEventListener('keyup', (e) => this.held.delete(e.code), { signal });
    addEventListener('blur', () => this.held.clear(), { signal });

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      (document.activeElement as HTMLElement | null)?.blur();
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, { x: e.clientX, z: e.clientY });
      if (fingers.size === 1) {
        main = e.pointerId;
        since = performance.now();
        on.down(e.clientX, e.clientY, e.pointerType === 'touch');
      } else if (fingers.size === 2) {
        // Segundo dedo: deja de ser un toque y pasa a ser zoom
        if (main >= 0) on.up(e.clientX, e.clientY, Infinity);
        main = -1;
        spread = gap();
      }
    }, { signal });
    canvas.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, { x: e.clientX, z: e.clientY });
      if (fingers.size === 2) {
        const now = gap();
        if (spread && now) on.zoom(spread / now);
        spread = now;
      } else if (e.pointerId === main) on.drag(e.clientX, e.clientY);
    }, { signal });
    const release = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId) || e.pointerId !== main) return;
      main = -1;
      on.up(e.clientX, e.clientY, e.type === 'pointercancel' ? Infinity : (performance.now() - since) / 1000);
    };
    canvas.addEventListener('pointerup', release, { signal });
    canvas.addEventListener('pointercancel', release, { signal });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      on.zoom(Math.exp(Math.sign(e.deltaY) * 0.08));
    }, { signal, passive: false });
    return () => {
      stop.abort();
      this.held.clear();
    };
  }

  /** Freno de mano */
  get brake(): boolean {
    return this.held.has('Space');
  }

  /** Dirección del teclado, ya normalizada */
  direction(): Spot | null {
    let x = 0;
    let z = 0;
    for (const code of this.held) {
      if (!(code in MOVE)) continue;
      x += MOVE[code][0];
      z += MOVE[code][1];
    }
    x = Math.sign(x);
    z = Math.sign(z);
    const d = Math.hypot(x, z);
    return d ? { x: x / d, z: z / d } : null;
  }
}
