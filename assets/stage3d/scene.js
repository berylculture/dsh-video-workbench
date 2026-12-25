/* 视频工作台 · 真 3D 模式（Three.js / WebGL + UnrealBloom）
   由 window.SCREENS（工作台分屏数据）与 window.TOTAL 驱动，100% 时间轴渲染。 */
(() => {
  'use strict';
  const W = 1080, H = 1920;
  const SCREENS = window.SCREENS;
  const TOTAL = window.TOTAL;
  const VWT = window.VW_THEME || {};
  const TPAL = VWT.palette || {};
  const THEME_MODE = VWT.mode === 'light' ? 'light' : 'dark';
  function themeHexInt(value, fallback) {
    const n = Number.parseInt(String(value || '').replace('#', ''), 16);
    return Number.isFinite(n) ? n : fallback;
  }
  function mixHexNum(a, b, k) {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return (Math.round(ar + (br - ar) * k) << 16) | (Math.round(ag + (bg - ag) * k) << 8) | Math.round(ab + (bb - ab) * k);
  }
  const T_ACCENT = themeHexInt(TPAL.accent, 0x5feaff);
  const T_ACCENT2 = themeHexInt(TPAL.accent2, 0xff2fa0);
  const T_HIGHLIGHT = themeHexInt(TPAL.highlight, 0xffb45e);
  const T_INK = themeHexInt(TPAL.ink, 0xf2f8ff);
  const GROUP_LABEL = window.GROUP_LABEL || ['3D · 01', '3D · 02', '3D · 03', '3D · 04'];
  const ACC = [TPAL.highlight || '#ffb45e', TPAL.accent2 || '#ff2fa0', TPAL.accent || '#5feaff', TPAL.accent || '#5feaff'];
  const GCOL = [T_HIGHLIGHT, T_ACCENT2, T_ACCENT, T_ACCENT];
  if (document.body) document.body.dataset.themeMode = THEME_MODE;
  const rootStyle = document.documentElement.style;
  if (TPAL.ink) rootStyle.setProperty('--theme-ink', TPAL.ink);
  if (TPAL.muted) rootStyle.setProperty('--theme-muted', TPAL.muted);
  if (TPAL.accent) rootStyle.setProperty('--theme-accent', TPAL.accent);

  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x03050a, 1);
  renderer.autoClear = true;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x03050a, 0.011);
  const camera = new THREE.PerspectiveCamera(48, W / H, 0.1, 600);
  camera.position.set(0, 6, 30);
  camera.lookAt(0, 8, 0);

  // ---------- helpers ----------
  function rng(seed) {
    let s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function clamp(x, a = 0, b = 1) { return Math.max(a, Math.min(b, x)); }
  function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }
  function easeOut(t) { return 1 - Math.pow(1 - clamp(t), 3); }
  function flashAt(t, at, width) { const d = Math.abs(t - at); return d < width ? Math.pow(1 - d / width, 2) : 0; }

  // ---------- textures ----------
  function makeGlowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,255,255,.85)');
    g.addColorStop(0.55, 'rgba(255,255,255,.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  const glowTex = makeGlowTexture();

  function makeBeamTexture() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.2, 'rgba(255,255,255,.16)');
    gr.addColorStop(.62, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 256);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }

  function makeEnvMap() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#081422'); g.addColorStop(.45, '#03050a'); g.addColorStop(1, '#010204');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    let g1 = x.createLinearGradient(0, 0, 420, 0);
    g1.addColorStop(0, 'rgba(0,0,0,0)'); g1.addColorStop(.5, 'rgba(20,170,255,.55)'); g1.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g1; x.fillRect(0, 80, 460, 330);
    let g2 = x.createLinearGradient(620, 0, 1024, 0);
    g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(.55, 'rgba(255,120,30,.55)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g2; x.fillRect(560, 100, 464, 300);
    let g3 = x.createLinearGradient(0, 320, 0, 512);
    g3.addColorStop(0, 'rgba(0,0,0,0)'); g3.addColorStop(.5, 'rgba(255,30,150,.24)'); g3.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g3; x.fillRect(0, 300, 1024, 212);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(tex).texture;
    pmrem.dispose();
    return env;
  }
  const baseEnvMap = makeEnvMap();
  scene.environment = baseEnvMap;
  let hdrEnv = null;
  let postcardAsset = null;
  const postcardReady = new Promise((resolve) => { try { new THREE.GLTFLoader().load('models/postcard_set_01/postcard_set_01_1k.gltf', (g) => { postcardAsset = g.scene; resolve(true); }, undefined, () => resolve(false)); } catch (e) { resolve(false); } });
  try { new THREE.RGBELoader().load('tex/dam_bridge_1k.hdr', (tex) => { tex.mapping = THREE.EquirectangularReflectionMapping; hdrEnv = tex; }); } catch (error) { console.warn('HDRI load skipped', error); }

  // ---------- starfield ----------
  const starfield = (() => {
    const n = 850;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const r = rng(55);
    for (let i = 0; i < n; i++) {
      const rad = 14 + r() * 70, ang = r() * Math.PI * 2, yy = (r() - .35) * 95;
      pos[i * 3] = Math.cos(ang) * rad; pos[i * 3 + 1] = yy; pos[i * 3 + 2] = Math.sin(ang) * rad - 20;
      const cc = r();
      if (cc > .72) { col[i * 3] = .36; col[i * 3 + 1] = .86; col[i * 3 + 2] = 1; }
      else if (cc > .55) { col[i * 3] = 1; col[i * 3 + 1] = .68; col[i * 3 + 2] = .32; }
      else { col[i * 3] = .72; col[i * 3 + 1] = .82; col[i * 3 + 2] = .96; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ size: 2.6, map: glowTex, vertexColors: true, transparent: true, opacity: .78, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    return points;
  })();

  // ---------- lights ----------
  scene.add(new THREE.AmbientLight(0x0a1420, .85));
  scene.add(new THREE.HemisphereLight(0x2a6fff, 0x000000, .62));
  const keyCyan = new THREE.DirectionalLight(0x55dcff, 1.85); keyCyan.position.set(-12, 12, 14); scene.add(keyCyan);
  const keyMag = new THREE.DirectionalLight(0xff2fa0, 1.35); keyMag.position.set(16, 5, -8); scene.add(keyMag);
  const coreLight = new THREE.PointLight(0xff8a36, 1.8, 24, 2); coreLight.position.set(0, 7, -3.0); scene.add(coreLight);
  const topLight = new THREE.SpotLight(0xffe4b8, 1.1, 60, Math.PI / 5, .6, 1.5); topLight.position.set(0, 30, 8); topLight.target.position.set(0, 6, 0); scene.add(topLight, topLight.target);

  // content-driven secondary light rig
  const orbitRim = new THREE.PointLight(0xffffff, .7, 36, 2); scene.add(orbitRim);
  const underFill = new THREE.PointLight(0x5feaff, .5, 30, 2); underFill.position.set(0, 1.2, 5); scene.add(underFill);
  const scanLight = new THREE.SpotLight(0xffffff, 0, 80, Math.PI / 18, .55, 1.4); scanLight.position.set(0, 24, 12); scanLight.target.position.set(0, 7, 0); scene.add(scanLight, scanLight.target);
  const godRay = new THREE.Mesh(new THREE.ConeGeometry(6.0, 27, 48, 1, true), new THREE.MeshBasicMaterial({ map: makeBeamTexture(), color: 0xaedcff, transparent: true, opacity: .045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  godRay.position.set(0, 20.2, 0); scene.add(godRay);

  // one light profile per content type — hue, key/fill ratio, fog, exposure, beam and scanner
  const LIGHT_LOOK_DEFAULT = { key: 0x55dcff, keyI: 1.85, rim: 0xff2fa0, rimI: 1.35, core: 0xff8a36, coreI: 1.8, top: 0xffe4b8, topI: 1.1,
    back: 0x2d86dc, backO: .21, haloO: .16, floorO: .26, gridO: .28, beamO: .04, beamC: 0xaedcff, exposure: 1.18, fogD: .011, bg: 0x03050a,
    bloomK: 1.0, orbitI: .65, underI: .5, scanColor: 0xffffff, scanI: 0, emberO: .55 };
  const LIGHT_LOOKS = {
    threshold: { key: 0xc6efff, keyI: 1.7, rim: 0x255cff, rimI: 1.75, core: 0x5b88ff, coreI: 1.15, top: 0xe6f5ff, topI: 1.45, back: 0x174e9b, backO: .22, haloO: .18, floorO: .3, beamO: .08, exposure: 1.15, fogD: .012, bg: 0x02050e, bloomK: 1.08, orbitI: 1.35, underI: .6, scanColor: 0xa9ddff, scanI: 1.5, gridO: .34 },
    gates: { key: 0xb8e3ff, keyI: 1.45, rim: 0xff2947, rimI: 2.1, core: 0xffb45e, coreI: 2.1, top: 0xffe0af, topI: 1.25, back: 0x551522, backO: .25, haloO: .2, floorO: .3, beamO: .085, exposure: 1.16, fogD: .012, bg: 0x070308, bloomK: 1.1, orbitI: 1.05, underI: .55, scanColor: 0xff5764, scanI: 1.8, gridO: .24 },
    wave: { key: 0x4fe6ff, keyI: 1.65, rim: 0xffb45e, rimI: 1.3, core: 0x1e72ff, coreI: .7, top: 0xaee1ff, topI: .85, back: 0x0e478e, backO: .22, haloO: .17, floorO: .24, beamO: .045, exposure: 1.18, fogD: .008, bg: 0x02060d, bloomK: 1.06, orbitI: .8, underI: .45, scanColor: 0x7df3ff, scanI: 1.4, gridO: .26 },
    shatter: { key: 0xffb45e, keyI: 1.35, rim: 0xff2545, rimI: 2.15, core: 0xff6a2d, coreI: 2.1, top: 0xffd9aa, topI: 1.0, back: 0x6a1815, backO: .23, haloO: .2, floorO: .3, beamO: .065, exposure: 1.19, fogD: .013, bg: 0x0c0403, bloomK: 1.16, orbitI: .7, underI: .55, scanColor: 0xff6a3a, scanI: 1.3, gridO: .2 },
    filter: { key: 0x99e6ff, keyI: 1.8, rim: 0xffb45e, rimI: 1.2, core: 0x4c78ff, coreI: .8, top: 0xffe7c2, topI: 1.35, back: 0x1a4c8a, backO: .22, haloO: .17, floorO: .25, beamO: .07, exposure: 1.16, fogD: .011, bg: 0x02060c, bloomK: 1.05, orbitI: .7, underI: .55, scanColor: 0x8ee9ff, scanI: 1.4, gridO: .3 },
    balance: { key: 0x5feaff, keyI: 1.7, rim: 0xffb45e, rimI: 1.7, core: 0x9a6aff, coreI: .5, top: 0xdfeaff, topI: 1.0, back: 0x213c7d, backO: .22, haloO: .16, floorO: .25, beamO: .04, exposure: 1.17, fogD: .01, bg: 0x03060d, bloomK: 1.0, orbitI: .8, underI: .5, scanColor: 0xffffff, scanI: 0, gridO: .26 },
    stack: { key: 0x7ddcff, keyI: 1.5, rim: 0xffb45e, rimI: 1.9, core: 0xffa54c, coreI: 1.2, top: 0xffe0b5, topI: 1.4, back: 0x21416d, backO: .22, haloO: .17, floorO: .26, beamO: .05, exposure: 1.18, fogD: .011, bg: 0x03050e, bloomK: 1.04, orbitI: .8, underI: .55, scanColor: 0xffd292, scanI: 1.5, gridO: .3 },
    flow: { key: 0x58f5ff, keyI: 1.8, rim: 0xffb45e, rimI: 1.45, core: 0x24a8ff, coreI: .9, top: 0xa7eaff, topI: .9, back: 0x0f4c7d, backO: .22, haloO: .17, floorO: .27, beamO: .04, exposure: 1.17, fogD: .01, bg: 0x02070b, bloomK: 1.06, orbitI: .95, underI: .5, scanColor: 0x8fefff, scanI: 0, gridO: .28 },
    split: { key: 0x52e9ff, keyI: 1.85, rim: 0xff5a2c, rimI: 1.9, core: 0xff3b77, coreI: 1.0, top: 0xd6eeff, topI: .9, back: 0x34224f, backO: .23, haloO: .17, floorO: .28, beamO: .04, exposure: 1.17, fogD: .011, bg: 0x03050c, bloomK: 1.04, orbitI: .75, underI: .55, scanColor: 0xffffff, scanI: 1.25, gridO: .3 },
    network: { key: 0x6effd0, keyI: 1.65, rim: 0x2c9dff, rimI: 1.45, core: 0x65ffe0, coreI: .9, top: 0xd1fff1, topI: 1.0, back: 0x0b3d4c, backO: .23, haloO: .18, floorO: .27, beamO: .045, exposure: 1.16, fogD: .009, bg: 0x020c0a, bloomK: 1.06, orbitI: .9, underI: .5, scanColor: 0x9dffe4, scanI: 1.2, gridO: .34 },
    prism: { key: 0x78e8ff, keyI: 1.7, rim: 0xff7ae0, rimI: 1.5, core: 0xffc45e, coreI: .9, top: 0xffffff, topI: 1.1, back: 0x1b3f73, backO: .22, haloO: .17, floorO: .27, beamO: .06, exposure: 1.17, fogD: .01, bg: 0x04060f, bloomK: 1.08, orbitI: .8, underI: .55, scanColor: 0xb2ffe6, scanI: 1.0, gridO: .29 },
    pulse: { key: 0xff84c4, keyI: 1.2, rim: 0x4b7dff, rimI: 1.5, core: 0xff5bd0, coreI: 2.2, top: 0xffe1fb, topI: 1.0, back: 0x661f59, backO: .22, haloO: .19, floorO: .28, beamO: .05, exposure: 1.18, fogD: .012, bg: 0x0b040d, bloomK: 1.18, orbitI: .8, underI: .55, scanColor: 0xff8fd0, scanI: .9, gridO: .24 },
    matrix: { key: 0x66e7ff, keyI: 1.7, rim: 0xffb45e, rimI: 1.4, core: 0x7a6dff, coreI: .9, top: 0xd2f5ff, topI: 1.1, back: 0x1a3e6c, backO: .22, haloO: .16, floorO: .25, beamO: .05, exposure: 1.16, fogD: .01, bg: 0x02060d, bloomK: 1.04, orbitI: .85, underI: .55, scanColor: 0x75ffc9, scanI: 1.5, gridO: .32 },
  };

  // ---------- cinematic stage kit: volume, floor, ambient embers ----------
  const stageFloorMat = new THREE.MeshStandardMaterial({ color: 0x03070d, metalness: .68, roughness: .32, envMapIntensity: .9 });
  const stageFloor = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), stageFloorMat);
  stageFloor.rotation.x = -Math.PI / 2; stageFloor.position.y = -2.7; scene.add(stageFloor);
  const stageGrid = new THREE.GridHelper(180, 90, 0x26a7ff, 0x102c46);
  stageGrid.position.y = -2.64; stageGrid.material.transparent = true; stageGrid.material.opacity = .28; stageGrid.material.depthWrite = false; scene.add(stageGrid);
  const stageFloorGlow = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x4ab7ff, transparent: true, opacity: .26, blending: THREE.AdditiveBlending, depthWrite: false }));
  stageFloorGlow.rotation.x = -Math.PI / 2; stageFloorGlow.position.y = -2.68; scene.add(stageFloorGlow);
  const stageBacklight = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x2d86dc, transparent: true, opacity: .21, blending: THREE.AdditiveBlending, depthWrite: false }));
  stageBacklight.position.set(0, 8.0, -18); stageBacklight.scale.set(68, 68, 1); scene.add(stageBacklight);
  const stageHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x1c56a0, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false }));
  stageHalo.position.set(0, 7.5, -7); stageHalo.scale.set(31, 31, 1); scene.add(stageHalo);
  const stageEmbers = (() => {
    const n = 380, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sn = new Float32Array(n);
    const rr = rng(9331);
    for (let i = 0; i < n; i++) {
      const a = rr() * Math.PI * 2, rad = 2.5 + rr() * 18;
      pos[i * 3] = Math.cos(a) * rad; pos[i * 3 + 1] = rr() * 22; pos[i * 3 + 2] = Math.sin(a) * rad - 6;
      if (rr() > .32) { col[i * 3] = 1; col[i * 3 + 1] = .63; col[i * 3 + 2] = .30; }
      else { col[i * 3] = .35; col[i * 3 + 1] = .84; col[i * 3 + 2] = 1; }
      sn[i] = .5 + rr() * 1.2;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.0, map: glowTex, vertexColors: true, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false }));
    scene.add(pts); return pts;
  })();

  // ---------- group 0 · 算账: layered slabs ----------
  const stackGroup = new THREE.Group(); scene.add(stackGroup);
  (function buildStack() {
    const metal = new THREE.MeshStandardMaterial({ color: 0x0f2034, metalness: .75, roughness: .35, envMapIntensity: 1.4 });
    const edge = new THREE.MeshBasicMaterial({ color: 0xffb45e, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false });
    const slabs = [];
    for (let i = 0; i < 5; i++) {
      const y = .35 + i * .95;
      const w = 10.2 - i * .8;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w, .26, 4.4), metal);
      slab.position.y = y; stackGroup.add(slab);
      const f = new THREE.Mesh(new THREE.BoxGeometry(w, .025, .05), edge); f.position.set(0, y + .15, 2.22); stackGroup.add(f);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, .025, .05), edge); b.position.set(0, y - .15, 2.22); stackGroup.add(b);
      slabs.push(f, b);
    }
    stackGroup.userData = { edges: slabs };
    stackGroup.position.y = 3.4;
    stackGroup.visible = false;
  })();

  // ---------- group 1 · 安全: shield wireframe ----------
  const shieldGroup = new THREE.Group(); scene.add(shieldGroup);
  (function buildShield() {
    const matA = new THREE.MeshBasicMaterial({ color: 0xff3e55, wireframe: true, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false });
    const matB = new THREE.MeshBasicMaterial({ color: 0xffb45e, wireframe: true, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false });
    const o1 = new THREE.Mesh(new THREE.IcosahedronGeometry(4.6, 1), matA);
    const o2 = new THREE.Mesh(new THREE.IcosahedronGeometry(3.0, 1), matB);
    const coreBody = new THREE.Mesh(new THREE.IcosahedronGeometry(3.45, 1), new THREE.MeshStandardMaterial({ color: 0x210b16, metalness: .62, roughness: .3, envMapIntensity: 1.7, transparent: true, opacity: .86, emissive: 0x5a1024, emissiveIntensity: .35 }));
    shieldGroup.add(coreBody);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff3e55, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false });
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(5.7, .03, 8, 160), ringMat); r1.rotation.x = 1.15;
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(6.6, .022, 8, 160), new THREE.MeshBasicMaterial({ color: 0x5feaff, transparent: true, opacity: .28, blending: THREE.AdditiveBlending, depthWrite: false })); r2.rotation.x = .4; r2.rotation.y = .5;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff3e55, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(30, 30, 1);
    shieldGroup.add(o1, o2, r1, r2, glow);
    shieldGroup.userData = { o1, o2, r1, r2, glow };
    shieldGroup.position.y = 7.4;
    shieldGroup.visible = false;
  })();

  // ---------- group 2 · 合规: globe ----------
  const globeGroup = new THREE.Group(); scene.add(globeGroup);
  (function buildGlobe() {
    const globeBody = new THREE.Mesh(new THREE.SphereGeometry(4.7, 36, 24), new THREE.MeshStandardMaterial({ color: 0x06221d, metalness: .58, roughness: .27, envMapIntensity: 1.55, transparent: true, opacity: .82, emissive: 0x0b4e3e, emissiveIntensity: .35 }));
    globeGroup.add(globeBody);
    const sph = new THREE.Mesh(new THREE.SphereGeometry(4.8, 24, 16), new THREE.MeshBasicMaterial({ color: 0x8dffbc, wireframe: true, transparent: true, opacity: .30, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.9, .03, 8, 160), new THREE.MeshBasicMaterial({ color: 0x8dffbc, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = Math.PI / 2.35;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(6.7, .02, 8, 160), new THREE.MeshBasicMaterial({ color: 0x5feaff, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring2.rotation.x = .5; ring2.rotation.y = .4;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x8dffbc, transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(28, 28, 1);
    globeGroup.add(sph, ring, ring2, glow);
    globeGroup.userData = { sph, ring, ring2, glow };
    globeGroup.position.y = 7.5;
    globeGroup.visible = false;
  })();

  // ---------- group 3 / cover · 稳定: core field ----------
  function makeSmallCore(color, size, variant) {
    const g = new THREE.Group();
    const coreGeo = (variant || 0) % 2 ? new THREE.OctahedronGeometry(.42, 1) : new THREE.IcosahedronGeometry(.42, 1);
    const cores = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
    const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(.82, 0), new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: .24, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, .018, 6, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: .14, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(1.8, 1.8, 1);
    g.add(cores, wire, ring, glow);
    g.scale.setScalar(size || 1);
    return g;
  }
  const CORE_COLORS = [0x5feaff, 0xffb15e, 0xff2fa0, 0x8dffbc, 0x9a7bff];
  function buildCoreField(n, seed, rMin, rMax, yMin, yMax, sizeMin, sizeMax) {
    const g = new THREE.Group();
    const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const color = CORE_COLORS[i % CORE_COLORS.length];
      const core = makeSmallCore(color, sizeMin + r() * (sizeMax - sizeMin), i);
      const a = r() * Math.PI * 2, rad = rMin + r() * (rMax - rMin);
      core.position.set(Math.cos(a) * rad, yMin + r() * (yMax - yMin), Math.sin(a) * rad);
      core.userData = { baseY: core.position.y, phase: r() * 10, rot: .2 + r() * .5 };
      g.add(core);
    }
    g.userData = { cores: g.children };
    return g;
  }
  const coreField = buildCoreField(13, 1515, 5.0, 12.0, 1.0, 11.0, .75, 1.35);
  scene.add(coreField); coreField.visible = false;


  // ---------- content-matched 3D motifs (one per semantic scene type) ----------
  function motifGroup() { const g = new THREE.Group(); scene.add(g); g.visible = false; return g; }
  function glowMat(color, opacity, wire) {
    return new THREE.MeshBasicMaterial({ color, wireframe: !!wire, transparent: true, opacity: opacity === undefined ? .55 : opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  }
  const heroMetal = new THREE.MeshStandardMaterial({ color: 0x0b1e32, metalness: .82, roughness: .27, envMapIntensity: 1.7 });
  const heroMetalWarm = new THREE.MeshStandardMaterial({ color: 0x22170e, metalness: .78, roughness: .28, envMapIntensity: 1.65 });
  function warmMetal(emissive) { return new THREE.MeshStandardMaterial({ color: 0x101e30, metalness: .78, roughness: .25, envMapIntensity: 1.7, emissive, emissiveIntensity: .24 }); }
  function addEdges(mesh, color, opacity) {
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color, transparent: true, opacity: opacity === undefined ? .58 : opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    e.scale.setScalar(1.002); mesh.add(e); return e;
  }

  // gates: two huge doors and an orb
  const gateGroup = motifGroup(); gateGroup.position.y = 7.4;
  (function buildGate() {
    const am = glowMat(0xffb45e, .42);
    const L = new THREE.Mesh(new THREE.BoxGeometry(2.7, 8.4, 2.2), heroMetal); L.position.x = -3.0; addEdges(L, 0x5feaff, .72);
    const R = new THREE.Mesh(new THREE.BoxGeometry(2.7, 8.4, 2.2), heroMetal); R.position.x = 3.0; addEdges(R, 0x5feaff, .72);
    const top = new THREE.Mesh(new THREE.BoxGeometry(8.7, .42, 2.4), heroMetalWarm); top.position.y = 4.45; addEdges(top, 0xffb45e, .72);
    const orb = makeSmallCore(0xffb45e, 1.55, 1); orb.position.y = -.5;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.35, .045, 8, 96), am); ring.rotation.x = .5;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x2b9eff, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.z = -2; glow.scale.set(18, 18, 1);
    gateGroup.add(L, R, top, orb, ring, glow);
    gateGroup.userData = { L, R, orb, ring };
  })();

  // wave: five live sine ribbons
  const waveGroup = motifGroup(); waveGroup.position.y = 7.2;
  const waveLines = [];
  (function buildWave() {
    const N = 90;
    const cols = [0x5feaff, 0xffb45e, 0xff2fa0, 0x8dffbc, 0x7d8cff];
    for (let k = 0; k < 5; k++) {
      const arr = new Float32Array((N + 1) * 3);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const line = new THREE.Line(geo, glowMat(cols[k], .72));
      waveGroup.add(line); waveLines.push({ line, arr, N, k });
    }
  })();

  // shatter: a core breaking into many glowing points
  const shatterGroup = motifGroup(); shatterGroup.position.y = 7.4;
  let shatterPts, shatterCore;
  (function buildShatter() {
    const n = 260, pos = new Float32Array(n * 3), r = rng(707);
    for (let i = 0; i < n; i++) {
      const th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1), rad = .6 + r() * 3.7;
      pos[i*3] = Math.sin(ph) * Math.cos(th) * rad; pos[i*3+1] = Math.cos(ph) * rad; pos[i*3+2] = Math.sin(ph) * Math.sin(th) * rad;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    shatterPts = new THREE.Points(geo, new THREE.PointsMaterial({ size: .4, map: glowTex, color: 0xffb45e, transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending }));
    shatterCore = makeSmallCore(0xff3e55, 1.8, 0);
    shatterGroup.add(shatterPts, shatterCore);
  })();

  // filter: a glowing funnel with rings
  const filterGroup = motifGroup(); filterGroup.position.y = 7.0;
  const filterRings = [];
  (function buildFilter() {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(4.55, .34, 7.96, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x0a2438, metalness: .7, roughness: .23, envMapIntensity: 1.6, side: THREE.DoubleSide, transparent: true, opacity: .7 }));
    filterGroup.add(shell);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(4.6, .34, 8.0, 20, 1, true), glowMat(0x5feaff, .37, true));
    filterGroup.add(f);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x2b9eff, transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(19, 19, 1); halo.position.set(0, .5, -3); filterGroup.add(halo);
    for (let i = 0; i < 5; i++) {
      const y = 3.4 - i * 1.7;
      const rad = 4.6 - i * 1.07;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(.25, rad), .04, 6, 96), glowMat(i % 2 ? 0xffb45e : 0x5feaff, .62));
      ring.rotation.x = Math.PI / 2; ring.position.y = y; filterGroup.add(ring); filterRings.push(ring);
    }
  })();

  // balance: a real 3D beam with two hanging bodies
  const balanceGroup = motifGroup(); balanceGroup.position.y = 7.0;
  const balanceBeam = new THREE.Group(); balanceGroup.add(balanceBeam);
  (function buildBalance() {
    const cyan = warmMetal(0x0b6680), amber = warmMetal(0x8a4d16);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.09, .13, 4.8, 12), heroMetal); post.position.y = .2; balanceGroup.add(post); addEdges(post, 0x5feaff, .62);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(11, .17, .3), heroMetal); balanceBeam.add(beam); addEdges(beam, 0xffb45e, .67);
    for (const side of [-1, 1]) {
      const pan = new THREE.Mesh(new THREE.SphereGeometry(1.12, 22, 12), side < 0 ? cyan : amber); pan.position.set(side * 4.4, -1.8, 0); balanceBeam.add(pan); addEdges(pan, side < 0 ? 0x5feaff : 0xffb45e, .55);
      const link = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 2.4, 6), heroMetal); link.position.set(side * 4.4, -.55, 0); balanceBeam.add(link);
    }
  })();

  // flow: two orbited glowing tubes
  const flowGroup = motifGroup(); flowGroup.position.y = 7.5;
  (function buildFlow() {
    const k1 = new THREE.Mesh(new THREE.TorusKnotGeometry(3.2, .17, 160, 12, 2, 3), new THREE.MeshStandardMaterial({ color: 0x0a3348, emissive: 0x169bc4, emissiveIntensity: .9, metalness: .55, roughness: .22, envMapIntensity: 1.5 }));
    const k2 = new THREE.Mesh(new THREE.TorusKnotGeometry(2.35, .065, 130, 10, 3, 4), new THREE.MeshStandardMaterial({ color: 0x3a2511, emissive: 0xd27928, emissiveIntensity: .9, metalness: .55, roughness: .22, envMapIntensity: 1.5 })); k2.rotation.x = .9;
    flowGroup.add(k1, k2); flowGroup.userData = { k1, k2 };
  })();

  // split: one block → two separated halves
  const splitGroup = motifGroup(); splitGroup.position.y = 7.2;
  (function buildSplit() {
    const left = new THREE.Mesh(new THREE.BoxGeometry(3.2, 8, 1.25), heroMetal); left.position.x = -2.5; addEdges(left, 0x5feaff, .72);
    const right = new THREE.Mesh(new THREE.BoxGeometry(3.2, 8, 1.25), heroMetalWarm); right.position.x = 2.5; addEdges(right, 0xffb45e, .72);
    const seam = new THREE.Mesh(new THREE.BoxGeometry(.06, 8, .06), glowMat(0xffffff, .58)); seam.position.z = .5;
    splitGroup.add(left, right, seam); splitGroup.userData = { left, right, seam };
  })();

  // prism: a rotating triangular prism with refracted light
  const prismGroup = motifGroup(); prismGroup.position.y = 7.4;
  (function buildPrism() {
    const pr = new THREE.Mesh(new THREE.CylinderGeometry(4.25, 4.25, 8, 3, 1, false), new THREE.MeshStandardMaterial({ color: 0x082b2c, metalness: .55, roughness: .18, envMapIntensity: 1.8, transparent: true, opacity: .72, side: THREE.DoubleSide, emissive: 0x0d6548, emissiveIntensity: .25 }));
    prismGroup.add(pr); addEdges(pr, 0x8dffbc, .66);
    const pr2 = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.35, 7.2, 3, 1, true), glowMat(0x5feaff, .22, true)); prismGroup.add(pr2);
    prismGroup.userData = { pr, pr2 };
  })();

  // matrix: a 5 × 5 field of small floating blocks
  const matrixGroup = motifGroup(); matrixGroup.position.y = 7.2;
  const matrixCells = [];
  (function buildMatrix() {
    const ma = warmMetal(0x0b6680), mb = warmMetal(0x8a4d16);
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(.62, .62, .62), ((x + z) & 1) ? mb : ma);
      addEdges(m, ((x + z) & 1) ? 0xffb45e : 0x5feaff, .72);
      m.position.set(x * 1.35, 0, z * 1.1); matrixGroup.add(m); matrixCells.push(m);
    }
  })();
  const MOTIF_ROOTS = { stack: stackGroup, threshold: shieldGroup, network: globeGroup, pulse: coreField, gate: gateGroup, wave: waveGroup, shatter: shatterGroup, filter: filterGroup, balance: balanceGroup, flow: flowGroup, split: splitGroup, prism: prismGroup, matrix: matrixGroup };


  // ---------- content-generated scene designs ----------
  // A design is built per slide from arbitrary elements, not selected from a scene menu.
  const DESIGN_COLORS = { cyan: T_ACCENT, amber: T_HIGHLIGHT, magenta: T_ACCENT2, red: mixHexNum(T_ACCENT2, T_HIGHLIGHT, .18), green: mixHexNum(T_ACCENT, T_HIGHLIGHT, .35), violet: mixHexNum(T_ACCENT, T_ACCENT2, .5), white: T_INK, blue: T_ACCENT };
  function designColor(value) {
    if (typeof value === 'number') return value;
    const text = String(value || 'cyan').toLowerCase();
    if (DESIGN_COLORS[text]) return DESIGN_COLORS[text];
    if (/^#[0-9a-f]{6}$/.test(text)) return parseInt(text.slice(1), 16);
    return DESIGN_COLORS.cyan;
  }
  function designLabel(text, color) {
    const str = String(text || '').trim().slice(0, 18);
    if (!str) return null;
    const c = document.createElement('canvas'); const ctx = c.getContext('2d');
    const fs = 54; ctx.font = `600 ${fs}px "PingFang SC", "Hiragino Sans GB", sans-serif`;
    const tw = Math.ceil(ctx.measureText(str).width);
    c.width = tw + 74; c.height = 112;
    const x = c.getContext('2d'); x.font = `600 ${fs}px "PingFang SC", "Hiragino Sans GB", sans-serif`;
    x.fillStyle = 'rgba(3,10,22,.88)'; x.strokeStyle = `#${(color || 0x5feaff).toString(16).padStart(6, '0')}`; x.lineWidth = 3;
    x.beginPath(); x.roundRect(2, 2, c.width - 4, c.height - 4, 26); x.fill(); x.stroke();
    x.fillStyle = '#eef9ff'; x.textBaseline = 'middle'; x.fillText(str, 37, 59);
    const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    spr.scale.set(c.width * .0062, c.height * .0062, 1); spr.renderOrder = 15;
    return spr;
  }
  const designTextureLoader = new THREE.TextureLoader();
  const concreteTex = (() => {
    const t = designTextureLoader.load('tex/brushed_concrete_diff.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.encoding = THREE.sRGBEncoding; return t;
  })();
  const concreteNormal = (() => { const t = designTextureLoader.load('tex/brushed_concrete_nor.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t; })();
  const concreteRough = (() => { const t = designTextureLoader.load('tex/brushed_concrete_rough.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t; })();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xc5c0b4, roughness: 1.0, metalness: .04, map: concreteTex, normalMap: concreteNormal, roughnessMap: concreteRough, normalScale: new THREE.Vector2(.8, .8), envMapIntensity: .8 });
  const envelopeTextures = {};
  function envelopeTexture(text, note) {
    const key = (text || 'AI 安全账单') + '|' + (note || '');
    if (envelopeTextures[key]) return envelopeTextures[key];
    const c = document.createElement('canvas'); c.width = 1280; c.height = 800; const x = c.getContext('2d');
    x.fillStyle = '#e9e1cf'; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = '#b8ab90'; x.lineWidth = 5; x.strokeRect(20, 20, c.width - 40, c.height - 40);
    x.strokeStyle = '#a99b80'; x.lineWidth = 7; x.beginPath(); x.moveTo(24, 24); x.lineTo(640, 430); x.lineTo(1256, 24); x.stroke();
    x.fillStyle = '#211c16'; x.font = '700 78px Georgia, serif'; x.fillText(text || 'AI 安全账单', 80, 220);
    x.fillStyle = '#7a6a51'; x.font = '500 40px Helvetica, sans-serif'; x.fillText('AI SAFETY STATEMENT', 84, 286);
    x.fillStyle = '#8a7b63'; x.font = '500 34px Helvetica, sans-serif'; x.fillText('收件人  /  RECIPIENT', 84, 650);
    x.fillStyle = '#bdb39f'; x.fillRect(84, 674, 760, 4);
    if (note) { x.fillStyle = '#7e715a'; x.font = 'italic 52px Georgia, serif'; x.fillText(note, 600, 642); }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    envelopeTextures[key] = t; return t;
  }
  function makeEnvelope(spec, structuralMat) {
    const dims = Array.isArray(spec.dimensions) ? spec.dimensions : [2.8, 1.8, .08];
    const w = (Number(dims[0]) || 2.8) * (Number(spec.size) || 1), h = (Number(dims[1]) || 1.8) * (Number(spec.size) || 1);
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ map: envelopeTexture(spec.text || 'AI 安全账单', spec.note || ''), roughness: .85, metalness: 0.02, envMapIntensity: .55 });
    const paper = new THREE.MeshStandardMaterial({ color: 0xd6ccb5, roughness: .82, metalness: 0.02 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, .12), paper); back.position.z = -.01; g.add(back);
    const fg = new THREE.PlaneGeometry(w, h, 24, 16); const fpos = fg.attributes.position;
    for (let fi = 0; fi < fpos.count; fi += 1) { const fx = fpos.getX(fi) / (w / 2), fy = fpos.getY(fi) / (h / 2); fpos.setZ(fi, .09 * (1 - fx * fx) * (1 - .25 * fy * fy)); }
    fg.computeVertexNormals();
    const face = new THREE.Mesh(fg, mat); face.position.z = .075; g.add(face);
    const flapPts = [new THREE.Vector2(-w / 2, h / 2), new THREE.Vector2(w / 2, h / 2), new THREE.Vector2(0, h * .04), new THREE.Vector2(-w / 2, h / 2)];
    return g;
  }
  function makeDesignShape(spec, variant) {
    const shape = spec.shape || 'core';
    const size = Number(spec.size) || 1;
    const color = designColor(spec.color);
    const structuralMat = spec.material === 'concrete' ? concreteMat : heroMetal;
    const g = new THREE.Group();
    if (shape === 'postcard') {
      if (postcardAsset) {
        const clone = postcardAsset.clone(true);
        const bb = new THREE.Box3().setFromObject(clone); const sz = bb.getSize(new THREE.Vector3());
        clone.scale.multiplyScalar((3.2 * size) / (sz.x || 1));
        const bb2 = new THREE.Box3().setFromObject(clone); const c = bb2.getCenter(new THREE.Vector3()); clone.position.sub(c);
        clone.traverse((o) => { if (o.isMesh && o.material) { const mm = o.material; mm.polygonOffset = true; mm.polygonOffsetFactor = -1; mm.polygonOffsetUnits = -1; if (mm.map) mm.map.encoding = THREE.sRGBEncoding; } });
        g.add(clone);
      }
      return g;
    } else if (shape === 'envelope') {
      return makeEnvelope(spec, structuralMat);
    } else if (shape === 'core') {
      g.add(makeSmallCore(color, size * 1.35, variant));
    } else if (shape === 'orb') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1.7 * size, 32, 24), new THREE.MeshStandardMaterial({ color: 0x0c1d31, metalness: .8, roughness: .25, envMapIntensity: 1.7, emissive: color, emissiveIntensity: .23 }));
      g.add(m);
    } else if (shape === 'ring') {
      const m = new THREE.Mesh(new THREE.TorusGeometry(2.6 * size, .045 * size, 8, 128), glowMat(color, .68));
      g.add(m);
    } else if (shape === 'slab' || shape === 'beam') {
      const dims = Array.isArray(spec.dimensions) ? spec.dimensions : [5.4, .3, 2.0];
      const m = new THREE.Mesh(new THREE.BoxGeometry((Number(dims[0]) || 5.4) * size, (Number(dims[1]) || .3) * size, (Number(dims[2]) || 2) * size), structuralMat);
      addEdges(m, color, .7); g.add(m);
    } else if (shape === 'cube' || shape === 'box') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.3 * size, 1.3 * size, 1.3 * size), structuralMat); addEdges(m, color, .7); g.add(m);
    } else if (shape === 'pillar') {
      const dims = Array.isArray(spec.dimensions) ? spec.dimensions : [.62, 5.2, .62];
      const m = new THREE.Mesh(new THREE.CylinderGeometry(dims[0] / 2 * size, dims[0] / 2 * size, dims[1] * size, 16), structuralMat); addEdges(m, color, .65); g.add(m);
    } else if (shape === 'prism') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(2.2 * size, 2.2 * size, 5.2 * size, 3, 1, false), structuralMat); addEdges(m, color, .66); g.add(m);
    } else if (shape === 'cone' || shape === 'funnel') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(3.0 * size, .25 * size, 5.2 * size, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x0a2438, metalness: .7, roughness: .23, envMapIntensity: 1.6, side: THREE.DoubleSide, transparent: true, opacity: .7 })); g.add(m);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(3.05 * size, .26 * size, 5.2 * size, 20, 1, true), glowMat(color, .35, true)); g.add(w);
    } else if (shape === 'dam') {
      const pts = [new THREE.Vector2(-8 * size, -4.5 * size), new THREE.Vector2(8 * size, -4.5 * size), new THREE.Vector2(5 * size, 4 * size), new THREE.Vector2(-5 * size, 4 * size)];
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 2.8 * size, bevelEnabled: false });
      geo.translate(0, 0, -1.4 * size);
      const m = new THREE.Mesh(geo, structuralMat); addEdges(m, color, .35); g.add(m);
    } else if (shape === 'water') {
      const geo = new THREE.PlaneGeometry(30 * size, 16 * size, 64, 24);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * .45) * .18 * size + Math.cos(pos.getY(i) * .5) * .12 * size);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x082d44, roughness: .16, metalness: .25, transparent: true, opacity: .86, side: THREE.DoubleSide, envMapIntensity: 1.5 })); m.rotation.x = -Math.PI / 2; g.add(m);
    } else if (shape === 'figure') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.28 * size, .34 * size, 1.25 * size, 10), new THREE.MeshStandardMaterial({ color: 0x08111c, roughness: .55, metalness: .15 })); body.position.y = .0; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.22 * size, 12, 8), new THREE.MeshStandardMaterial({ color: 0x0a1520, roughness: .55, metalness: .15 })); head.position.y = .82 * size; g.add(head);
      addEdges(body, color, .3);
    } else if (shape === 'stair') {
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1.3 * size, .48 * size, 1.9 * size), structuralMat);
        m.position.set((i - 2) * 1.18 * size, (i - 2) * .55 * size, 0); addEdges(m, color, .62); g.add(m);
      }
    } else if (shape === 'tower') {
      for (let i = 0; i < 5; i++) {
        const w = 1.8 - i * .24;
        const m = new THREE.Mesh(new THREE.BoxGeometry(w * size, .72 * size, w * size), i > 2 ? heroMetalWarm : structuralMat);
        m.position.y = (i - 2) * .78 * size; addEdges(m, color, .58); g.add(m);
      }
    } else if (shape === 'arch') {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(2.5 * size, .075 * size, 8, 96, Math.PI), glowMat(color, .62)); arc.position.y = .8 * size; g.add(arc);
      for (const side of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(.34 * size, 3.0 * size, .34 * size), structuralMat); m.position.set(side * 2.5 * size, -.65 * size, 0); addEdges(m, color, .6); g.add(m);
      }
    } else if (shape === 'lattice') {
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(.42 * size, .42 * size, .42 * size), structuralMat);
        m.position.set(x * 1.0 * size, y * 1.0 * size, z * 1.0 * size); addEdges(m, color, .48); g.add(m);
      }
    } else if (shape === 'ribbon') {
      const m = new THREE.Mesh(new THREE.TorusKnotGeometry(2.0 * size, .12 * size, 160, 12, 2, 3), new THREE.MeshStandardMaterial({ color: 0x0a3348, emissive: color, emissiveIntensity: .55, metalness: .65, roughness: .22, envMapIntensity: 1.6 }));
      g.add(m);
    } else if (shape === 'disk') {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(2.7 * size, 2.7 * size, .1 * size, 48), structuralMat); addEdges(m, color, .55); m.rotation.x = Math.PI / 2; g.add(m);
    } else if (shape === 'shard') {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(.7 * size, 0), structuralMat); addEdges(m, color, .7); g.add(m);
    } else if (shape === 'burst') {
      const n = 240, pos = new Float32Array(n * 3), r = rng(410 + variant);
      for (let i = 0; i < n; i++) { const th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1), rad = (.4 + r() * 3.4) * size; pos[i*3] = Math.sin(ph)*Math.cos(th)*rad; pos[i*3+1] = Math.cos(ph)*rad; pos[i*3+2] = Math.sin(ph)*Math.sin(th)*rad; }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.add(new THREE.Points(bg, new THREE.PointsMaterial({ size: .32 * size, map: glowTex, color, transparent: true, opacity: .92, depthWrite: false, blending: THREE.AdditiveBlending })));
    } else if (shape === 'wave') {
      const N = 80, nLines = 4;
      for (let k = 0; k < nLines; k++) {
        const arr = new Float32Array((N + 1) * 3);
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
        const line = new THREE.Line(geo, glowMat(k % 2 ? 0xffb45e : color, .72)); line.userData = { arr, N, k, phase: k * 1.1 };
        g.add(line);
      }
    } else if (shape === 'label') {
      const spr = designLabel(spec.text || spec.label, color); if (spr) g.add(spr);
    } else {
      return null;
    }
    if (Array.isArray(spec.position)) g.position.set(Number(spec.position[0]) || 0, Number(spec.position[1]) || 0, Number(spec.position[2]) || 0);
    if (Array.isArray(spec.rotation)) g.rotation.set(Number(spec.rotation[0]) || 0, Number(spec.rotation[1]) || 0, Number(spec.rotation[2]) || 0);
    if (spec.label && shape !== 'label') {
      const spr = designLabel(spec.label, color);
      if (spr) { spr.position.set(Number(spec.labelY) || -1.8 * size, Number(spec.labelX) || 0, 1.5); g.add(spr); }
    }
    return g;
  }
  const DESIGN_ROOTS = new Map();
  function ensureDesignRoot(index, design) {
    if (DESIGN_ROOTS.has(index)) return DESIGN_ROOTS.get(index);
    const root = new THREE.Group(); root.position.y = 7.2; root.visible = false;
    const items = [];
    let n = 0;
    for (const spec of design.elements || []) {
      if (!spec || typeof spec !== 'object') continue;
      const g = makeDesignShape(spec, n++ * 17); if (!g) continue;
      g.userData.baseY = g.position.y; g.userData.phase = n * 1.37; g.userData.spin = Number(spec.spin) || 0;
      root.add(g); items.push(g);
    }
    if (Array.isArray(design.links)) {
      const pts = design.links.map(([a, b]) => { const A = items[a], B = items[b]; if (!A || !B) return null; const ga = new THREE.BufferGeometry().setFromPoints([A.position, B.position]); return new THREE.Line(ga, new THREE.LineBasicMaterial({ color: designColor(design.linkColor), transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false })); }).filter(Boolean);
      pts.forEach((l) => root.add(l));
    }
    root.userData = { design, items };
    scene.add(root); DESIGN_ROOTS.set(index, root); return root;
  }
  function animateDesign(root, t, lt, s, enter) {
    const d = root.userData.design || {};
    const mode = d.motion || 'breathe';
    let mul = 1;
    if (mode === 'breathe' || mode === 'flow') mul = 1 + .035 * Math.sin(t * 1.8);
    else if (mode === 'pulse') mul = 1 + .07 * Math.sin(t * 2.5);
    else if (mode === 'burst') mul = .55 + .65 * easeOut(clamp(lt / (s.dur * .8)));
    else if (mode === 'sway') root.rotation.z = Math.sin(t * .9) * .045;
    else if (mode === 'orbit') root.rotation.y = t * .22;
    else if (mode === 'drift') root.position.x = Math.sin(t * .6) * .35;
    root.scale.setScalar(enter * mul);
    for (const g of root.userData.items) {
      g.position.y = g.userData.baseY + Math.sin(t * 1.1 + g.userData.phase) * .12;
      if (g.userData.spin) g.rotation.y = t * g.userData.spin;
      if (mode === 'sway') g.rotation.z = Math.sin(t * .9 + g.userData.phase) * .02;
      if (g.children.some((c) => c.isLine)) for (const c of g.children) if (c.isLine) {
        const u = c.userData, a = u.arr;
        for (let i = 0; i <= u.N; i++) { const x = -8 + 16 * i / u.N; a[i*3] = x; a[i*3+1] = Math.sin(i * .22 + t * 1.5 + u.k * .8) * (.7 + u.k * .42); a[i*3+2] = (u.k - 2) * 1.0 + Math.sin(x * .5 + t * .5) * .4; }
        c.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  // ---------- post processing ----------
  const composer = new THREE.EffectComposer(renderer);
  composer.setSize(W, H);
  composer.addPass(new THREE.RenderPass(scene, camera));
  const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(W, H), .56, .58, .34);
  composer.addPass(bloom);
  const finalPass = new THREE.ShaderPass({
    uniforms: {
      tDiffuse: { value: null }, uTime: { value: 0 }, uGlitch: { value: 0 }, uFlash: { value: 0 }, uScanK: { value: 1 },
      uResolution: { value: new THREE.Vector2(W, H) }
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uGlitch;
      uniform float uFlash;
      uniform float uScanK;
      uniform vec2 uResolution;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123); }
      void main(){
        vec2 uv = vUv;
        float slice = floor(uv.y * 74.0);
        float rnd = h(vec2(slice, floor(uTime * 18.0)));
        uv.x += (rnd - .5) * uGlitch * .065;
        float ca = .0012 + uGlitch * .006;
        vec3 col;
        col.r = texture2D(tDiffuse, uv + vec2(ca, 0.0)).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, uv - vec2(ca, 0.0)).b;
        float scan = .965 + .035 * sin(vUv.y * uResolution.y * 1.6 + uTime * .4);
        col *= mix(1.0, scan, uScanK);
        col = mix(col, texture2D(tDiffuse, vUv).rgb, (1.0 - uScanK) * .0);
        vec2 q = vUv - .5;
        float vig = smoothstep(.78, .18, length(q * vec2(.9, 1.25)));
        col *= mix(.56, 1.0, vig);
        float grain = h(gl_FragCoord.xy + vec2(uTime * 61.0, uTime * 17.0));
        col += (grain - .5) * .035 * uScanK;
        col += uFlash * vec3(.78, .92, 1.0);
        gl_FragColor = vec4(max(col, .0), 1.0);
      }`
  });
  composer.addPass(finalPass);
  finalPass.renderToScreen = true;

  // ---------- timeline ----------
  const starts = SCREENS.map(s => s.start);
  const bounds = starts.slice(1);
  function screenAt(t) {
    let i = SCREENS.length - 1;
    for (let k = 0; k < SCREENS.length; k++) { if (t < SCREENS[k].start + SCREENS[k].dur) { i = k; break; } }
    return i;
  }

  // ---------- overlay ----------
  const elApp = document.getElementById('app');
  const elKicker = document.getElementById('kicker');
  const elMain = document.getElementById('main');
  const elSubline = document.getElementById('subline');
  const elLabels = document.getElementById('labels');
  const elLv = document.getElementById('lv');
  const elSub = document.getElementById('subText');
  const elSubWrap = document.getElementById('sub');
  const elRule = document.getElementById('subrule');
  const elHudGroup = document.getElementById('hudGroup');
  const elHudLabel = document.getElementById('hudLabel');
  const elHudTc = document.getElementById('hudTc');
  const elTitle = document.getElementById('title');
  function pad(n) { return String(n).padStart(2, '0'); }
  let curIdx = -1, curCue = -1;

  function applyScreen(i) {
    const s = SCREENS[i];
    const g = s.group;
    elApp.style.setProperty('--acc', g >= 0 ? ACC[g] : '#5feaff');
    elKicker.innerHTML = '<span class="kbar"></span>' + s.kicker;
    elMain.innerHTML = s.title;
    elSubline.textContent = s.sub;
    elLabels.replaceChildren();
    (s.labels || []).forEach((text) => { const span = document.createElement('span'); span.className = 'chip'; span.textContent = text; elLabels.appendChild(span); });
    let lv = '';
    for (let k = 0; k < 3; k++) lv += '<i class="' + (k < s.lv ? 'on' : '') + '"></i>';
    elLv.innerHTML = s.lv > 0 ? lv : '';
    elHudGroup.textContent = s.motifLabel || '镜头';
    elHudLabel.textContent = pad(i + 1) + ' / ' + pad(SCREENS.length);
  }

  // ---------- time-driven ----------
  function themeizeColor(value) {
    if (!VWT.palette) return value;
    const c = new THREE.Color(value); const hsl = {}; c.getHSL(hsl);
    const h = hsl.h * 360;
    if (hsl.l > .78) return T_INK; // near-white becomes theme ink
    if (h >= 160 && h < 275) return T_ACCENT;
    if (h >= 275 || h < 25) return T_ACCENT2;
    if (h >= 25 && h < 90) return T_HIGHLIGHT;
    return T_ACCENT;
  }
  function applyTone(look, tone) {
    if (!tone) return;
    if (tone === 'quiet') { look.bloomK *= .55; look.keyI *= .68; look.rimI *= .55; look.fogD *= 1.2; look.exposure -= .06; look.beamO *= .4; look.emberO *= .3; look.topI *= .75; }
    else if (tone === 'abstract') { look.bloomK *= 1.15; look.keyI *= .9; look.fogD *= .82; look.exposure += .03; look.beamO *= 1.25; }
    else if (tone === 'realistic') { look.bloomK *= .74; look.keyI *= .86; look.rimI *= .8; look.fogD *= 1.1; look.emberO *= .45; look.underI *= .75; }
    else if (tone === 'techno') { look.bloomK *= 1.12; look.keyI *= 1.05; look.rimI *= 1.1; look.exposure += .02; look.scanI *= 1.2; }
  }
  function applyThemeToLook(look) {
    for (const key of ['key', 'rim', 'core', 'top', 'back', 'beamC', 'scanColor']) look[key] = themeizeColor(look[key]);
    if (THEME_MODE === 'light') {
      look.bg = mixHexNum(themeHexInt(TPAL.bg, 0xf4f7fc), look.bg, .10);
      look.fogD *= .34;
      look.exposure = Math.max(.85, look.exposure - .25);
      look.bloomK *= .28;
      look.beamO *= .18; look.emberO *= .16; look.backO *= .2; look.haloO *= .2; look.floorO *= .38;
      look.keyI *= .55; look.rimI *= .55; look.coreI *= .45; look.topI *= .36; look.orbitI *= .35; look.underI *= .3; look.scanI *= .4;
      stageFloorMat.color.setHex(themeHexInt(TPAL.bg2, 0xdceaff));
      stageFloorMat.metalness = .18; stageFloorMat.roughness = .72; stageFloorMat.envMapIntensity = .28;
      stageGrid.material.opacity = look.gridO * .45;
    }
  }
  window.setTime = (t) => {
    const i = screenAt(t);
    const s = SCREENS[i];
    const lt = t - s.start;
    if (i !== curIdx) { curIdx = i; curCue = -1; applyScreen(i); }

    // subtitle
    let ci = -1;
    for (let k = 0; k < s.cues.length; k++) { if (lt >= s.cues[k].s && lt < s.cues[k].e) { ci = k; break; } }
    if (ci !== curCue) {
      curCue = ci;
      elSub.innerHTML = ci >= 0 ? s.cues[ci].t : '';
    }

    // fade
    const fadeIn = clamp(lt / .32);
    elTitle.style.opacity = fadeIn.toFixed(3);
    elSubWrap.style.opacity = clamp((lt - .1) / .25).toFixed(3);
    elRule.style.opacity = (.8 * clamp((lt - .1) / .25)).toFixed(3);

    // timecode
    const sec = Math.floor(t);
    const ff = Math.floor((t - sec) * 30);
    elHudTc.textContent = `00:${pad(Math.floor(sec / 60))}:${pad(sec % 60)}:${pad(ff)}`;

    // content-generated scene design; the old motif is only a legacy fallback
    for (const key in MOTIF_ROOTS) MOTIF_ROOTS[key].visible = false;
    for (const root of DESIGN_ROOTS.values()) root.visible = false;
    const motif = s.motif || 'pulse';
    const hasDesign = !!(s.design && Array.isArray(s.design.elements) && s.design.elements.length);
    const active = hasDesign ? ensureDesignRoot(i, s.design) : (MOTIF_ROOTS[motif] || coreField);
    active.visible = true;
    starfield.rotation.z = t * .01;
    const look = { ...LIGHT_LOOK_DEFAULT, ...(LIGHT_LOOKS[s.lightLook || motif] || {}) };
    if (VWT.palette) applyThemeToLook(look);
    if (s.design && s.design.tone) applyTone(look, s.design.tone);
    if (s.design && Number.isFinite(Number(s.design.exposure))) look.exposure *= Math.max(.2, Math.min(1.5, Number(s.design.exposure)));
    renderer.toneMappingExposure = look.exposure;
    scene.fog.density = look.fogD; scene.fog.color.setHex(look.bg); renderer.setClearColor(look.bg, 1);
    keyCyan.color.setHex(look.key); keyCyan.intensity = look.keyI;
    keyMag.color.setHex(look.rim); keyMag.intensity = look.rimI;
    coreLight.color.setHex(look.core); coreLight.intensity = look.coreI; coreLight.position.set(0, 7, -3.0);
    topLight.color.setHex(look.top); topLight.intensity = look.topI;
    stageBacklight.material.color.setHex(look.back); stageBacklight.material.opacity = look.backO;
    stageHalo.material.color.setHex(look.back); stageHalo.material.opacity = look.haloO;
    stageFloorGlow.material.color.setHex(look.back); stageFloorGlow.material.opacity = look.floorO;
    stageGrid.material.opacity = look.gridO;
    stageEmbers.material.opacity = look.emberO; stageEmbers.rotation.y = t * .012; stageEmbers.position.y = Math.sin(t * .15) * .22;
    godRay.material.color.setHex(look.beamC); godRay.material.opacity = look.beamO; godRay.rotation.y = t * .05;
    orbitRim.color.setHex(look.rim); orbitRim.intensity = look.orbitI;
    underFill.color.setHex(look.key); underFill.intensity = look.underI;
    scanLight.color.setHex(look.scanColor); scanLight.intensity = look.scanI; scanLight.position.set(0, 24, 12); scanLight.target.position.set(0, 7, 0);

    if (hasDesign) {
      // custom design motion is applied after the enter scale below
    } else if (motif === 'stack') {
      stackGroup.rotation.y = Math.sin(t * .3) * .09;
      stackGroup.userData.edges.forEach((e, k) => { e.material.opacity = .45 + .3 * Math.sin(t * 1.6 + k * .5); });
      stackGroup.position.y = 3.4 + Math.sin(t * .7) * .08;
    } else if (motif === 'threshold') {
      shieldGroup.userData.o1.rotation.y = t * .28; shieldGroup.userData.o1.rotation.x = t * .12;
      shieldGroup.userData.o2.rotation.y = -t * .38; shieldGroup.userData.o2.rotation.z = t * .15;
      shieldGroup.userData.r1.rotation.z = t * .22;
      shieldGroup.userData.r2.rotation.z = -t * .18;
      shieldGroup.userData.glow.material.opacity = .14 + .05 * Math.sin(t * 2.6);
    } else if (motif === 'network') {
      globeGroup.userData.sph.rotation.y = t * .14;
      globeGroup.userData.ring.rotation.z = t * .1;
      globeGroup.userData.ring2.rotation.z = -t * .14;
      globeGroup.userData.glow.material.opacity = .12 + .04 * Math.sin(t * 2.2);
    } else if (motif === 'pulse') {
      coreField.userData.cores.forEach((c) => {
        const d = c.userData;
        c.position.y = d.baseY + Math.sin(t * 1.3 + d.phase) * .7;
        c.rotation.y = t * d.rot + d.phase;
        c.rotation.x = t * d.rot * .6;
      });
      coreField.rotation.y = t * .1;
    } else if (motif === 'gate') {
      const bob = .14 * Math.sin(t * .8);
      gateGroup.userData.L.position.x = -3.0 - bob; gateGroup.userData.R.position.x = 3.0 + bob;
      gateGroup.userData.orb.rotation.y = t * .55;
      gateGroup.userData.ring.rotation.z = t * .3;
    } else if (motif === 'wave') {
      for (const w of waveLines) {
        const a = w.arr;
        for (let i = 0; i <= w.N; i++) {
          const x = -9 + 18 * i / w.N;
          a[i * 3] = x;
          a[i * 3 + 1] = Math.sin(i * .22 + t * 1.55 + w.k * .8) * (0.7 + w.k * .42);
          a[i * 3 + 2] = (w.k - 2) * 1.1 + Math.sin(x * .5 + t * .5 + w.k) * .5;
        }
        w.line.geometry.attributes.position.needsUpdate = true;
      }
      waveGroup.rotation.y = t * .05;
    } else if (motif === 'shatter') {
      const p = easeOut(clamp(lt / (s.dur * .82)));
      shatterPts.scale.setScalar(.24 + 2.1 * p);
      shatterPts.rotation.y = t * .14;
      shatterCore.scale.setScalar(Math.max(.16, 1.7 - 1.42 * p));
      shatterCore.rotation.y = t * .32;
    } else if (motif === 'filter') {
      filterGroup.rotation.y = Math.sin(t * .24) * .14;
      filterRings.forEach((r, i) => { r.rotation.z = t * (.16 + i * .04); r.scale.setScalar(.98 + .035 * Math.sin(t * 1.6 + i)); });
    } else if (motif === 'balance') {
      balanceBeam.rotation.z = Math.sin(t * .9) * .065;
      balanceGroup.rotation.y = Math.sin(t * .23) * .14;
    } else if (motif === 'flow') {
      flowGroup.userData.k1.rotation.y = t * .22; flowGroup.userData.k1.rotation.x = Math.sin(t * .3) * .35;
      flowGroup.userData.k2.rotation.y = -t * .29; flowGroup.userData.k2.rotation.z = t * .13;
    } else if (motif === 'split') {
      const gap = .18 + .36 * Math.max(0, Math.sin(t * .9));
      splitGroup.userData.left.position.x = -2.5 - gap; splitGroup.userData.right.position.x = 2.5 + gap;
      splitGroup.userData.seam.scale.y = .86 + .08 * Math.sin(t * 3.0);
      splitGroup.rotation.y = Math.sin(t * .22) * .09;
    } else if (motif === 'prism') {
      prismGroup.userData.pr.rotation.y = t * .32; prismGroup.userData.pr.rotation.z = Math.sin(t * .4) * .08;
      prismGroup.userData.pr2.rotation.y = -t * .24; prismGroup.userData.pr2.rotation.z = Math.sin(t * .5) * .12;
    } else if (motif === 'matrix') {
      matrixCells.forEach((m, i) => { m.position.y = Math.sin(t * 1.15 + i * .44) * .24; m.rotation.y = t * .3 + i * .3; });
      matrixGroup.rotation.x = -.58 + Math.sin(t * .45) * .04;
      matrixGroup.rotation.y = Math.sin(t * .28) * .16;
    }

    // content-driven light choreography: hue, scan, burst, sway, spectral prism, pulse
    orbitRim.position.set(Math.cos(t * .55) * 14, 9.5 + Math.sin(t * .75) * 3.5, Math.sin(t * .55) * 12 - 4);
    underFill.position.x = Math.sin(t * .22 + i) * 3.0;
    const lightBreath = 1 + .06 * Math.sin(t * 1.7 + i * .8);
    keyCyan.intensity *= lightBreath;
    keyMag.intensity *= .98 + .04 * Math.sin(t * 1.25);

    if (motif === 'threshold') {
      scanLight.position.x = Math.sin(t * 1.35) * 11; scanLight.target.position.set(scanLight.position.x * .25, 7.3, 0);
      topLight.intensity *= .92 + .08 * Math.sin(t * 1.8);
    } else if (motif === 'gates') {
      scanLight.position.x = (Math.sin(t * 1.1) > 0 ? 1 : -1) * (2.8 + Math.abs(Math.sin(t * 1.1)) * 1.6); scanLight.target.position.set(0, 7.4, 0);
      coreLight.intensity *= .88 + .18 * Math.sin(t * 4.3);
    } else if (motif === 'wave') {
      scanLight.position.x = Math.sin(t * .85) * 9; scanLight.target.position.set(scanLight.position.x, 7.2, 0);
      keyCyan.intensity *= .85 + .18 * Math.sin(t * 1.6);
    } else if (motif === 'shatter') {
      const burst = Math.exp(-Math.max(0, lt) * 2.7);
      coreLight.intensity = look.coreI * (.55 + 2.5 * burst);
      keyMag.intensity *= .8 + .25 * Math.sin(t * 29);
      scanLight.position.x = Math.sin(t * 8.0) * 5; scanLight.target.position.set(0, 7.4, 0);
    } else if (motif === 'filter') {
      scanLight.position.x = Math.sin(t * .7) * 3; scanLight.target.position.set(0, 7.0, 0);
      coreLight.position.y = 7 + Math.sin(t * 1.5) * 1.3;
    } else if (motif === 'balance') {
      const sway = Math.sin(t * .9);
      keyCyan.intensity = look.keyI * (.8 + .35 * sway);
      keyMag.intensity = look.rimI * (.8 - .35 * sway);
      underFill.intensity *= .75 + .2 * sway;
    } else if (motif === 'stack') {
      scanLight.position.y = 10.0 + 3.0 * Math.sin(t * .8); scanLight.target.position.set(0, 4.0 + 2.5 * Math.sin(t * .8), 0);
    } else if (motif === 'flow') {
      orbitRim.position.set(Math.cos(t * .9) * 11, 7.8 + Math.sin(t * .6) * 3, Math.sin(t * .9) * 11 - 4);
    } else if (motif === 'split') {
      scanLight.position.x = 0; scanLight.target.position.set(0, 7.2, 0);
      scanLight.intensity = look.scanI * (.85 + .35 * Math.sin(t * 3.4));
    } else if (motif === 'network') {
      orbitRim.position.set(Math.cos(t * .8) * 12, 8.5 + Math.sin(t * .9) * 3, Math.sin(t * .8) * 10 - 4);
    } else if (motif === 'prism') {
      const hue = (t * .035) % 1;
      keyCyan.color.setHSL(hue, .78, .64); keyMag.color.setHSL((hue + .32) % 1, .74, .6); scanLight.color.setHSL((hue + .64) % 1, .72, .65);
    } else if (motif === 'pulse') {
      const pulse = .68 + .30 * Math.sin(t * 2.5);
      coreLight.intensity = look.coreI * pulse;
      topLight.intensity = look.topI * (.9 + .1 * Math.sin(t * 5.0));
    } else if (motif === 'matrix') {
      scanLight.position.x = Math.sin(t * .7) * 9; scanLight.target.position.set(0, 7.2, 0);
    }

    const enter = .9 + .1 * easeOut(clamp(lt / .5));
    active.scale.setScalar(enter);
    if (hasDesign) animateDesign(active, t, lt, s, enter);

    // camera
    let dist = 30, ly = 7.0, fov = 42;
    if (motif === 'stack') { dist = 31; ly = 5.4; fov = 43; }
    else if (motif === 'threshold' || motif === 'gate') { dist = 34; ly = 7.3; fov = 42; }
    else if (motif === 'network') { dist = 34; ly = 7.4; fov = 42; }
    else if (motif === 'wave') { dist = 32; ly = 7.1; fov = 42; }
    else if (motif === 'shatter' || motif === 'pulse') { dist = 31; ly = 6.6; fov = 42; }
    else if (motif === 'prism' || motif === 'flow' || motif === 'matrix') { dist = 33; ly = 6.9; fov = 42; }
    const ang = Math.sin(t * .24) * .26;
    camera.position.set(Math.sin(ang) * dist, ly + 2.6 + Math.sin(t * .4) * .4, Math.cos(ang) * dist);
    camera.lookAt(0, ly, 0);
    camera.fov = fov - 2.0 * (1 - easeOut(clamp(lt / (s.dur * .8))));
    camera.rotation.z = Math.sin(t * .5) * .004;
    if (s.design && s.design.camera) {
      const cd = s.design.camera;
      if (Array.isArray(cd.position) && cd.position.length === 3) camera.position.set(cd.position[0], cd.position[1], cd.position[2]);
      if (Array.isArray(cd.look) && cd.look.length === 3) camera.lookAt(cd.look[0], cd.look[1], cd.look[2]);
      if (Number.isFinite(Number(cd.fov))) camera.fov = Number(cd.fov);
    }
    camera.updateProjectionMatrix();

    if (hdrEnv) {
      const useHdr = s.design && s.design.environment === 'dam_bridge';
      scene.background = useHdr && s.design.environmentBg ? hdrEnv : null;
      scene.environment = useHdr ? hdrEnv : baseEnvMap;
    }
    // cut flash + glitch at boundaries
    let fl = 0;
    for (const b of bounds) fl = Math.max(fl, flashAt(t, b, .2));
    finalPass.uniforms.uFlash.value = fl * .5;
    finalPass.uniforms.uGlitch.value = fl * .35;
    finalPass.uniforms.uTime.value = t;
    finalPass.uniforms.uScanK.value = s.design && s.design.clean ? 0 : 1;

    bloom.strength = (.52 + .06 * Math.sin(t * 1.4)) * look.bloomK;
    composer.render();
  };

  window.__TOTAL = TOTAL;
  window.__ready = false;
  postcardReady.then(() => { window.setTime(0); window.__ready = true; });
})();
