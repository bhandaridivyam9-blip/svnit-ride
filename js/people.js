import * as THREE from 'three';
import { rand } from './world.js';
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
    const limb = (r, len) => new THREE.CapsuleGeometry(r, len, 3, 6).translate(0, -len / 2 - r * .5, 0); // pivot at top
    const n = walkers + cyclists;
    const make = (geo, count = n) => { const m = new THREE.InstancedMesh(geo, mat, count); m.frustumCulled = false; m.castShadow = true; scene.add(m); return m; };
    this.parts = {
      torso: make(new THREE.CapsuleGeometry(.23, .42, 4, 8).scale(1, 1, .7)), head: make(new THREE.SphereGeometry(.17, 10, 8)),
      hair: make(new THREE.SphereGeometry(.185, 10, 6, 0, Math.PI * 2, 0, Math.PI * .55).rotateX(-.25)),
      bag: make(new THREE.BoxGeometry(.3, .4, .16)), legL: make(limb(.095, .66)), legR: make(limb(.095, .66)), armL: make(limb(.06, .5)), armR: make(limb(.06, .5)),
      wheelF: make(new THREE.TorusGeometry(.34, .035, 6, 18).rotateY(Math.PI / 2)), wheelB: make(new THREE.TorusGeometry(.34, .035, 6, 18).rotateY(Math.PI / 2)),
      frame: make(new THREE.BoxGeometry(.06, .07, 1.0))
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
      set('legL', pants); set('legR', pants); set('armL', skin); set('armR', skin); set('wheelF', '#151515'); set('wheelB', '#151515'); set('frame', pick(SHIRTS));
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
      if (p.bike) {
        put(P.torso, 0, 1.28, -.1, .45); put(P.head, 0, 1.73, .14); put(P.hair, 0, 1.77, .13); put(P.bag, 0, 1.35, -.34, .45);
        put(P.legL, -.13, 1.02, -.2, -.85 + swing * .4); put(P.legR, .13, 1.02, -.2, -.85 - swing * .4);
        put(P.armL, -.27, 1.5, .03, -.95); put(P.armR, .27, 1.5, .03, -.95);
        put(P.wheelF, 0, .36, .6); put(P.wheelB, 0, .36, -.55); put(P.frame, 0, .72, 0, .12);
      } else {
        const bob = Math.abs(Math.cos(p.phase)) * .04;
        put(P.torso, 0, 1.17 + bob, 0); put(P.head, 0, 1.66 + bob, 0); put(P.hair, 0, 1.7 + bob, -.01); put(P.bag, 0, 1.22 + bob, -.23);
        put(P.legL, -.12, .86, 0, swing * .55); put(P.legR, .12, .86, 0, -swing * .55);
        put(P.armL, -.3, 1.42 + bob, 0, -swing * .45); put(P.armR, .3, 1.42 + bob, 0, swing * .45);
        P.wheelF.setMatrixAt(i, this.zero); P.wheelB.setMatrixAt(i, this.zero); P.frame.setMatrixAt(i, this.zero);
      }
    });
    for (const m of Object.values(this.parts)) m.instanceMatrix.needsUpdate = true;
    return nearest && { p: nearest, d: nd };
  }
}
