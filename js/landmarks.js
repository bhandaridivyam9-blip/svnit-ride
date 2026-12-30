import * as THREE from 'three';
import { segDist, inPoly } from './geo.js';

// Buildings and features modelled from photographs taken on campus (no photo is used as a texture).
const std = o => new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide, ...o });
function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function add(g, geo, m, x, y, z, ry = 0) { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.y = ry; q.castShadow = q.receiveShadow = true; g.add(q); return q; }
const box = (g, w, h, d, m, x, y, z, ry) => add(g, new THREE.BoxGeometry(w, h, d), m, x, y, z, ry);
const cyl = (g, a, b, h, m, x, y, z, n = 16) => add(g, new THREE.CylinderGeometry(a, b, h, n), m, x, y, z);
function sign(g, w, h, tex, x, y, z, ry = 0) { const q = add(g, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }), x, y, z, ry); q.castShadow = false; return q; }

// ---------- Main gate ----------
export function mainGate(scene, at, heading) {
  const g = new THREE.Group(); g.position.set(at[0], 0, at[1]); g.rotation.y = heading; scene.add(g); // local +z points into campus
  const red = std({ color: '#a8363c' }), rib = std({ color: '#c04a36' }), pink = std({ color: '#f0bfb4' }), coral = std({ color: '#cf5a3c' }),
    cream = std({ color: '#eee6da' }), dark = std({ color: '#3a2a26' }), white = std({ color: '#f4f4f2' }), glass = std({ color: '#26333a', roughness: .2, metalness: .4 });
  box(g, 29, 2.4, 1.8, red, 2.5, 7.9, 0); box(g, 29.2, .25, 2, cream, 2.5, 6.6, 0);
  const name = canvas(2048, 176, c => {
    c.fillStyle = '#a8363c'; c.fillRect(0, 0, 2048, 176); c.fillStyle = '#eef0f2'; c.textAlign = 'center';
    c.font = '700 74px system-ui,sans-serif'; c.fillText('सरदार वल्लभभाई राष्ट्रीय प्रौद्योगिकी संस्थान, सूरत', 1024, 76, 1960);
    c.font = '700 66px system-ui,sans-serif'; c.fillText('SARDAR VALLABHBHAI NATIONAL INSTITUTE OF TECHNOLOGY, SURAT', 1024, 152, 1960);
  });
  sign(g, 28, 2.3, name, 2.5, 7.9, -.91, Math.PI); sign(g, 28, 2.3, name, 2.5, 7.9, .91);
  sign(g, 3, .7, canvas(256, 60, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 60); c.fillStyle = '#222'; c.font = '700 40px system-ui'; c.textAlign = 'center'; c.fillText('ESTD. 1961', 128, 44); }), 7, 6.1, -.95, Math.PI);
  const column = (x, z, h) => { cyl(g, .62, .62, h, rib, x, h / 2, z, 14); for (let y = .5; y < h; y += .42) cyl(g, .64, .64, .05, cream, x, y, z, 14); };
  column(-9.5, 0, 6.6); column(16, 0, 6.6);
  // guard cabin with its two ribbed columns, red slab and pink tower
  box(g, 5, 3, 3.4, pink, 7.5, 1.5, 0); for (const x of [6, 9]) box(g, 1.2, 1.6, .1, glass, x, 1.8, -1.72);
  box(g, 7.6, .55, 5, coral, 7.5, 3.25, 0); box(g, 7.4, .12, 4.8, cream, 7.5, 2.94, 0);
  for (const x of [5, 10]) { cyl(g, .5, .5, 3, rib, x, 1.5, -1.5, 14); cyl(g, .5, .5, 3.3, rib, x, 5.1, 0, 14); }
  box(g, 2.2, 8.4, 1.4, pink, 7.5, 4.2, 0); box(g, 2.2, 2.2, 1.8, pink, 7.5, 10.2, 0); box(g, 2.8, .35, 2.4, coral, 7.5, 11.4, 0);
  add(g, new THREE.ConeGeometry(1.2, 1.4, 4), cream, 7.5, 12.3, 0, Math.PI / 4);
  // flagpole and tricolour
  cyl(g, .12, .16, 17, white, 6.4, 8.5, 1.8, 10);
  sign(g, 2.4, 1.6, canvas(120, 80, c => { ['#ff9933', '#ffffff', '#138808'].forEach((col, i) => { c.fillStyle = col; c.fillRect(0, i * 80 / 3, 120, 27); }); c.strokeStyle = '#000080'; c.lineWidth = 2; c.beginPath(); c.arc(60, 40, 11, 0, 7); c.stroke(); }), 7.7, 16, 1.8, Math.PI).material.side = THREE.DoubleSide;
  // open iron gates and flower bed railing
  for (const [x, ry] of [[-8.6, -1.2], [4.6, 1.2], [15, -1.2]]) for (let i = 0; i < 12; i++) box(g, .08, 2.4, .08, dark, x + Math.cos(ry) * i * .28, 1.2, 1 + Math.abs(Math.sin(ry)) * i * .28);
  box(g, 6, .35, 3, coral, 12.8, .18, -3.6); box(g, 5.6, .5, 2.6, std({ color: '#4c8a2e' }), 12.8, .6, -3.6);
  for (let i = 0; i < 24; i++) { box(g, .08, 1, .08, dark, 9.9 + i * .25, .5, -5.2); if (i % 2) add(g, new THREE.SphereGeometry(.12, 6, 5), std({ color: i % 4 === 1 ? '#e0447a' : '#f4f0e8' }), 10.2 + i * .22, .95 + (i % 3) * .08, -3 - (i % 5) * .3, 0); }
}

