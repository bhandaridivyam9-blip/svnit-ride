import * as THREE from 'three';
import { Tree } from '../vendor/ez-tree/tree.js';
import presets from './tree-presets.js';

// Branching trees with photographed bark and leaves. The nearest ones are drawn in full;
// the rest are flat cards photographed from those same trees at start-up.
const loader = new THREE.TextureLoader();
const load = async (file, srgb = true) => { const t = await loader.loadAsync('./assets/' + file); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };

const KINDS = [ // preset, finished height in metres, leaf photo, leaf tint, leaves per twig, leaf size
  { preset: 'ash_medium', h: 11, leaf: 'leaf_ash.png', tint: '#e4f2c8', count: 17, size: 1.45 },
  { preset: 'oak_medium', h: 10, leaf: 'leaf_oak.png', tint: '#d6ecc4', count: 13, size: 1.3 },
  { preset: 'aspen_medium', h: 12, leaf: 'leaf_aspen.png', tint: '#86b84a', count: 14, size: 1.35 },
  { preset: 'ash_medium', h: 10, leaf: 'leaf_aspen.png', tint: '#ffd23a', count: 9, size: 1.3, seed: 77 } // yellow in flower
];
const CELL = 100, UP = new THREE.Vector3(0, 1, 0);

export async function makeForest(renderer, scene, list, lite) {
  const [bark, barkN] = await Promise.all([load('bark.jpg'), load('bark_normal.jpg', false)]);
  const barkMat = new THREE.MeshStandardMaterial({ map: bark, normalMap: barkN, roughness: 1, color: '#c9bcae' });
  const red = new THREE.MeshStandardMaterial({ color: '#8e372c', normalMap: barkN, roughness: .9 });
  const white = new THREE.MeshStandardMaterial({ color: '#e6e1d6', normalMap: barkN, roughness: .9 });
  const leafTex = {};
  for (const f of new Set(KINDS.map(k => k.leaf))) leafTex[f] = await load(f);

  const protos = KINDS.map(k => {
    const o = JSON.parse(JSON.stringify(presets[k.preset]));
    if (k.seed) o.seed = k.seed;
    o.leaves.count = k.count; o.leaves.size *= k.size;
    o.branch.sections = { 0: 8, 1: 5, 2: 3, 3: 2 }; o.branch.segments = { 0: 8, 1: 5, 2: 3, 3: 3 };
    const t = new Tree(); t.loadFromJson(o);
    const wood = t.branchesMesh.geometry, leaves = t.leavesMesh.geometry;
    const box = new THREE.Box3().setFromBufferAttribute(wood.attributes.position).union(new THREE.Box3().setFromBufferAttribute(leaves.attributes.position));
    const s = k.h / box.max.y; wood.scale(s, s, s); leaves.scale(s, s, s);
    wood.computeBoundingSphere(); leaves.computeBoundingBox(); leaves.computeBoundingSphere();
    // Point leaf normals out from the crown so it shades as one soft mass.
    const c = leaves.boundingBox.getCenter(new THREE.Vector3()), pos = leaves.attributes.position, nor = leaves.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).sub(c).normalize(); v.y += .7; v.normalize(); nor.setXYZ(i, v.x, v.y, v.z); }
    const mat = new THREE.MeshLambertMaterial({ map: leafTex[k.leaf], color: k.tint, alphaTest: .45, side: THREE.DoubleSide, emissive: '#111a06' });
    mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif'); }; // both faces lit alike
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex[k.leaf], alphaTest: .45 });
    // trunk radius just above the ground, for the painted band
    let r = .12; const w = wood.attributes.position;
    for (let i = 0; i < w.count; i++) if (w.getY(i) < .6) r = Math.max(r, Math.min(.6, Math.hypot(w.getX(i), w.getZ(i))));
    const half = Math.max(-leaves.boundingBox.min.x, leaves.boundingBox.max.x, -leaves.boundingBox.min.z, leaves.boundingBox.max.z);
    return { wood, leaves, mat, depth, r, half, h: leaves.boundingBox.max.y };
  });

  // Photograph each tree once for the far view.
  const studio = new THREE.Scene(), sun = new THREE.DirectionalLight('#fff0d0', 2.6); sun.position.set(.6, 1, .8);
  studio.add(new THREE.HemisphereLight('#dcefff', '#8a7048', 1.9), sun);
  const before = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.setClearColor('#3c5522', 0);
  for (const p of protos) {
    const target = new THREE.WebGLRenderTarget(512, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cam = new THREE.OrthographicCamera(-p.half, p.half, p.h, 0, .1, 200); cam.position.set(0, 0, 60);
    const a = new THREE.Mesh(p.wood, barkMat), b = new THREE.Mesh(p.leaves, p.mat); studio.add(a, b);
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(studio, cam); studio.remove(a, b);
    const card = new THREE.PlaneGeometry(p.half * 2, p.h).translate(0, p.h / 2, 0).toNonIndexed(), cross = card.clone().rotateY(Math.PI / 2);
    const geo = new THREE.BufferGeometry();
    for (const n of ['position', 'uv']) geo.setAttribute(n, new THREE.Float32BufferAttribute([...card.attributes[n].array, ...cross.attributes[n].array], card.attributes[n].itemSize));
    p.card = geo; p.cardMat = new THREE.MeshBasicMaterial({ map: target.texture, alphaTest: .38, side: THREE.DoubleSide });
  }
  renderer.setRenderTarget(null); renderer.setClearColor(before, alpha);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const matrix = t => M.compose(P.set(t.x, 0, t.z), Q.setFromAxisAngle(UP, t.a || 0), S.setScalar(t.s));
  const cells = new Map(), groups = new Map();
  for (const t of list) {
    const cx = Math.floor(t.x / CELL), cz = Math.floor(t.z / CELL), key = cx + ',' + cz;
    (cells.get(key) || cells.set(key, []).get(key)).push(t);
    const g = t.kind + ':' + Math.floor(cx / 2) + ',' + Math.floor(cz / 2);
    (groups.get(g) || groups.set(g, []).get(g)).push(t);
  }
  const far = [];
  for (const items of groups.values()) {
    const p = protos[items[0].kind], m = new THREE.InstancedMesh(p.card, p.cardMat, items.length);
    items.forEach((t, i) => { m.setMatrixAt(i, matrix(t)); t.far = m; t.i = i; });
    m.computeBoundingSphere(); scene.add(m); far.push(m);
  }
  const NEAR = lite ? 14 : 44, REACH = lite ? 45 : 75;
  const band = (r0, r1, y, h) => new THREE.CylinderGeometry(r1, r0, h, 10, 1, true).translate(0, y + h / 2, 0);
  const near = protos.map(p => {
    const make = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, NEAR); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
    const set = [make(p.wood, barkMat), make(p.leaves, p.mat), make(band(p.r * 1.12, p.r * 1.06, 0, 1.1), red), make(band(p.r * 1.07, p.r * 1.03, 1.1, .4), white)];
    set[1].customDepthMaterial = p.depth; set[1].receiveShadow = false;
    return set;
  });

  let lastX = 1e9, lastZ = 1e9, shown = [];
  function update(x, z) {
    if (Math.hypot(x - lastX, z - lastZ) < 7) return;
    lastX = x; lastZ = z;
    const found = [], n = Math.ceil(REACH / CELL);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const t of cells.get((Math.floor(x / CELL) + i) + ',' + (Math.floor(z / CELL) + j)) || []) {
      const d = Math.hypot(t.x - x, t.z - z); if (d < REACH) found.push([d, t]);
    }
    found.sort((a, b) => a[0] - b[0]);
    const dirty = new Set();
    for (const t of shown) { t.far.setMatrixAt(t.i, matrix(t)); dirty.add(t.far); }
    shown = found.slice(0, NEAR).map(f => f[1]);
    for (const set of near) for (const m of set) m.count = 0;
    for (const t of shown) {
      t.far.setMatrixAt(t.i, ZERO); dirty.add(t.far);
      matrix(t); for (const m of near[t.kind]) m.setMatrixAt(m.count++, M);
    }
    for (const set of near) for (const m of set) m.instanceMatrix.needsUpdate = true;
    for (const m of dirty) m.instanceMatrix.needsUpdate = true;
  }
  return { update, tint: c => protos.forEach(p => p.cardMat.color.set(c)), count: list.length };
}
