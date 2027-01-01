import { Component, computed, inject } from '@angular/core';
import { AudioService } from '../core/audio.service';
import { GameStateService } from '../core/game-state.service';
import { AlertId } from '../core/rules';
import { WEATHER } from '../data/calendar';
import { GameService, Panel } from '../engine/game.service';
import { Icon } from './icon';
import { Chart } from './map';
import { Stick } from './stick';

/** A dónde lleva cada aviso */
const GOES: Record<AlertId, Panel> = { fuga: 'fuga', rapa: 'rapa', valla: 'cuidados', paridera: 'mapa', desparasitar: 'cuidados', sangre: 'manada', carnes: 'cuidados', macho: 'manada', machos: 'manada', ronda: 'mapa', deuda: 'manada', madera: 'madera', extraviado: 'mapa' };

/** Calendario, dinero, avisos, bitácora y botones */
@Component({
  selector: 'app-hud',
  imports: [Icon, Chart, Stick],
  template: `
    <div class="left">
      <section class="date" [style.--tono]="state.season().color">
        <h2><app-icon [name]="state.save().weather" [title]="weather()" />{{ state.season().name }} <small>año {{ state.year() }}</small></h2>
        <div class="pips" role="img" [attr.aria-label]="'Jornada ' + state.jornada() + ' de 8'">
          @for (n of eight; track n) { <i [class.past]="n < state.jornada()" [class.now]="n === state.jornada()">{{ n === state.jornada() ? n : '' }}</i> }
        </div>
        <p>@if (state.toRapa() === 0) { <b>{{ state.rapaDay() ? '¡Hoy es A Rapa!' : 'A Rapa, celebrada' }}</b> } @else { A Rapa en <b>{{ state.toRapa() }}</b> {{ state.toRapa() === 1 ? 'jornada' : 'jornadas' }} }</p>
      </section>
      @if (game.mode() === 'coche') {
        <ul>
          @for (a of state.alerts(); track a.id) {
            <li><button [class.urgent]="a.urgent" (click)="go(a.id)" [title]="a.detail"><app-icon name="aviso" />{{ a.text }}</button></li>
          }
        </ul>
      }
    </div>

    <section class="purse">
      <p [class.debt]="state.save().money < 0"><app-icon name="moneda" class="gold" /><strong>{{ state.save().money }} €</strong></p>
      <p title="Caballos y los que mantiene el monte con hierba normal"><app-icon name="caballo" /><strong>{{ state.horses().length }}</strong><span>/ {{ state.capacity() }}</span></p>
      <p title="Fama: trae público a la Rapa, sube los precios y mejora la feria"><app-icon name="estrella" class="gold" /><strong>{{ state.save().prestige }}</strong><span>fama</span></p>
      <div><button class="sound" (click)="game.toggle('ajustes')" aria-label="Calidad gráfica" title="Calidad gráfica"><app-icon name="calidad" /></button>
      <button class="sound" (click)="audio.toggle()" [attr.aria-pressed]="!audio.muted()" aria-label="Música y sonido (M)" title="Música y sonido (M)"><app-icon [name]="audio.muted() ? 'silencio' : 'musica'" /></button></div>
      @if (game.mode() === 'coche') { <button class="chart" (click)="game.toggle('mapa')" aria-label="Mapa (T)" title="Mapa (T)"><app-chart /></button> }
    </section>

    @if (game.panel() === 'nada' && game.mode() !== 'curro') { <app-stick /> }

    @if (game.roundup(); as r) {
      <section class="roundup">
        <strong>{{ r.inside }} / {{ r.total }}</strong><span>en el curro</span>
        <strong class="time" [class.low]="r.left < 12">{{ r.left }} s</strong>
      </section>
      <div class="bottom"><button class="main big" (click)="game.yell()" [disabled]="!r.ready"><kbd>Espacio</kbd>¡Eeeh!</button></div>
    }

    @if (game.chase(); as c) {
      <div class="bottom afoot">
        <section class="chase">
          @if (c.total > 1) { <span>Dentro <strong>{{ c.inside }}/{{ c.total }}</strong></span> }
          <span>Susto</span><i class="fear" role="meter" aria-label="Susto" [attr.aria-valuenow]="(c.fear * 100).toFixed(0)"><b [class.hot]="c.fear > 0.6" [style.width.%]="c.fear * 100"></b></i>
          <span>Espantadas <strong [class.low]="c.spooks > 1">{{ c.spooks }}/3</strong></span>
          <span>Portillo <strong>{{ c.gap }} m</strong></span>
        </section>
        <button class="big" (click)="game.quit()">Dejarlo</button><button class="main big" (click)="game.yell()" [disabled]="!c.ready"><kbd>Espacio</kbd>¡Eeeh!</button></div>
    }

    @if (game.mode() === 'coche') {
      <div class="corner">
        <ol aria-label="Bitácora">
          @for (l of log(); track $index) { <li [class]="l.tone">{{ l.text }}</li> }
        </ol>
      </div>
      <div class="bottom">
        @if (game.panel() === 'nada') {
          @if (game.prompt(); as text) { <button class="main big" (click)="game.act()"><kbd>E</kbd>{{ text }}</button> }
          <section class="dash">
            <strong>{{ game.dash().speed }}</strong><span>km/h</span>
            <span class="slope" [class.steep]="game.dash().low">{{ game.dash().low ? 'Reductora · ' : '' }}{{ game.dash().slope > 0 ? '+' : '' }}{{ game.dash().slope }} %</span>
            <span>{{ game.dash().altitude }} m</span>
            @if (game.round().done) { <span class="round-count">Ronda {{ game.round().done }}/{{ game.round().total }}</span> }
          </section>
        }
      </div>
      <nav [class.hidden]="game.panel() === 'manada'">
        <button class="next main" (click)="game.next()" [disabled]="game.passing()" title="Siguiente jornada (N)"><app-icon [name]="state.rapaDay() ? 'caballo' : 'luna'" /><span>{{ state.rapaDay() ? 'A Rapa' : 'Siguiente jornada' }}</span></button>
        <div>
          @for (b of buttons; track b.panel) { <button class="round" (click)="game.toggle(b.panel)" [attr.aria-label]="b.label" [title]="b.label"><app-icon [name]="b.icon" /><small>{{ b.short }}</small></button> }
        </div>
      </nav>
    }
  `,
  styles: `
    :host { position: absolute; inset: 0; pointer-events: none; --hueco: max(12px, env(safe-area-inset-left)); }
    section { background: #fff8eaeb; border-radius: 18px; padding: 9px 13px; box-shadow: 0 3px 12px #5b40301f; }
    button { pointer-events: auto; }
    .left { position: absolute; top: max(12px, env(safe-area-inset-top)); left: var(--hueco); display: grid; gap: 8px; justify-items: start; max-width: calc(100% - 150px); }
    .date { min-width: 214px; border-left: 7px solid var(--tono); }
    .date h2 { display: flex; align-items: center; gap: 6px; font-size: 19px; }
    .date h2 app-icon { color: var(--tono); }
    .date small { font-size: 13px; font-weight: 700; color: var(--tenue); margin-left: auto; }
    .date p { font-size: 14px; color: var(--tenue); } .date b { color: var(--tinta); font-weight: 900; }
    .pips { display: flex; gap: 4px; margin: 6px 0 5px; align-items: center; height: 20px; }
    .pips i { flex: 1; height: 8px; border-radius: 9px; background: #e8d8bd; font: 900 13px/20px Nunito, sans-serif; text-align: center; color: #fff; }
    .pips .past { background: var(--tono); opacity: .55; }
    .pips .now { background: var(--tinta); height: 20px; flex: 1.5; }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 5px; }
    ul button { display: flex; align-items: center; gap: 6px; min-height: 34px; padding: 4px 13px 4px 9px; font-size: 14px; background: #fff8eaeb; box-shadow: 0 2px 8px #5b40301f; animation: entra .25s; }
    ul app-icon { width: 17px; height: 17px; color: #c98a2c; }
    ul .urgent { background: #b8432f; color: #fff; } ul .urgent app-icon { color: #ffe0b0; }
    @keyframes entra { from { opacity: 0; translate: -10px 0; } }
    .purse { position: absolute; top: max(12px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right)); display: grid; gap: 3px; justify-items: end; }
    .purse p { display: flex; align-items: center; gap: 5px; font-size: 13px; color: var(--tenue); }
    .purse app-icon { width: 17px; height: 17px; color: #8a5a35; } .purse .gold { color: #d9a032; }
    strong { color: var(--tinta); font-weight: 900; font-size: 17px; font-variant-numeric: tabular-nums; }
    .debt strong { color: #b8432f; }
    .sound { min-height: 34px; width: 44px; padding: 0; background: none; display: grid; place-items: center; }
    .purse div { display: flex; gap: 4px; margin: -2px -8px -5px 0; }
    app-stick { position: absolute; left: calc(var(--hueco) + 8px); bottom: calc(max(14px, env(safe-area-inset-bottom)) + 6px); }
    .corner { position: absolute; left: calc(var(--hueco) + 158px); bottom: max(14px, env(safe-area-inset-bottom)); }
    .purse .chart { position: absolute; top: calc(100% + 10px); right: 0; }
    .chart { width: 132px; height: 132px; min-height: 0; padding: 0; border: 4px solid #fff8ea; border-radius: 50%; overflow: hidden; box-shadow: 0 3px 14px #5b403040; flex: none; }
    .chart app-chart { width: 100%; height: 100%; border-radius: 50%; }
    ol { list-style: none; margin: 0; padding: 0; width: 250px; display: grid; gap: 4px; }
    ol li { padding: 5px 11px; border-radius: 13px; background: #fff8ead9; font-size: 13px; line-height: 1.3; border-left: 4px solid #cdbb98; }
    ol .bien { border-color: #7fae5c; } ol .mal { border-color: #c9624a; }
    nav { position: absolute; right: max(12px, env(safe-area-inset-right)); bottom: max(14px, env(safe-area-inset-bottom)); display: grid; gap: 10px; justify-items: end; }
    nav div { display: flex; gap: 8px; }
    nav .round { position: relative; width: 58px; height: 58px; border-radius: 20px; align-content: center; gap: 0; color: #8a5a35; }
    nav .round app-icon { width: 24px; height: 24px; }
    nav small { font-size: 11px; line-height: 1.1; color: var(--tinta); }
    .next { order: 2; display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 8px 26px 8px 20px; font-size: 18px; box-shadow: 0 4px 0 #6f3210, 0 8px 20px #5b403040; }
    .bottom { position: absolute; left: 50%; bottom: max(16px, env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 10px; width: max-content; max-width: 40%; }
    .big { display: flex; align-items: center; gap: 8px; min-height: 54px; padding: 8px 24px; font-size: 17px; box-shadow: 0 4px 0 #5b403055; background-color: var(--papel); }
    .big.main { background: #a34f1d; }
    .dash { display: flex; align-items: baseline; gap: 5px; font-size: 13px; color: var(--tenue); padding: 6px 15px; }
    .dash strong { min-width: 1.300em; text-align: right; }
    .slope { margin-left: 8px; min-width: 42px; } .steep { color: #b8432f; font-weight: 900; }
    .dash span + span { margin-left: 6px; }
    .round-count { color: #49703a; font-weight: 900; }
    .roundup { position: absolute; top: max(12px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); display: flex; align-items: baseline; gap: 8px; padding: 10px 22px; }
    .roundup strong { font-size: 26px; } .time { margin-left: 14px; } .low { color: #b8432f; }
    .chase { flex-basis: 100%; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px 12px; font-size: 14px; } .chase strong { font-size: 17px; }
    .fear { width: 92px; height: 12px; border-radius: 9px; background: #e8d8bd; overflow: hidden; } .fear b { display: block; height: 100%; border-radius: 9px; background: #7fae5c; } .fear .hot { background: #c9432f; }
    kbd { display: none; padding: 1px 8px; border-radius: 7px; background: #ffffff38; font: inherit; font-size: 13px; }
    @media (hover: hover) and (pointer: fine) { kbd { display: inline-block; } }
    @media (max-width: 1100px) { ol { display: none; } }
    @media (max-width: 760px) {
      .date { min-width: 190px; } .chart { width: 92px; height: 92px; }
      nav .round { width: 48px; height: 48px; border-radius: 17px; } nav .round small { display: none; } nav div { gap: 6px; }
      .next { min-height: 50px; font-size: 16px; padding: 6px 18px; }
      .bottom { bottom: calc(max(14px, env(safe-area-inset-bottom)) + 138px); max-width: 94%; }
      .roundup { top: calc(max(12px, env(safe-area-inset-top)) + 108px); white-space: nowrap; }
      .dash { font-size: 12px; white-space: nowrap; }
      nav.hidden { display: none; }
    }
    /* En vertical, los botones en dos filas: la palanca necesita su esquina */
    @media (max-width: 480px) { nav div { display: grid; grid-template-columns: repeat(3, 48px); justify-content: end; direction: rtl; } .bottom { bottom: calc(max(14px, env(safe-area-inset-bottom)) + 184px); } }
    .afoot { max-width: 62%; }
    /* A pie no hay botonera: la barra va a su esquina, al lado de la palanca */
    @media (max-width: 760px) { .afoot { left: auto; right: 12px; bottom: max(14px, env(safe-area-inset-bottom)); transform: none; width: min(330px, calc(100% - 168px)); max-width: none; gap: 8px; } .afoot .chase { font-size: 12px; padding: 7px 10px; gap: 2px 9px; } .afoot .chase strong { font-size: 14px; } .afoot .fear { width: 64px; } .afoot .big { flex: 1; justify-content: center; min-height: 48px; padding: 6px 10px; font-size: 15px; } }
    @media (max-height: 480px) { .date .pips { margin: 2px 0; } ul { max-height: 90px; flex-wrap: wrap; } .chart { width: 78px; height: 78px; } .bottom { bottom: 12px; max-width: 40%; } }
  `,
})
export class Hud {
  protected readonly state = inject(GameStateService);
  protected readonly game = inject(GameService);
  protected readonly audio = inject(AudioService);
  protected readonly eight = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly buttons = [
    { panel: 'manada', icon: 'caballo', label: 'Manadas (G)', short: 'Manada' },
    { panel: 'cuidados', icon: 'cuidados', label: 'Cuidados y vallas', short: 'Cuidar' },
    { panel: 'feria', icon: 'feria', label: 'Feria', short: 'Feria' },
    { panel: 'madera', icon: 'hacha', label: 'Madera', short: 'Madera' },
    { panel: 'cuaderno', icon: 'cuaderno', label: 'Cuaderno (C)', short: 'Notas' },
  ] as const;
  protected readonly weather = computed(() => WEATHER[this.state.save().weather]);
  protected readonly log = computed(() => this.state.save().log.slice(-3));


  protected go(id: AlertId): void {
    if (id === 'rapa' || (id === 'extraviado' && this.state.save().lost?.caught)) this.game.next();
    else if (this.game.panel() !== GOES[id]) this.game.toggle(GOES[id]);
  }
}
