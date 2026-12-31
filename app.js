import * as THREE from 'three';
import { buildWorld, inPoly, segDist, centroid, GATES } from './js/world.js';
import { People, LINES } from './js/people.js';
import { buildGraph, findRoute, progress } from './js/nav.js';
import { makeCockpit } from './js/cockpit.js';
import { FORESTS, PITCHES, COURTS } from './js/landscape.js';
import { loadStations, stations, tune, toggle, step, onRadio, state as radioState } from './js/radio.js';
import { makeForest } from './js/trees.js';

const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer:coarse)').matches;
const data = await fetch('./data/campus.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .catch(e => { $('go').textContent = 'Could not load campus. Reload to retry.'; throw e; });

// ---------- Renderer, sky, light ----------
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbcd6ee, 150, 560);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .15, 1500);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
$('scene').appendChild(renderer.domElement);
const skyColors = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 24, 12), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyColors,
  vertexShader: 'varying float h;varying vec3 dir;void main(){dir=normalize(position);h=dir.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 top,low;varying float h;varying vec3 dir;
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=fract(sin(dot(i,vec2(12.9,78.2)))*43758.5),b=fract(sin(dot(i+vec2(1,0),vec2(12.9,78.2)))*43758.5),c=fract(sin(dot(i+vec2(0,1),vec2(12.9,78.2)))*43758.5),d=fract(sin(dot(i+vec2(1,1),vec2(12.9,78.2)))*43758.5);return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float f(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+11.;a*=.5;}return v;}
void main(){vec3 col=mix(low,top,pow(clamp(h*1.7,0.,1.),.65));vec2 p=dir.xz/(dir.y+.22)*1.7;float c=f(p+f(p*1.7)*.8);
float cover=smoothstep(.48,.78,c)*smoothstep(0.,.16,h);vec3 cloud=mix(mix(low,vec3(.72,.75,.8),.5),vec3(1.05,1.03,1.),smoothstep(.5,.85,f(p+vec2(.12,.18))));col=mix(col,cloud,cover*.92);
float s=max(dot(dir,normalize(vec3(-.45,.55,-.7))),0.);col+=vec3(1.,.85,.6)*(pow(s,900.)*3.+pow(s,12.)*.18);gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`
}));
scene.add(sky);
const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3; sun.shadow.bias = -.0004; sun.shadow.normalBias = .4;
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, far: 250 });
scene.add(hemi, sun, sun.target);

const world = buildWorld(scene, data, touch);
const graph = buildGraph(data);
const people = new People(scene, graph, touch ? 70 : 110, touch ? 10 : 18);

const cockpit = makeCockpit();
let evening = false, high = !touch, ratio = 1.25;
const pmrem = new THREE.PMREMGenerator(renderer);
let forest;
function applyLight() {
  const L = evening
    ? { top: 0x2b3566, low: 0xf2a26b, sun: 0xff9a55, si: 1.6, hs: 0x8f94c8, hg: 0x4a3c30, hi: .7, lamp: 0xffd68a }
    : { top: 0x4f8ad8, low: 0xbcd6ee, sun: 0xffedc4, si: 3.1, hs: 0xdcefff, hg: 0x8a7048, hi: 1.0, lamp: 0xe8e6da };
  skyColors.top.value.set(L.top); skyColors.low.value.set(L.low); scene.fog.color.set(L.low);
  sun.color.set(L.sun); sun.intensity = L.si; hemi.color.set(L.hs); hemi.groundColor.set(L.hg); hemi.intensity = L.hi;
  world.lampGlow.color.set(L.lamp);
  // soft light from the sky itself on every surface
  const dome = new THREE.Scene(), clone = sky.clone(); clone.scale.setScalar(.05); dome.add(clone);
  dome.add(new THREE.Mesh(new THREE.SphereGeometry(40, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: L.hg, side: THREE.BackSide })));
  scene.environment?.dispose(); scene.environment = pmrem.fromScene(dome).texture; scene.environmentIntensity = .55;
  forest?.tint(evening ? '#c49a86' : '#ffffff');
  $('light').textContent = 'Time of day: ' + (evening ? 'Evening' : 'Day');
}
function applyQuality() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 2 : ratio)); renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = high; renderer.autoClear = false; sun.castShadow = high;
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  $('quality').textContent = 'Graphics: ' + (high ? 'High' : 'Low');
}
applyLight(); applyQuality();
forest = await makeForest(renderer, scene, scene.userData.trees, touch);

// ---------- Player bicycle and rider ----------
const bike = new THREE.Group(), lean = new THREE.Group(); bike.add(lean); scene.add(bike);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o });
const paint = std('#e4483b', { roughness: .35, metalness: .3 }), black = std('#161719'), steel = std('#c5ccd0', { metalness: .7, roughness: .3 }),
  shirt = std('#2f7d6a'), jeans = std('#2d456b'), skin = std('#c98f68'), hair = std('#1d1612');
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), unit = new THREE.CylinderGeometry(1, 1, 1, 8);
function place(m, a, b, r) { const d = b.clone().sub(a); m.position.copy(a).addScaledVector(d, .5); m.scale.set(r, d.length(), r); m.quaternion.setFromUnitVectors(UP, d.normalize()); }
function rod(a, b, r, m, parent = lean) { const q = new THREE.Mesh(unit, m); q.castShadow = true; place(q, a, b, r); parent.add(q); return q; }
function mesh(geo, m, p, parent = lean) { const q = new THREE.Mesh(geo, m); q.position.copy(p); q.castShadow = true; parent.add(q); return q; }
function wheel(parent, z) {
  const w = new THREE.Group(); w.position.set(0, .36, z); parent.add(w);
  mesh(new THREE.TorusGeometry(.33, .032, 8, 32).rotateY(Math.PI / 2), black, V(0, 0, 0), w);
  mesh(new THREE.TorusGeometry(.295, .012, 6, 32).rotateY(Math.PI / 2), steel, V(0, 0, 0), w);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI; rod(V(0, Math.sin(a) * .3, Math.cos(a) * .3), V(0, -Math.sin(a) * .3, -Math.cos(a) * .3), .004, steel, w); }
  return w;
}
const rear = V(0, .36, -.54), bb = V(0, .34, -.05), seat = V(0, .86, -.22), head = V(0, .84, .38);
[[rear, bb], [rear, seat], [bb, seat], [bb, head], [seat, head]].forEach(([a, b]) => rod(a, b, .024, paint));
rod(seat, V(0, .96, -.25), .016, steel); mesh(new THREE.BoxGeometry(.13, .05, .27), black, V(0, .97, -.25));
const rearWheel = wheel(lean, -.54);
const steerGroup = new THREE.Group(); steerGroup.position.set(0, 0, .42); lean.add(steerGroup);
rod(V(0, .36, .12), V(0, .84, -.04), .024, paint, steerGroup); rod(V(0, .84, -.04), V(0, 1.06, -.08), .018, steel, steerGroup);
rod(V(-.28, 1.06, -.08), V(.28, 1.06, -.08), .016, black, steerGroup);
const frontWheel = wheel(steerGroup, .12);
mesh(new THREE.BoxGeometry(.3, .18, .2), std('#8a6b45'), V(0, .9, .14), steerGroup);
const crank = new THREE.Group(); crank.position.copy(bb); lean.add(crank);
mesh(new THREE.TorusGeometry(.09, .012, 6, 20).rotateY(Math.PI / 2), steel, V(.05, 0, 0), crank);
rod(V(.08, 0, 0), V(.08, -.16, 0), .012, steel, crank); rod(V(-.08, 0, 0), V(-.08, .16, 0), .012, steel, crank);
const hip = s => V(s * .12, 1.04, -.22), shoulder = s => V(s * .2, 1.47, .05);
// Adult proportions: a tapered back, neck, smaller head and short-sleeved shirt.
const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 16);
const torso = mesh(lathe([[.001, -.29], [.125, -.28], [.12, -.12], [.155, .12], [.185, .23], [.15, .3], [.055, .34], [.001, .35]]), shirt, V(0, 1.29, -.09)); torso.rotation.x = .48; torso.scale.z = .66;
const pack = mesh(new THREE.CapsuleGeometry(.085, .15, 4, 10), std('#33363b'), V(0, 1.37, -.23)); pack.rotation.x = .48; pack.scale.set(1.45, 1, .7);
rod(V(0, 1.55, .06), V(0, 1.66, .11), .047, skin);
mesh(new THREE.SphereGeometry(.105, 18, 14), skin, V(0, 1.73, .12)).scale.set(.95, 1.18, 1);
const cap = mesh(new THREE.SphereGeometry(.116, 18, 10, 0, Math.PI * 2, 0, Math.PI * .56), hair, V(0, 1.748, .112)); cap.scale.set(.97, 1.16, 1.03); cap.rotation.x = -.42;
for (const s of [-1, 1]) {
  const elbow = V(s * .245, 1.25, .2), hand = V(s * .24, 1.07, .34), mid = shoulder(s).lerp(elbow, .7);
  rod(shoulder(s), mid, .052, shirt); rod(mid, elbow, .034, skin); rod(elbow, hand, .028, skin);
  mesh(new THREE.SphereGeometry(.036, 10, 8), skin, hand);
}
const legs = [-1, 1].map(s => ({ s, thigh: rod(hip(s), bb, .07, jeans), shin: rod(bb, rear, .052, jeans), shoe: mesh(new THREE.BoxGeometry(.09, .06, .2), std('#e8e8e8'), bb) }));
let crankAngle = 0;
function pedalPose() {
  crank.rotation.x = crankAngle;
  for (const leg of legs) {
    const a = crankAngle + (leg.s > 0 ? Math.PI : 0); // right arm of the crank points down at angle 0
    const foot = V(leg.s * .12, bb.y + Math.cos(a) * .16 + .03, bb.z + Math.sin(a) * .16), H = hip(leg.s);
    // Two-bone inverse kinematics, knee bending forward.
    const L1 = .45, L2 = .44, d = Math.min(H.distanceTo(foot), L1 + L2 - .001), dir = foot.clone().sub(H).normalize();
    const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, L1 * L1 - along * along));
    const side = V(0, dir.z, -dir.y); if (side.z < 0) side.negate();
    const knee = H.clone().addScaledVector(dir, along).addScaledVector(side.normalize(), out);
    place(leg.thigh, H, knee, .07); place(leg.shin, knee, foot, .052);
    leg.shoe.position.set(foot.x, foot.y - .02, foot.z + .05);
  }
}

// ---------- State ----------
const gate = GATES[0];
const state = { x: 0, z: 0, h: 0, v: 0, steer: 0, odo: 0, time: 0, playing: false, paused: false, mode: 0, yaw: 0, pitch: 0 };
function reset() {
  Object.assign(state, { x: gate.p[0] - 3, z: gate.p[1] - 26, v: 0, steer: 0, yaw: 0 }); // just outside the main gate
  state.h = 0; // facing into campus
  snapCamera = true;
}
let snapCamera = true;

// ---------- Places ----------
const places = [];
for (const b of world.buildings) if (b.name && !places.some(p => p.n === b.name)) places.push({ n: b.name, p: [b.cx, b.cz], building: true });
for (const a of data.areas) if (a.n) places.push({ n: a.n, p: centroid(a.p) });
for (const p of data.places) if (!places.some(q => q.n === p.n)) places.push({ n: p.n, p: p.p });
places.push(...GATES.map(g => ({ n: g.n, p: g.p })));
const found = new Set();
try { JSON.parse(localStorage.getItem('svnit-found') || '[]').forEach(n => found.add(n)); } catch { /* storage unavailable */ }

// ---------- Route ----------
let route = null, info = null, dest = null, routeMesh = null;
const beacon = new THREE.Group(); scene.add(beacon); beacon.visible = false;
beacon.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 60, 20, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: 0xf4c95d, transparent: true, opacity: .28, side: THREE.DoubleSide, depthWrite: false })));
function drawRoute(path) {
  if (routeMesh) { scene.remove(routeMesh); routeMesh.geometry.dispose(); routeMesh = null; }
  if (!path) return;
  const pos = [];
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i], len = Math.hypot(bx - ax, bz - az); if (len < .5) continue;
    const ux = (bx - ax) / len, uz = (bz - az) / len;
    for (let t = 0; t < len; t += 3) { // chevrons
      const x = ax + ux * t, z = az + uz * t;
      pos.push(x - uz * .55, .09, z + ux * .55, x + ux * 1.1, .09, z + uz * 1.1, x + uz * .55, .09, z - ux * .55);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  routeMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf4c95d, side: THREE.DoubleSide })); scene.add(routeMesh);
}
function setRoute(place) {
  route = findRoute(graph, [state.x, state.z], place.p);
  if (!route) return toast('No mapped road reaches that point yet.');
  dest = { ...place, end: route[route.length - 1] };
  info = progress(route, state.x, state.z); drawRoute(route);
  beacon.visible = true; beacon.position.set(dest.end[0], 0, dest.end[1]);
  $('nav').classList.remove('hidden'); routeClock = 0;
}
function endRoute() { route = dest = info = null; drawRoute(null); beacon.visible = false; $('nav').classList.add('hidden'); }

let routeClock = 0;
function updateRoute(dt) {
  if (!route || (routeClock -= dt) > 0) return;
  routeClock = .25;
  info = progress(route, state.x, state.z);
  if (Math.hypot(state.x - dest.end[0], state.z - dest.end[1]) < 7) { toast('🎉 You reached ' + dest.n); return endRoute(); }
  if (info.off > 18) return setRoute(dest);
  drawRoute(info.rest);
  const turning = info.turn !== 'arrive';
  $('arrow').textContent = info.turn === 'left' ? '↰' : info.turn === 'right' ? '↱' : '↑';
  $('turn').textContent = turning ? `Turn ${info.turn} in ${Math.round(info.turnIn)} m` : `Continue to ${dest.n}`;
  const secs = info.remaining / Math.max(8, Math.abs(state.v));
  $('eta').textContent = `${dest.n} · ${Math.round(info.remaining)} m · ${secs < 60 ? '<1' : Math.ceil(secs / 60)} min`;
}

// ---------- UI ----------
let toastTimer;
function toast(text) { $('toast').textContent = text; $('toast').classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.add('hidden'), 2600); }
let audio, bellNow = false;
function ring() {
  bellNow = true;
  try {
    audio ||= new AudioContext(); audio.resume();
    for (const [f, delay] of [[2093, 0], [2637, 0], [2093, .16], [2637, .16]]) {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + delay;
      o.frequency.value = f; g.gain.setValueAtTime(.08, t); g.gain.exponentialRampToValueAtTime(.001, t + .5);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .5);
    }
  } catch { /* no audio */ }
}
const sheets = ['search', 'fullmap', 'pause'];
function open(id) { sheets.forEach(s => $(s).classList.toggle('hidden', s !== id)); state.paused = !!id; keys.clear(); if (id === 'search') { $('query').value = ''; list(); if (!touch) $('query').focus(); } if (id === 'fullmap') drawBig(); }
function list() {
  const q = $('query').value.trim().toLowerCase();
  $('results').replaceChildren(...places.filter(p => p.n.toLowerCase().includes(q))
    .map(p => ({ ...p, d: Math.hypot(p.p[0] - state.x, p.p[1] - state.z) })).sort((a, b) => a.d - b.d)
    .map(p => { const li = document.createElement('li'), b = document.createElement('button'), m = document.createElement('span'); b.textContent = (found.has(p.n) ? '✓ ' : '') + p.n; m.textContent = Math.round(p.d) + ' m'; b.append(m); b.onclick = () => { open(null); setRoute(p); }; li.append(b); return li; }));
}
$('query').oninput = list;
$('searchBtn').onclick = () => open('search'); $('pauseBtn').onclick = () => open('pause'); $('resume').onclick = () => open(null);
document.querySelectorAll('.close').forEach(b => b.onclick = () => open(null));
$('mini').onclick = () => open('fullmap'); $('endRoute').onclick = endRoute; $('bellBtn').onclick = ring;
const cameraModes = [{ d: 0, h: 1.62, n: 'Rider view' }, { d: 4.6, h: 2.5, n: 'Chase camera' }, { d: 8.5, h: 4.6, n: 'Wide camera' }, { d: 1, h: 42, n: 'Top view' }];
function nextCamera() { state.mode = (state.mode + 1) % cameraModes.length; state.yaw = state.pitch = 0; toast(cameraModes[state.mode].n); }
$('camBtn').onclick = nextCamera;
// ---------- FM radio ----------
const stationList = () => { $('station').innerHTML = ''; stations.forEach((s, i) => $('station').add(new Option(s.name, i))); $('station').value = radioState().index; };
onRadio(({ index, name, status, on }) => { $('fmName').textContent = name; $('fmStatus').textContent = `${index + 1}/${stations.length} · ${status}`; $('station').value = index; $('fmPlay').classList.toggle('playing', on); });
stationList();
const stationsReady = loadStations().then(n => { stationList(); return n; });
$('fmPrev').onclick = () => step(-1); $('fmNext').onclick = () => step(1); $('fmPlay').onclick = () => toggle();
$('station').onchange = e => { tune(+e.target.value); e.target.blur(); };
$('reset').onclick = () => { reset(); endRoute(); open(null); };
$('light').onclick = () => { evening = !evening; applyLight(); };
$('quality').onclick = () => { high = !high; applyQuality(); };
let talking = null;
function chat() { if (talking) toast('🧑‍🎓 “' + LINES[Math.random() * LINES.length | 0] + '”'); }
$('chat').onclick = chat;

const colors = ['#e4483b', '#2f80ed', '#27ae60', '#f2b705', '#8e44ad'];
colors.forEach((c, i) => { const b = document.createElement('button'); b.style.background = c; b.ariaLabel = 'Cycle colour ' + (i + 1); if (!i) b.className = 'on'; b.onclick = () => { paint.color.set(c); $('colors').querySelectorAll('button').forEach(o => o.className = ''); b.className = 'on'; }; $('colors').append(b); });
$('go').disabled = false; $('go').textContent = 'Start riding →';
$('go').onclick = () => { $('start').hidden = true; $('hud').hidden = false; state.playing = true; $('go').blur(); tune(stations.length > 1 ? 1 : 0); // a tap must start audio, so play at once
  toast(touch ? 'Push the stick up to pedal. Tap the search button to pick a place.' : 'Hold W to pedal. Press [ or ] to change the radio station.'); };

// ---------- Input ----------
const keys = new Set(), stick = { x: 0, y: 0 };
const codes = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd', ShiftLeft: 'shift', ShiftRight: 'shift', Space: ' ' };
addEventListener('keydown', e => {
  if (e.code === 'Escape') return state.playing && open(state.paused ? null : 'pause');
  if (!state.playing || state.paused) return;
  if (codes[e.code]) { e.preventDefault(); keys.add(codes[e.code]); }
  if (e.repeat) return;
  if (e.code === 'KeyN') toggle(); if (e.code === 'BracketRight') step(1); if (e.code === 'BracketLeft') step(-1); if (e.code === 'KeyB') ring(); if (e.code === 'KeyC') nextCamera(); if (e.code === 'KeyE') chat();
  if (e.code === 'KeyM') open('fullmap'); if (e.code === 'Slash') { e.preventDefault(); open('search'); }
});
addEventListener('keyup', e => keys.delete(codes[e.code]));
addEventListener('blur', () => keys.clear());
const el = $('stick'), knob = el.firstElementChild; let stickId = null;
function moveStick(e) {
  const r = el.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 45, y = (e.clientY - r.top - r.height / 2) / 45; const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x * 40}px,${y * 40}px)`;
}
el.addEventListener('pointerdown', e => { stickId = e.pointerId; el.setPointerCapture(stickId); moveStick(e); });
el.addEventListener('pointermove', e => { if (e.pointerId === stickId) moveStick(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, e => { if (e.pointerId === stickId) { stickId = null; stick.x = stick.y = 0; knob.style.transform = ''; } });
document.querySelectorAll('#pedals button').forEach(b => {
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(b.dataset.k); b.classList.add('on'); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { keys.delete(b.dataset.k); b.classList.remove('on'); });
});
let drag = null;
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; state.yaw -= (e.clientX - drag.x) * .006; state.pitch = THREE.MathUtils.clamp(state.pitch + (e.clientY - drag.y) * .004, -.25, 1); drag.x = e.clientX; drag.y = e.clientY; });
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => drag = null);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------- Physics (metres, seconds) ----------
let bumpCooldown = 0;
function ride(dt) {
  const pedal = keys.has('w') ? 1 : Math.max(0, -stick.y), back = keys.has('s') || stick.y > .6, brake = keys.has(' ');
  const turn = (keys.has('a') ? 1 : 0) - (keys.has('d') ? 1 : 0) - stick.x;
  const sprint = keys.has('shift'), top = sprint ? 14 : 9; // m/s: about 32 and 50 km/h
  let v = state.v;
  if (pedal > .1 && !brake && v < top) v = Math.min(top, v + (sprint ? 7 : 5.5) * (1 - .55 * Math.max(0, v) / top) * Math.min(1, pedal + .2) * dt);
  else {
    const slowing = (.25 + .008 * v * v) * dt;
    v = Math.abs(v) <= slowing ? 0 : v - Math.sign(v) * slowing;
  }
  if (brake) v = Math.sign(v) * Math.max(0, Math.abs(v) - 12 * dt);
  if (back) v = v > .15 ? Math.max(0, v - 9 * dt) : Math.max(-1.2, v - 1.5 * dt); // brake, then walk the cycle back
  state.v = v;
  // Steering: less lock at higher speed, eased for a natural feel.
  const lock = .62 / (1 + Math.abs(v) * .18);
  state.steer += (THREE.MathUtils.clamp(turn, -1, 1) * lock - state.steer) * Math.min(1, dt * 7);
  const yawRate = v * Math.tan(state.steer) / 1.05;
  state.h += yawRate * dt;
  const nx = state.x + Math.sin(state.h) * v * dt, nz = state.z + Math.cos(state.h) * v * dt;
  const atGate = GATES.some(g => Math.hypot(nx - g.p[0], nz - g.p[1]) < 32); // gate forecourts straddle the boundary
  const hit = atGate || inPoly(nx, nz, data.boundary) || world.onRoad(nx, nz) ? world.collide(nx, nz) : null;
  if (hit) { state.odo += Math.hypot(hit.x - state.x, hit.z - state.z); state.x = hit.x; state.z = hit.z; if (hit.hit) state.v *= Math.pow(.25, dt); }
  else { if (Math.abs(v) > 2) toast('Watch out for the wall!'); state.v = 0; }
  bike.position.set(state.x, 0, state.z); bike.rotation.y = state.h;
  lean.rotation.z += (THREE.MathUtils.clamp(-Math.atan(v * yawRate / 9.8), -.4, .4) - lean.rotation.z) * Math.min(1, dt * 6);
  steerGroup.rotation.y = state.steer;
  frontWheel.rotation.x += v * dt / .36; rearWheel.rotation.x = frontWheel.rotation.x;
  if (pedal > .1 && v > 0) crankAngle += Math.min(8, Math.max(v, 1.5)) * dt * 1.2;
  pedalPose();
}

