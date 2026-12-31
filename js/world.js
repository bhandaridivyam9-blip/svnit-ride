import * as THREE from 'three';
import { inPoly, segDist, centroid } from './geo.js';
import { addBuildings } from './buildings.js';
import { addScenery } from './scenery.js';
import { FORESTS, PITCHES, COURTS } from './landscape.js';
import { mainGate, secondGate } from './landmarks.js';

export const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const pick = a => a[rand() * a.length | 0];

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const noise = (g, w, h, n, colors, s = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = pick(colors); g.fillRect(rand() * w, rand() * h, s, s); } };

// Triangle soup builder, one merged mesh per material.
class Soup {
  constructor() { this.p = []; this.uv = []; }
  tri(a, b, c, ua = [0, 0], ub = [1, 0], uc = [1, 1]) { this.p.push(...a, ...b, ...c); this.uv.push(...ua, ...ub, ...uc); }
  quad(a, b, c, d, u = 1, v = 1) { this.tri(a, b, c, [0, 0], [u, 0], [u, v]); this.tri(a, c, d, [0, 0], [u, v], [0, v]); }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; return m;
  }
}

export { inPoly, segDist, centroid };

export const GATES = [{ n: 'Old Gate (Ichchhanath)', p: [1, -504] }, { n: 'New Gate (Dumas Road)', p: [-306, -369] }];

function ribbon(soup, pts, width, y) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = -(bz - az) / len * width / 2, nz = (bx - ax) / len * width / 2;
    soup.quad([ax - nx, y, az - nz], [ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx - nx, y, bz - nz], width / 6, len / 6);
  }
  for (const [x, z] of pts) for (let k = 0; k < 10; k++) { // round joints
    const a = k / 10 * Math.PI * 2, b = (k + 1) / 10 * Math.PI * 2, r = width / 2;
    soup.tri([x, y - .002, z], [x + Math.cos(b) * r, y - .002, z + Math.sin(b) * r], [x + Math.cos(a) * r, y - .002, z + Math.sin(a) * r]);
  }
}
function flat(soup, pts, y, scale = 8) {
  const shape = pts.map(p => new THREE.Vector2(p[0], p[1]));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(shape, [])) {
    const t = [pts[a], pts[b], pts[c]];
    if ((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) > 0) t.reverse();
    soup.tri(...t.map(p => [p[0], y, p[1]]), ...t.map(p => [p[0] / scale, p[1] / scale]));
  }
}

export function label(text, size = 1, bg = 'rgba(9,30,33,.86)') {
  const t = canvasTex(512, 96, g => {
    g.fillStyle = bg; g.beginPath(); g.roundRect(4, 6, 504, 84, 24); g.fill();
    g.fillStyle = '#fff'; g.font = '600 34px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 50, 470);
  }, false);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
  s.scale.set(12 * size, 2.25 * size, 1); return s;
}

