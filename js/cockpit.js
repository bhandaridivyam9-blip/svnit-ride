import * as THREE from 'three';

// First-person handlebar with the rider's gloved hands, drawn over the world in its own pass.
export function makeCockpit() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .05, 10);
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x6b5a45, 2.2));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.6); sun.position.set(-1, 2, 1); scene.add(sun);
  const root = new THREE.Group(), bars = new THREE.Group(); scene.add(root); root.add(bars);
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .55, ...o });
  const black = mat('#17181a'), metal = mat('#c9d0d4', { metalness: .8, roughness: .3 }), skin = mat('#b97f5a', { roughness: .62 }),
    sleeve = mat('#27508f', { roughness: .85 }), cuff = mat('#1c1d20'), brass = mat('#e0ad2b', { metalness: .85, roughness: .25 }), frame = mat('#e4483b', { metalness: .3, roughness: .35 });
  const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
  const add = (geo, m, p, parent = bars) => { const q = new THREE.Mesh(geo, m); q.position.copy(p); parent.add(q); return q; };
  function tube(a, b, r1, r2, m, parent = bars) {
    const d = b.clone().sub(a), q = add(new THREE.CylinderGeometry(r2, r1, d.length(), 14), m, a.clone().addScaledVector(d, .5), parent);
    q.quaternion.setFromUnitVectors(UP, d.normalize()); return q;
  }
  const ball = (p, r, m, parent = bars) => add(new THREE.SphereGeometry(r, 14, 10), m, p, parent);
  tube(V(-.2, 0, 0), V(.2, 0, 0), .017, .017, metal);
  tube(V(0, -.04, .02), V(0, -.34, -.03), .03, .036, frame);
  tube(V(0, -.04, .02), V(0, 0, 0), .028, .026, black);
  for (const s of [-1, 1]) {
    tube(V(s * .2, 0, 0), V(s * .34, -.006, .035), .019, .019, black);
    tube(V(s * .19, -.01, -.03), V(s * .31, -.035, -.055), .008, .006, black); // brake lever
    // bare hand: palm, three-part fingers wrapped round the grip, thumb underneath, wrist and forearm
    const soft = (a, b, r) => { const d = b.clone().sub(a), q = add(new THREE.CapsuleGeometry(r, d.length(), 4, 10), skin, a.clone().addScaledVector(d, .5)); q.quaternion.setFromUnitVectors(UP, d.normalize()); };
    for (let i = 0; i < 4; i++) {
      const x = s * (.232 + i * .021), r = .0105 - (i === 3 ? .0016 : 0);
      soft(V(x, .03, .05), V(x, .033, .006), r * 1.08); soft(V(x, .033, .006), V(x, .012, -.024), r); soft(V(x, .012, -.024), V(x, -.018, -.016), r * .88);
      soft(V(x, .03, .05), V(s * (.262 + i * .011), .022, .09), .0135);
    }
    soft(V(s * .262, .012, .08), V(s * .225, -.004, .052), .015); soft(V(s * .225, -.004, .052), V(s * .208, -.014, .016), .0115);
    const elbow = V(s * .42, -.055, .4);
    tube(V(s * .276, .022, .082), V(s * .315, .002, .165), .026, .03, skin);
    tube(V(s * .315, .002, .165), V(s * .322, -.002, .18), .034, .037, cuff);
    tube(V(s * .322, -.002, .18), elbow, .036, .058, sleeve);
    tube(V(s * .19, -.01, -.03), V(s * .05, -.07, -.075), .0032, .0032, black); tube(V(s * .05, -.07, -.075), V(s * .02, -.26, -.05), .0032, .0032, black); // brake cable
  }
  // bell
  add(new THREE.SphereGeometry(.028, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), brass, V(-.135, .022, 0));
  ball(V(-.135, .052, 0), .007, metal);
  // cycle computer
  const screen = document.createElement('canvas'); screen.width = 256; screen.height = 160;
  const g = screen.getContext('2d'), tex = new THREE.CanvasTexture(screen); tex.colorSpace = THREE.SRGBColorSpace;
  const pod = new THREE.Group(); pod.position.set(0, .05, -.015); pod.rotation.x = -.55; bars.add(pod);
  add(new THREE.BoxGeometry(.13, .088, .024), black, V(0, 0, 0), pod);
  add(new THREE.PlaneGeometry(.112, .07), new THREE.MeshBasicMaterial({ map: tex }), V(0, 0, .0125), pod);
  let shown = -1;
  function setSpeed(kmh) {
    if (kmh === shown) return; shown = kmh;
    g.fillStyle = '#0d1b22'; g.fillRect(0, 0, 256, 160);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 92px system-ui,sans-serif'; g.fillText(kmh, 128, 100);
    g.font = '600 24px system-ui,sans-serif'; g.fillStyle = '#9fd8c0'; g.fillText('km/h', 128, 138);
    tex.needsUpdate = true;
  }
  setSpeed(0);
  function update({ aspect, speed, steer, lean, time }) {
    camera.aspect = aspect; camera.updateProjectionMatrix();
    const fit = Math.min(1, Math.max(.62, aspect / 1.35)); // narrow phones: pull the bar in
    root.scale.set(fit, fit, 1);
    const bob = Math.sin(time * 9) * Math.min(1, Math.abs(speed) / 6) * .004;
    root.position.set(0, -.34 * (aspect < 1 ? 1.02 : 1) + bob, -.72);
    bars.rotation.set(.12, steer * .9, 0); root.rotation.z = lean * .35;
    setSpeed(Math.round(Math.abs(speed) * 3.6));
  }
  return { scene, camera, update, frame };
}