// ---------- Central Library ----------
export function library(scene, p, front, solid) {
  const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length, H = 16.5, base = 3.6;
  const g = new THREE.Group(); scene.add(g);
  const white = std({ color: '#ecebe4' });
  const glass = canvas(256, 256, c => {
    c.fillStyle = '#1c2b29'; c.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 4; x++) for (let y = 0; y < 3; y++) { c.fillStyle = ['#5f9c92', '#4c857d', '#78b3a8', '#3f6f6a'][(x * 3 + y * 5) % 4]; c.fillRect(x * 64 + 4, y * 74 + 4, 56, 66); }
    c.fillStyle = '#d9d9d2'; c.fillRect(0, 226, 256, 30);
  }, true);
  const louvre = canvas(128, 256, c => { c.fillStyle = '#878d93'; c.fillRect(0, 0, 128, 256); for (let x = 0; x < 128; x += 10) { c.fillStyle = '#a9aeb3'; c.fillRect(x, 0, 5, 256); c.fillStyle = '#62686e'; c.fillRect(x + 7, 0, 2, 256); } c.fillStyle = '#e4e3dc'; c.fillRect(0, 232, 128, 24); }, true);
  const mats = { glass: std({ map: glass, roughness: .25, metalness: .25 }), louvre: std({ map: louvre, roughness: .6 }) };
  const floors = 3, fh = (H - base) / floors;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), isFront = a === front.a;
    // long walls are part green glass, part grey louvres
    const parts = !isFront && len > 14 ? [[0, .6, 'glass'], [.6, 1, 'louvre']] : [[0, 1, 'glass']];
    for (const [t0, t1, kind] of parts) {
      const w = len * (t1 - t0), geo = new THREE.PlaneGeometry(w, H - base), uv = geo.attributes.uv, t = (t0 + t1) / 2;
      for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * Math.max(1, Math.round(w / 6)), uv.getY(j) * floors);
      add(g, geo, mats[kind], a[0] + dx * t, (H + base) / 2, a[1] + dz * t, -Math.atan2(dz, dx));
    }
    // open stilts below
    for (let t = 1; t < len; t += 5.5) box(g, .7, base, .7, white, a[0] + dx / len * t, base / 2, a[1] + dz / len * t);
    box(g, len, .4, .5, white, (a[0] + b[0]) / 2, base, (a[1] + b[1]) / 2, -Math.atan2(dz, dx));
    // tall round columns under the flat roof, set out from the walls
    const m = [(a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cz]; let n = [dz / len, -dx / len]; if (n[0] * m[0] + n[1] * m[1] < 0) n = [-n[0], -n[1]];
    for (let t = 1; t < len; t += 11) {
      const x = a[0] + dx / len * t + n[0] * 2.8, z = a[1] + dz / len * t + n[1] * 2.8;
      cyl(g, .55, .55, H, white, x, H / 2, z, 16); for (let y = 2; y < H; y += 2) cyl(g, .565, .565, .05, std({ color: '#c6c6bd' }), x, y, z, 16);
      box(g, .6, H - base, .6, white, a[0] + dx / len * t + n[0] * .2, (H + base) / 2, a[1] + dz / len * t + n[1] * .2);
    }
  });
  const floor = new THREE.Shape(p.map(q => new THREE.Vector2(q[0], -q[1])));
  add(g, new THREE.ShapeGeometry(floor).rotateX(-Math.PI / 2), std({ color: '#9b9790' }), 0, .06, 0);
  add(g, new THREE.ShapeGeometry(floor).rotateX(-Math.PI / 2), std({ color: '#c9c7bf' }), 0, base, 0);
  // coffered roof slab
  const big = p.map(q => { const d = Math.hypot(q[0] - cx, q[1] - cz); return new THREE.Vector2(q[0] + (q[0] - cx) / d * 6, -(q[1] + (q[1] - cz) / d * 6)); });
  const coffer = canvas(128, 128, c => { c.fillStyle = '#e8e6dc'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#c4c2b8'; c.fillRect(14, 14, 100, 100); c.fillStyle = '#d6d4ca'; c.fillRect(24, 24, 90, 90); c.fillStyle = '#d8b96a'; c.fillRect(60, 60, 10, 10); }, true);
  coffer.repeat.set(1 / 4.5, 1 / 4.5);
  const roof = new THREE.ExtrudeGeometry(new THREE.Shape(big), { depth: 1.2, bevelEnabled: false }).rotateX(-Math.PI / 2);
  add(g, roof, [std({ map: coffer }), std({ color: '#b9b7ac' })], 0, H, 0);
  add(g, new THREE.SphereGeometry(7, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: '#bfe2ee', transparent: true, opacity: .7, roughness: .15 }), cx, H + 1.2, cz);
  // raised entrance balcony with the Hindi and English lettering
  const { m, n, len } = front, w = Math.min(len - 2, 22), ry = Math.atan2(n[0], n[1]);
  box(g, w, 1.9, 3, white, m[0] + n[0] * 2.2, base + .5, m[1] + n[1] * 2.2, ry);
  const letters = canvas(1024, 160, c => { c.fillStyle = '#ecebe4'; c.fillRect(0, 0, 1024, 160); c.fillStyle = '#23262a'; c.textAlign = 'center'; c.font = '700 70px system-ui'; c.fillText('केन्द्रीय पुस्तकालय', 512, 70); c.font = '700 66px system-ui'; c.fillText('CENTRAL LIBRARY', 512, 142); });
  sign(g, Math.min(11, w), Math.min(11, w) * 160 / 1024, letters, m[0] + n[0] * 3.72, base + .5, m[1] + n[1] * 3.72, ry);
  solid(g);
}

