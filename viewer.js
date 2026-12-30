// The 3D trouser. Loads trouser.json (shape) and fabric.webp (print), then draws it.
import * as THREE from 'three';
import { OrbitControls } from './orbit.js';

const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

async function loadJson(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not load ' + url);
  if (!res.body) return res.json();
  const reader = res.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length; onBytes(got);
  }
  return JSON.parse(await new Blob(parts).text());
}

// Fine weave for the surface, drawn once and repeated
function weave() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), im = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const over = ((x >> 3) + (y >> 3)) % 2;
    const t = over ? Math.sin((x % 8 + .5) / 8 * Math.PI) : Math.sin((y % 8 + .5) / 8 * Math.PI);
    const v = 90 + 130 * t + Math.random() * 25, i = (y * 64 + x) * 4;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(200, 130); t.anisotropy = 8;
  return t;
}

// Soft studio: a dark room with three light panels, used for reflections and fill
function studio(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x2b2b2a);
  const panel = (w, h, x, y, z, power) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(5, 6, -6, 3, 4, 5); panel(3, 6, 6, 2, -2, 6); panel(6, 3, 0, 7, 0, 3); panel(4, 5, 3, 1, 7, 1.2);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .04).texture;
  p.dispose(); return t;
}

export const VIEWS = {
  front: { a: 0, p: 1.5, d: 2.55, y: .515 },
  side:  { a: Math.PI / 2, p: 1.5, d: 2.55, y: .515 },
  back:  { a: Math.PI, p: 1.5, d: 2.55, y: .515 },
  seat: { a: Math.PI, p: 1.5, d: 1.2, y: .75 },
  print: { a: .28, p: 1.5, d: .85, y: .60 },
  waist: { a: .5, p: 1.2, d: 1.05, y: .90 },
  cuff:  { a: .62, p: 1.42, d: .95, y: .14 }
};

export async function mount(canvas, { onProgress = () => {}, onTurn = () => {}, still = false } = {}) {
  const small = Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: still });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  scene.environmentIntensity = .95;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f88, .75));
  const cam = new THREE.PerspectiveCamera(30, 1, .05, 20);

  const TOTAL = 1.41e6;
  const [data, map] = await Promise.all([
    loadJson('trouser.json', b => onProgress(Math.min(.97, b / TOTAL))),
    new THREE.TextureLoader().loadAsync(small ? 'fabric-small.webp' : 'fabric.webp')
  ]);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const geo = new THREE.BufferGeometry();
  const raw = new Int16Array(bytes(data.pos)), pos = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) pos[i] = raw[i] / 2e4;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(data.nor)), 3, true));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(data.uv)), 2, true));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(data.idx)), 1));

  const bump = weave();
  const outside = new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: .6, roughness: .86, sheen: .35, sheenRoughness: .6, sheenColor: new THREE.Color(0xcfe3d4), side: THREE.FrontSide });
  const inside = new THREE.MeshStandardMaterial({ map, color: 0x8b8f88, roughness: 1, side: THREE.BackSide });
  const trouser = new THREE.Group();
  for (const m of [outside, inside]) {
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = m === outside; mesh.receiveShadow = true; trouser.add(mesh);
  }
  scene.add(trouser);

  const key = new THREE.DirectionalLight(0xfff4e6, 2.6);
  key.position.set(-1.7, 2.1, 1.9); key.target.position.set(0, .5, 0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .014;
  Object.assign(key.shadow.camera, { left: -.8, right: .8, top: .8, bottom: -.8, near: .5, far: 5 });
  const rim = new THREE.DirectionalLight(0xffffff, 2.2); rim.position.set(2, 1.4, -1.8);
  const lights = new THREE.Group(); lights.add(key, key.target, rim); scene.add(lights);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(.62, 64), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 v;void main(){float d=length(v*vec2(1.,1.35));gl_FragColor=vec4(vec3(.42),.34*pow(max(0.,1.-d),1.7));}'
  }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.004; scene.add(ground);

  const ctl = new OrbitControls(cam, canvas);
  Object.assign(ctl, { enableDamping: true, dampingFactor: .07, enablePan: false, minDistance: .7, maxDistance: 4.2, minPolarAngle: .7, maxPolarAngle: 1.62, zoomSpeed: .7, autoRotateSpeed: 1.6, enableZoom: false });
  canvas.style.touchAction = 'pan-y';
  ctl.touches.ONE = THREE.TOUCH.ROTATE;

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let fit = 1, move = null, shown = true, spin = !calm.matches && !still;
  const place = (a, p, d, y) => {
    ctl.target.set(0, y, 0);
    cam.position.set(Math.sin(a) * Math.sin(p) * d, y + Math.cos(p) * d, Math.cos(a) * Math.sin(p) * d);
  };
  const now = () => ({ a: ctl.getAzimuthalAngle(), p: ctl.getPolarAngle(), d: ctl.getDistance(), y: ctl.target.y });
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    fit = Math.max(1, .60 / cam.aspect);
  };
  const ro = new ResizeObserver(() => { const f = fit; size(); if (f !== fit) { const n = now(); place(n.a, n.p, n.d * fit / f, n.y); } });
  size(); place(-.45, 1.45, 2.55 * fit, .515); ctl.update(); ro.observe(canvas);

  const go = (name) => {
    const v = VIEWS[name]; if (!v) return;
    const s = now(), e = { ...v, d: v.d * (v.d > 2 ? fit : Math.max(1, fit * .8)) };
    let da = (e.a - s.a) % (2 * Math.PI); if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    spin = false;
    move = { s, e, da, t0: performance.now(), ms: calm.matches || still ? 1 : 900 };
  };
  const zoom = k => { const n = now(); spin = false; move = { s: n, e: { ...n, d: Math.min(ctl.maxDistance, Math.max(ctl.minDistance, n.d * k)) }, da: 0, t0: performance.now(), ms: calm.matches ? 1 : 300 }; };
  const turn = da => { const n = now(); spin = false; move = { s: n, e: n, da, t0: performance.now(), ms: calm.matches ? 1 : 300 }; };
  ctl.addEventListener('start', () => { spin = false; move = null; onTurn(); });
  calm.addEventListener('change', () => { if (calm.matches) spin = false; });
  new IntersectionObserver(([e]) => { shown = e.isIntersecting; }).observe(canvas);

  renderer.setAnimationLoop(t => {
    if (!shown || document.hidden) return;
    if (move) {
      const k = Math.min(1, Math.max(0, (performance.now() - move.t0) / move.ms)), q = k * k * (3 - 2 * k), m = (a, b) => a + (b - a) * q;
      place(move.s.a + move.da * q, m(move.s.p, move.e.p), m(move.s.d, move.e.d), m(move.s.y, move.e.y));
      if (k === 1) move = null;
    }
    ctl.autoRotate = spin; ctl.update();
    lights.rotation.y = ctl.getAzimuthalAngle() * .85;
    renderer.render(scene, cam);
  });
  onProgress(1);
  return { go, zoom, turn, get spinning() { return spin; }, set spinning(v) { spin = v; if (v) { const n = now(); if (n.d < 1.6) { go('front'); } spin = v; } } };
}
