import { Component, computed, input } from '@angular/core';
import { coat, starsOf } from '../core/genetics';
import { Horse } from '../core/models';

/** Retrato de un caballo con su capa */
@Component({
  selector: 'app-portrait',
  template: `
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="18" [attr.fill]="c().rare ? '#f7dc9b' : '#dfe6bf'" />
      <path d="M20 64c0-12-1-20 5-30l6-14 12-4 12 20c2 5-2 9-7 8l-8-5c-3 6 0 14 2 25z" [attr.fill]="c().body" />
      @if (c().patch) { <path d="M22 64c0-10 1-15 6-16s6 6 6 16z" [attr.fill]="c().patch" /> }
      <path d="m53 34 3 5c1 4-3 6-7 5l-4-3z" [attr.fill]="c().legs" opacity=".8" />
      <path d="M32 21 31 9l8 8zM38 18l4-10 4 11z" [attr.fill]="c().body" />
      <path d="M40 15c-9-4-20 4-23 18-2 10 0 20-2 31h9c-1-12 3-22 10-30 5-5 8-11 6-19z" [attr.fill]="c().mane" />
      <circle cx="45" cy="28" r="2.300" fill="#1d1514" />
      @if (horse().id % 3 === 0) { <path d="m48 23 5 9-3 1-4-8z" fill="#fff6ea" /> }
    </svg>
  `,
  styles: `:host { display: block; width: 52px; height: 52px; flex: none; } svg { width: 100%; height: 100%; border-radius: 15px; }`,
})
export class Portrait {
  readonly horse = input.required<Horse>();
  protected readonly c = computed(() => coat(this.horse()));
}

@Component({
  selector: 'app-stars',
  template: `<span role="img" [attr.aria-label]="n() + ' de 5 estrellas'">{{ '★'.repeat(n()) }}<i>{{ '★'.repeat(5 - n()) }}</i></span>`,
  styles: `:host { color: #d8932a; letter-spacing: -.02em; white-space: nowrap; } i { font-style: normal; color: #e2d3b6; }`,
})
export class Stars {
  readonly horse = input.required<Horse>();
  protected readonly n = computed(() => starsOf(this.horse()));
}