// ---------- Maps ----------
const xs = data.boundary.map(p => p[0]), zs = data.boundary.map(p => p[1]);
const bounds = { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cz: (Math.min(...zs) + Math.max(...zs)) / 2, size: Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 60 };
const base = document.createElement('canvas'); base.width = base.height = 2048;
const SC = 2048 / bounds.size, MX = x => (x - bounds.cx) * SC + 1024, MZ = z => (z - bounds.cz) * SC + 1024;
{
  const g = base.getContext('2d');
  const path = (p, close) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(MX(q[0]), MZ(q[1])) : g.moveTo(MX(q[0]), MZ(q[1]))); if (close) g.closePath(); };
  g.fillStyle = '#5d6656'; g.fillRect(0, 0, 2048, 2048);
  g.fillStyle = '#56743e'; path(data.boundary, true); g.fill();
  // tree crowns seen from above
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const crowns = (poly, n, colors) => {
    const px = poly.map(p => p[0]), pz = poly.map(p => p[1]), x0 = Math.min(...px), z0 = Math.min(...pz), w = Math.max(...px) - x0, d = Math.max(...pz) - z0;
    for (let i = 0; i < n; i++) { const x = x0 + rnd() * w, z = z0 + rnd() * d; if (!inPoly(x, z, poly)) continue; g.fillStyle = colors[i % colors.length]; g.beginPath(); g.arc(MX(x), MZ(z), (2.5 + rnd() * 3.5) * SC, 0, 7); g.fill(); }
  };
  crowns(data.boundary, 7000, ['#3d5e2c', '#47692f', '#31512a']);
  for (const f of FORESTS) { g.fillStyle = '#27421f'; path(f, true); g.fill(); crowns(f, 5000, ['#1c3519', '#2e4d24', '#355a29']); }
  for (const a of data.areas) { g.fillStyle = a.k === 'water' ? '#3f6f7c' : a.n === 'Student activity ground' ? '#6b8a48' : a.k === 'pitch' ? '#b7976c' : '#7ca257'; path(a.p, true); g.fill(); }
  g.fillStyle = '#b7976c'; for (const p of PITCHES) { path(p, true); g.fill(); }
  g.fillStyle = '#4f8b93'; for (const p of COURTS) { path(p, true); g.fill(); }
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#d3d3cd';
  for (const r of data.roads) { g.lineWidth = r.w * SC * 1.1; path(r.p); g.stroke(); }
  for (const b of world.buildings) { g.fillStyle = b.hostel ? '#e2b79c' : '#e3dbc8'; path(b.p, true); g.fill(); }
}
const marker = (g, x, y, h, s) => { g.save(); g.translate(x, y); g.rotate(Math.PI - h); g.fillStyle = '#e4483b'; g.strokeStyle = '#fff'; g.lineWidth = s / 4; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .75, s * .8); g.lineTo(0, s * .4); g.lineTo(-s * .75, s * .8); g.closePath(); g.stroke(); g.fill(); g.restore(); };
const routeLine = (g, X, Y, w) => { if (!info) return; g.strokeStyle = '#e59b00'; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.beginPath(); info.rest.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke(); };
const mini = $('map').getContext('2d');
function drawMini() {
  const zoom = 1.35; // canvas pixels per metre
  mini.fillStyle = '#1d3438'; mini.fillRect(0, 0, 360, 360);
  mini.save(); mini.translate(180, 180); mini.rotate(state.h - Math.PI); // heading always points up
  const k = zoom / SC; mini.drawImage(base, -MX(state.x) * k, -MZ(state.z) * k, 2048 * k, 2048 * k);
  routeLine(mini, x => (x - state.x) * zoom, z => (z - state.z) * zoom, 8);
  mini.restore(); marker(mini, 180, 180, Math.PI, 14);
}
const big = $('big').getContext('2d');
// The full map is turned so the campus roads run straight, as people usually see it.
const TURN = .44, COS = Math.cos(TURN), SIN = Math.sin(TURN);
const spun = data.boundary.map(p => [(p[0] - bounds.cx) * COS - (p[1] - bounds.cz) * SIN, (p[0] - bounds.cx) * SIN + (p[1] - bounds.cz) * COS]);
const ox = (Math.min(...spun.map(p => p[0])) + Math.max(...spun.map(p => p[0]))) / 2, oy = (Math.min(...spun.map(p => p[1])) + Math.max(...spun.map(p => p[1]))) / 2;
const FIT = 870 / Math.max(Math.max(...spun.map(p => p[0])) - Math.min(...spun.map(p => p[0])), Math.max(...spun.map(p => p[1])) - Math.min(...spun.map(p => p[1])));
const toBig = (x, z) => [((x - bounds.cx) * COS - (z - bounds.cz) * SIN - ox) * FIT + 450, ((x - bounds.cx) * SIN + (z - bounds.cz) * COS - oy) * FIT + 450];
function drawBig() {
  big.fillStyle = '#5d6656'; big.fillRect(0, 0, 900, 900);
  big.save(); big.translate(450 - ox * FIT, 450 - oy * FIT); big.rotate(TURN);
  const k = FIT / SC; big.drawImage(base, -MX(bounds.cx) * k, -MZ(bounds.cz) * k, 2048 * k, 2048 * k); big.restore();
  if (info) { big.strokeStyle = '#ffb000'; big.lineWidth = 6; big.lineJoin = big.lineCap = 'round'; big.beginPath(); info.rest.forEach((p, i) => i ? big.lineTo(...toBig(p[0], p[1])) : big.moveTo(...toBig(p[0], p[1]))); big.stroke(); }
  big.textAlign = 'center'; const small = innerWidth < 700, gapX = small ? 190 : 90, gapY = small ? 28 : 15; // fewer, larger names on phones
  big.font = `600 ${small ? 24 : 13}px system-ui`; big.lineWidth = small ? 5 : 3; big.strokeStyle = '#fff'; big.fillStyle = '#14282c';
  const used = [];
  for (const p of places) { if (small && !/library|Vivekanand|Gajjar|Teresa|Gate|Administration|ground/i.test(p.n)) continue; const [x, y] = toBig(p.p[0], p.p[1]); if (used.some(u => Math.abs(u[0] - x) < gapX && Math.abs(u[1] - y) < gapY)) continue; used.push([x, y]); const t = p.n.replace(/ Department|Department of |H- 13 |-Girls hostel| H4/g, '').replace(small ? /Swami | \(.*\)/g : /$^/, ''); big.strokeText(t, x, y); big.fillText(t, x, y); }
  marker(big, ...toBig(state.x, state.z), state.h - TURN, 11);
  big.save(); big.translate(860, 45); big.rotate(TURN); big.fillStyle = '#fff'; big.font = '700 20px system-ui'; big.fillText('N', 0, -8); big.beginPath(); big.moveTo(0, -2); big.lineTo(8, 22); big.lineTo(-8, 22); big.fill(); big.restore();
}
$('big').onclick = e => {
  const r = $('big').getBoundingClientRect(), px = ((e.clientX - r.left) / r.width * 900 - 450) / FIT + ox, py = ((e.clientY - r.top) / r.height * 900 - 450) / FIT + oy;
  const x = px * COS + py * SIN + bounds.cx, z = -px * SIN + py * COS + bounds.cz;
  const near = places.find(p => Math.hypot(p.p[0] - x, p.p[1] - z) < 25);
  open(null); setRoute(near || { n: 'your pin', p: [x, z] });
};

