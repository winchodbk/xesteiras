#!/usr/bin/env python3
"""Genera src/app/data/fences.ts: parcelas encerradas entre pistas, con la valla por el borde del camino.

Cada parcela es uno o varios recintos de la red de pistas de relief.ts. Con n parcelas cercadas, la valla sigue por
dentro el contorno de todas juntas, y hay un paso canadiense, atravesado, solo donde un camino entra en el cercado.
Uso: python3 tools/bake-fences.py [dibujo.png]
"""
import json, math, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / 'src/app/data'
OFF = 3.1     # del eje del camino a la valla
GATE = 2.5    # medio ancho del paso
CURRO = (60.8, -101.5, 8.5)
CHUNK = 85    # largo máximo de un tramo
# Un punto dentro de cada recinto
PARCELS = [[(85, -60), (105, -60)], [(20, -60)], [(90, -5)], [(100, -115), (130, -95)], [(125, -40), (125.5, 7.2)]]

src = (ROOT / 'relief.ts').read_text()
rows = [list(map(float, m.split(','))) for m in re.findall(r'\[([-\d., ]+?),?\]', src[src.index('TRACKS'):]) if m.count(',') > 3]
tracks = [[(t[i], t[i + 1]) for i in range(1, len(t) - 1, 2)] for t in rows]
dist = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1])

def near(p, a, b):
    """Punto de un segmento más cercano a p"""
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1)))
    return a[0] + dx * t, a[1] + dz * t

def inside(poly, p):
    odd = False
    for (ax, az), (bx, bz) in zip(poly, poly[1:] + poly[:1]):
        if (az > p[1]) != (bz > p[1]) and p[0] < (bx - ax) * (p[1] - az) / (bz - az) + ax: odd = not odd
    return odd

# --- Red de pistas: nudos y tramos ---
pts, adj = [], {}
def node(p):
    for i, q in enumerate(pts):
        if dist(p, q) < 0.45: return i
    pts.append(p)
    return len(pts) - 1
segs = [s for t in tracks for s in zip(t, t[1:])]
ends = [e for t in tracks for e in (t[0], t[-1])]
def cross(p, q, r, s):
    d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0])
    if abs(d) < 1e-9: return None
    t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d
    u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d
    return t if -1e-6 <= t <= 1 + 1e-6 and -1e-6 <= u <= 1 + 1e-6 else None
for p, q in segs:
    cuts = [(0, p), (1, q)]
    for r, s in segs:
        t = cross(p, q, r, s)
        if t is not None: cuts.append((t, (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)))
    for e in ends:
        c = near(e, p, q)
        if 0 < dist(c, p) < dist(p, q) and dist(c, e) < 1: cuts.append((dist(c, p) / dist(p, q), e))
    ids = [node(c) for _, c in sorted(cuts)]
    for a, b in zip(ids, ids[1:]):
        if a != b:
            adj.setdefault(a, set()).add(b)
            adj.setdefault(b, set()).add(a)

core = {k: set(v) for k, v in adj.items()}
while True:
    dead = [k for k, v in core.items() if len(v) < 2]
    if not dead: break
    for k in dead:
        for o in core.pop(k): core.get(o, set()).discard(k)
order = {k: sorted(v, key=lambda o: math.atan2(pts[o][1] - pts[k][1], pts[o][0] - pts[k][0])) for k, v in core.items()}
faces, seen = [], set()
for a in order:
    for b in order[a]:
        u, v, f = a, b, []
        while (u, v) not in seen:
            seen.add((u, v))
            f.append(u)
            u, v = v, order[v][order[v].index(u) - 1]
        area = sum(pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1] for i, j in zip(f, f[1:] + f[:1])) / 2 if f else 0
        if area > 1: faces.append((area, f))

owner = {}
parcels = []
for n, seeds in enumerate(PARCELS):
    edges = []
    for s in seeds:
        area, f = min((x for x in faces if inside([pts[i] for i in x[1]], s)), key=lambda x: x[0])
        edges += list(zip(f, f[1:] + f[:1]))
        print(f'parcela {n}: recinto de {area:.0f}')
    mine = set(edges)
    edges = [e for e in edges if (e[1], e[0]) not in mine]
    for e in edges: owner[e] = n
    parcels.append(edges)

