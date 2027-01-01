#!/usr/bin/env python3
"""Genera src/app/data/fences.ts: el cierre de verdad del monte Xesteiras, por secciones.

El contorno es el del cierre original, calcado de un croquis de la zona: los dos cortafuegos que se cruzan junto al curro,
la pista que baja a Mourigade y, al suroeste, un trozo sin valla porque el terreno es muy escarpado. Cada parcela es un
pedazo de ese recinto; lo que aún no se ha cercado se separa con una alambrada provisional, casi recta, que se quita al
cercar la de al lado. Con las cinco queda solo el cierre original. Hay un paso canadiense, atravesado, donde una pista de
relief.ts cruza la valla.
Uso: python3 tools/bake-fences.py [dibujo.png]
"""
import json, math, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / 'src/app/data'
OFF = 3.1     # del eje de la pista a la valla
GATE = 2.5    # medio ancho del paso
CURRO = (60.8, -101.5, 8.5)
CHUNK = 85    # largo máximo de un tramo

# --- El cierre original, en el sentido de las agujas del reloj: la valla va a la derecha de la marcha ---
APEX, CORNER = (63.9, -116.5), (194.3, 36.7)  # donde se cruzan los cortafuegos, y la esquina sureste
FORK = (177.4, 44.3)                          # donde empalman las dos pistas del sur
SOUTH = (35.9, 104)                           # donde la valla deja la pista de Mourigade
WEST = (-36, 42)                              # donde deja el cortafuegos del oeste
LOWER = [(13.5, 100), (-3, 98), (-9, 94.5)]   # de la pista al pie del risco
CLIFF = [(-9, 94.5), (-9.6, 90.5), (-14.2, 82.5), (-19, 73), (-24, 63), (-30, 53.5), (-33, 46)]  # los puntos del croquis

# --- Alambradas provisionales: [parcela que cierran, la de detrás, puntos] ---
X1, X2 = (88, -40), (88, 12)                  # donde se juntan tres parcelas
INNER = [
    (0, 1, [(-20, -45), X1]), (0, 2, [X1, (160, -40)]),
    (1, 2, [X1, X2]), (1, 3, [(-40, 29), (30, 8), X2]),
    (2, 4, [X2, (185, -9)]), (3, 4, [X2, (88, 70)]),
]

src = (ROOT / 'relief.ts').read_text()
rows = [list(map(float, m.split(','))) for m in re.findall(r'\[([-\d., ]+?),?\]', src[src.index('TRACKS'):]) if m.count(',') > 3]
tracks = [[(t[i], t[i + 1]) for i in range(1, len(t) - 1, 2)] for t in rows]
dist = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])
length = lambda line: sum(dist(p, q) for p, q in zip(line, line[1:]))

def near(p, a, b):
    """Punto de un segmento más cercano a p"""
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1)))
    return a[0] + dx * t, a[1] + dz * t

def cross(p, q, r, s):
    """Dónde se cruzan dos segmentos, si se cruzan"""
    d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0])
    if abs(d) < 1e-9: return None
    t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d
    u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d
    return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) if 0 <= t <= 1 and 0 <= u <= 1 else None

def thin(line, tol=0.12):
    if len(line) < 3: return line
    d, i = max((dist(p, near(p, line[0], line[-1])), i) for i, p in enumerate(line))
    return [line[0], line[-1]] if d < tol else thin(line[:i + 1], tol)[:-1] + thin(line[i:], tol)

def dense(line, step=0.5):
    out = []
    for p, q in zip(line, line[1:]):
        k = max(1, round(dist(p, q) / step))
        out += [(p[0] + (q[0] - p[0]) * i / k, p[1] + (q[1] - p[1]) * i / k) for i in range(k)]
    return out + [line[-1]]

def locate(line, p):
    """Sitio de la línea más cercano a p: (distancia, segmento, punto)"""
    return min((dist(p, near(p, a, b)), i, near(p, a, b)) for i, (a, b) in enumerate(zip(line, line[1:])))

def between(line, a, b):
    """Trozo de una línea de un punto a otro"""
    (_, i, p), (_, j, q) = locate(line, a), locate(line, b)
    if (i, dist(line[i], p)) > (j, dist(line[j], q)): return between(line[::-1], a, b)
    return [p] + line[i + 1:j + 1] + [q]

