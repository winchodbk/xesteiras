import { inject, Injectable, NgZone } from '@angular/core';
import { Object3D, PCFShadowMap, PerspectiveCamera, Plane, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { Detail } from '../core/detail.service';
import { Spot } from '../data/map';
import { peep } from './models/paint';

export type View = 'coche' | 'fraga' | 'rapa' | 'curro';

/** Teleobjetivo alto, a la manera de los juegos de rally en miniatura */
const VIEWS: Record<View, { tilt: number; distance: number }> = {
  coche: { tilt: 0.56, distance: 50 },
  fraga: { tilt: 0.72, distance: 36 },
  rapa: { tilt: 0.88, distance: 76 },
  curro: { tilt: 0.66, distance: 46 },
};

/** Renderizador, cámara y puntería. No sabe qué hay en la escena. */
@Injectable()
export class SceneService {
  private readonly zone = inject(NgZone);
  private renderer!: WebGLRenderer;
  private canvas!: HTMLCanvasElement;
  private readonly camera = new PerspectiveCamera(26, 1, 2, 500);
  private readonly ray = new Raycaster();
  private readonly look = new Vector3();
  private tilt = VIEWS.coche.tilt;
  /** Hacia dónde mira la cámara; 0 es el sur */
  yaw = 0;
  distance = VIEWS.coche.distance;
  private zoom = 1;
  private odd = false;

  /** Arranca el bucle. Devuelve la función que lo para y libera la GPU. */
  start(canvas: HTMLCanvasElement, detail: Detail, frame: (dt: number) => void, struggle: () => void): () => void {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: detail > 0, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = detail > 0;
    this.renderer.shadowMap.type = PCFShadowMap;
    // Las sombras se rehacen un fotograma sí y otro no; en Alto, siempre
    this.renderer.shadowMap.autoUpdate = detail === 2;
    const touch = matchMedia('(pointer: coarse)').matches;
    let sharp = Math.min(devicePixelRatio, detail === 0 ? 0.75 : detail === 2 ? 2.5 : touch ? 1.6 : 2);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      this.renderer.setPixelRatio(sharp);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    let last = performance.now();
    let slow = 0;
    let crawl = 0;
    const floor = 0.6;
    this.zone.runOutsideAngular(() =>
      this.renderer.setAnimationLoop((now) => {
        // Tope al paso: al volver de otra pestaña el mundo no da un salto
        const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
        last = now;
        // Si el aparato no llega a unos 40 fps de forma sostenida, baja la nitidez antes que la fluidez
        slow = Math.max(0, slow + (dt > 0.025 ? 1 : -1));
        if (slow > 60 && sharp > floor) {
          sharp = Math.max(floor, sharp * 0.8);
          slow = 0;
          resize();
        }
        // Por debajo de 25 fps varios segundos seguidos, pide menos detalle
        crawl = Math.max(0, crawl + (dt > 0.04 ? 1 : -1));
        if (crawl > 100) {
          crawl = 0;
          struggle();
        }
        frame(dt);
      }),
    );
    return () => {
      this.renderer.setAnimationLoop(null);
      observer.disconnect();
      this.renderer.dispose();
      // El lienzo se tira con su contexto: al cambiar de detalle se estrena otro
      this.renderer.forceContextLoss();
    };
  }

  render(scene: Scene): void {
    this.odd = !this.odd;
    this.openPeep();
    this.renderer.shadowMap.needsUpdate = this.odd;
    this.renderer.render(scene, this.camera);
  }

  /** Los árboles que queden entre la cámara y lo que sigue se abren */
  private openPeep(): void {
    this.camera.updateMatrixWorld();
    const { width, height } = this.renderer.domElement;
    const front = this.look.clone().lerp(this.camera.position, 1.5 / this.distance).project(this.camera);
    const reach = (6.5 / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.distance)) * height;
    peep.value.set(((front.x + 1) / 2) * width, ((front.y + 1) / 2) * height, reach, (front.z + 1) / 2);
  }

  zoomBy(factor: number): void {
    this.zoom = Math.min(2.4, Math.max(0.55, this.zoom * factor));
  }

  /** Sigue al objetivo con suavidad, girando sin prisa hacia donde mira; snap salta directamente */
  follow(target: Spot & { y: number }, yaw: number, view: View, turn: number, dt: number, snap = false): void {
    const { tilt, distance } = VIEWS[view];
    const { aspect } = this.camera;
    const k = snap ? 1 : 1 - Math.exp(-dt * 4);
    const goal = distance * (aspect < 1 ? (view === 'rapa' ? 1.75 : 1.25) : 1) * (view === 'rapa' ? 1 : this.zoom);
    const swing = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += swing * (snap ? 1 : 1 - Math.exp(-dt * turn));
    this.look.lerp(new Vector3(target.x, target.y + 0.8, target.z), k);
    this.tilt += (tilt - this.tilt) * k;
    this.distance += (goal - this.distance) * k;
    const flat = Math.cos(this.tilt) * this.distance;
    this.camera.position.set(this.look.x - Math.sin(this.yaw) * flat, this.look.y + Math.sin(this.tilt) * this.distance, this.look.z - Math.cos(this.yaw) * flat);
    this.camera.lookAt(this.look);
  }

  /** Punto bajo una posición de la pantalla, a la altura que se diga */
  groundAt(px: number, py: number, height: number): Spot | null {
    this.aim(px, py);
    const hit = this.ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -height), new Vector3());
    return hit && { x: hit.x, z: hit.z };
  }

  pick(px: number, py: number, objects: Object3D[]): Object3D | undefined {
    this.aim(px, py);
    return this.ray.intersectObjects(objects.filter((o) => o.visible), true)[0]?.object;
  }

  /** Distancia en píxeles de un punto del mundo a otro de la pantalla */
  gapOnScreen(at: Spot & { y: number }, px: number, py: number): number {
    const box = this.canvas.getBoundingClientRect();
    const v = new Vector3(at.x, at.y, at.z).project(this.camera);
    return Math.hypot(box.left + ((v.x + 1) / 2) * box.width - px, box.top + ((1 - v.y) / 2) * box.height - py);
  }

  private aim(px: number, py: number): void {
    const box = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new Vector2(((px - box.left) / box.width) * 2 - 1, 1 - ((py - box.top) / box.height) * 2), this.camera);
  }
}