def loop(edges):
    """Ordena los tramos en un contorno"""
    nxt = dict(edges)
    assert len(nxt) == len(edges), 'el contorno se toca a sí mismo'
    out, a = [], edges[0][0]
    while True:
        out.append((a, nxt[a]))
        a = nxt[a]
        if a == edges[0][0]: break
    assert len(out) == len(edges), 'hay más de un contorno'
    return out

# --- Tramos con nombre: cada parcela parte su contorno donde cambia el vecino, en el curro y cada CHUNK ---
label, lengths = {}, {}
at_curro = lambda p: dist(p, CURRO) < CURRO[2]
fine = {}  # cada lado del contorno, en pasos cortos: (punto, tramo)
for n, edges in enumerate(parcels):
    ring = loop(edges)
    steps = []
    for a, b in ring:
        k = max(1, round(dist(pts[a], pts[b]) / 0.5))
        for i in range(k):
            p = tuple(pts[a][c] + (pts[b][c] - pts[a][c]) * (i + 0.5) / k for c in (0, 1))
            steps.append((a, b, p, 'curro' if at_curro(p) else owner.get((b, a), -1)))
    turn = next(i for i in range(len(steps)) if steps[i][3] != steps[i - 1][3]) if len({s[3] for s in steps}) > 1 else 0
    steps = steps[turn:] + steps[:turn]
    runs = []
    for s in steps:
        if runs and runs[-1][0][3] == s[3]: runs[-1].append(s)
        else: runs.append([s])
    k = 0
    for run in runs:
        if run[0][3] == 'curro' : parts = 1
        else: parts = max(1, math.ceil(len(run) * 0.5 / CHUNK))
        for i, s in enumerate(run):
            name = None if s[3] == 'curro' else f'p{n}{chr(97 + k + i * parts // len(run))}'
            fine.setdefault((s[0], s[1]), []).append((s[2], name))
        if run[0][3] != 'curro': k += parts

def thin(line, tol=0.12):
    if len(line) < 3: return line
    d, i = max((dist(p, near(p, line[0], line[-1])), i) for i, p in enumerate(line))
    return [line[0], line[-1]] if d < tol else thin(line[:i + 1], tol)[:-1] + thin(line[i:], tol)

def offset(ring):
    """Puntos de la valla, por dentro del contorno, con el tramo al que pertenecen"""
    walls = [(pts[a], pts[b]) for a, b in ring]
    gap = lambda p: min(dist(p, near(p, *w)) for w in walls)
    out = []
    for i, (a, b) in enumerate(ring):
        dx, dz = pts[b][0] - pts[a][0], pts[b][1] - pts[a][1]
        long = math.hypot(dx, dz)
        side = (-dz / long, dx / long)
        samples = fine[(a, b)]
        cand = [((p[0] + side[0] * OFF, p[1] + side[1] * OFF), s) for p, s in samples]
        # Esquinas hacia fuera: un arco alrededor del nudo
        c, d = ring[(i + 1) % len(ring)]
        ang = math.atan2(side[1], side[0])
        ex, ez = pts[d][0] - pts[c][0], pts[d][1] - pts[c][1]
        swing = math.atan2(ex, -ez)
        swing = math.atan2(math.sin(swing - ang), math.cos(swing - ang))
        if swing < 0: cand += [((pts[b][0] + math.cos(ang + swing * t / 6) * OFF, pts[b][1] + math.sin(ang + swing * t / 6) * OFF), samples[-1][1]) for t in range(1, 6)]
        out += [(p, s) for p, s in cand if gap(p) > OFF - 0.03]
    return out, gap

def polygon(edges):
    """Contorno por el que se mueven los caballos, rodeando el curro"""
    line = [p for p, _ in offset(loop(edges))[0]]
    cut = [dist(p, CURRO) < CURRO[2] + 0.4 for p in line]
    if any(cut):
        # Todo lo que va del primer corte al último se cambia por un arco pegado al muro
        hits = [i for i, c in enumerate(cut) if c]
        gaps = [((hits[(k + 1) % len(hits)] - h) % len(line), h) for k, h in enumerate(hits)]
        last = max(gaps)[1]
        free = line[last + 1:] + line[:last + 1]
        free = free[:max(gaps)[0] - 1]
        a, b = (math.atan2(p[1] - CURRO[1], p[0] - CURRO[0]) for p in (free[-1], free[0]))
        ring = [pts[e[0]] for e in loop(edges)]
        best = None
        for spin in (1, -1):
            swing = (spin * (b - a)) % (2 * math.pi) * spin
            arc = [(CURRO[0] + math.cos(a + swing * t / 14) * (CURRO[2] + 0.4), CURRO[1] + math.sin(a + swing * t / 14) * (CURRO[2] + 0.4)) for t in range(15)]
            score = sum(inside(ring, q) for q in arc)
            if best is None or score > best[0]: best = (score, arc)
        line = free + best[1]
    half = len(line) // 2
    return thin(line[:half + 1])[:-1] + thin(line[half:])

