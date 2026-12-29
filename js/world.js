import * as THREE from 'three';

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

export function inPoly(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
}
export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  const px = a[0] + dx * t, pz = a[1] + dz * t;
  return { d: Math.hypot(x - px, z - pz), px, pz };
}
export const centroid = p => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];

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

export function buildWorld(scene, data) {
  const std = o => new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide, ...o });
  const lampGlow = new THREE.MeshBasicMaterial({ color: 0xbfc4c6 });

  // Ground
  const grassTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#6f8f4c'; g.fillRect(0, 0, w, h); noise(g, w, h, 5000, ['#7d9c55', '#628343', '#85a05c', '#8a8d58']); });
  grassTex.repeat.set(260, 260);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), std({ map: grassTex }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.06; ground.receiveShadow = true; scene.add(ground);

  // Roads: pale kerb band, asphalt on top, dashed centre line on wider roads.
  const asphalt = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4a4d50'; g.fillRect(0, 0, w, h); noise(g, w, h, 4000, ['#55585b', '#404346', '#5e6062']); });
  const kerb = new Soup(), road = new Soup(), dash = new Soup();
  for (const r of data.roads) {
    ribbon(kerb, r.p, r.w + 1.6, .01); ribbon(road, r.p, r.w, .035);
    if (r.w >= 7) for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], b = r.p[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
      for (let t = 3; t < len - 4; t += 7) {
        const x = a[0] + ux * t, z = a[1] + uz * t, nx = -uz * .08, nz = ux * .08;
        dash.quad([x - nx, .045, z - nz], [x + nx, .045, z + nz], [x + ux * 2.5 + nx, .045, z + uz * 2.5 + nz], [x + ux * 2.5 - nx, .045, z + uz * 2.5 - nz]);
      }
    }
  }
  scene.add(kerb.mesh(std({ color: 0xbdb5a3 })), road.mesh(std({ map: asphalt })), dash.mesh(std({ color: 0xe9e4cf })));

  // Mapped grounds and gardens
  const soups = { pitch: new Soup(), green: new Soup(), water: new Soup() };
  for (const a of data.areas) if (a.p.length > 2) flat(soups[a.k], a.p, a.k === 'pitch' ? .006 : .003);
  scene.add(soups.pitch.mesh(std({ color: 0xb59a6a })), soups.green.mesh(std({ color: 0x5f8a45 })), soups.water.mesh(std({ color: 0x4f8ea0, roughness: .2 })));

  // Buildings: real footprints, estimated heights and facades.
  const facade = base => canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); noise(g, w, h, 500, ['#ffffff18', '#00000012']);
    g.fillStyle = '#efe9da'; g.fillRect(22, 30, 84, 66);
    g.fillStyle = '#33505c'; g.fillRect(28, 36, 72, 54);
    g.fillStyle = '#7fa6b4'; g.fillRect(31, 39, 30, 22);
    g.fillStyle = '#d9d2c0'; g.fillRect(62, 36, 4, 54); g.fillRect(18, 24, 92, 7);
    g.fillStyle = '#00000030'; g.fillRect(0, 122, w, 6);
  });
  const paints = { academic: ['#d8c39a', '#e3d6bb', '#c9a98a'], hostel: ['#d9a88a', '#e0c6a2'], other: ['#d6d0c2', '#c9c4b4'] };
  const walls = {}, roofs = new Soup(), trim = new Soup(), buildings = [];
  for (const b of data.buildings) {
    const name = b.n || '', hostel = /bhavan|hostel/i.test(name);
    const [cx, cz] = centroid(b.p);
    const kind = hostel ? 'hostel' : /depart|admin|library|crc|lt-2|hall|centre|section/i.test(name) ? 'academic' : 'other';
    const levels = b.l || (hostel ? 5 : kind === 'academic' ? 3 : 2), H = levels * 3.3;
    const color = paints[kind][Math.abs(Math.round(cx + cz)) % paints[kind].length];
    const soup = (walls[color] ||= new Soup());
    for (let i = 0; i < b.p.length; i++) {
      const [ax, az] = b.p[i], [bx, bz] = b.p[(i + 1) % b.p.length], len = Math.hypot(bx - ax, bz - az);
      soup.quad([ax, 0, az], [bx, 0, bz], [bx, H, bz], [ax, H, az], Math.max(1, Math.round(len / 3.4)), levels);
      trim.quad([ax, H, az], [bx, H, bz], [bx, H + .8, bz], [ax, H + .8, az]);
    }
    flat(roofs, b.p, H + .05);
    buildings.push({ name, p: b.p, cx, cz, H, hostel });
  }
  for (const [color, s] of Object.entries(walls)) { const m = s.mesh(std({ map: facade(color) })); m.castShadow = true; scene.add(m); }
  scene.add(roofs.mesh(std({ color: 0x9a9184 })), trim.mesh(std({ color: 0xa4624a })));

  const labels = [];
  for (const b of buildings) if (b.name) { const s = label(b.name); s.position.set(b.cx, b.H + 4, b.cz); scene.add(s); labels.push(s); }

  // Gates
  const red = std({ color: 0x9d3b2e }), box = (g, w, h, d, m, x, y, z) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
  for (const gate of GATES) {
    let best = null;
    for (const r of data.roads) for (let i = 0; i < r.p.length - 1; i++) {
      const h = segDist(...gate.p, r.p[i], r.p[i + 1]);
      if (!best || h.d < best.d) best = { d: h.d, a: Math.atan2(r.p[i + 1][0] - r.p[i][0], r.p[i + 1][1] - r.p[i][1]) };
    }
    const g = new THREE.Group(); g.position.set(gate.p[0], 0, gate.p[1]); g.rotation.y = best.a; scene.add(g);
    for (const x of [-6.5, 6.5]) box(g, 2, 7, 2, red, x, 3.5, 0);
    box(g, 15.5, 1.8, 1.4, red, 0, 7.6, 0);
    const s = label('SVNIT · SURAT', .9, '#7c2a20'); s.position.set(0, 9.8, 0); g.add(s);
  }

  // Statue (mapped position, stylised figure)
  const statue = data.places.find(p => /statue/i.test(p.n));
  if (statue) {
    const g = new THREE.Group(); g.position.set(statue.p[0], 0, statue.p[1]); scene.add(g);
    const bronze = std({ color: 0x6d5434, metalness: .5, roughness: .5 });
    box(g, 4, 1, 4, std({ color: 0xc9c2b0 }), 0, .5, 0); box(g, 2, 2.4, 2, std({ color: 0xb9604a }), 0, 2.2, 0);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.55, 1.6, 4, 10), bronze); body.position.y = 4.7; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.38, 12, 10), bronze); head.position.y = 6.25; g.add(head);
  }

  // Trees and street lamps, instanced. Placement is decorative, not surveyed.
  const blocked = (x, z, m) => data.roads.some(r => r.p.some((p, i) => i && segDist(x, z, r.p[i - 1], p).d < r.w / 2 + m))
    || buildings.some(b => Math.abs(x - b.cx) < 90 && Math.abs(z - b.cz) < 90 && (inPoly(x, z, b.p) || b.p.some((p, i) => segDist(x, z, p, b.p[(i + 1) % b.p.length]).d < m + 1)))
    || data.areas.some(a => a.k === 'pitch' && inPoly(x, z, a.p));
  const trees = [], lamps = [];
  for (const r of data.roads) for (let i = 0; i < r.p.length - 1; i++) {
    const a = r.p[i], b = r.p[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    for (let t = 6; t < len; t += 11) {
      const side = rand() < .5 ? 1 : -1, off = r.w / 2 + 2.4 + rand() * 3;
      const x = a[0] + ux * t - uz * off * side, z = a[1] + uz * t + ux * off * side;
      if (!blocked(x, z, 1.4)) trees.push([x, z]);
      if (t % 33 < 11) { const o = r.w / 2 + 1.2; const lx = a[0] + ux * t + uz * o * side, lz = a[1] + uz * t - ux * o * side; if (!blocked(lx, lz, .4)) lamps.push([lx, lz]); }
    }
  }
  const xs = data.boundary.map(p => p[0]), zs = data.boundary.map(p => p[1]);
  for (let i = 0, n = 0; i < 6000 && n < 650; i++) {
    const x = Math.min(...xs) + rand() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + rand() * (Math.max(...zs) - Math.min(...zs));
    if (inPoly(x, z, data.boundary) && !blocked(x, z, 2.5)) { trees.push([x, z]); n++; }
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color();
  const inst = (geo, mat, list, y, scales, tint) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length); m.castShadow = true;
    list.forEach(([x, z], i) => { const s = scales[i]; M.compose(new THREE.Vector3(x, y * s, z), Q, new THREE.Vector3(s, s, s)); m.setMatrixAt(i, M); if (tint) m.setColorAt(i, C.set(pick(tint))); });
    scene.add(m); return m;
  };
  const sc = trees.map(() => .75 + rand() * .65);
  inst(new THREE.CylinderGeometry(.18, .32, 3.2, 6), std({ color: 0x6e5138 }), trees, 1.6, sc);
  const leaves = std({ color: 0xffffff, flatShading: true });
  inst(new THREE.IcosahedronGeometry(2.1, 1), leaves, trees, 4.2, sc, ['#3f6b34', '#4c7c3a', '#355f33', '#5c8a3e']);
  inst(new THREE.IcosahedronGeometry(1.35, 1), leaves, trees.map(([x, z]) => [x + .8, z - .5]), 5.6, sc, ['#4c7c3a', '#679447']);
  const ones = lamps.map(() => 1);
  inst(new THREE.CylinderGeometry(.07, .1, 5, 6), std({ color: 0x3c4446 }), lamps, 2.5, ones);
  inst(new THREE.SphereGeometry(.26, 8, 6), lampGlow, lamps, 5.1, ones);

  // Boundary wall with openings wherever a road or gate crosses it.
  const wall = new Soup(), bd = data.boundary;
  for (let i = 0; i < bd.length; i++) {
    const a = bd[i], b = bd[(i + 1) % bd.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(len / 3);
    for (let k = 0; k < n; k++) {
      const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], q = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n];
      const x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
      if (GATES.some(g => Math.hypot(x - g.p[0], z - g.p[1]) < 10) || data.roads.some(r => r.p.some((v, j) => j && segDist(x, z, r.p[j - 1], v).d < r.w / 2 + 2))) continue;
      wall.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], 2.2, q[1]], [p[0], 2.2, p[1]]);
    }
  }
  scene.add(wall.mesh(std({ color: 0xc88f6e })));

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
