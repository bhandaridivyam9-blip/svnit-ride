import * as THREE from 'three';

// Swami Vivekanand Bhavan (H-13): the mapped plan, with facades modelled from a photograph (not used as a texture).
const std = o => new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide, ...o });
function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const FLOORS = 9, FH = 3.1, H = FLOORS * FH;

export function vivekanandBhavan(scene, p) {
  const cream = '#d9d2bf';
  const balcony = canvas(128, 128, c => { // one room bay on one floor
    c.fillStyle = cream; c.fillRect(0, 0, 128, 128); c.fillStyle = '#f1eee4'; c.fillRect(8, 6, 112, 116);
    c.fillStyle = '#2b2f36'; c.fillRect(24, 30, 34, 92); c.fillRect(70, 34, 36, 46);
    c.fillStyle = '#222428'; c.fillRect(8, 82, 112, 5); for (let x = 10; x < 120; x += 9) c.fillRect(x, 82, 3, 34);
    c.fillStyle = '#bdb6a3'; c.fillRect(0, 116, 128, 12); c.fillRect(0, 0, 8, 128);
  }, true);
  const tower = canvas(128, 128, c => {
    c.fillStyle = cream; c.fillRect(0, 0, 128, 128); c.fillStyle = '#353a42'; c.fillRect(20, 44, 24, 22); c.fillRect(68, 44, 44, 22);
    c.fillStyle = '#a9a28f'; c.fillRect(0, 120, 128, 8);
  }, true);
  const stair = canvas(128, 128, c => {
    c.fillStyle = '#15191d'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#3d5058'; for (let x = 4; x < 128; x += 32) c.fillRect(x, 12, 27, 96);
    c.fillStyle = '#c9c4b4'; c.fillRect(0, 114, 128, 10); c.fillRect(0, 70, 128, 3);
  }, true);
  const mats = { balcony: std({ map: balcony }), tower: std({ map: tower }), stair: std({ map: stair, roughness: .3, metalness: .3 }) };
  const g = new THREE.Group(); scene.add(g);
  const add = (parent, geo, m, x, y, z) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; parent.add(q); return q; };
  const box = (parent, w, h, d, m, x, y, z) => add(parent, new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const front = [[458.8, -.5], [457.9, -6.4], [455.1, -10.3], [449.8, -12.5]]; // glazed central stair, facing the garden
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < .5;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .3) return;
    const glazed = front.some(q => near(q, a)) && front.some(q => near(q, b)), kind = glazed ? 'stair' : len >= 9 ? 'balcony' : 'tower';
    const geo = new THREE.PlaneGeometry(len, H), uv = geo.attributes.uv, bays = Math.max(1, Math.round(len / (kind === 'balcony' ? 3.6 : 5)));
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * bays, uv.getY(j) * FLOORS);
    add(g, geo, mats[kind], (a[0] + b[0]) / 2, H / 2, (a[1] + b[1]) / 2).rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    box(g, len + .3, .9, .5, std({ color: '#8d8674' }), (a[0] + b[0]) / 2, H + .45, (a[1] + b[1]) / 2).rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  add(g, new THREE.ShapeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(q[0], -q[1])))).rotateX(-Math.PI / 2), std({ color: '#a8a294' }), 0, H, 0);

  // entrance porch: black canopy on yellow columns
  const porch = new THREE.Group(), n = [-.75, .66]; porch.position.set(456.4, 0, -8.6); porch.rotation.y = Math.atan2(n[0], n[1]); g.add(porch);
  const black = std({ color: '#18191c' }), gold = std({ color: '#d8a93c' }), white = std({ color: '#f3f0e6' });
  box(porch, 18, 1.8, 7, black, 0, 6.6, 3.5); box(porch, 18.2, .2, 7.2, white, 0, 5.65, 3.5);
  for (const x of [-8, -4.4, -1.8, 1.8, 4.4, 8]) add(porch, new THREE.CylinderGeometry(.32, .32, 5.7, 14), Math.abs(x) === 1.8 ? white : gold, x, 2.85, 6.4);
  add(porch, new THREE.PlaneGeometry(13, 1.3), new THREE.MeshBasicMaterial({ map: canvas(1024, 102, c => { c.fillStyle = '#18191c'; c.fillRect(0, 0, 1024, 102); c.fillStyle = '#f2e6c4'; c.textAlign = 'center'; c.font = '700 58px system-ui'; c.fillText('SWAMI VIVEKANAND BHAVAN', 512, 72, 1000); }) }), 0, 6.6, 7.02);
  for (let x = -14; x <= 14; x += 4) { add(porch, new THREE.CylinderGeometry(.08, .1, 1, 8), black, x, .5, 11); add(porch, new THREE.SphereGeometry(.2, 8, 6), white, x, 1.1, 11); }
  (scene.userData.clear ||= []).push([440, 7, 29]);
}
