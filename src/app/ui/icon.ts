import { Component, input } from '@angular/core';

export type IconName =
  | 'moneda' | 'cuaderno' | 'cerrar' | 'musica' | 'silencio' | 'caballo' | 'mapa' | 'hacha' | 'cuidados' | 'feria' | 'estrella' | 'aviso' | 'luna' | 'ayuda' | 'coche'
  | 'calidad' | 'sol' | 'nubes' | 'lluvia' | 'niebla' | 'nieve';

const CLOUD = 'M7 17a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 8.600 4.200 4.200 0 0 1 17.500 17z';
const PATHS: Record<IconName, string> = {
  moneda: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 4.500a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z',
  cuaderno: 'M6 2h12a2.5 2.5 0 0 1 2.5 2.500v15A2.5 2.5 0 0 1 18 22H6a2.5 2.5 0 0 1-2.5-2.500v-15A2.5 2.5 0 0 1 6 2zm2.5 5v2h7V7zm0 4.500v2h7v-2z',
  cerrar: 'M6.3 4.2 12 9.900l5.7-5.7 2.1 2.100L14.1 12l5.7 5.7-2.1 2.100L12 14.100l-5.7 5.7-2.1-2.100L9.9 12 4.2 6.300z',
  musica: 'M8.500 5 20 2.500V16a3.300 3.300 0 1 1-2.300-3.100V7.300l-7 1.500V18.500a3.300 3.300 0 1 1-2.200-3.100z',
  silencio: 'M8.500 5 20 2.500V16a3.300 3.300 0 1 1-2.300-3.100V7.300l-7 1.500V18.500a3.300 3.300 0 1 1-2.200-3.100zM3.200 1.800 22.200 20.800l-1.400 1.400L1.800 3.200z',
  caballo: 'M13.500 2.500 13 5c4 1.300 7 5.500 7 11v5.500H9.500c0-3.500 2.800-4.800 2.800-7.300-1.300 1-2.600 1.300-4 1.200L6.500 17.500 3 15.800 4.200 11 9 5.800z',
  mapa: 'M8.500 3 2.500 5.500v15.500l6-2.500 7 2.500 6-2.500V3l-6 2.500zm.8 2.400 5.400 1.900v11.300l-5.400-1.900z',
  hacha: 'M13.500 3.500c3-1.500 6-.8 8 .5-.3 3.500-2 6.800-5 8.500l-3-3L5 20.500A2 2 0 0 1 2.800 18L12 8.500 10.500 7z',
  cuidados: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  feria: 'M3.500 3h17L22 9a3 3 0 0 1-2 2.800V21H4v-9.200A3 3 0 0 1 2 9zM7 13v5h5v-5zm7 0v8h3v-8z',
  estrella: 'm12 2 3 6.500 7 .9-5.200 4.900 1.400 7L12 17.900 5.800 21.300l1.400-7L2 9.400l7-.9z',
  aviso: 'M12 2 1.500 21h21zm-1.300 7h2.600l-.4 6h-1.800zm1.300 7.300a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3z',
  luna: 'M14 2a10 10 0 1 0 8 14A8.500 8.500 0 0 1 14 2z',
  ayuda: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.300 14h2.600v2.500h-2.600zM12 5.500c2.500 0 4 1.400 4 3.400 0 2.600-2.700 2.800-2.700 5h-2.600c0-3.300 2.600-3.500 2.600-4.900 0-.7-.5-1.100-1.300-1.100s-1.400.5-1.500 1.400L8 8.900c.2-2 1.700-3.400 4-3.400z',
  coche: 'M5 6h11l3 5h1.500A1.500 1.500 0 0 1 22 12.500V17h-2a3 3 0 0 1-6 0h-4a3 3 0 0 1-6 0H2V9a3 3 0 0 1 3-3zm1 2v3h4V8zm6 0v3h4.500L15 8z',
  calidad: 'M3 14h4v7H3zm7-5h4v12h-4zm7-6h4v18h-4z',
  sol: 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM11 1.500h2v4h-2zm0 17h2v4h-2zM1.500 11h4v2h-4zm17 0h4v2h-4zM4 5.400 5.400 4l2.900 2.900-1.400 1.400zm11.700 11.700 1.400-1.400L20 18.600 18.600 20zM4 18.600l2.900-2.900 1.400 1.400L5.400 20zM15.700 6.900 18.600 4 20 5.400l-2.900 2.900z',
  nubes: CLOUD,
  lluvia: CLOUD + 'M8 18.500h1.800l-1 4H7zm4 0h1.800l-1 4H11zm4 0h1.800l-1 4H15z',
  niebla: 'M4 6h16v2.200H4zm-2 5h16v2.200H2zm5 5h15v2.200H7z',
  nieve: CLOUD + 'M8 19a1.300 1.300 0 1 1 0 2.600A1.300 1.300 0 0 1 8 19zm4.500 1a1.300 1.300 0 1 1 0 2.600 1.300 1.300 0 0 1 0-2.600zM17 19a1.300 1.300 0 1 1 0 2.600 1.300 1.300 0 0 1 0-2.600z',
};

@Component({
  selector: 'app-icon',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="paths[name()]" fill="currentColor" fill-rule="evenodd" /></svg>`,
  styles: `:host { display: inline-flex; width: 1.4em; height: 1.4em; flex: none; } svg { width: 100%; height: 100%; }`,
})
export class Icon {
  readonly name = input.required<IconName>();
  protected readonly paths = PATHS;
}
