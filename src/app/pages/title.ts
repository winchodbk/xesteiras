import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { GameStateService } from '../core/game-state.service';
import { dateText } from '../data/calendar';
import { Quality } from '../ui/quality';

@Component({
  selector: 'app-title',
  imports: [Quality],
  template: `
    <svg class="hills" viewBox="0 0 1200 520" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="905" cy="96" r="62" fill="#fff3cf" />
      <path d="M0 250 150 190l130 40 190-110 90 34 120-40 200 120 160-50 160 60v276H0z" fill="#d9bfa0" opacity=".65" />
      <path d="M0 300q160-60 300-30t330-110 260 90 310 20v250H0z" fill="#bfae78" />
      <!-- Cumbre con su radar -->
      <g transform="translate(757 64)"><path d="M-7 50-4 0h8l3 50z" fill="#f4ead2" /><circle cy="-10" r="17" fill="#fffaf0" /><path d="M30 48V-6" stroke="#c9605a" stroke-width="3" /></g>
      <ellipse class="mist" cx="360" cy="296" rx="420" ry="26" fill="#fff8ea" opacity=".6" />
      <path d="M0 390q260-90 560-30t640-50v210H0z" fill="#a3ad5e" />
      <ellipse class="mist slow" cx="880" cy="372" rx="460" ry="22" fill="#fff8ea" opacity=".55" />
      <!-- El curro -->
      <g fill="#c3bcae"><path d="M820 408q0-22 70-22t70 22v20q0-20-70-20t-70 20z" /><path d="M820 410v24q10 20 52 22v-22q-42-4-52-24zM960 410v24q-10 20-52 22v-22q42-4 52-24z" fill="#aea799" /></g>
      <path d="M0 470q300-60 620-24t580-10v84H0z" fill="#86994c" />
      @for (g of gorse; track $index) { <g [attr.transform]="'translate(' + g[0] + ' ' + g[1] + ') scale(' + g[2] + ')'"><path d="M-30 14Q-30-14 0-16T30 14z" fill="#6f8a42" /><g fill="#f8cf2c"><circle cx="-12" cy="-6" r="5" /><circle cx="4" cy="-11" r="5" /><circle cx="15" cy="0" r="5" /><circle cx="-3" cy="2" r="4" /></g></g> }
      @for (h of herd; track $index) {
        <g [attr.transform]="'translate(' + h.x + ' ' + h.y + ') scale(' + h.s * h.d + ' ' + h.s + ')'">
          <g [attr.fill]="h.legs"><path d="M-34 20h11v46h-11zM-20 22h10v44h-10zM16 22h10v44H16zM29 18h11v48H29z" /></g>
          <path d="M-44-8q2-20 30-20h38q24 0 26 22 2 30-18 32h-52Q-46 24-44-8z" [attr.fill]="h.body" />
          <path d="M-42-16q-16 6-14 44l8 4q0-26 12-36z" [attr.fill]="h.mane" />
          <g class="neck" [style.animation-delay.s]="-$index * 1.3"><path d="M28-24 52-64l20-4 22 26q4 8-4 11l-12 2-12-8-16 38z" [attr.fill]="h.body" /><path d="m54-64-2-14 10 10zM62-67l5-13 5 14z" [attr.fill]="h.body" /><path d="M58-68Q30-54 20-22l14 6q4-24 28-42z" [attr.fill]="h.mane" /><circle cx="72" cy="-52" r="2.600" fill="#1d1514" /></g>
        </g>
      }
    </svg>
    <main>
      <h1>Xesteiras</h1>
      <p>Una manada salvaje, un todoterreno y un monte gallego de verdad.</p>
      @if (state.hasSave() && !fresh()) {
        <button class="main" (click)="play()">Continuar: {{ when() }}</button>
        <button (click)="fresh.set(true)">Empezar de nuevo</button>
      } @else {
        <form (submit)="$event.preventDefault(); create(name.value)">
          <label for="name">¿Cómo se llama tu cabaña?</label>
          <input #name id="name" maxlength="16" autocomplete="off" enterkeyhint="go" placeholder="Xesteiras" />
          <button class="main">Subir al monte</button>
        </form>
        @if (state.hasSave()) {
          <small>Se borrará la partida de {{ state.save().name }}.</small>
          <button (click)="fresh.set(false)">Mejor no</button>
        }
      }
      <app-quality />
    </main>
  `,
  styles: `
    :host { position: fixed; inset: 0; display: grid; justify-items: center; align-items: start; overflow: auto; background: linear-gradient(#f3c79f, #fbe6c6 62%); }
    .hills { position: fixed; inset: auto 0 0; width: 100%; height: 60%; overflow: visible; }
    .mist { animation: flota 14s ease-in-out infinite alternate; } .slow { animation-duration: 21s; }
    @keyframes flota { from { transform: translateX(-60px); } to { transform: translateX(70px); } }
    .neck { transform-origin: 34px -16px; animation: pace 7s ease-in-out infinite; }
    @keyframes pace { 0%, 30%, 100% { transform: rotate(0); } 45%, 85% { transform: rotate(74deg); } }
    main, form { display: grid; gap: 12px; justify-items: center; }
    main { position: relative; margin-top: clamp(16px, 8vh, 100px); padding: 0 20px 20px; text-align: center; }
    h1 { font-size: clamp(50px, 12vw, 104px); font-weight: 900; line-height: 1; letter-spacing: -.02em; color: #7a3f1c; }
    p { font-size: 18px; margin-bottom: 8px; }
    app-quality { margin-top: 6px; padding: 8px 12px; border-radius: 26px; background: #fff8eacc; }
    input { width: 240px; height: 50px; padding: 0 18px; border: 3px solid var(--madera); border-radius: 999px; background: var(--papel); text-align: center; font-size: 18px; font-weight: 800; user-select: text; -webkit-user-select: text; }
    input::placeholder { color: #927761; }
    .main { min-height: 54px; padding: 8px 30px; font-size: 18px; box-shadow: 0 4px 0 #6f3210; }
    @media (max-height: 460px) { h1 { font-size: 44px; } app-quality ::ng-deep :is(p, h3) { display: none; } main { margin-top: 10px; gap: 8px; } main p { margin: 0; } .hills { transform: translateY(24%); } }
  `,
})
export class Title {
  protected readonly state = inject(GameStateService);
  protected readonly fresh = signal(false);
  private readonly router = inject(Router);
  protected readonly gorse = [[70, 462, 1.1], [300, 446, 0.8], [1120, 452, 1.2], [760, 470, 0.9], [1010, 440, 0.7]];
  protected readonly herd = [
    { x: 250, y: 398, s: 0.62, d: 1, body: '#8a5130', mane: '#2b1d18', legs: '#35231b' },
    { x: 395, y: 410, s: 0.78, d: -1, body: '#d8ab62', mane: '#2f211a', legs: '#3b2a20' },
    { x: 560, y: 424, s: 1, d: 1, body: '#3b3235', mane: '#211b1e', legs: '#2b2427' },
    { x: 690, y: 404, s: 0.6, d: -1, body: '#c3c2c0', mane: '#77757a', legs: '#8a888b' },
  ];

  protected when(): string {
    return dateText(this.state.day()).toLowerCase();
  }

  protected create(name: string): void {
    this.state.newGame(name);
    this.play();
  }

  protected play(): void {
    this.router.navigateByUrl('/jugar');
  }
}
