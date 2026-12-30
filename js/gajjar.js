import * as THREE from 'three';

// Gajjar Bhavan, modelled from a photograph of its front court (the photo is not used as a texture).
// The mapped outline is one large hostel compound; the court's place inside it is an approximation.
const std = o => new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide, ...o });
function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function gajjarBhavan(scene, outline, name) {
  const A = outline[0], B = outline[outline.length - 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], v = [-u[1], u[0]]; // along the north road, and into the compound
  const at = (s, d) => [A[0] + u[0] * s + v[0] * d, A[1] + u[1] * s + v[1] * d];
  const g = new THREE.Group(), origin = at(207, 50);
  g.position.set(origin[0], 0, origin[1]); g.rotation.y = Math.atan2(-v[0], -v[1]); scene.add(g); // local +z faces the court
  const cream = std({ color: '#eadfa9' }), ochre = std({ color: '#cdb366' }), red = std({ color: '#b5432f' }), shut = std({ color: '#a2342c' }),
    glass = std({ color: '#3b3f44', roughness: .3, metalness: .3 }), roof = std({ color: '#a8a29a' }), stone = std({ color: '#55565a' }), lawn = std({ color: '#5f9a36' }),
    steel = std({ color: '#d5d8da', metalness: .5 }), pot = std({ color: '#b4472f' }), leaf = std({ color: '#3f7a2a' }), bark = std({ color: '#5d4a3a' });
  const add = (parent, geo, m, x, y, z) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; parent.add(q); return q; };
  const box = (w, h, d, m, x, y, z, p = g) => add(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const win = (x, y, z, w, h, m = glass) => { box(w + .2, h + .2, .12, ochre, x, y, z); box(w, h, .16, m, x, y, z + .02); box(.07, h, .18, cream, x, y, z + .03); };

  // central block with the red curved crown and the entrance porch
  box(18, 17.2, 16, cream, 0, 8.6, -8); box(18.2, .3, 16.2, roof, 0, 17.3, -8);
  for (let f = 1; f < 4; f++) for (const x of [-5.4, -1.8, 1.8, 5.4]) { win(x, f * 3.4 + 1.9, .05, 1.7, 1.9); box(1.9, .7, .1, ochre, x, f * 3.4 + .55, .05); }
  const crown = new THREE.Shape(); crown.moveTo(-9.6, 0); crown.lineTo(9.6, 0); crown.lineTo(9.6, 5); crown.quadraticCurveTo(0, 8, -9.6, 5); crown.closePath();
  const slot = new THREE.Path(); slot.moveTo(-7, 4.7); slot.quadraticCurveTo(0, 6.9, 7, 4.7); slot.closePath(); crown.holes.push(slot);
  add(g, new THREE.ExtrudeGeometry(crown, { depth: 1.4, bevelEnabled: false }), red, 0, 13.7, -.1);
  for (const x of [-5.4, -1.8, 1.8, 5.4]) { win(x, 15.9, 1.33, 1.7, 2); box(1.9, .7, .1, cream, x, 14.4, 1.33); }
  box(12.4, .9, 3.2, red, 0, 4.1, 1.5); for (const x of [-5.8, 5.8]) box(.8, 3.7, 3, red, x, 1.85, 1.5);
  box(9, 3, .2, glass, 0, 1.5, .1); for (const x of [-3, -1, 1, 3]) box(.12, 3, .25, red, x, 1.5, .12);
  add(g, new THREE.PlaneGeometry(7, .75), new THREE.MeshBasicMaterial({ map: canvas(768, 84, c => { c.fillStyle = '#b5432f'; c.fillRect(0, 0, 768, 84); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '700 56px system-ui'; c.fillText('GAJJAR BHAVAN', 384, 62); }) }), 0, 4.1, 3.12);

  // side parts with red shutters, slightly set back
  for (const side of [-1, 1]) {
    box(13, 17.2, 14, cream, side * 15.5, 8.6, -9.5); box(13.2, .3, 14.2, roof, side * 15.5, 17.3, -9.5);
    for (let f = 0; f < 5; f++) {
      const y = f * 3.3 + 1.9;
      win(side * 17, y, -2.45, 2.4, 2, shut); box(2.8, .2, .7, red, side * 17, y + 1.2, -2.2);
      win(side * 12.6, y, -2.45, 2.6, 1.8); win(side * 20.4, y, -2.45, 1, 1.4);
    }
  }
  box(6, 2.6, 8, cream, -15, 18.6, -10); // raised stair head, left of the crown

  // three-storey wings on both sides of the court
  for (const side of [-1, 1]) {
    const x = side * 33, face = side * 26;
    box(14, 10.4, 58, cream, x, 5.2, 13); box(14.6, .5, 58.6, ochre, x, 10.6, 13);
    for (let z = -13; z <= 40; z += 4.4) {
      box(.5, 10.4, .5, ochre, face, 5.2, z + 2.2);
      for (let f = 0; f < 3; f++) { const y = f * 3.3 + 2; box(.14, 1.7, 2.2, ochre, face - side * .03, y, z); box(.18, 1.5, 2, shut, face - side * .06, y, z); box(.2, 1.5, .08, cream, face - side * .08, y, z); }
    }
  }

  // interlocking paver court in pink, yellow and grey bands
  const pavers = canvas(256, 256, c => {
    const bands = ['#c9766b', '#c9766b', '#dcc078', '#8f9296', '#c9766b', '#c9766b', '#dcc078', '#8f9296'];
    for (let x = 0; x < 256; x += 16) for (let y = 0; y < 256; y += 8) { c.fillStyle = bands[(x / 32) | 0]; c.fillRect(x, y, 16, 8); c.fillStyle = 'rgba(60,40,30,.35)'; c.fillRect(x + (y % 16 ? 8 : 0), y, 1, 8); c.fillRect(x, y, 16, 1); }
  }, true);
  pavers.repeat.set(52 / 7, 50 / 7);
  add(g, new THREE.PlaneGeometry(52, 50).rotateX(-Math.PI / 2), std({ map: pavers }), 0, .07, 25).castShadow = false;

  // round lawn with its red kerb and grey step
  const disc = (r, h, m, y) => add(g, new THREE.CylinderGeometry(r, r, h, 48), m, 0, y, 24);
  disc(12.4, .14, red, .1); disc(12, .16, stone, .13); disc(10.8, .42, red, .24); disc(10.4, .44, lawn, .26);

  // lamp posts, potted palms, benches and the big tree at the right
  for (const [x, z] of [[6, 36], [-9, 33], [16, 14], [-18, 9], [20, 34], [-22, 38]]) { add(g, new THREE.CylinderGeometry(.08, .12, 6, 8), steel, x, 3, z); add(g, new THREE.CylinderGeometry(.45, .2, .35, 12), stone, x, 6.15, z); box(.3, 1, .3, stone, x, .5, z); }
  for (const [x, z] of [[-11, 33], [11, 33], [-13, 16], [13, 16], [-7, 4], [7, 4], [-20, 24], [20, 24]]) {
    add(g, new THREE.CylinderGeometry(.45, .3, .7, 10), pot, x, .4, z);
    for (let i = 0; i < 7; i++) { const b = add(g, new THREE.ConeGeometry(.12, 1.5, 4), leaf, x + Math.sin(i * .9) * .35, 1.25, z + Math.cos(i * .9) * .35); b.rotation.set(Math.cos(i * .9) * .6, 0, -Math.sin(i * .9) * .6); }
  }
  for (const [x, z] of [[-24.5, 12], [-24.5, 20], [24.5, 30]]) { box(.7, .18, 2.4, pot, x, .55, z); box(.18, .7, 2.4, pot, x + Math.sign(x) * .3, .95, z); box(.5, .5, .2, stone, x, .25, z - .9); box(.5, .5, .2, stone, x, .25, z + .9); }
  add(g, new THREE.CylinderGeometry(.3, .45, 6, 8), bark, 22, 3, 6);
  for (const [x, y, z, r] of [[22, 8, 6, 3.6], [20, 10.5, 5, 2.8], [23.5, 10, 8, 2.6], [22, 12.5, 6, 2.2]]) add(g, new THREE.IcosahedronGeometry(r, 1), std({ color: '#335f24', flatShading: true }), x, y, z);

  // the rest of the compound: plainer blocks in the same cream and red
  const blocks = [[4, 76, 6, 33], [84, 104, 10, 56], [112, 160, 8, 32]];
  const face = canvas(128, 128, c => { c.fillStyle = '#eadfa9'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#cdb366'; c.fillRect(26, 22, 76, 84); c.fillStyle = '#a2342c'; c.fillRect(34, 30, 60, 68); c.fillStyle = '#eadfa9'; c.fillRect(62, 30, 4, 68); }, true);
  const quad = (s0, s1, d0, d1) => [at(s0, d0), at(s1, d0), at(s1, d1), at(s0, d1)];
  const parts = blocks.map(([s0, s1, d0, d1]) => {
    const q = quad(s0, s1, d0, d1);
    q.forEach((a, i) => {
      const b = q[(i + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]), geo = new THREE.PlaneGeometry(len, 13.2), uv = geo.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * Math.round(len / 4), uv.getY(j) * 4);
      add(scene, geo, std({ map: face }), (a[0] + b[0]) / 2, 6.6, (a[1] + b[1]) / 2).rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    });
    add(scene, new THREE.ShapeGeometry(new THREE.Shape(q.map(p => new THREE.Vector2(p[0], -p[1])))).rotateX(-Math.PI / 2), roof, 0, 13.2, 0);
    return q;
  });

  const court = at(207, 26);
  (scene.userData.clear ||= []).push([court[0], court[1], 33]);
  const solid = [quad(185, 229, 50, 66), quad(233, 247, 8, 66), quad(167, 181, 8, 66), ...parts];
  // The first entry carries the name; its marker point is the court, so routes end at the front.
  return solid.map((p, i) => ({ name: i ? '' : name, p, cx: i ? (p[0][0] + p[2][0]) / 2 : court[0], cz: i ? (p[0][1] + p[2][1]) / 2 : court[1], H: i > 0 && i < 3 ? 11 : 17, hostel: true }));
}
