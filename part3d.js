// The 3D part in the hero. Same as prototypes/hero-3d. A classic script, so the page also opens by double click.
(async () => {
// The still image comes first. The 3D part loads only after the page has finished,
// and not at all with data saver, on slow connections or without WebGL.
const stage = document.querySelector('.part3d');
const net = navigator.connection || {};
const allowed = !net.saveData && !/2g|3g/.test(net.effectiveType || '');

if (allowed) {
  if (document.readyState !== 'complete') await new Promise(r => addEventListener('load', r, { once: true }));
  await new Promise(r => window.requestIdleCallback ? requestIdleCallback(r, { timeout: 2000 }) : setTimeout(r, 300));
  await new Promise(r => new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); r(); } }).observe(stage));
  start().catch(e => { stage.querySelector('canvas')?.remove(); console.warn('3D part not shown, the still image stays.', e); });
}

async function model() {
  if (location.protocol !== 'file:') return (await fetch('assets/part.glb')).arrayBuffer();
  // Opened by double click: browsers block reading the .glb, so use its copy wrapped in a script. Not needed on a server.
  await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: 'assets/part.js', onload: ok, onerror: no })));
  return Uint8Array.from(atob(window.PART_GLB), ch => ch.charCodeAt(0)).buffer;
}

async function start() {
const [THREE, { GLTFLoader }, { MeshoptDecoder }, data] = await Promise.all([
  import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js'), model()]);

// Values to fine-tune. Angles in radians, times in seconds, lengths in metres (the part is 0.33 m long).
const START = { yaw: -0.62, pitch: 0.36 };
const FLOAT = { height: 0.007, period: 5.5, roll: 0.018 };
const IDLE = { sway: 0.22, period: 16 };    // slow turn to both sides
const POINTER = { yaw: 0.20, pitch: 0.09 }; // how far the part follows the pointer
const PITCH_LIMIT = [-0.05, 1.05];          // keeps the plain underside out of view
const RETURN = 0.45;                        // speed of settling back after a drag; 0 = stays where left
const FIT = 0.232;                          // radius that must fit on the stage; smaller = bigger part

const still = matchMedia('(prefers-reduced-motion: reduce)');

const pause = () => new Promise(r => setTimeout(r));  // splits the preparation, so the page can respond in between
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
stage.append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 10);

// Photo studio for the reflections: soft boxes in a dark blue room.
function studio() {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x1a2a46);
  const box = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  box(0xffffff, 6, 5, 3, -2, 5, 3);        // main light above
  box(0xffffff, 2.6, 4, 3, -3.2, 4.6, -4.5); // two panels above and behind, uneven on purpose:
  box(0xe6eeff, 1.5, 5, 3, 2.4, 4.6, -4.8);  // they put a gradient on faces turned up
  box(0xfff6ec, 3.2, 4, 4, -6, 3, 0.5);      // left
  box(0xf4f7ff, 1.7, 3.2, 3, -5, -2.2, 2.2); // low left: brightens the machined face of the front boss
  box(0xffffff, 0.6, 4, 3, -1.5, -3.5, 5);   // low front
  box(0xdbe8ff, 3.5, 2, 5, 6, 2, 1);         // right
  box(0xe6eeff, 1.3, 3, 3, 5, -2.4, 2.4);    // low right, for the other side of the turn
  box(0x5b9dff, 3, 8, 1.6, 0, 0, -6.5);      // blue rim from behind
  box(0xffffff, 1.2, 5, 2.5, 1, 1, 7);       // weak fill from the front
  box(0x1d5fa8, 1.1, 12, 12, 0, -6, 0);      // blue floor
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();
  return map;
}
await pause();
scene.environment = studio();
await pause();
scene.environmentIntensity = 0.85;

const key = new THREE.DirectionalLight(0xffffff, 1.7);
key.position.set(-0.5, 0.9, 0.6);
key.castShadow = true;
key.shadow.mapSize.setScalar(2048);
Object.assign(key.shadow.camera, { left: -.26, right: .26, top: .26, bottom: -.26, near: .5, far: 1.8 });
key.shadow.normalBias = 0.0012; key.shadow.bias = -0.0004; key.shadow.radius = 5;
scene.add(key);

// Soft shadow under the floating part.
const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
const g = c.getContext('2d');
const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
for (let i = 0; i <= 10; i++) grad.addColorStop(i / 10, `rgba(1,12,32,${(0.5 * (1 + Math.cos(Math.PI * i / 10))).toFixed(3)})`);
g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.36),
  new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
shadow.rotation.order = 'YXZ'; shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.165;
scene.add(shadow);