def along(a, b):
    """Trozo de pista de un punto a otro"""
    return between(min(tracks, key=lambda t: max(locate(t, a)[0], locate(t, b)[0])), a, b)

def right(line):
    """La línea corrida OFF a su derecha, con las esquinas redondeadas o recortadas"""
    out = []
    for i, (a, b) in enumerate(zip(line, line[1:])):
        long = dist(a, b)
        side = (-(b[1] - a[1]) / long, (b[0] - a[0]) / long)
        out += [(p[0] + side[0] * OFF, p[1] + side[1] * OFF) for p in dense([a, b])]
        if i + 2 < len(line):
            c = line[i + 2]
            ang, end = math.atan2(side[1], side[0]), math.atan2(c[0] - b[0], -(c[1] - b[1]))
            swing = math.atan2(math.sin(end - ang), math.cos(end - ang))
            if swing < 0: out += [(b[0] + math.cos(ang + swing * t / 6) * OFF, b[1] + math.sin(ang + swing * t / 6) * OFF) for t in range(1, 6)]
    return [p for p in out if min(dist(p, near(p, a, b)) for a, b in zip(line, line[1:])) > OFF - 0.03]

# --- El contorno ---
road = along(APEX, CORNER)[:-1] + along(CORNER, FORK)[:-1] + along(FORK, SOUTH)
up = along(WEST, APEX)
fence = right(up[:-1] + road)                 # de un tirón, para que las esquinas salgan limpias
low = dense([fence[-1], *LOWER])[1:]
start = dense([CLIFF[-1], fence[0]])
ring = start[:-1] + fence + low     # desde lo alto del risco, todo alrededor, hasta su pie

def split(line, cuts):
    """Dónde corta al contorno el extremo de una alambrada, y a qué altura de él"""
    for i, (a, b) in enumerate(zip(ring, ring[1:])):
        c = cross(a, b, *cuts)
        if c: return i, c
    raise SystemExit(f'{line} no llega al contorno')

inner, marks = [], []
for a, b, line in INNER:
    line = list(line)
    for end, step in ((0, 1), (-1, -1)):
        if line[end] in (X1, X2): continue
        i, line[end] = split(line, (line[end], line[end + step]))
        marks.append((i, line[end], tuple(sorted((a, b)))))
    inner.append((a, b, line))
marks.sort()
pieces = [(a, b, dense(line)) for a, b, line in inner]
# De quién es cada trozo del contorno, empezando en lo alto del risco
OWNERS = [3, 1, 0, 2, 4, 3]
assert [m[2] for m in marks] == [tuple(sorted(p)) for p in zip(OWNERS, OWNERS[1:])], marks
bounds = [(-1, ring[0])] + [(i, p) for i, p, _ in marks] + [(len(ring) - 2, ring[-1])]
outer = [(o, None, [p] + ring[i + 1:j + 1] + [q]) for o, (i, p), (j, q) in zip(OWNERS, bounds, bounds[1:])]

# --- Pasos: donde una pista cruza la valla ---
def gated(line):
    """Corta la valla en los cruces y la remata en los postes: (trozos, pasos)"""
    gates = []
    for t in tracks:
        for a, b in zip(t, t[1:]):
            for i, (p, q) in enumerate(zip(line, line[1:])):
                c = cross(a, b, p, q)
                if c and dist(c, CURRO) > 12 and all(dist(c, g[1]) > 1 for g in gates):
                    # El paso se pone atravesado a la pista, siguiendo su rumbo a los dos lados
                    path = dense(t, 0.25)
                    k = min(range(len(path)), key=lambda k: dist(path[k], c))
                    back, fore = path[max(0, k - 4)], path[min(len(path) - 1, k + 4)]
                    long = dist(back, fore)
                    gates.append((i, c, ((fore[0] - back[0]) / long, (fore[1] - back[1]) / long), path))
    gates.sort(key=lambda g: g[0])
    parts, rest = [], list(line)
    out = []
    for _, c, d, path in gates:
        ends = [(c[0] - d[1] * GATE * s, c[1] + d[0] * GATE * s) for s in (1, -1)]
        k = min(range(len(rest)), key=lambda i: dist(rest[i], c))
        i, j = k, k
        # Fuera la valla que pisa el camino
        clear = lambda p: min(dist(p, w) for w in path) > GATE - 0.05 or dist(p, c) > 8
        while i > 0 and not clear(rest[i]): i -= 1
        while j < len(rest) - 1 and not clear(rest[j]): j += 1
        ends.sort(key=lambda e: dist(e, rest[i]))
        parts.append(rest[:i + 1] + [ends[0]])
        rest = [ends[1]] + rest[j:]
        out.append([round(c[0], 1), round(c[1], 1), round(math.atan2(*d), 2)])
    return parts + [rest], out