def enclosure(n):
    all_edges = [e for p in parcels[:n] for e in p]
    mine = set(all_edges)
    ring = loop([e for e in all_edges if (e[1], e[0]) not in mine])
    fence, gap = offset(ring)
    poly = [pts[a] for a, _ in ring]
    used = {frozenset(e) for e in ring}
    gates = []
    for a, _ in ring:
        for b in adj[a]:
            if frozenset((a, b)) in used: continue
            mid = tuple((pts[a][c] * 3 + pts[b][c]) / 4 for c in (0, 1))
            if not inside(poly, mid) or dist(pts[a], CURRO) < 12: continue
            # Se sigue el ramal hacia dentro hasta que cabe el paso, atravesado
            path, prev, cur = [pts[a]], a, b
            while True:
                path.append(pts[cur])
                go = [o for o in adj[cur] if o != prev]
                if not go or sum(dist(p, q) for p, q in zip(path, path[1:])) > 30: break
                d = (pts[cur][0] - pts[prev][0], pts[cur][1] - pts[prev][1])
                prev, cur = cur, max(go, key=lambda o: (d[0] * (pts[o][0] - pts[cur][0]) + d[1] * (pts[o][1] - pts[cur][1])) / dist(pts[o], pts[cur]))
            walk = []
            for p, q in zip(path, path[1:]):
                k = max(1, round(dist(p, q) / 0.25))
                walk += [(p[0] + (q[0] - p[0]) * i / k, p[1] + (q[1] - p[1]) * i / k) for i in range(k)]
            for i in range(4, len(walk) - 4):
                p, back, fore = walk[i], walk[i - 4], walk[i + 4]
                long = dist(back, fore)
                dx, dz = (fore[0] - back[0]) / long, (fore[1] - back[1]) / long
                e = [(p[0] - dz * GATE * s, p[1] + dx * GATE * s) for s in (1, -1)]
                if all(gap(x) >= OFF - 0.25 for x in e): break
            else: raise SystemExit(f'no cabe el paso en {pts[a]}')
            gates.append({'p': p, 'dir': (dx, dz), 'ends': e, 'walk': walk[:i + 1]})
    # Cada paso quita la valla que pisa el ramal y la remata en sus dos postes
    keep = [all(min(dist(p, w) for w in g['walk']) > GATE - 0.05 for g in gates) and dist(p, CURRO) > CURRO[2] - 0.2 for p, _ in fence]
    k = next((i for i in range(len(keep)) if keep[i] and not keep[i - 1]), 0)
    fence, keep = fence[k:] + fence[:k], keep[k:] + keep[:k]
    runs = []
    for (p, s), ok in zip(fence, keep):
        if not ok: runs.append([]) if runs and runs[-1] else None
        elif not runs: runs.append([(p, s)])
        else: runs[-1].append((p, s))
    runs = [r for r in runs if r]
    for g in gates:
        for e in g['ends']:
            # El extremo de valla más cercano que queda a ese lado del ramal
            side = lambda q: (q[0] - g['p'][0]) * (e[0] - g['p'][0]) + (q[1] - g['p'][1]) * (e[1] - g['p'][1])
            r, tail = min(((r, t) for r in runs for t in (0, -1) if side(r[t][0]) > 0), key=lambda o: dist(o[0][o[1]][0], e))
            tip = (e, r[tail][1])
            r.append(tip) if tail else r.insert(0, tip)
    sides = {}
    for r in runs:
        for i, (p, s) in enumerate(r):
            if s is None: continue
            lines = sides.setdefault(s, {'lines': [], 'gates': []})['lines']
            if i and r[i - 1][1] == s: lines[-1].append(p)
            else: lines.append([r[i - 1][0], p] if i else [p])
    for g in gates:
        s = min(((min(dist(g['ends'][0], p) for l in v['lines'] for p in l), k) for k, v in sides.items()))[1]
        sides[s]['gates'].append([round(g['p'][0], 1), round(g['p'][1], 1), round(math.atan2(*g['dir']), 2)])
    for s, v in sides.items():
        v['lines'] = [l for l in v['lines'] if len(l) > 1]
        full = max(v['lines'], key=len)
        m = len(full) // 2
        v['mid'] = full[m]
        w = min((near(full[m], pts[a], pts[b]) for a, b in ring), key=lambda q: dist(q, full[m]))
        long = dist(w, full[m])
        v['out'] = ((w[0] - full[m][0]) / long, (w[1] - full[m][1]) / long)
        v['long'] = sum(dist(p, q) for l in v['lines'] for p, q in zip(l, l[1:]))
        v['lines'] = [thin(l) for l in v['lines']]
    return sides

