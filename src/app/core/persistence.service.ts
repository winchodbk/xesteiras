import { Injectable } from '@angular/core';
import { Save } from './models';

const KEY = 'xesteiras';
const DETAIL = 'xesteiras-detalle';
const MUTED = 'xesteiras-silencio';
const SAVE_VERSION = 1;

/** Único sitio que conoce localStorage. Para guardar en otra parte basta con cambiar esta clase. */
@Injectable({ providedIn: 'root' })
export class PersistenceService {
  load(): Partial<Save> | null {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      return raw?.version === SAVE_VERSION && raw.data && typeof raw.data === 'object' ? raw.data : null;
    } catch {
      return null; // Partida ilegible o almacenamiento bloqueado
    }
  }

  /** El sonido es cosa del aparato, no de la partida */
  get muted(): boolean {
    try {
      return localStorage.getItem(MUTED) === '1';
    } catch {
      return false;
    }
  }

  set muted(on: boolean) {
    try {
      localStorage.setItem(MUTED, on ? '1' : '0');
    } catch {
      // Sin almacenamiento, se olvida al cerrar
    }
  }

  get detail(): 0 | 1 | 2 | null {
    try {
      const saved = localStorage.getItem(DETAIL);
      return saved === '0' ? 0 : saved === '1' ? 1 : saved === '2' ? 2 : null;
    } catch {
      return null;
    }
  }

  set detail(level: 0 | 1 | 2 | null) {
    try {
      localStorage.setItem(DETAIL, String(level));
    } catch {
      // Sin almacenamiento, se olvida al cerrar
    }
  }

  /** Devuelve false si el navegador no deja guardar (modo privado, sin espacio) */
  save(data: Save): boolean {
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: SAVE_VERSION, data }));
      return true;
    } catch {
      return false;
    }
  }
}