ring_poly = ring + CLIFF[:-1]
def inside(poly, p):
    odd = False
    for (ax, az), (bx, bz) in zip(poly, poly[1:] + poly[:1]):
        if (az > p[1]) != (bz > p[1]) and p[0] < (bx - ax) * (p[1] - az) / (bz - az) + ax: odd = not odd
    return odd

# --- Tramos con nombre, de CHUNK como mucho; los pasos van con el tramo en el que caen ---
sides, letters = [], {}
for own, behind, line in outer + pieces:
    n = math.ceil(length(line) / CHUNK)
    parts, gates = gated(line)
    size = length(line) / n
    buckets = [{'lines': [], 'gates': []} for _ in range(n)]
    gone = 0
    place = []
    for k, (p, q) in enumerate(zip(line, line[1:])):
        gone += dist(p, q)
        place.append((p, min(n - 1, int(gone / size))))
    at = lambda p: min(place, key=lambda o: dist(o[0], p))[1]
    for part in parts:
        last = None
        for p in part:
            if dist(p, CURRO) < CURRO[2] - 0.2:
                last = None
                continue
            b = at(p)
            if last is None: buckets[b]['lines'].append([p])
            elif last[1] != b: buckets[b]['lines'].append([last[0], p])
            else: buckets[b]['lines'][-1].append(p)
            last = (p, b)
    for g in gates: buckets[at(g)]['gates'].append(g)
    for b in buckets:
        k = letters[own] = letters.get(own, -1) + 1
        b['lines'] = [l for l in b['lines'] if len(l) > 1]
        full = max(b['lines'], key=length)
        half, m = length(full) / 2, 0
        while length(full[:m + 2]) < half: m += 1
        m = max(1, min(len(full) - 2, m))
        dx, dz = full[m + 1][0] - full[m - 1][0], full[m + 1][1] - full[m - 1][1]
        long = math.hypot(dx, dz)
        sides.append({'id': f'p{own}{chr(97 + k)}', 'own': own, 'behind': behind, 'mid': full[m], 'normal': (-dz / long, dx / long),
                      'long': sum(map(length, b['lines'])), 'lines': [thin(l) for l in b['lines']], 'gates': b['gates']})

# --- Por dónde andan los caballos de cada parcela ---
def polygon(n):
    todo = [line for o, b, line in outer + pieces if n in (o, b)]
    if n == 3: todo.append(dense(CLIFF))
    line = todo.pop(0)
    while todo:
        i, flip = min(((i, f) for i in range(len(todo)) for f in (0, 1)), key=lambda o: dist(line[-1], todo[o[0]][-1 if o[1] else 0]))
        nxt = todo.pop(i)
        nxt = nxt[::-1] if flip else nxt
        assert dist(line[-1], nxt[0]) < 0.8, (n, line[-1], nxt[0])
        line += nxt[1:]
    assert dist(line[0], line[-1]) < 0.8, (n, line[0], line[-1])
    line = line[:-1]
    if n == 0:
        # La punta de detrás del curro queda libre: de un cortafuegos al otro, rodeando el muro por el sur
        r = CURRO[2] + 0.4
        arc = [(CURRO[0] + math.cos(a) * r, CURRO[1] + math.sin(a) * r) for a in (math.pi * (0.97 - t / 14 * 0.97) for t in range(15))]
        w = min((i for i, p in enumerate(line) if p[0] < CURRO[0]), key=lambda i: abs(dist(line[i], CURRO) - r) + (9 if line[i][1] < CURRO[1] else 0))
        e = min((i for i, p in enumerate(line) if p[0] > CURRO[0] + 12), key=lambda i: dist(line[i], (81, -103.4)))
        line = line[w:] + line[:w]
        e = (e - w) % len(line)
        # Del contorno sobra el trozo que pasa por el cruce de los cortafuegos
        line = line[e:] + [line[0]] if min(dist(p, APEX) for p in line[:e]) < 12 else line[:e + 1][::-1]
        line += [p for p in arc if inside(ring_poly, p)]
    half = len(line) // 2
    return thin(line[:half + 1])[:-1] + thin(line[half:])