flat = lambda line: [round(v, 1) for p in line for v in p]
polys = [polygon(e) for e in parcels]
stages = [enclosure(n) for n in range(1, len(parcels) + 1)]
for i, st in enumerate(stages):
    print(i + 1, {k: (round(v['long']), len(v['gates']), tuple(round(c) for c in v['mid'])) for k, v in sorted(st.items())})
js = lambda v: json.dumps(v, separators=(',', ':'))
out = ['/** Generado por tools/bake-fences.py a partir de las pistas de relief.ts. No se toca a mano. */',
       'export interface BakedSide {', '  id: string;', '  /** Valla, en trozos [x, z, x, z…]; los cortes son los pasos */', '  lines: number[][];',
       '  /** Pasos canadienses: [x, z, hacia dónde va el camino] */', '  gates: number[][];', '  /** Hito de la ronda, y hacia dónde queda el camino */', '  mid: number[];', '  out: number[];', '}', '',
       '/** Por dónde pueden andar los caballos de cada parcela: [x, z, x, z…] */', 'export const GROUNDS: number[][] = [']
out += [f'  {js(flat(p))},' for p in polys] + ['];', '', '/** La valla con 1, 2… parcelas cercadas */', 'export const ENCLOSURES: BakedSide[][] = [']
for st in stages:
    out.append('  [')
    out += [f"    {{ id: '{k}', lines: {js([flat(l) for l in v['lines']])}, gates: {js(v['gates'])}, mid: {js(flat([v['mid']]))}, out: {js([round(c, 2) for c in v['out']])} }}," for k, v in sorted(st.items())]
    out.append('  ],')
(ROOT / 'fences.ts').write_text('\n'.join(out + ['];', '']))

if len(sys.argv) > 1:
    from PIL import Image, ImageDraw
    K, cells = 9, []
    for st, poly in zip(stages, polys):
        im = Image.new('RGB', (150 * K, 150 * K), '#6b8a55')
        d = ImageDraw.Draw(im)
        P = lambda p: ((p[0] + 4) * K - 20, (p[1] + 124) * K)
        d.polygon([P(p) for p in poly], fill='#9cc06a')
        for a, b in segs: d.line([P(a), P(b)], fill='#e7c899', width=int(3.4 * K))
        for i, v in enumerate(st.values()):
            for l in v['lines']: d.line([P(p) for p in l], fill=['#7a2020', '#20307a', '#50207a'][i % 3], width=4)
            for x, z, yaw in v['gates']:
                n = (math.cos(yaw) * GATE, -math.sin(yaw) * GATE)
                d.line([P((x - n[0], z - n[1])), P((x + n[0], z + n[1]))], fill='#ff2020', width=12)
            x, y = P(v['mid'])
            d.ellipse([x - 8, y - 8, x + 8, y + 8], fill='white')
        x, y = P(CURRO[:2])
        d.ellipse([x - 8 * K, y - 8 * K, x + 8 * K, y + 8 * K], outline='black', width=4)
        cells.append(im)
    sheet = Image.new('RGB', (450 * K, 300 * K))
    for i, im in enumerate(cells): sheet.paste(im, (i % 3 * 150 * K, i // 3 * 150 * K))
    sheet.resize((1800, 1200)).save(sys.argv[1])
