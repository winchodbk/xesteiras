import { Routes } from '@angular/router';
import { Title } from './pages/title';

export const routes: Routes = [
  { path: '', component: Title },
  // Three.js viaja en este trozo aparte: la portada carga al instante.
  { path: 'jugar', loadComponent: () => import('./pages/play').then((m) => m.Play) },
  { path: '**', redirectTo: '' },
];