// ---------- Red brick and glass block, with fountain court ----------
export function brickGlass(scene, p, front, roads) {
  const g = new THREE.Group(); scene.add(g);
  const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length, H = 15;
  const brick = canvas(128, 128, c => { c.fillStyle = '#9d4330'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#c98a72'; for (let y = 0; y < 128; y += 8) { c.fillRect(0, y, 128, 1); for (let x = (y / 8) % 2 * 8; x < 128; x += 16) c.fillRect(x, y, 1, 8); } }, true);
  const jali = canvas(128, 128, c => { c.fillStyle = '#9d4330'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#2a1712'; for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); if ((d | 0) % 4 < 2 && (x + y) % 2 === 0) c.fillRect(x * 8 + 1, y * 8 + 1, 6, 6); } }, true);
  const glass = canvas(256, 256, c => { c.fillStyle = '#20282e'; c.fillRect(0, 0, 256, 256); for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { c.fillStyle = (x + y) % 3 ? '#4a5d6b' : '#62798a'; c.fillRect(x * 32 + 2, y * 128 + 6, 28, 116); } }, true);
  const mats = { brick: std({ map: brick }), jali: std({ map: jali }), glass: std({ map: glass, roughness: .2, metalness: .45 }) };
  const grey = std({ color: '#8f918f' }), dark = std({ color: '#33353a' }), tile = std({ color: '#a14b38' }), steel = std({ color: '#c3c7c9', metalness: .5 });
  const wall = (a, b, y0, y1, m, out, unit, n) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), geo = new THREE.PlaneGeometry(len, y1 - y0), uv = geo.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * len / unit, uv.getY(j) * (y1 - y0) / unit);
    add(g, geo, m, (a[0] + b[0]) / 2 + n[0] * out, (y0 + y1) / 2, (a[1] + b[1]) / 2 + n[1] * out, -Math.atan2(b[1] - a[1], b[0] - a[0]));
  };
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2 - cx, mz = (a[1] + b[1]) / 2 - cz;
    let n = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len]; if (n[0] * mx + n[1] * mz < 0) n = [-n[0], -n[1]];
    wall(a, b, 0, H, mats.brick, 0, 3, n);
    if (len > 9) {
      const inset = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      wall(inset(.1), inset(.9), 4.6, H - 2.2, mats.glass, .12, 7, n);
      wall(inset(.04), inset(.96), .3, 3.8, mats.jali, .1, 3.5, n);
      const ry = -Math.atan2(b[1] - a[1], b[0] - a[0]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      box(g, len + 1, .35, 3.2, dark, m[0] + n[0] * 1.2, H - 1.4, m[1] + n[1] * 1.2, ry);
      box(g, len, 1.8, .5, tile, m[0] + n[0] * .1, H + .4, m[1] + n[1] * .1, ry);
      for (let t = 2; t < len; t += 4) { const q = inset(t / len); box(g, .15, 2, .15, steel, q[0] + n[0] * .45, H + .4, q[1] + n[1] * .45, ry); }
    }
  });
  const shape = new THREE.Shape(p.map(q => new THREE.Vector2(q[0], -q[1])));
  add(g, new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), grey, 0, H, 0);
  box(g, 5, H + 3.5, 5, grey, front.a[0], (H + 3.5) / 2, front.a[1], Math.atan2(front.n[0], front.n[1])); // concrete stair tower

  // fountain, mural wall and lawn in front, if the road leaves room
  let best = null; // the long wall with the most open ground before it
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 16) return;
    let n = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len]; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (inPoly(m[0] + n[0] * .5, m[1] + n[1] * .5, p)) n = [-n[0], -n[1]];
    let room = 0;
    for (let d = 3; d <= 22; d++) {
      const x = m[0] + n[0] * d, z = m[1] + n[1] * d;
      if (inPoly(x, z, p) || roads.some(r => r.p.some((q, i) => i && segDist(x, z, r.p[i - 1], q).d < r.w / 2 + 2.5))) break;
      room = d;
    }
    if (!best || room > best.room) best = { m, n, room };
  });
  if (!best || best.room < 8) return;
  const { m, n, room } = best, ry = Math.atan2(n[0], n[1]);
  const f = new THREE.Group(); f.position.set(m[0] + n[0] * (room - 3), 0, m[1] + n[1] * (room - 3)); f.rotation.y = ry; scene.add(f);
  (scene.userData.clear ||= []).push([m[0] + n[0] * room, m[1] + n[1] * room, 15]);
  const maroon = std({ color: '#4a1c16' });
  box(f, 14, .5, 4.4, maroon, 0, .25, 0); box(f, 13.4, .06, 3.8, std({ color: '#3d7f8c', roughness: .15 }), 0, .53, 0);
  box(f, 14, 1.5, .3, maroon, 0, .75, 2.35);
  sign(f, 13.8, 1.35, canvas(1024, 100, c => {
    c.fillStyle = '#4a1c16'; c.fillRect(0, 0, 1024, 100); c.strokeStyle = c.fillStyle = '#e9dcc0'; c.lineWidth = 3;
    c.font = '700 34px system-ui'; c.textAlign = 'center'; c.fillText('SVNIT · SURAT', 512, 62);
    for (const x of [90, 220, 800, 930]) { c.beginPath(); c.arc(x, 50, 30, 0, 7); c.stroke(); for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(x, 50, 30, 11, k * 1.05, 0, 7); c.stroke(); } }
  }), 0, .78, 2.52);
  const water = new THREE.MeshBasicMaterial({ color: '#e8f4fb', transparent: true, opacity: .55, depthWrite: false });
  for (let i = -3; i <= 3; i++) { const h = 1.6 + (3 - Math.abs(i)) * .5; add(f, new THREE.CylinderGeometry(.03, .09, h, 6), water, i * 1.8, .5 + h / 2, 0); add(f, new THREE.ConeGeometry(.45, .8, 10, 1, true), water, i * 1.8, .5 + h, 0).rotation.x = Math.PI; }
}

