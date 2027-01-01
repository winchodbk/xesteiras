import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withHashLocation } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // GitHub Pages no sabe reescribir rutas: con # el servidor solo ve la raíz y recargar nunca da 404.
    provideRouter(routes, withHashLocation()),
  ],
};