const part = new THREE.Group();
part.rotation.order = 'XYZ';
scene.add(part);

let yaw = 0, pitch = 0, spin = 0, dragging = false, last = null;  // what the visitor adds by dragging
let px = 0, py = 0, sx = 0, sy = 0;                                 // pointer, raw and smoothed
let time = 0, before = 0, frame = 0, visible = true, loaded = false;

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, 0, FIT / (half * Math.min(1, camera.aspect)) );
  camera.lookAt(0, -0.012, 0);
  camera.updateProjectionMatrix();
  if (loaded) draw();
}
function draw() {
  const move = still.matches ? 0 : 1;
  const wave = Math.sin(time * 2 * Math.PI / FLOAT.period) * move;
  const sway = Math.sin(time * 2 * Math.PI / IDLE.period) * IDLE.sway * move;
  const p = THREE.MathUtils.clamp(START.pitch + pitch + sy * POINTER.pitch, ...PITCH_LIMIT);
  const y = START.yaw + yaw + sway + sx * POINTER.yaw;
  part.rotation.set(p, y, Math.sin(time * 2 * Math.PI / (FLOAT.period * 1.37)) * FLOAT.roll * move);
  part.position.y = wave * FLOAT.height;
  shadow.rotation.set(-Math.PI / 2 + 0.24, 0, y);
  shadow.material.opacity = 0.62 - wave * 0.08;
  shadow.scale.setScalar(1 + wave * 0.03);
  renderer.render(scene, camera);
}
function tick(now) {
  frame = 0;
  const dt = Math.min(0.05, (now - before) / 1000); before = now;
  if (!dragging) {
    time += dt;
    yaw += spin * dt; spin *= Math.exp(-dt * 2.2);
    if (!still.matches) {
      const k = 1 - Math.exp(-dt * RETURN);
      if (Math.abs(spin) < 0.3) yaw -= Math.atan2(Math.sin(yaw), Math.cos(yaw)) * k;  // shortest way back
      pitch -= pitch * k;
    }
  }
  const f = 1 - Math.exp(-dt * 4);
  sx += (px - sx) * f; sy += (py - sy) * f;
  draw();
  run();
}
function run() {
  const idle = still.matches && !dragging && Math.abs(spin) < 0.01;
  if (!frame && loaded && visible && !document.hidden && !idle) frame = requestAnimationFrame(tick);
}
function wake() { if (!frame) before = performance.now(); run(); }

stage.addEventListener('pointerdown', e => {
  if (e.button) return;
  dragging = true; spin = 0; last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  stage.setPointerCapture(e.pointerId); stage.classList.add('dragging'); wake();
});
stage.addEventListener('pointermove', e => {
  if (!dragging) return;
  const dx = (e.clientX - last.x) * 0.009, dy = (e.clientY - last.y) * 0.006, dt = Math.max(1, e.timeStamp - last.t) / 1000;
  yaw += dx;
  pitch = THREE.MathUtils.clamp(START.pitch + pitch + dy, ...PITCH_LIMIT) - START.pitch;
  spin = still.matches ? 0 : THREE.MathUtils.clamp(spin * 0.6 + dx / dt * 0.4, -7, 7);
  last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
});
const release = e => {
  if (!dragging) return;
  if (e.timeStamp - last.t > 80) spin = 0;  // held still before letting go
  dragging = false; stage.classList.remove('dragging'); wake();
};
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);
document.querySelector('.hero').addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || still.matches || dragging) return;
  px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1;
});
document.querySelector('.hero').addEventListener('pointerleave', () => { px = py = 0; });

new ResizeObserver(resize).observe(stage);
new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }).observe(stage);
document.addEventListener('visibilitychange', wake);
still.addEventListener('change', () => { px = py = 0; if (loaded) draw(); wake(); });

const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '');
gltf.scene.traverse(o => {
  if (!o.isMesh) return;
  o.castShadow = o.receiveShadow = true;
  const m = o.material;
  m.side = THREE.FrontSide;
  m.aoMap = m.roughnessMap;  // the red channel holds the baked ambient occlusion
  m.aoMapIntensity = 0.9;
  for (const t of [m.map, m.normalMap, m.roughnessMap]) t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
});
part.add(gltf.scene);
resize();
await renderer.compileAsync(scene, camera);
loaded = true; resize(); stage.classList.add('ready'); wake();

// Exports the still image (square, start position). Run with reduced motion on.
window.poster = size => {
  stage.style.cssText = `width:${size / devicePixelRatio}px;height:${size / devicePixelRatio}px`;
  resize(); draw(); return renderer.domElement.toDataURL('image/png');
};
}
})();
