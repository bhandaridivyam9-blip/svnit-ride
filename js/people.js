import * as THREE from 'three';
import { rand } from './world.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const merge = list => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g));
const rod = (x0, y0, z0, x1, y1, z1, r = .018) => {
  const a = new THREE.Vector3(x0, y0, z0), d = new THREE.Vector3(x1, y1, z1).sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  return g.translate(a.x + d.x / 2, a.y + d.y / 2, a.z + d.z / 2);
};
const pick = a => a[rand() * a.length | 0];
const SHIRTS = ['#c94f4f', '#3f72af', '#e0a73c', '#4f9d69', '#8b5fbf', '#f2f0e9', '#2f3e56', '#e87aa4', '#26a5a0'];
const PANTS = ['#2b3a55', '#3b3b3b', '#6b5b45', '#44608c'];
const SKIN = ['#d9a47c', '#c08a64', '#a8714d', '#e6b894', '#8f5d3f'];
export const LINES = ['Hey! Nice cycle.', 'Running late for lab!', 'Heading to the library?', 'Canteen after class?', 'Submissions are due tonight…', 'Careful near the turn!', 'Which hostel are you from?', 'Great day for a ride.', 'Seen my friend around?', 'Placement prep never ends.'];

// Students on foot and on cycles, drawn with a handful of instanced meshes.
export class People {
  constructor(scene, graph, walkers = 90, cyclists = 14) {
    this.graph = graph;
    const mat = new THREE.MeshStandardMaterial({ roughness: .85 });
    // Adult proportions (about 1.7 m): tapered bodies, short-sleeved shirts, trousers and shoes.
    const V2 = (x, y) => new THREE.Vector2(x, y);
    const lathe = (pts, depth = 1) => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), 14).scale(1, 1, depth);
    const seg = (r0, r1, top, bottom) => lathe([[.001, bottom - r1 * .5], [r1, bottom], [r0, top], [.001, top + r0 * .5]]); // hangs from the pivot
    const n = walkers + cyclists;
    const make = geo => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = true; scene.add(m); return m; };
    this.parts = {
      torso: make(lathe([[.001, -.27], [.135, -.26], [.128, -.12], [.158, .1], [.19, .22], [.155, .29], [.06, .33], [.001, .34]], .62)),
      hips: make(lathe([[.001, -.39], [.1, -.37], [.142, -.3], [.137, -.22], [.001, -.21]], .68)),
      neck: make(new THREE.CylinderGeometry(.047, .055, .11, 10).translate(0, -.14, 0)),
      head: make(new THREE.SphereGeometry(.105, 16, 14).scale(.95, 1.18, 1)),
      hair: make(new THREE.SphereGeometry(.116, 16, 10, 0, Math.PI * 2, 0, Math.PI * .56).scale(.97, 1.16, 1.03).rotateX(-.42)),
      bag: make(new THREE.CapsuleGeometry(.09, .16, 4, 10).scale(1.45, 1, .72)),
      legL: make(seg(.088, .048, -.02, -.8)), legR: make(seg(.088, .048, -.02, -.8)),
      shoeL: make(new THREE.CapsuleGeometry(.05, .13, 4, 8).rotateX(Math.PI / 2).scale(1, .8, 1).translate(0, -.825, .05)),
      shoeR: make(new THREE.CapsuleGeometry(.05, .13, 4, 8).rotateX(Math.PI / 2).scale(1, .8, 1).translate(0, -.825, .05)),
      sleeveL: make(seg(.06, .042, 0, -.26)), sleeveR: make(seg(.06, .042, 0, -.26)),
      armL: make(merge([seg(.034, .024, -.26, -.56), new THREE.SphereGeometry(.033, 8, 8).scale(.8, 1.4, 1).translate(0, -.6, 0)])),
      armR: make(merge([seg(.034, .024, -.26, -.56), new THREE.SphereGeometry(.033, 8, 8).scale(.8, 1.4, 1).translate(0, -.6, 0)])),
      wheelF: make(new THREE.TorusGeometry(.34, .022, 6, 28).rotateY(Math.PI / 2)), wheelB: make(new THREE.TorusGeometry(.34, .022, 6, 28).rotateY(Math.PI / 2)),
      frame: make(merge([rod(0, -.36, -.55, 0, -.02, -.22), rod(0, -.02, -.22, 0, -.36, .02), rod(0, -.36, .02, 0, -.36, -.55), rod(0, -.02, -.22, 0, .12, .42),
        rod(0, -.36, .02, 0, .12, .42), rod(0, -.36, .6, 0, .3, .4), rod(-.22, .3, .4, .22, .3, .4), rod(0, -.02, -.22, 0, .1, -.26), new THREE.BoxGeometry(.09, .04, .22).translate(0, .12, -.26).toNonIndexed()]))
    };
    this.list = [];
    const edges = graph.edges, spawn = [0, -470];
    for (let i = 0; i < n; i++) {
      const bike = i >= walkers;
      // Half the crowd starts in the academic area and near the gate.
      let e, tries = 0;
      do { e = pick(edges); } while (i % 2 && tries++ < 60 && Math.hypot(graph.nodes[e[0]][0] - (i % 4 === 1 ? 0 : spawn[0]), graph.nodes[e[0]][1] - (i % 4 === 1 ? -150 : spawn[1])) > 160);
      const p = { bike, from: e[0], to: e[1], t: rand(), speed: bike ? 3.2 + rand() * 1.8 : 1 + rand() * .7, side: (rand() < .5 ? -1 : 1) * (bike ? .9 : 1), phase: rand() * 9, x: 0, z: 0, h: 0, dodge: 0, pause: 0 };
      this.list.push(p);
      const C = new THREE.Color(), set = (part, c) => this.parts[part].setColorAt(i, C.set(c));
      const shirt = pick(SHIRTS), pants = pick(PANTS), skin = pick(SKIN);
      set('torso', shirt); set('head', skin); set('hair', pick(['#1d1612', '#2e2018', '#17130f'])); set('bag', pick(SHIRTS));
      set('legL', pants); set('legR', pants); set('hips', pants); set('neck', skin); set('armL', skin); set('armR', skin); set('sleeveL', shirt); set('sleeveR', shirt); set('shoeL', '#232326'); set('shoeR', '#232326'); set('wheelF', '#151515'); set('wheelB', '#151515'); set('frame', pick(SHIRTS));
    }
    this.M = new THREE.Matrix4(); this.R = new THREE.Matrix4(); this.L = new THREE.Matrix4(); this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
  }
  update(dt, player, bell) {
    const { nodes, adj, width } = this.graph;
    let nearest = null, nd = 3.5;
    this.list.forEach((p, i) => {
      let a = nodes[p.from], b = nodes[p.to], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const d = Math.hypot(p.x - player.x, p.z - player.z);
      if (bell && d < 14) p.dodge = 2.5;
      p.dodge = Math.max(0, p.dodge - dt);
      const stopped = !p.bike && d < 1.8; // wait rather than walk into the rider
      if (!stopped) { p.t += p.speed * dt / len; p.phase += p.speed * dt * (p.bike ? 2.2 : 3.6); }
      if (p.t >= 1) {
        const options = adj[p.to].filter(o => o !== p.from);
        const next = options.length ? pick(options) : p.from;
        p.from = p.to; p.to = next; p.t = 0; a = nodes[p.from]; b = nodes[p.to]; len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      }
      const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
      const half = (width.get(p.from + '-' + p.to) || 5) / 2, off = (p.bike ? half * .5 : half - .45) + (p.dodge > 0 ? .9 : 0);
      const tx = a[0] + (b[0] - a[0]) * p.t - uz * off * (p.bike ? 1 : p.side), tz = a[1] + (b[1] - a[1]) * p.t + ux * off * (p.bike ? 1 : p.side);
      const k = p.ready ? Math.min(1, dt * 5) : 1; p.ready = true;
      p.x += (tx - p.x) * k; p.z += (tz - p.z) * k;
      let turn = Math.atan2(ux, uz) - p.h; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); p.h += turn * Math.min(1, dt * 7);
      if (d < nd) { nd = d; nearest = p; }

      const P = this.parts;
      if (d > 160) { for (const m of Object.values(P)) m.setMatrixAt(i, this.zero); return; }
      this.R.makeRotationY(p.h).setPosition(p.x, 0, p.z);
      const put = (m, x, y, z, rx = 0) => { this.L.makeRotationX(rx).setPosition(x, y, z); m.setMatrixAt(i, this.M.multiplyMatrices(this.R, this.L)); };
      const swing = stopped ? 0 : Math.sin(p.phase);
      const both = (a, b, x, y, z, rx) => { put(P[a], x, y, z, rx); put(P[b], x, y, z, rx); };
      const body = (y, z, lean, headY, headZ) => {
        put(P.torso, 0, y, z, lean); put(P.hips, 0, y, z, lean); put(P.head, 0, headY, headZ); put(P.hair, 0, headY + .018, headZ - .008);
        put(P.neck, 0, headY, headZ); put(P.bag, 0, y + .06, z - .2, lean);
      };
      if (p.bike) {
        body(1.25, -.1, .48, 1.72, .15);
        both('legL', 'shoeL', -.1, 1.0, -.24, -.8 + swing * .35); both('legR', 'shoeR', .1, 1.0, -.24, -.8 - swing * .35);
        both('armL', 'sleeveL', -.2, 1.48, .03, -.95); both('armR', 'sleeveR', .2, 1.48, .03, -.95);
        put(P.wheelF, 0, .36, .6); put(P.wheelB, 0, .36, -.55); put(P.frame, 0, .72, 0);
      } else {
        const bob = Math.abs(Math.cos(p.phase)) * .03;
        body(1.19 + bob, 0, 0, 1.62 + bob, 0);
        both('legL', 'shoeL', -.085, .87, 0, swing * .5); both('legR', 'shoeR', .085, .87, 0, -swing * .5);
        both('armL', 'sleeveL', -.215, 1.43 + bob, 0, -swing * .4); both('armR', 'sleeveR', .215, 1.43 + bob, 0, swing * .4);
        P.wheelF.setMatrixAt(i, this.zero); P.wheelB.setMatrixAt(i, this.zero); P.frame.setMatrixAt(i, this.zero);
      }
    });
    for (const m of Object.values(this.parts)) m.instanceMatrix.needsUpdate = true;
    return nearest && { p: nearest, d: nd };
  }
}
