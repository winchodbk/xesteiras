import { Component, inject, OnDestroy, signal } from '@angular/core';
import { InputService } from '../engine/input.service';

/** Hasta dónde se separa el pomo del centro, en partes del radio */
const REACH = 0.62;
/** Por debajo de esto no cuenta: un dedo nunca está quieto */
const DEAD = 0.14;

/** Palanca en pantalla para conducir y andar, con dedo o ratón */
@Component({
  selector: 'app-stick',
  template: `<i [style.translate]="knob()"></i>`,
  host: {
    'aria-hidden': 'true',
    '[class.on]': 'finger() !== null',
    '(pointerdown)': 'grab($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'drop($event)',
    '(pointercancel)': 'drop($event)',
    '(lostpointercapture)': 'drop($event)',
    '(contextmenu)': '$event.preventDefault()',
  },
  styles: `
    :host { display: grid; place-items: center; width: 136px; height: 136px; border-radius: 50%; touch-action: none; pointer-events: auto; cursor: grab; flex: none;
      background: radial-gradient(#fff8ea40 45%, #fff8ea99); border: 3px solid #fff8eacc; box-shadow: 0 3px 14px #5b403040; opacity: .85; }
    :host(.on) { opacity: 1; cursor: grabbing; }
    i { width: 44%; height: 44%; border-radius: 50%; background: #a34f1d; border: 4px solid #fff8ea; box-shadow: 0 4px 0 #5b403055; }
    :host(:not(.on)) i { transition: translate .15s ease-out; }
    @media (max-width: 760px), (max-height: 480px) { :host { width: 116px; height: 116px; } }
  `,
})
export class Stick implements OnDestroy {
  private readonly input = inject(InputService);
  protected readonly finger = signal<number | null>(null);
  protected readonly knob = signal('0 0');

  ngOnDestroy(): void {
    this.input.stick = null;
  }

  protected grab(e: PointerEvent): void {
    if (e.button || this.finger() !== null) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.finger.set(e.pointerId);
    this.move(e);
  }

  protected move(e: PointerEvent): void {
    if (e.pointerId !== this.finger()) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const reach = (box.width / 2) * REACH;
    let x = (e.clientX - box.left - box.width / 2) / reach;
    let z = (e.clientY - box.top - box.height / 2) / reach;
    const far = Math.max(1, Math.hypot(x, z));
    x /= far;
    z /= far;
    this.knob.set(`${x * reach}px ${z * reach}px`);
    this.input.stick = Math.hypot(x, z) < DEAD ? null : { x, z };
  }

  protected drop(e: PointerEvent): void {
    if (e.pointerId !== this.finger()) return;
    this.finger.set(null);
    this.knob.set('0 0');
    this.input.stick = null;
  }
}
