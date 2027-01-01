import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ColorRepresentation, ConeGeometry, CylinderGeometry, Euler, Material, Matrix4, Mesh,
  NoColorSpace, Object3D, Quaternion, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3,
} from 'three';
import { detail, Paint } from './paint';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Espacio de color de las texturas que pinta Paint: en Bajo y Medio se usan tal cual, ya en sRGB */
export const mapSpace = () => (detail === 2 ? SRGBColorSpace : NoColorSpace);

/** Material común: el color va en los vértices, así cada modelo es una sola malla */
export const PAINT = new Paint({ vertexColors: true });

export interface Turn {
  rx?: number;
  ry?: number;
  rz?: number;
  /** Orden de los giros; en YXZ, rx inclina a lo largo de la pieza ya orientada */
  order?: 'XYZ' | 'YXZ';
  sx?: number;
  sy?: number;
  sz?: number;
}

/** Junta piezas sencillas de colores en una única geometría */
export class Shape {
  private readonly parts: BufferGeometry[] = [];

  add(source: BufferGeometry, color: ColorRepresentation, x = 0, y = 0, z = 0, t: Turn = {}): this {
    const geo = source.index ? source.toNonIndexed() : source;
    geo.deleteAttribute('uv');
    geo.applyMatrix4(
      new Matrix4().compose(
        new Vector3(x, y, z),
        new Quaternion().setFromEuler(new Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, t.order)),
        new Vector3(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1),
      ),
    );
    const c = new Color(color);
    const n = geo.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    geo.setAttribute('color', new BufferAttribute(colors, 3));
    geo.clearGroups();
    this.parts.push(geo);
    return this;
  }

  /** Caja de bordes redondeados. Lo fino o casi sin curva va con aristas: a esa escala no se nota y cuesta diez veces menos. */
  box(w: number, h: number, d: number, color: ColorRepresentation, x = 0, y = 0, z = 0, r = 0.06, t?: Turn): this {
    const radius = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
    if (radius < [0.1, 0.045, 0.015][detail]) return this.add(new BoxGeometry(w, h, d), color, x, y, z, t);
    const steps = radius < 0.07 ? [1, 1, 1] : radius < 0.15 ? [1, 1, 2] : [2, 3, 5];
    return this.add(new RoundedBoxGeometry(w, h, d, steps[detail], radius), color, x, y, z, t);
  }

  ball(r: number, color: ColorRepresentation, x = 0, y = 0, z = 0, t?: Turn): this {
    // Las bolas pequeñas no necesitan tantas caras
    const n = (r < 0.06 ? [5, 6, 10] : r < 0.1 ? [6, 8, 14] : r < 0.5 ? [8, 12, 18] : [10, 16, 24])[detail];
    return this.add(new SphereGeometry(r, n, Math.round(n * 0.7)), color, x, y, z, t);
  }

  tube(top: number, bottom: number, h: number, color: ColorRepresentation, x = 0, y = 0, z = 0, t?: Turn): this {
    const sides = bottom < 0.12 ? [4, 6, 10] : bottom < 0.6 ? [8, 12, 24] : [10, 18, 32];
    return this.add(new CylinderGeometry(top, bottom, h, sides[detail]), color, x, y, z, t);
  }

  cone(r: number, h: number, color: ColorRepresentation, x = 0, y = 0, z = 0, t?: Turn): this {
    const sides = r < 0.15 ? [4, 6, 10] : [8, 14, 26];
    return this.add(new ConeGeometry(r, h, sides[detail]), color, x, y, z, t);
  }

  ring(r: number, thick: number, color: ColorRepresentation, x = 0, y = 0, z = 0, t?: Turn): this {
    return this.add(new TorusGeometry(r, thick, [4, 5, 9][detail], [10, 16, 30][detail]), color, x, y, z, t);
  }

  /** Cuerpo de perfil continuo, de un extremo a otro del plano yz. Cada anillo: [y, z, medio ancho, medio grueso] */
  loft(rings: number[][], color: ColorRepresentation, x = 0, y = 0, z = 0, t?: Turn): this {
    const sides = [6, 10, 16][detail];
    const at: number[] = [];
    const index: number[] = [];
    rings.forEach(([cy, cz, w, h], i) => {
      const a = rings[Math.max(0, i - 1)];
      const b = rings[Math.min(rings.length - 1, i + 1)];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [ty, tz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      for (let k = 0; k < sides; k++) {
        const turn = (k / sides) * Math.PI * 2;
        at.push(Math.cos(turn) * w, cy + tz * Math.sin(turn) * h, cz - ty * Math.sin(turn) * h);
        if (!i) continue;
        const [p, q] = [(i - 1) * sides, i * sides];
        const n = (k + 1) % sides;
        index.push(p + k, p + n, q + k, p + n, q + n, q + k);
      }
    });
    // Tapas
    const last = (rings.length - 1) * sides;
    const tip = rings.length * sides;
    at.push(0, rings[0][0], rings[0][1], 0, rings[rings.length - 1][0], rings[rings.length - 1][1]);
    for (let k = 0; k < sides; k++) index.push(tip, (k + 1) % sides, k, tip + 1, last + k, last + ((k + 1) % sides));
    const geo = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(at), 3)).setIndex(index);
    geo.computeVertexNormals();
    return this.add(geo, color, x, y, z, t);
  }

  build(): BufferGeometry {
    return mergeGeometries(this.parts);
  }

  mesh(material: Material = PAINT): Mesh {
    const mesh = new Mesh(this.build(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

/** Junta en una malla por zona todo el decorado que no se mueve: menos órdenes de dibujo, y lo que no se ve se descarta */
export function bake(objects: Object3D[], zone = 20): Mesh[] {
  const zones = new Map<string, BufferGeometry[]>();
  for (const root of objects) {
    root.updateMatrixWorld(true);
    const found: Mesh[] = [];
    root.traverse((o) => o instanceof Mesh && o.material === PAINT && found.push(o));
    for (const mesh of found) {
      const geo = (mesh.geometry as BufferGeometry).applyMatrix4(mesh.matrixWorld);
      const key = [mesh.matrixWorld.elements[12], mesh.matrixWorld.elements[14]].map((v) => Math.floor(v / zone)).join();
      zones.set(key, [...(zones.get(key) ?? []), geo]);
      mesh.removeFromParent();
    }
  }
  return [...zones.values()].map((parts) => {
    const mesh = new Mesh(mergeGeometries(parts), PAINT);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
}