flat = lambda line: [round(v, 1) for p in line for v in p]
polys = [polygon(n) for n in range(5)]
area = lambda p: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2
stages = []
for n in range(1, 6):
    st = [s for s in sides if s['own'] < n and (s['behind'] is None or s['behind'] >= n)]
    for s in st:
        poly = polys[s['own']]
        k = -1 if inside(poly, (s['mid'][0] + s['normal'][0] * 2, s['mid'][1] + s['normal'][1] * 2)) else 1
        s['out'] = (s['normal'][0] * k, s['normal'][1] * k)
    stages.append(st)
    print(n, f'{area(polys[n - 1]):.0f} u², valla {sum(s["long"] for s in st):.0f}', {s['id']: (round(s['long']), len(s['gates']), tuple(round(c) for c in s['mid'])) for s in st})
js = lambda v: json.dumps(v, separators=(',', ':'))
out = ['/** Generado por tools/bake-fences.py a partir del croquis del cierre y de las pistas de relief.ts. No se toca a mano. */',
       'export interface BakedSide {', '  id: string;', '  /** Valla, en trozos [x, z, x, z…]; los cortes son los pasos */', '  lines: number[][];',
       '  /** Pasos canadienses: [x, z, hacia dónde va el camino] */', '  gates: number[][];', '  /** Hito de la ronda, y hacia dónde queda lo de fuera */', '  mid: number[];', '  out: number[];', '}', '',
       '/** Tan escarpado que nunca llevó valla: cierra solo */', f'export const CLIFF: number[] = {js(flat(CLIFF))};', '',
       '/** Por dónde pueden andar los caballos de cada parcela: [x, z, x, z…] */', 'export const GROUNDS: number[][] = [']
out += [f'  {js(flat(p))},' for p in polys] + ['];', '', '/** La valla con 1, 2… parcelas cercadas. La última es el cierre original. */', 'export const ENCLOSURES: BakedSide[][] = [']
for st in stages:
    out.append('  [')
    out += [f"    {{ id: '{s['id']}', lines: {js([flat(l) for l in s['lines']])}, gates: {js(s['gates'])}, mid: {js(flat([s['mid']]))}, out: {js([round(c, 2) for c in s['out']])} }}," for s in sorted(st, key=lambda s: s['id'])]
    out.append('  ],')
(ROOT / 'fences.ts').write_text('\n'.join(out + ['];', '']))

if len(sys.argv) > 1:
    from PIL import Image, ImageDraw
    K, cells = 4, []
    for n, st in enumerate(stages):
        im = Image.new('RGB', (250 * K, 250 * K), '#6b8a55')
        d = ImageDraw.Draw(im)
        P = lambda p: ((p[0] + 46) * K, (p[1] + 130) * K)
        for q, poly in enumerate(polys[:n + 1]): d.polygon([P(p) for p in poly], fill=['#9cc06a', '#b6cf7c', '#8fb98a', '#c9cf86', '#a5c9a0'][q])
        for t in tracks: d.line([P(p) for p in t], fill='#e7c899', width=int(3.4 * K))
        for i, s in enumerate(st):
            for l in s['lines']: d.line([P(p) for p in l], fill=['#7a2020', '#20307a', '#50207a'][i % 3], width=3)
            for x, z, yaw in s['gates']:
                g = (math.cos(yaw) * GATE, -math.sin(yaw) * GATE)
                d.line([P((x - g[0], z - g[1])), P((x + g[0], z + g[1]))], fill='#ff2020', width=7)
            x, y = P(s['mid'])
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill='white')
            d.line([x, y, x + s['out'][0] * 20, y + s['out'][1] * 20], fill='white', width=2)
            d.text((x + 7, y - 5), s['id'], fill='black')
        if n > 2:
            for p in CLIFF: x, y = P(p); d.ellipse([x - 4, y - 4, x + 4, y + 4], fill='#444444')
        x, y = P(CURRO[:2])
        d.ellipse([x - 8 * K, y - 8 * K, x + 8 * K, y + 8 * K], outline='black', width=3)
        cells.append(im)
    sheet = Image.new('RGB', (750 * K, 500 * K))
    for i, im in enumerate(cells): sheet.paste(im, (i % 3 * 250 * K, i // 3 * 250 * K))
    sheet.resize((1950, 1300)).save(sys.argv[1])
