import * as THREE from 'three';
import { inPoly, segDist, centroid } from './geo.js';
import { vivekanandBhavan, motherTeresaBhavan } from './vivekanand.js';
import { gajjarBhavan } from './gajjar.js';
import { library, brickGlass } from './landmarks.js';

// Only the Central Library follows a published description
// (svnit.ac.in/web/library/library.php). Other styles are illustrative, chosen by building type.
function styleOf(name, area) {
  if (/central library/i.test(name)) return 'library';
  if (/admin/i.test(name)) return 'admin';
  if (/bhavan|hostel/i.test(name)) return 'hostel';
  if (/workshop|lab|cryogenic|estate|service/i.test(name)) return 'workshop';
  if (/lt-2|seminar|hall|crc/i.test(name)) return 'lecture';
  if (/^new /i.test(name)) return 'modern';
  if (/depart|centre|section/i.test(name)) return 'brick';
  return area < 320 ? 'house' : 'plain';
}

// One texture tile = one window bay on one floor.
function tile(wall, kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), f = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  f(wall, 0, 0, 128, 128);
  for (let i = 0; i < 350; i++) f(i % 2 ? '#ffffff14' : '#00000012', (i * 53) % 127, (i * 91) % 125, 3, 2);
  const glass = (x, y, w, h) => { f('#2f4a58', x, y, w, h); f('#86aebf', x + 3, y + 3, w * .4, h * .4); };
  if (kind === 'brick') {
    g.strokeStyle = '#e8d5c455';
    for (let y = 0; y < 128; y += 10) { f('#e8d5c440', 0, y, 128, 1); for (let x = (y / 10) % 2 * 12; x < 128; x += 24) f('#e8d5c440', x, y, 1, 10); }
    f('#eee6d6', 30, 30, 68, 74); glass(36, 36, 56, 62); f('#eee6d6', 62, 36, 4, 62); f('#d9cdb6', 22, 22, 84, 9);
  } else if (kind === 'ribbon') {
    glass(0, 40, 128, 52); for (let x = 0; x < 128; x += 32) f('#cfd6d8', x, 40, 3, 52); f('#ffffffcc', 0, 30, 128, 9); f('#b5533c', 0, 104, 128, 24);
  } else if (kind === 'door') { // hostel room: door and window behind a corridor
    f('#6b4a35', 18, 36, 34, 92); glass(68, 46, 42, 40); f('#00000025', 0, 0, 128, 22);
  } else if (kind === 'tall') {
    f('#4d585c', 30, 20, 68, 92); glass(35, 25, 58, 82); for (let y = 25; y < 107; y += 20) f('#4d585c', 35, y, 58, 3);
  } else if (kind === 'slit') {
    glass(52, 24, 24, 84); f('#00000022', 0, 122, 128, 6);
  } else if (kind === 'curtain') {
    glass(8, 14, 112, 100); for (let x = 8; x <= 120; x += 28) f('#e8e4da', x, 14, 3, 100); f('#e8e4da', 8, 62, 112, 4);
  } else { f('#eee8da', 34, 34, 60, 58); glass(39, 39, 50, 48); f('#eee8da', 62, 39, 4, 48); f('#c9bda4', 28, 28, 72, 7); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const STYLES = {
  library: { paints: ['#ece7dc'], tile: 'curtain', floors: 3, fh: 4.4, bay: 4 },
  admin: { paints: ['#ead9b4'], tile: 'std', floors: 3, fh: 3.8, bay: 3.2 },
  hostel: { paints: ['#e2b08c', '#d9c48f', '#c9a7a0', '#b9c4a4', '#e0cdb0'], tile: 'door', floors: 5, fh: 3.1, bay: 3.4 },
  workshop: { paints: ['#b9bfc0', '#c2b49a'], tile: 'tall', floors: 1, fh: 6, bay: 4.5 },
  lecture: { paints: ['#d8c3a0', '#c6b7a6'], tile: 'slit', floors: 2, fh: 4.2, bay: 2.6 },
  modern: { paints: ['#f0ede4', '#e4e6e3'], tile: 'ribbon', floors: 4, fh: 3.5, bay: 4 },
  brick: { paints: ['#a9503a', '#b5654a', '#9c4a3c'], tile: 'brick', floors: 3, fh: 3.6, bay: 3 },
  house: { paints: ['#e9dcc0', '#d8e0d2', '#ecd3c2', '#cfd9e0', '#f1ead8'], tile: 'std', floors: 2, fh: 3, bay: 3 },
  plain: { paints: ['#d6d0c2', '#cdc3ae'], tile: 'std', floors: 2, fh: 3.3, bay: 3.4 }
};

export function addBuildings(scene, data, Soup, flat) {
  const std = o => new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide, ...o });
  const soups = new Map();
  const S = (key, make) => { if (!soups.has(key)) soups.set(key, { soup: new Soup(), make }); return soups.get(key).soup; };
  const solid = color => S(color, () => std({ color }));
  const buildings = [];

  // Box aligned to a wall: from a to b along it, sticking out by `out` metres.
  function slab(color, a, b, n, y, h, inner, outer) {
    const s = solid(color), P = (p, o, yy) => [p[0] + n[0] * o, yy, p[1] + n[1] * o];
    s.quad(P(a, outer, y), P(b, outer, y), P(b, outer, y + h), P(a, outer, y + h));
    s.quad(P(a, inner, y + h), P(b, inner, y + h), P(b, outer, y + h), P(a, outer, y + h));
    s.quad(P(a, inner, y), P(b, inner, y), P(b, outer, y), P(a, outer, y));
    for (const p of [a, b]) s.quad(P(p, inner, y), P(p, outer, y), P(p, outer, y + h), P(p, inner, y + h));
  }
  function block(color, x, z, w, h, d, y) { slab(color, [x - w / 2, z], [x + w / 2, z], [0, 1], y, h, -d / 2, d / 2); }
  function board(text, x, y, z, angle, width, hostel) {
    const c = document.createElement('canvas'); c.width = 768; c.height = 96;
    const g = c.getContext('2d'); g.fillStyle = hostel ? '#b3202a' : '#14333a'; g.fillRect(0, 0, 768, 96); g.fillStyle = '#fff';
    g.font = '700 42px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (hostel) { g.font = '600 30px system-ui,sans-serif'; g.fillText('છાત્રાલય · એસ.વી.એન.આઈ.ટી. સુરત', 384, 26, 730); g.font = '700 38px system-ui,sans-serif'; g.fillText(text.toUpperCase(), 384, 69, 730); }
    else g.fillText(text.toUpperCase(), 384, 50, 730);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 8), new THREE.MeshBasicMaterial({ map: t }));
    m.position.set(x, y, z); m.rotation.y = angle; scene.add(m);
  }

  for (const b of data.buildings) {
    const name = b.n || '', p = b.p, [cx, cz] = centroid(p);
    let area = 0; p.forEach((a, i) => { const c = p[(i + 1) % p.length]; area += a[0] * c[1] - c[0] * a[1]; }); area = Math.abs(area / 2);
    const kind = styleOf(name, area), st = STYLES[kind], seed = Math.abs(Math.round(cx * 7 + cz * 3));
    const color = st.paints[seed % st.paints.length];
    const levels = b.l || st.floors, fh = st.fh, H = levels * fh;
    const wall = S(kind + color, () => std({ map: tile(color, st.tile) }));
    const edges = p.map((a, i) => {
      const c = p[(i + 1) % p.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      let n = [(c[1] - a[1]) / len, -(c[0] - a[0]) / len];
      const m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
      if (inPoly(m[0] + n[0] * .3, m[1] + n[1] * .3, p)) n = [-n[0], -n[1]];
      return { a, c, len, n, m };
    });
    // Entrance: a long wall facing the nearest road.
    let front = null, best = Infinity;
    for (const e of edges) if (e.len > Math.min(8, Math.max(...edges.map(q => q.len)) - .1)) {
      let d = 1e9; for (const r of data.roads) for (let i = 1; i < r.p.length; i++) d = Math.min(d, segDist(e.m[0] + e.n[0] * 4, e.m[1] + e.n[1] * 4, r.p[i - 1], r.p[i]).d);
      const score = d - e.len * .25; if (score < best) { best = score; front = e; }
    }

    if (/H- ?13 .*vivekanand/i.test(name)) { vivekanandBhavan(scene, b.p); buildings.push({ name, p, cx, cz, H: 29, hostel: true }); continue; }

    if (/mother teresa/i.test(name)) { motherTeresaBhavan(scene, b.p); buildings.push({ name, p, cx, cz, H: 29, hostel: true }); continue; }

    if (/gajjar/i.test(name)) { buildings.push(...gajjarBhavan(scene, b.p, name)); continue; }

    if (front && (kind === 'library' || kind === 'admin')) { // modelled from campus photographs
      if (kind === 'library') library(scene, p, front, () => {}); else brickGlass(scene, p, front, data.roads);
      buildings.push({ name, p, cx, cz, H: 17, hostel: false });
      continue;
    }

    for (const e of edges) {
      const { a, c, len, n } = e, u = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
      const at = t => [a[0] + u[0] * t, a[1] + u[1] * t];
      wall.quad([a[0], 0, a[1]], [c[0], 0, c[1]], [c[0], H, c[1]], [a[0], H, a[1]], Math.max(1, Math.round(len / st.bay)), levels);
      if (kind !== 'house') slab('#8f877a', a, c, n, 0, .6, 0, .12); // plinth
      if (kind === 'hostel' && len > 7) for (let f = 1; f <= levels; f++) { // open corridors
        slab('#efe6d4', a, c, n, f * fh - .22, .22, 0, 1.3);
        if (f < levels) { slab('#7a5b4c', a, c, n, f * fh + .95, .1, 1.2, 1.3); for (let t = 0; t <= len; t += 3.4) slab('#efe6d4', at(Math.max(0, t - .1)), at(Math.min(len, t + .1)), n, f * fh, 1, 1.15, 1.3); }
      }
      if (kind === 'brick' || kind === 'admin' || kind === 'plain') for (let f = 1; f <= levels; f++) slab('#e6dcc8', a, c, n, f * fh - .25, .3, 0, .45);
      if (kind === 'modern') for (let f = 1; f <= levels; f++) slab('#ffffff', a, c, n, f * fh - .5, .18, 0, .9);
      if (kind === 'library' && e !== front) for (let t = .8; t < len; t += 1.5) slab('#b9bfb4', at(t - .08), at(t + .08), n, .9, H - 1.4, .1, .85); // louvres
      if (kind === 'lecture') for (let t = 0; t <= len; t += 5.2) slab('#a5604a', at(Math.max(0, t - .25)), at(Math.min(len, t + .25)), n, 0, H + .4, 0, .55);
      if (kind !== 'house') slab(kind === 'brick' ? '#e6dcc8' : '#a4624a', a, c, n, H, .9, -.25, .15); // parapet
    }

    // Roofs
    if (kind === 'house' || kind === 'workshop') {
      const s = solid(kind === 'house' ? (seed % 3 ? '#a5513a' : '#7d5a4c') : '#6f7f88');
      const rise = kind === 'house' ? 2.3 : 2.8;
      for (const { a, c } of edges) s.tri([a[0], H, a[1]], [c[0], H, c[1]], [cx, H + rise, cz]);
      flat(s, p, H - .05);
    } else {
      flat(solid('#989185'), p, H + .05);
      const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
      let placed = 0;
      for (let x = Math.min(...xs) + 3; x < Math.max(...xs) - 2; x += kind === 'library' ? 4 : 11)
        for (let z = Math.min(...zs) + 3; z < Math.max(...zs) - 2; z += kind === 'library' ? 4 : 11) {
          if (![[-2, -2], [2, -2], [-2, 2], [2, 2]].every(([i, j]) => inPoly(x + i, z + j, p))) continue;
          if (kind === 'library') { if (Math.hypot(x - cx, z - cz) > 9) solid('#1f3552').quad([x - 1.6, H + .5, z - 1.2], [x + 1.6, H + .5, z - 1.2], [x + 1.6, H + 1.4, z + 1.2], [x - 1.6, H + 1.4, z + 1.2]); }
          else if ((seed + placed++) % 3 === 0 && placed < 14) { block('#2c2f33', x, z, 1.8, 1.7, 1.8, H + .9); block('#8d867a', x, z, 2.2, .9, 2.2, H); } // water tank
        }
    }
    if (kind === 'library') {
      const r = Math.min(8, Math.sqrt(area) * .2);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0xbfe2ee, transparent: true, opacity: .72, roughness: .15, metalness: .2 }));
      dome.position.set(cx, H + .9, cz); scene.add(dome); block('#e8e4da', cx, cz, r * 1.7, .9, r * 1.7, H);
    }

    // Entrance porch, door and name board
    if (front && name) {
      const { m, n, len } = front, u = [(front.c[0] - front.a[0]) / len, (front.c[1] - front.a[1]) / len];
      const at = t => [m[0] + u[0] * t, m[1] + u[1] * t];
      const w = Math.min(len - 1, kind === 'admin' || kind === 'library' ? 16 : 7), deep = kind === 'admin' ? 5 : 3, top = kind === 'admin' || kind === 'library' ? Math.min(H - 1, 7.6) : 3.6;
      slab('#24343c', at(-w * .2), at(w * .2), n, 0, 3, 0, .2);
      slab(kind === 'brick' ? '#e6dcc8' : '#a5503c', at(-w / 2), at(w / 2), n, top, .5, 0, deep);
      for (let i = 0, k = kind === 'admin' ? 5 : 2; i < k; i++) { const t = -w / 2 + .3 + i * (w - .6) / (k - 1); slab('#f2ecdd', at(t - .25), at(t + .25), n, 0, top, deep - .7, deep - .2); }
      const bw = Math.min(len - .5, 11);
      board(name, m[0] + n[0] * (deep + .05), top + .5 + bw / 16, m[1] + n[1] * (deep + .05), Math.atan2(n[0], n[1]), bw, kind === 'hostel');
    }
    buildings.push({ name, p, cx, cz, H, hostel: kind === 'hostel' });
  }
  for (const { soup, make } of soups.values()) { const m = soup.mesh(make()); m.castShadow = true; scene.add(m); }
  return buildings;
}