export function buildWorld(scene, data, lite = false) {
  const std = o => new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide, ...o });
  const lampGlow = new THREE.MeshBasicMaterial({ color: 0xbfc4c6 });

  // Ground
  const photo = (file, rep, srgb = true) => { const t = new THREE.TextureLoader().load('./assets/' + file); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; return t; };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), std({ map: photo('grass.jpg', 520), color: new THREE.Color(1.75, 1.85, 1.35) }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.06; ground.receiveShadow = true; scene.add(ground);

  // Roads: pale kerb band, asphalt on top, dashed centre line on wider roads.
  const asphalt = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#6b6968'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const x = rand() * w, y = rand() * h, r = 20 + rand() * 70, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, pick(['rgba(40,38,36,.16)', 'rgba(170,160,145,.13)'])); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
    noise(g, w, h, 26000, ['#85827e', '#55534f', '#96928b', '#474543'], 2);
  });
  const road = new Soup();
  for (const r of data.roads) {
    ribbon(road, r.p, r.w + 1, .035);
  }
  scene.add(road.mesh(std({ map: asphalt, normalMap: photo('dirt_normal.jpg', 2, false), normalScale: new THREE.Vector2(.5, .5), roughness: .88 })));

  // Mapped grounds and gardens
  const soups = { pitch: new Soup(), green: new Soup(), water: new Soup(), wood: new Soup() };
  for (const a of data.areas) if (a.p.length > 2) flat(soups[a.n === 'Student activity ground' ? 'green' : a.k], a.p, a.k === 'pitch' ? .006 : .003);
  for (const p of PITCHES) flat(soups.pitch, p, .009);
  for (const p of FORESTS) flat(soups.wood, p, .002);
  const courts = new Soup(); for (const p of COURTS) flat(courts, p, .011);
  scene.add(courts.mesh(std({ color: 0x4f7f86 })));
  scene.add(soups.pitch.mesh(std({ color: 0xb59a6a })), soups.green.mesh(std({ color: 0x5f8a45 })), soups.water.mesh(std({ color: 0x4f8ea0, roughness: .2 })), soups.wood.mesh(std({ color: 0x3f6a2c })));

  // Buildings: mapped footprints, designed by type.
  const buildings = addBuildings(scene, data, Soup, flat);

  const labels = [];
  for (const b of buildings) if (b.name) { const s = label(b.name); s.position.set(b.cx, b.H + 4, b.cz); scene.add(s); labels.push(s); }

  const box = (g, w, h, d, m, x, y, z) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };

  // Gates, both modelled from photographs. Headings point into the campus.
  GATES.forEach((gate, index) => {
    if (index) return secondGate(scene, gate.p, Math.atan2(.674, .739)); // square to the boundary there
    let best = null;
    for (const r of data.roads) for (let i = 0; i < r.p.length - 1; i++) {
      const h = segDist(...gate.p, r.p[i], r.p[i + 1]);
      if (!best || h.d < best.d) best = { d: h.d, dx: r.p[i + 1][0] - r.p[i][0], dz: r.p[i + 1][1] - r.p[i][1] };
    }
    if (best.dx * -gate.p[0] + best.dz * -gate.p[1] < 0) { best.dx = -best.dx; best.dz = -best.dz; }
    mainGate(scene, gate.p, Math.atan2(best.dx, best.dz));
  });

  // Statue (mapped position, stylised figure)
  const statue = data.places.find(p => /statue/i.test(p.n));
  if (statue) {
    const g = new THREE.Group(); g.position.set(statue.p[0], 0, statue.p[1]); scene.add(g);
    const bronze = std({ color: 0x6d5434, metalness: .5, roughness: .5 });
    box(g, 4, 1, 4, std({ color: 0xc9c2b0 }), 0, .5, 0); box(g, 2, 2.4, 2, std({ color: 0xb9604a }), 0, 2.2, 0);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.55, 1.6, 4, 10), bronze); body.position.y = 4.7; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.38, 12, 10), bronze); head.position.y = 6.25; g.add(head);
  }

  addScenery(scene, data, buildings, { Soup, rand, lite, lampGlow, gates: GATES });

  // Collision grid of building edges.
  const grid = new Map(), CELL = 20;
  buildings.forEach(b => b.p.forEach((a, i) => {
    const c = b.p[(i + 1) % b.p.length];
    for (let x = Math.floor(Math.min(a[0], c[0]) / CELL) - 1; x <= Math.floor(Math.max(a[0], c[0]) / CELL) + 1; x++)
      for (let z = Math.floor(Math.min(a[1], c[1]) / CELL) - 1; z <= Math.floor(Math.max(a[1], c[1]) / CELL) + 1; z++) {
        const k = x + ',' + z; (grid.get(k) || grid.set(k, []).get(k)).push([a, c, b]);
      }
  }));
  const onRoad = (x, z) => data.roads.some(r => r.p.some((p, i) => i && segDist(x, z, r.p[i - 1], p).d < 1.6));
  // Returns a corrected position, or null if the move must be refused.
  function collide(x, z, r = .7) {
    const edges = grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
    if (!edges || onRoad(x, z)) return { x, z, hit: false }; // mapped roads stay rideable (arcades, bridges)
    let hit = false;
    for (let pass = 0; pass < 2; pass++) for (const [a, c, b] of edges) {
      const s = segDist(x, z, a, c);
      if (inPoly(x, z, b.p)) return null;
      if (s.d < r && s.d > 1e-4) { x = s.px + (x - s.px) / s.d * r; z = s.pz + (z - s.pz) / s.d * r; hit = true; }
    }
    return { x, z, hit };
  }
  return { buildings, labels, collide, onRoad, lampGlow };
}
