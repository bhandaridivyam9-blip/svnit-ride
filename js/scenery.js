import * as THREE from 'three';
import { inPoly, segDist } from './geo.js';

// Street dressing: trees, kerbs, markings, parked vehicles, hedges. Illustrative, not surveyed.
export function addScenery(scene, data, buildings, { Soup, rand, lite, lampGlow, gates }) {
  const std = o => new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide, ...o });
  const pick = a => a[rand() * a.length | 0];
  const segs = [];
  data.roads.forEach((r, id) => { for (let i = 1; i < r.p.length; i++) segs.push({ a: r.p[i - 1], b: r.p[i], w: r.w, id }); });
  const onOther = (x, z, id, m = 0) => segs.some(s => s.id !== id && segDist(x, z, s.a, s.b).d < s.w / 2 + m);
  const blocked = (x, z, m) => segs.some(s => segDist(x, z, s.a, s.b).d < s.w / 2 + m)
    || buildings.some(b => Math.abs(x - b.cx) < 90 && Math.abs(z - b.cz) < 90 && (inPoly(x, z, b.p) || b.p.some((p, i) => segDist(x, z, p, b.p[(i + 1) % b.p.length]).d < m + 1.5)))
    || data.areas.some(a => a.k === 'pitch' && inPoly(x, z, a.p));
  // Walk along every road segment; side(+1/-1) and offset are relative to the centre line.
  function along(step, start, fn) {
    for (const s of segs) {
      const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); if (len < .1) continue;
      const u = [(s.b[0] - s.a[0]) / len, (s.b[1] - s.a[1]) / len];
      for (let t = start; t < len; t += step) fn(s, t, len, u, (side, off, tt = t) => [s.a[0] + u[0] * tt - u[1] * off * side, s.a[1] + u[1] * tt + u[0] * off * side]);
    }
  }
  // ---- Painted kerbs, lane lines, soil verge ----
  const yellow = new Soup(), black = new Soup(), white = new Soup(), soil = new Soup();
  along(1.6, 0, (s, t, len, u, P) => {
    const end = Math.min(len, t + 1.6), odd = Math.round(t / 1.6) % 2;
    for (const side of [-1, 1]) {
      const mid = P(side, s.w / 2 + .2, (t + end) / 2);
      if (onOther(mid[0], mid[1], s.id, .1)) continue;
      const q = (soup, o0, o1, y0, y1) => { const a = P(side, o0, t), b = P(side, o1, t), c = P(side, o1, end), d = P(side, o0, end); soup.quad([a[0], y0, a[1]], [b[0], y1, b[1]], [c[0], y1, c[1]], [d[0], y0, d[1]]); };
      if (s.w >= 5) {
        const paint = odd ? black : s.w >= 7 ? yellow : white;
        q(paint, s.w / 2, s.w / 2, .03, .2); q(paint, s.w / 2, s.w / 2 + .3, .2, .2);
        q(soil, s.w / 2 + .3, s.w / 2 + 2.6, .008, .008);
        q(white, s.w / 2 - .42, s.w / 2 - .28, .05, .05);
      }
    }
  });
  // ---- Zebra crossings near junctions of the wider roads ----
  const joins = new Map();
  for (const r of data.roads) r.p.forEach((p, i) => { const k = p.join(); const j = joins.get(k) || joins.set(k, { p, arms: [] }).get(k); for (const q of [r.p[i - 1], r.p[i + 1]]) if (q) j.arms.push({ q, w: r.w }); });
  for (const { p, arms } of joins.values()) {
    if (arms.length < 3) continue;
    for (const { q, w } of arms) {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (w < 7 || len < 16) continue;
      const u = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = [-u[1], u[0]];
      for (let o = -w / 2 + .9; o < w / 2 - .8; o += 1) {
        const P = (d, side) => [p[0] + u[0] * d + n[0] * side, .055, p[1] + u[1] * d + n[1] * side];
        white.quad(P(7, o), P(7, o + .5), P(10, o + .5), P(10, o));
      }
    }
  }
  scene.add(yellow.mesh(std({ color: 0xf2c11d })), black.mesh(std({ color: 0x1d1e20 })), white.mesh(std({ color: 0xf4f4ee })), soil.mesh(std({ color: 0xb07a48 })));

  // ---- Instancing in 200 m tiles so off-screen tiles are skipped ----
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  function inst(geo, mat, list, { shadow = true, tint } = {}) {
    const cells = new Map();
    for (const o of list) { const k = Math.floor(o.x / 200) + ',' + Math.floor(o.z / 200); (cells.get(k) || cells.set(k, []).get(k)).push(o); }
    for (const cell of cells.values()) {
      const m = new THREE.InstancedMesh(geo, mat, cell.length); m.castShadow = shadow;
      cell.forEach((o, i) => { const s = o.s || 1; Q.setFromAxisAngle(UP, o.a || 0); M.compose(new THREE.Vector3(o.x, o.y || 0, o.z), Q, new THREE.Vector3(s, s, s)); m.setMatrixAt(i, M); if (tint) m.setColorAt(i, C.set(pick(tint))); });
      m.computeBoundingSphere(); scene.add(m);
    }
  }
  // Merge simple shapes into one vertex-coloured geometry.
  function merge(parts) {
    const pos = [], nor = [], col = [];
    for (const [geo, color, x, y, z, ry = 0] of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo; g.rotateY(ry).translate(x, y, z); C.set(color);
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) col.push(C.r, C.g, C.b);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return out;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
  const painted = std({ vertexColors: true, side: THREE.FrontSide });

  // ---- Leafy trees: crossed leaf-cluster cards ----
  const leafCanvas = document.createElement('canvas'); leafCanvas.width = leafCanvas.height = 256;
  const g = leafCanvas.getContext('2d');
  for (let i = 0; i < 850; i++) {
    const a = rand() * 6.283, r = Math.sqrt(rand()) * 112, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * .9;
    g.fillStyle = pick(['#3f7d22', '#549a2b', '#6bb336', '#86c446', '#2f641c', '#a0d35a']);
    g.save(); g.translate(x, y); g.rotate(rand() * 6.283); g.beginPath(); g.ellipse(0, 0, 9, 4.5, 0, 0, 6.283); g.fill(); g.restore();
  }
  const leafTex = new THREE.CanvasTexture(leafCanvas); leafTex.colorSpace = THREE.SRGBColorSpace;
  const cards = [], uvs = [], normals = [];
  const count = lite ? 11 : 17;
  for (let i = 0; i < count; i++) {
    const card = new THREE.PlaneGeometry(2.7, 2.7).toNonIndexed();
    const a = i * 2.4, rr = i ? 1.15 + (i % 3) * .35 : 0, y = 5 + ((i * 7) % 5) * .5 - 1;
    card.rotateX(((i % 5) - 2) * .35).rotateY(a * 1.7).translate(Math.cos(a) * rr, y, Math.sin(a) * rr);
    cards.push(...card.attributes.position.array); uvs.push(...card.attributes.uv.array);
    for (let v = 0; v < 6; v++) normals.push(Math.cos(a) * .35, .9, Math.sin(a) * .35); // lit as one soft crown
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(cards, 3)); crown.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); crown.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  const leafMat = new THREE.MeshLambertMaterial({ map: leafTex, alphaTest: .45, side: THREE.DoubleSide, emissive: 0x1d3a0c });
  const trunk = merge([[cyl(.16, .27, 4.2), '#6b4a33', 0, 2.1, 0], [cyl(.19, .2, .45), '#f2f0e8', 0, 1.05, 0], [cyl(.215, .225, .45), '#a8352a', 0, .6, 0]]);
  const trees = [], lamps = [], hedges = [], cars = [], cycles = [];
  along(9, 4, (s, t, len, u, P) => {
    if (s.w < 4) return;
    for (const side of [-1, 1]) if (rand() < .62) { const [x, z] = P(side, s.w / 2 + 2.9 + rand() * 1.6); if (!blocked(x, z, 1.8)) trees.push({ x, z, s: .8 + rand() * .45, a: rand() * 6 }); }
  });
  along(30, 12, (s, t, len, u, P) => { const side = Math.round(t / 30) % 2 ? 1 : -1; const [x, z] = P(side, s.w / 2 + 1); if (!blocked(x, z, .5)) lamps.push({ x, z, a: Math.atan2(u[0], u[1]) + (side > 0 ? Math.PI / 2 : -Math.PI / 2) }); });
  along(2.4, 1, (s, t, len, u, P) => {
    if (s.w < 5 || (s.id % 3) || t > len - 2) return;
    const [x, z] = P(s.id % 2 ? 1 : -1, s.w / 2 + 2); if (!blocked(x, z, 1.4)) hedges.push({ x, z, a: Math.atan2(u[0], u[1]) });
  });
  along(17, 7, (s, t, len, u, P) => {
    const near = buildings.some(b => Math.hypot(s.a[0] + u[0] * t - b.cx, s.a[1] + u[1] * t - b.cz) < 45);
    if (!near || s.w < 5) return;
    const side = rand() < .5 ? 1 : -1, a = Math.atan2(u[0], u[1]);
    if (rand() < .22) { const [x, z] = P(side, s.w / 2 + 1.7); if (!blocked(x, z, 1.1)) cars.push({ x, z, a }); }
    else if (rand() < .2) for (let i = 0; i < 4; i++) { const [x, z] = P(side, s.w / 2 + 1.6, t + i * .7); if (!blocked(x, z, 1)) cycles.push({ x, z, a: a + Math.PI / 2 }); }
  });
  const xs = data.boundary.map(p => p[0]), zs = data.boundary.map(p => p[1]);
  for (let i = 0, n = 0; i < 7000 && n < (lite ? 350 : 600); i++) {
    const x = Math.min(...xs) + rand() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + rand() * (Math.max(...zs) - Math.min(...zs));
    if (inPoly(x, z, data.boundary) && !blocked(x, z, 4)) { trees.push({ x, z, s: .8 + rand() * .6, a: rand() * 6 }); n++; }
  }
  // Mapped woodland gets a dense canopy.
  for (const a of data.areas) if (a.k === 'wood') {
    const ax = a.p.map(p => p[0]), az = a.p.map(p => p[1]);
    for (let x = Math.min(...ax); x < Math.max(...ax); x += 6) for (let z = Math.min(...az); z < Math.max(...az); z += 6) {
      const tx = x + rand() * 4, tz = z + rand() * 4;
      if (inPoly(tx, tz, a.p) && !blocked(tx, tz, 1.5)) trees.push({ x: tx, z: tz, s: .8 + rand() * .7, a: rand() * 6 });
    }
  }
  // Groves, palms and shrubs for a greener campus (placement is decorative).
  const palms = [], bushes = [];
  const spot = m => { for (let k = 0; k < 20; k++) { const x = Math.min(...data.boundary.map(p => p[0])) + rand() * 1200, z = Math.min(...data.boundary.map(p => p[1])) + rand() * 1330; if (inPoly(x, z, data.boundary) && !blocked(x, z, m)) return [x, z]; } };
  for (let i = 0; i < (lite ? 45 : 80); i++) {
    const c = spot(6); if (!c) continue;
    for (let j = 0; j < 7; j++) { const x = c[0] + (rand() - .5) * 18, z = c[1] + (rand() - .5) * 18; if (!blocked(x, z, 3)) trees.push({ x, z, s: .75 + rand() * .7, a: rand() * 6 }); }
  }
  along(23, 15, (s, t, len, u, P) => { if (s.w < 7) return; for (const side of [-1, 1]) { const [x, z] = P(side, s.w / 2 + 1.9); if (s.id % 2 === 0 && !blocked(x, z, 1.2)) palms.push({ x, z, s: .85 + rand() * .3, a: rand() * 6 }); } });
  for (let i = 0; i < (lite ? 500 : 1100); i++) { const c = spot(3.2); if (c) bushes.push({ x: c[0], z: c[1], s: .6 + rand() * .9, a: rand() * 6 }); }
  const leaf = [[cyl(.14, .24, 7), '#8d7a60', 0, 3.5, 0]];
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; leaf.push([box(.55, .05, 3).rotateX(.38), i % 2 ? '#3f7d22' : '#549a2b', Math.sin(a) * 1.35, 6.75, Math.cos(a) * 1.35, a]); }
  inst(merge(leaf), painted, palms, { shadow: !lite });
  inst(merge([[new THREE.IcosahedronGeometry(.75, 0), '#4d8a2c', 0, .5, 0], [new THREE.IcosahedronGeometry(.55, 0), '#66a536', .55, .4, .25], [new THREE.IcosahedronGeometry(.5, 0), '#38701f', -.45, .35, -.3]]), painted, bushes, { shadow: false });
  inst(trunk, painted, trees);
  inst(crown, leafMat, trees, { shadow: !lite, tint: ['#ffffff', '#e6f5c8', '#c9e6b0', '#f4ffd9'] });
  inst(merge([[cyl(.07, .1, 6), '#41484b', 0, 3, 0], [box(.08, .08, 1.1), '#41484b', 0, 5.95, .55]]), painted, lamps, { shadow: false });
  inst(merge([[box(.3, .12, .5), '#ffffff', 0, 5.86, 1.05]]), lampGlow, lamps, { shadow: false });
  inst(merge([[box(.7, .85, 2.45), '#3f7a2a', 0, .43, 0], [box(.55, .12, 2.3), '#5c9c37', 0, .9, 0]]), painted, hedges, { shadow: false });
  // Cars: white body with tinted copies; wheels and glass in a second batch so tint misses them.
  inst(merge([[box(1.7, .6, 3.9), '#ffffff', 0, .72, 0], [box(1.5, .14, 1.8), '#ffffff', 0, 1.56, -.2]]), std({ roughness: .35, metalness: .3 }), cars, { tint: ['#f4f4f2', '#f4f4f2', '#c6ccd1', '#2f4f8f', '#a33b32'] });
  const wheel = () => cyl(.33, .33, .22, 14).rotateZ(Math.PI / 2);
  inst(merge([[box(1.55, .5, 2.1), '#26343d', 0, 1.25, -.15], ...[[-.82, 1.25], [.82, 1.25], [-.82, -1.25], [.82, -1.25]].map(([x, z]) => [wheel(), '#17181a', x, .33, z])]), painted, cars);
  const ring = () => new THREE.TorusGeometry(.32, .028, 5, 18).rotateY(Math.PI / 2);
  inst(merge([[ring(), '#202224', 0, .34, .52], [ring(), '#202224', 0, .34, -.52], [box(.04, .05, 1), '#2b5fb0', 0, .62, 0], [box(.04, .5, .05), '#2b5fb0', 0, .6, -.2], [box(.45, .03, .03), '#17181a', 0, .92, .45], [box(.12, .05, .25), '#17181a', 0, .87, -.22]]), painted, cycles, { shadow: false });

  // ---- Boundary wall with pillars, open wherever a road or gate crosses it ----
  const wall = new Soup(), cap = new Soup(), bd = data.boundary, pillars = [];
  for (let i = 0; i < bd.length; i++) {
    const a = bd[i], b = bd[(i + 1) % bd.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(len / 3);
    for (let k = 0; k < n; k++) {
      const at = f => [a[0] + (b[0] - a[0]) * f / n, a[1] + (b[1] - a[1]) * f / n], p = at(k), q = at(k + 1), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
      if (gates.some(gt => Math.hypot(x - gt.p[0], z - gt.p[1]) < 10) || segs.some(s => segDist(x, z, s.a, s.b).d < s.w / 2 + 2)) continue;
      wall.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], 2, q[1]], [p[0], 2, p[1]]);
      cap.quad([p[0], 2, p[1]], [q[0], 2, q[1]], [q[0], 2.3, q[1]], [p[0], 2.3, p[1]]);
      pillars.push({ x: p[0], z: p[1] });
    }
  }
  scene.add(wall.mesh(std({ color: 0xf1ece0 })), cap.mesh(std({ color: 0xb4463a })));
  inst(merge([[box(.42, 2.5, .42), '#e8a9a0', 0, 1.25, 0], [box(.52, .14, .52), '#b4463a', 0, 2.55, 0]]), painted, pillars, { shadow: false });
}