// ---------- Second gate (Dumas Road side), from a photograph ----------
export function secondGate(scene, at, heading) {
  const g = new THREE.Group(); g.position.set(at[0], 0, at[1]); g.rotation.y = heading; scene.add(g); // local +z points into campus
  const brickTex = canvas(256, 256, c => { c.fillStyle = '#b4542f'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#cf7a55'; for (let y = 0; y < 256; y += 10) { c.fillRect(0, y, 256, 1); for (let x = (y / 10) % 2 * 16; x < 256; x += 32) c.fillRect(x, y, 1, 10); } }, true);
  const brick = std({ map: brickTex }), grey = std({ color: '#85878a' }), stone = std({ color: '#50545a' }), white = std({ color: '#e9ebec', metalness: .3 }),
    paving = std({ color: '#a9a59d' }), leaf = std({ color: '#6f9a2e' }), dry = std({ color: '#b9b234' });

  // long brick wall with the name in Gujarati, Hindi and English, and SVNIT standing on top
  box(g, 16, 4.6, 1, brick, 13.5, 2.3, 0); box(g, 16.3, .25, 1.2, grey, 13.5, 4.72, 0);
  sign(g, 14.6, 3.5, canvas(1024, 246, c => {
    c.fillStyle = '#b4542f'; c.fillRect(0, 0, 1024, 246); c.fillStyle = '#f4ece2'; c.textAlign = 'center'; c.font = '700 44px system-ui,sans-serif';
    c.fillText('સરદાર વલ્લભભાઈ નેશનલ ઈન્સ્ટીટ્યુટ ઓફ ટેક્નોલોજી, સુરત', 512, 58, 990);
    c.fillText('सरदार वल्लभभाई राष्ट्रीय प्रौद्योगिकी संस्थान, सूरत', 512, 116, 990);
    c.font = '700 40px system-ui'; c.fillText('SARDAR VALLABHBHAI NATIONAL INSTITUTE OF TECHNOLOGY,', 512, 174, 990); c.fillText('SURAT', 512, 222);
  }), 13.5, 2.55, -.52, Math.PI);
  const big = canvas(512, 140, c => { c.fillStyle = '#4b4e55'; c.textAlign = 'center'; c.font = '800 128px system-ui'; c.fillText('SVNIT', 256, 116, 500); });
  const top = sign(g, 7.5, 2.05, big, 13.5, 5.8, -.1, Math.PI); top.material.transparent = true; top.material.side = THREE.DoubleSide;

  // grey stone fins and the open white gates
  box(g, 1.2, 5.2, .7, grey, 5.4, 2.6, .5, .25); box(g, 1, 4.4, .7, grey, 4.6, 2.2, 1.6, .25); box(g, 1.2, 4, .7, grey, -5.4, 2, .6, -.25);
  for (const [x, ry] of [[4.8, -2.2], [-4.8, -.94]]) {
    const leafGate = new THREE.Group(); leafGate.position.set(x, 0, 1.6); leafGate.rotation.y = ry; g.add(leafGate);
    for (let i = 0; i <= 14; i++) box(leafGate, .06, 2.6, .06, white, i * .28, 1.45, 0);
    for (const y of [.25, 1.5, 2.7]) box(leafGate, 4, .09, .09, white, 1.96, y, 0);
  }

  // right-hand brick block with a plain round seal, on a curved dark planter
  box(g, 5, 5.2, 1.2, brick, -8.6, 2.6, 0); box(g, 5.3, .3, 1.4, stone, -8.6, 5.35, 0); box(g, 1, 3.8, 1.3, grey, -11.6, 1.9, 0);
  const seal = canvas(256, 256, c => { c.fillStyle = '#f4f2ec'; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill(); c.strokeStyle = '#2f7d4f'; c.lineWidth = 14; c.beginPath(); c.arc(128, 128, 96, 0, 7); c.stroke(); c.fillStyle = '#2f5d7d'; c.textAlign = 'center'; c.font = '800 52px system-ui'; c.fillText('SVNIT', 128, 146); });
  const disc = add(g, new THREE.CircleGeometry(1.35, 40), new THREE.MeshBasicMaterial({ map: seal }), -8.6, 3.5, -.62, Math.PI); disc.castShadow = false;
  cyl(g, 3.1, 3.1, 1.3, stone, -8.6, .65, -.4, 28);
  for (let i = 0; i < 34; i++) { const a = i * 2.4, r = .5 + (i % 5) * .5; add(g, new THREE.IcosahedronGeometry(.45, 0), i % 3 ? leaf : dry, -8.6 + Math.cos(a) * r, 1.55, -.4 + Math.sin(a) * r); }

  // planting along the long wall, low stone edge, and the wall carrying on past the block
  for (let i = 0; i < 30; i++) add(g, new THREE.ConeGeometry(.35, .9 + (i % 3) * .3, 6), i % 4 ? leaf : dry, 7.5 + i * .4, .7, -1.3 - (i % 2) * .4);
  box(g, 15, .45, .5, grey, 13.5, .22, -2.4); box(g, .5, .45, 6, grey, 5.8, .22, 1);
  box(g, 9, 2.2, .4, std({ color: '#e4ddcf' }), -16.6, 1.1, 0); box(g, 2.5, 2.2, .4, std({ color: '#e4ddcf' }), 22.8, 1.1, 0);

  // concrete driveway from the road outside to the road inside
  add(g, new THREE.PlaneGeometry(10, 36).rotateX(-Math.PI / 2), paving, 0, .05, 9).castShadow = false;
}