// ---------- Loop ----------
const look = new THREE.Vector3();
function updateCamera(dt) {
  if (!state.playing) { // slow flyover behind the title card
    const t = performance.now() * .00004;
    camera.position.set(Math.sin(t) * 150, 85, -250 + Math.cos(t) * 190); camera.lookAt(0, 0, -200); return;
  }
  const m = cameraModes[state.mode];
  if (!drag && Math.abs(state.v) > 1) { state.yaw *= Math.exp(-2 * dt); state.pitch *= Math.exp(-2 * dt); }
  const a = state.h + state.yaw, portrait = camera.aspect < .8 ? 1.25 : 1;
  let d = m.d * portrait; const h = m.h * portrait + state.pitch * d;
  // Pull the camera in if a building is between it and the rider.
  if (state.mode === 1 || state.mode === 2) for (let t = 1; t <= 8; t++) {
    const k = t / 8, x = state.x - Math.sin(a) * d * k, z = state.z - Math.cos(a) * d * k;
    if (world.buildings.some(b => Math.abs(x - b.cx) < 90 && Math.abs(z - b.cz) < 90 && b.H > h * .8 && inPoly(x, z, b.p))) { d *= Math.max(.15, (t - 1) / 8); break; }
  }
  const fov = state.mode ? 62 : camera.aspect < .8 ? 74 : 66;
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  bike.visible = state.mode > 0;
  if (!state.mode) { // eyes of the rider
    const bob = Math.sin(state.time * 9) * Math.min(1, Math.abs(state.v) / 6) * .018;
    camera.position.set(state.x, m.h + bob, state.z);
    look.set(state.x + Math.sin(a) * 10, m.h - 1.1 - state.pitch * 5, state.z + Math.cos(a) * 10);
    camera.lookAt(look); camera.rotateZ(lean.rotation.z * .35); snapCamera = false; return;
  }
  const goal = V(state.x - Math.sin(a) * d, h, state.z - Math.cos(a) * d), k = snapCamera ? 1 : 1 - Math.exp(-7 * dt);
  camera.position.lerp(goal, k);
  look.lerp(V(state.x + Math.sin(a) * 2.5, 1.2, state.z + Math.cos(a) * 2.5), snapCamera ? 1 : 1 - Math.exp(-12 * dt));
  camera.lookAt(look); snapCamera = false;
}
let last = performance.now(), stamp = last, slow = 0, frames = 0, sampled = 0, tuned = false;
function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min((now - last) / 1000, .25), dt = Math.min(elapsed, .05); last = now;
  if (state.playing && !state.paused && !tuned && !document.hidden) {
    frames++; sampled += (now - stamp) / 1000;
    if (sampled > 4) { tuned = true; if (frames / sampled < 28) { high = false; ratio = 1; applyQuality(); toast('Graphics lowered for a smoother ride'); } }
  }
  stamp = now;
  if (!state.paused) {
    if (state.playing) {
      const steps = Math.ceil(elapsed * 30) || 1; // several small physics steps when frames are slow
      for (let i = 0; i < steps; i++) ride(elapsed / steps);
      state.time += state.odo > 0 ? elapsed : 0;
    }
    const near = people.update(dt, state, bellNow); bellNow = false;
    bumpCooldown -= dt;
    if (near && near.d < 1 && Math.abs(state.v) > 1) { state.v *= .4; near.p.dodge = 2; if (bumpCooldown <= 0) { toast('🧑‍🎓 “Hey, careful!”'); bumpCooldown = 3; } }
    talking = near && near.d < 3.5 ? near : null;
    $('chat').classList.toggle('hidden', !talking || Math.abs(state.v) > 2);
    updateRoute(dt);
  }
  updateCamera(dt);
  forest.update(state.playing ? state.x : 0, state.playing ? state.z : -480);
  sky.position.copy(camera.position);
  const cx = state.playing ? state.x : 0, cz = state.playing ? state.z : -200;
  sun.position.set(cx - 50, evening ? 40 : 90, cz + 35); sun.target.position.set(cx, 0, cz);
  for (const s of world.labels) { const d = s.position.distanceTo(camera.position); s.visible = state.mode > 1 && d < 130 && d > 14; }
  if (state.playing && (slow -= dt) <= 0) {
    slow = .1;
    $('speed').textContent = Math.round(Math.abs(state.v) * 3.6);
    const t = state.time | 0;
    $('trip').textContent = `${state.odo < 1000 ? Math.round(state.odo) + ' m' : (state.odo / 1000).toFixed(2) + ' km'} · ${String(t / 60 | 0).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    let best = null;
    for (const p of places) { const d = Math.hypot(p.p[0] - state.x, p.p[1] - state.z); if (!best || d < best.d) best = { ...p, d }; }
    $('near').textContent = best.n;
    if (best.d < 30 && !found.has(best.n)) { found.add(best.n); toast('📍 Discovered: ' + best.n); try { localStorage.setItem('svnit-found', JSON.stringify([...found])); } catch { /* ignore */ } }
    $('found').textContent = `${places.filter(p => found.has(p.n)).length} / ${places.length} places discovered`;
    drawMini();
  }
  renderer.clear(); renderer.render(scene, camera);
  if (state.playing && state.mode === 0) {
    cockpit.frame.color.copy(paint.color);
    cockpit.camera.fov = camera.fov;
    cockpit.update({ aspect: camera.aspect, speed: state.v, steer: state.steer, lean: lean.rotation.z, time: state.time });
    renderer.clearDepth(); renderer.render(cockpit.scene, cockpit.camera);
  }
}
reset(); requestAnimationFrame(frame);
window.__ride = { forest, stations, scene, camera, ride, updateRoute, endRoute, reset, state, keys, places, graph, setRoute, findRoute, get route() { return route; }, renderer };
