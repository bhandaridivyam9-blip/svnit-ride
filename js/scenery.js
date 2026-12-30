import { FORESTS } from './landscape.js';
import * as THREE from 'three';
import { inPoly, segDist } from './geo.js';

// Street dressing: trees, kerbs, markings, parked vehicles, hedges. Illustrative, not surveyed.
export function addScenery(scene, data, buildings, { Soup, rand, lite, lampGlow, gates }) {
  const std = o => new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide, ...o });
  const pick = a => a[rand() * a.length | 0];
  const segs = [];
  data.roads.forEach((r, id) => { for (let i = 1; i < r.p.length; i++) segs.push({ a: r.p[i - 1], b: r.p[i], w: r.w, id }); });
  const onOther = (x, z, id, m = 0) => segs.some(s => s.id !== id && segDist(x, z, s.a, s.b).d < s.w / 2 + m);
  // Keep the gate and the library front open to view.
  const open = [...(scene.userData.clear || []), ...(gates ? [[...gates[0].p, 24], [...gates[1].p, 23]] : []), ...buildings.filter(b => /central library/i.test(b.name)).map(b => [b.cx, b.cz, Math.max(...b.p.map(q => Math.hypot(q[0] - b.cx, q[1] - b.cz))) + 7])];
  const blocked = (x, z, m) => open.some(o => Math.hypot(x - o[0], z - o[1]) < o[2]) || segs.some(s => segDist(x, z, s.a, s.b).d < s.w / 2 + m)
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
  // ---- Sandy shoulders scattered with dry leaves; campus roads have no painted kerbs ----
  const dirt = document.createElement('canvas'); dirt.width = dirt.height = 256;
  const d = dirt.getContext('2d'); d.fillStyle = '#b08d68'; d.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { d.fillStyle = pick(['#c4a37c', '#9a7450', '#8a5f3a', '#b9996f', '#a07a46', '#7d8a45']); d.fillRect(rand() * 256, rand() * 256, 1 + rand() * 4, 1 + rand() * 3); }
  const dirtTex = new THREE.CanvasTexture(dirt); dirtTex.wrapS = dirtTex.wrapT = THREE.RepeatWrapping; dirtTex.colorSpace = THREE.SRGBColorSpace;
  const soil = new Soup();
  for (const s of segs) {
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); if (len < .1) continue;
    const nx = -(s.b[1] - s.a[1]) / len, nz = (s.b[0] - s.a[0]) / len, half = s.w / 2 + (s.w >= 5 ? 3.6 : 1.4);
    soil.quad([s.a[0] - nx * half, .012, s.a[1] - nz * half], [s.a[0] + nx * half, .012, s.a[1] + nz * half], [s.b[0] + nx * half, .012, s.b[1] + nz * half], [s.b[0] - nx * half, .012, s.b[1] - nz * half], half / 2.5, len / 5);
  }
  scene.add(soil.mesh(std({ map: dirtTex })));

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

  // ---- Trees, as seen on campus: trunks painted brick red with a white band ----
  function leaves(colors, flowers) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    for (let i = 0; i < 1100; i++) {
      const a = rand() * 6.283, r = Math.sqrt(rand()) * 118, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * .85;
      g.fillStyle = flowers && i % 6 === 0 ? pick(flowers) : pick(colors);
      g.save(); g.translate(x, y); g.rotate(rand() * 6.283); g.beginPath(); g.ellipse(0, 0, 7.5, 3, 0, 0, 6.283); g.fill(); g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const GREENS = ['#2e5a1c', '#3f7426', '#528a2c', '#6ba033', '#24481a', '#83ad3e'];
  const count = lite ? 12 : 20, cards = [], uvs = [], normals = [];
  for (let i = 0; i < count; i++) {
    const card = new THREE.PlaneGeometry(3.4, 3.4).toNonIndexed();
    const a = i * 2.4, rr = i ? 1.2 + (i % 4) * .65 : 0, y = 7.4 + ((i * 7) % 5) * .55 - 1.2;
    card.rotateX(((i % 5) - 2) * .45).rotateY(a * 1.7).translate(Math.cos(a) * rr, y, Math.sin(a) * rr);
    cards.push(...card.attributes.position.array); uvs.push(...card.attributes.uv.array);
    for (let v = 0; v < 6; v++) normals.push(Math.cos(a) * .4, .85, Math.sin(a) * .4);
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(cards, 3)); crown.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); crown.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  const foliage = tex => new THREE.MeshLambertMaterial({ map: tex, alphaTest: .45, side: THREE.DoubleSide, emissive: 0x0c1c05 });
  const limb = (a, b, r0, r1, color) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), geo = new THREE.CylinderGeometry(r1, r0, d.length(), 7); geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())); return [geo, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; };
  const RED = '#8e3a30', WHITE = '#eeeae0', BARK = '#5d4a3a';
  const trunk = merge([limb([0, 0, 0], [0, 1.1, 0], .3, .27, RED), limb([0, 1.1, 0], [0, 1.5, 0], .275, .26, WHITE), limb([0, 1.5, 0], [.15, 3.4, 0], .25, .2, BARK),
    limb([.15, 3.4, 0], [1.6, 7, .5], .17, .07, BARK), limb([.15, 3.4, 0], [-1.3, 7.2, -.6], .16, .07, BARK), limb([.1, 3, 0], [.2, 6.8, 1.3], .12, .05, BARK)]);
  const trees = [], flowering = [], ashoka = [], palms = [], fans = [], bushes = [], lamps = [], cycles = [], bins = [];
  const tree = (x, z, s = .8 + rand() * .45) => (rand() < .06 ? flowering : trees).push({ x, z, s, a: rand() * 6 });
  along(6.5, 3, (s, t, len, u, P) => {
    if (s.w < 4) return;
    for (const side of [-1, 1]) if (rand() < .85) { const [x, z] = P(side, s.w / 2 + 2.3 + rand() * 1.2, t + rand() * 2); if (!blocked(x, z, 1.5)) tree(x, z); }
  });
  along(30, 12, (s, t, len, u, P) => { const side = Math.round(t / 30) % 2 ? 1 : -1; const [x, z] = P(side, s.w / 2 + 1.1); if (!blocked(x, z, .5)) lamps.push({ x, z, a: Math.atan2(u[0], u[1]) + (side > 0 ? Math.PI / 2 : -Math.PI / 2) }); });
  along(46, 20, (s, t, len, u, P) => { const [x, z] = P(1, s.w / 2 + 1.3); if (!blocked(x, z, .7)) bins.push({ x, z }); });
  // Long rows of parked cycles by the hostels and the library.
  along(19, 6, (s, t, len, u, P) => {
    const near = buildings.some(b => (b.hostel || /library/i.test(b.name)) && Math.hypot(s.a[0] + u[0] * t - b.cx, s.a[1] + u[1] * t - b.cz) < 55);
    if (!near || rand() < .4) return;
    for (let i = 0; i < 12; i++) { const tt = t + i * .65; if (tt > len) break; const [x, z] = P(1, s.w / 2 + 1.5, tt); if (!blocked(x, z, .9)) cycles.push({ x, z, a: Math.atan2(u[0], u[1]) + Math.PI / 2 }); }
  });
  // Ashoka trees in front of named buildings.
  for (const b of buildings) if (b.name) b.p.forEach((a, i) => {
    const c = b.p[(i + 1) % b.p.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < 14) return;
    let n = [(c[1] - a[1]) / len, -(c[0] - a[0]) / len]; if (inPoly((a[0] + c[0]) / 2 + n[0] * .5, (a[1] + c[1]) / 2 + n[1] * .5, b.p)) n = [-n[0], -n[1]];
    for (let t = 2; t < len; t += 5.5) { const x = a[0] + (c[0] - a[0]) * t / len + n[0] * 5.5, z = a[1] + (c[1] - a[1]) * t / len + n[1] * 5.5; if (Math.abs(t - len / 2) > 7 && rand() < .5 && !blocked(x, z, 1)) ashoka.push({ x, z, s: .8 + rand() * .35 }); }
  });
  // Mapped woodland and the dense green of the rest of the campus.
  const xs = data.boundary.map(p => p[0]), zs = data.boundary.map(p => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), W = Math.max(...xs) - x0, D = Math.max(...zs) - z0;
  for (let i = 0, n = 0; i < 26000 && n < (lite ? 1000 : 2400); i++) {
    const x = x0 + rand() * W, z = z0 + rand() * D;
    if (!inPoly(x, z, data.boundary) || blocked(x, z, 3.5)) continue;
    n++;
    if (n % 45 === 0) fans.push({ x, z, s: .85 + rand() * .3 }); else if (n % 13 === 0) palms.push({ x, z, s: .85 + rand() * .3, a: rand() * 6 }); else tree(x, z, .75 + rand() * .7);
    if (n % 2 === 0) bushes.push({ x: x + 2.5, z: z + 2, s: .6 + rand() * .9, a: rand() * 6 });
  }
  // The thick woodland blocks: cheap low-poly trees, packed close so the canopy joins up.
  const woods = [], gap = lite ? 11 : 8;
  for (const poly of FORESTS) {
    const px = poly.map(p => p[0]), pz = poly.map(p => p[1]);
    for (let x = Math.min(...px); x < Math.max(...px); x += gap) for (let z = Math.min(...pz); z < Math.max(...pz); z += gap) {
      const jx = x + (rand() - .5) * gap * .7, jz = z + (rand() - .5) * gap * .7;
      if (inPoly(jx, jz, poly) && inPoly(jx, jz, data.boundary) && !blocked(jx, jz, 4)) woods.push({ x: jx, z: jz, s: .8 + rand() * .6, a: rand() * 6 });
    }
  }
  inst(merge([[cyl(.16, .24, 4), '#4d3b2c', 0, 2, 0], [new THREE.IcosahedronGeometry(3.2, 0), '#2c5520', 0, 6, 0], [new THREE.IcosahedronGeometry(2.4, 0), '#3b6c27', 2.1, 5.2, .9], [new THREE.IcosahedronGeometry(2.3, 0), '#234819', -1.8, 5, -1.4]]), painted, woods, { shadow: false, tint: ['#ffffff', '#cfe8ae', '#a9c99a', '#eaf2c0'] });
  const greenTex = leaves(GREENS), flowerTex = leaves(GREENS, ['#e2532c', '#f07a2e', '#e8c22c']);
  inst(trunk, painted, trees.concat(flowering));
  for (const [list, tex] of [[trees, greenTex], [flowering, flowerTex]]) {
    const before = scene.children.length;
    inst(crown, foliage(tex), list, { shadow: !lite, tint: ['#ffffff', '#d5ecb8', '#b9d8a0', '#f1ffd0'] });
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .45 }); // dappled shade
    for (const m of scene.children.slice(before)) m.customDepthMaterial = depth;
  }
  inst(merge([limb([0, 0, 0], [0, 1, 0], .18, .17, RED), limb([0, 1, 0], [0, 1.3, 0], .175, .165, WHITE), limb([0, 1.3, 0], [0, 3, 0], .12, .1, BARK),
    [new THREE.ConeGeometry(1.15, 4.6, 8), '#2f6a26', 0, 4.4, 0], [new THREE.ConeGeometry(.85, 3.6, 8), '#3d7d2e', 0, 6.2, 0]]), painted, ashoka, { shadow: !lite });
  // Royal palms.
  const royal = [limb([0, 0, 0], [0, 1.1, 0], .3, .27, RED), limb([0, 1.1, 0], [0, 1.45, 0], .27, .26, WHITE), limb([0, 1.45, 0], [0, 6.5, 0], .24, .16, '#8d8476'), limb([0, 6.5, 0], [0, 8, 0], .17, .12, '#5d8a3a')];
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; royal.push([box(.55, .05, 3).rotateX(.42), i % 2 ? '#2f6a22' : '#41802a', Math.sin(a) * 1.35, 7.75, Math.cos(a) * 1.35, a]); }
  inst(merge(royal), painted, palms, { shadow: !lite });
  // Tall fan palms: a ball of stiff, pointed leaves over a skirt of dry ones.
  const fan = [limb([0, 0, 0], [0, 1.3, 0], .42, .36, RED), limb([0, 1.3, 0], [0, 1.75, 0], .365, .35, WHITE), limb([0, 1.75, 0], [0, 11.5, 0], .32, .24, '#4a423a')];
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4, up = 1.1 - (i / 22) * 2, dir = new THREE.Vector3(Math.sin(a), up, Math.cos(a)).normalize();
    const blade = new THREE.ConeGeometry(.75, 2.2, 5).scale(1, 1, .12);
    blade.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().negate()));
    fan.push([blade, i > 17 ? '#8a7350' : i % 2 ? '#6f8f4a' : '#86a356', dir.x * 1.7, 11.8 + dir.y * 1.7, dir.z * 1.7]);
  }
  inst(merge(fan), painted, fans, { shadow: !lite });
  inst(merge([[new THREE.IcosahedronGeometry(.75, 0), '#3f7524', 0, .5, 0], [new THREE.IcosahedronGeometry(.55, 0), '#578f2e', .55, .4, .25], [new THREE.IcosahedronGeometry(.5, 0), '#2f5e1b', -.45, .35, -.3]]), painted, bushes, { shadow: false });
  inst(merge([[cyl(.07, .11, 7), '#a9adaa', 0, 3.5, 0], [box(.07, .07, 1.5), '#a9adaa', 0, 6.95, .75], [box(.45, .4, .45), '#9b9b93', 0, .2, 0]]), painted, lamps, { shadow: false });
  inst(merge([[box(.28, .12, .55), '#ffffff', 0, 6.88, 1.6]]), lampGlow, lamps, { shadow: false });
  inst(merge([[cyl(.34, .28, .9, 10), '#2450b8', 0, .45, 0], [cyl(.37, .37, .08, 10), '#1c3f93', 0, .94, 0]]), painted, bins, { shadow: false });
  const ring = () => new THREE.TorusGeometry(.32, .028, 5, 18).rotateY(Math.PI / 2);
  for (const [i, color] of ['#1f2a33', '#2b5fb0', '#a83232', '#c94f86'].entries())
    inst(merge([[ring(), '#202224', 0, .34, .52], [ring(), '#202224', 0, .34, -.52], [box(.04, .05, 1), color, 0, .62, 0], [box(.04, .5, .05), color, 0, .6, -.2], [box(.45, .03, .03), '#17181a', 0, .92, .45], [box(.12, .05, .25), '#17181a', 0, .87, -.22]]), painted, cycles.filter((_, k) => k % 4 === i), { shadow: false });
  // Banyan with hanging roots beside the library.
  const lib = buildings.find(b => /central library/i.test(b.name));
  if (lib) {
    let at = null;
    for (let r = 30; r < 75 && !at; r += 4) for (let a = 0; a < 6.28 && !at; a += .4) { const x = lib.cx + Math.cos(a) * r, z = lib.cz + Math.sin(a) * r; if (!blocked(x, z, 5)) at = { x, z }; }
    if (at) {
      const roots = [];
      for (let i = 0; i < 26; i++) { const a = i * 2.4, r = .15 + (i % 5) * .22; roots.push(limb([Math.cos(a) * r * 1.5, 0, Math.sin(a) * r * 1.5], [Math.cos(a) * r, 5 + (i % 3), Math.sin(a) * r], .11, .07, i % 3 ? '#8d7f6c' : '#776a58')); }
      for (let i = 0; i < 24; i++) { const a = i * 1.9, r = 2 + (i % 4); roots.push(limb([Math.cos(a) * r, 2.5 + (i % 3), Math.sin(a) * r], [Math.cos(a) * r, 7.5, Math.sin(a) * r], .02, .02, '#8d7f6c')); }
      inst(merge(roots), painted, [at]);
      inst(crown, foliage(greenTex), [{ ...at, s: 1.6, y: -3 }, { x: at.x + 3, z: at.z + 2, s: 1.2, y: -1 }], { shadow: !lite });
    }
  }

  // ---- Boundary wall with pillars, open wherever a road or gate crosses it ----
  const wall = new Soup(), cap = new Soup(), bd = data.boundary, pillars = [];
  for (let i = 0; i < bd.length; i++) {
    const a = bd[i], b = bd[(i + 1) % bd.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(len / 3);
    for (let k = 0; k < n; k++) {
      const at = f => [a[0] + (b[0] - a[0]) * f / n, a[1] + (b[1] - a[1]) * f / n], p = at(k), q = at(k + 1), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2;
      if (gates.some((gt, g) => Math.hypot(x - gt.p[0], z - gt.p[1]) < (g ? 22 : 10)) || segs.some(s => segDist(x, z, s.a, s.b).d < s.w / 2 + 2)) continue;
      wall.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], 2, q[1]], [p[0], 2, p[1]]);
      cap.quad([p[0], 2, p[1]], [q[0], 2, q[1]], [q[0], 2.3, q[1]], [p[0], 2.3, p[1]]);
      pillars.push({ x: p[0], z: p[1] });
    }
  }
  scene.add(wall.mesh(std({ color: 0xe4ddcf })), cap.mesh(std({ color: 0xb4463a })));
  inst(merge([[box(.42, 2.5, .42), '#e8a9a0', 0, 1.25, 0], [box(.52, .14, .52), '#b4463a', 0, 2.55, 0]]), painted, pillars, { shadow: false });
}
