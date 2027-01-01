import { Component, computed, inject } from '@angular/core';
import { GameStateService } from '../core/game-state.service';
import { coat, starsOf } from '../core/genetics';
import { FINE, rewardOf } from '../core/rules';
import { GameService } from '../engine/game.service';
import { ageText } from './herd';
import { Portrait, Stars } from './portrait';
import { Sheet } from './sheet';

/** Extraviado ya dentro del cierre: se mira si lleva marca y se decide */
@Component({
  selector: 'app-lost',
  imports: [Portrait, Stars, Sheet],
  template: `
    @if (lost(); as l) {
      <app-sheet heading="¡Dentro!" [note]="l.owner ? 'Lleva una marca en el anca' : 'Ni marca ni dueño'" [closable]="false">
        <section>
          <app-portrait [horse]="l.horse" />
          <div><h3>{{ l.horse.name }} <app-stars [horse]="l.horse" /></h3><p>{{ line() }}</p>@for (t of tags(); track t) { <em>{{ t }}</em> }</div>
        </section>
        @if (l.owner) {
          <p>La marca es de <b>{{ l.owner }}</b>. Si se lo devuelves, te da {{ reward() }} € y corre la voz: 2 de fama.</p>
          <p>Si te lo quedas, lo normal es que lo reconozca en la próxima Rapa: se lo llevaría, con {{ fine }} € de multa y 3 de fama menos.</p>
        } @else {
          <p>Es de otra sangre: no tiene parentesco con ninguno de los tuyos. Llega flaco y con parásitos, así que dale de comer y desparasita.</p>
        }
        <footer>
          <button [class.main]="!l.owner" (click)="game.keepLost()">{{ l.owner ? 'Quedármelo' : 'Que se quede' }}</button>
          <button [class.main]="l.owner" (click)="game.returnLost()">{{ l.owner ? 'Devolverlo' : 'Soltarlo' }}</button>
        </footer>
      </app-sheet>
    }
  `,
  styles: `
    section { display: flex; gap: 14px; align-items: center; padding: 10px 14px; border-radius: 18px; background: #fbefd8; } app-portrait { width: 72px; height: 72px; flex: none; } app-stars { font-size: 15px; }
    section p { font-size: 14px; color: var(--tenue); } em { display: inline-block; margin: 4px 4px 0 0; padding: 0 9px; border-radius: 8px; background: #f7dc9b; font-style: normal; font-size: 12px; }
    footer { display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end; } footer button { min-height: 52px; }
  `,
})
export class LostPanel {
  protected readonly state = inject(GameStateService);
  protected readonly game = inject(GameService);
  protected readonly fine = FINE;
  protected readonly lost = computed(() => this.state.save().lost);
  protected readonly reward = computed(() => rewardOf(this.state.save(), this.lost()!.horse));
  protected readonly line = computed(() => {
    const { horse } = this.lost()!;
    return `${ageText(horse, this.state.day())} · ${coat(horse).name.toLowerCase()}`;
  });
  protected readonly tags = computed(() => {
    const { horse } = this.lost()!;
    return [coat(horse).rare && 'pieza rara', starsOf(horse) >= 4 && 'gran casta', horse.due !== null && 'preñada'].filter((t): t is string => !!t);
  });
}
