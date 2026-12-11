// Dusk street dressing. CC0 textures (Poly Haven) on original geometry.
// Quaternius props were skipped: the kit's vehicles read as clean toys at this camera.
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

function loadTex(THREE, name, color) {
  const tex = new THREE.TextureLoader().load(new URL('../assets/tex/' + name + '.webp', import.meta.url).href, t => {
    t.needsUpdate = true;
  });
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function xform(geo, o) {
  const g = geo.clone();
  g.scale(o.sx || 1, o.sy || 1, o.sz || 1);
  if (o.rx) g.rotateX(o.rx);
  if (o.ry) g.rotateY(o.ry);
  if (o.rz) g.rotateZ(o.rz);
  g.translate(o.x || 0, o.y || 0, o.z || 0);
  return g;
}

function fuse(THREE, parts, mat) {
  const geos = parts.map(p => xform(p.geo, p));
  let merged = null;
  try { merged = mergeGeometries(geos, false); } catch (e) { merged = null; }
  geos.forEach(g => g.dispose());
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function std(THREE, color, rough, metal) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

function softMap(THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,0.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function hazardMap(THREE) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#1a140c';
  g.fillRect(0, 0, 256, 32);
  for (let i = -2; i < 10; i++) {
    g.fillStyle = i % 2 ? '#e2b227' : '#16120c';
    g.beginPath();
    g.moveTo(i * 32, 0); g.lineTo(i * 32 + 16, 0); g.lineTo(i * 32 - 8, 32); g.lineTo(i * 32 - 24, 32);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

function dressMaps(mat, map, arm, nor, rep) {
  if (map) { mat.map = map; map.repeat.set(rep[0], rep[1]); }
  if (arm) {
    mat.roughnessMap = arm; mat.metalnessMap = arm; mat.aoMap = arm;
    arm.repeat.set(rep[0], rep[1]);
    mat.roughness = 1; mat.metalness = 1;
  }
  if (nor) { mat.normalMap = nor; nor.repeat.set(rep[0], rep[1]); mat.normalScale.set(0.65, 0.65); }
}

export function createSet(THREE, scene, renderer) {
  const asphalt = loadTex(THREE, 'asphalt_diff', true);
  const asphaltArm = loadTex(THREE, 'asphalt_arm', false);
  const asphaltNor = loadTex(THREE, 'asphalt_nor', false);
  const concrete = loadTex(THREE, 'concrete_diff', true);
  const concreteArm = loadTex(THREE, 'concrete_arm', false);
  const plaster = loadTex(THREE, 'plaster_diff', true);
  const rust = loadTex(THREE, 'rust_diff', true);
  const rustArm = loadTex(THREE, 'rust_arm', false);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const t of [asphalt, asphaltArm, asphaltNor, concrete, concreteArm, plaster, rust, rustArm]) t.anisotropy = aniso;

  const groundMat = new THREE.MeshStandardMaterial({ color: 0xb7b3ad, roughness: 1, metalness: 1 });
  dressMaps(groundMat, asphalt, asphaltArm, asphaltNor, [4.5, 6]);
  const groundGeo = new THREE.PlaneGeometry(18, 26);
  groundGeo.setAttribute('uv2', groundGeo.attributes.uv);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, 6.2);
  ground.receiveShadow = true;
  scene.add(ground);

  const yardMat = new THREE.MeshStandardMaterial({ color: 0x6a6560, roughness: 0.92, metalness: 0.08 });
  yardMat.map = concrete;
  const yard = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.08, 6.4), yardMat);
  yard.position.set(0, 0.04, -3.35);
  yard.receiveShadow = true;
  scene.add(yard);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.045, 0.22), new THREE.MeshStandardMaterial({ map: hazardMap(THREE), roughness: 0.6, metalness: 0.15, color: 0xffffff }));
  lip.position.set(0, 0.09, -0.22);
  scene.add(lip);

  const curbMat = std(THREE, 0x4a4946, 0.9, 0.05);
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 15.5), curbMat);
    curb.position.set(side * 3.15, 0.08, 7.2);
    curb.receiveShadow = true;
    curb.castShadow = true;
    scene.add(curb);
  }

  // Puddles catch the fire light without a reflection probe.
  const puddleMat = new THREE.MeshStandardMaterial({ color: 0x1a2228, roughness: 0.16, metalness: 0.35 });
  const puddles = [[-1.4, 3.2, 1.3, 0.7], [1.6, 6.4, 0.9, 0.55], [-0.4, 9.2, 1.5, 0.8], [1.1, 12.2, 0.8, 0.5], [-1.8, 5.1, 0.7, 0.4]];
  for (const [x, z, sx, sz] of puddles) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 14), puddleMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.025, z);
    m.scale.set(sx, sz, 1);
    scene.add(m);
  }

  const wallMat = std(THREE, 0xc6a56a, 0.96, 0.0);
  const bagGeo = new THREE.SphereGeometry(0.22, 8, 6);
  bagGeo.scale(1.45, 0.55, 0.85);
  const bags = new THREE.InstancedMesh(bagGeo, wallMat, 54);
  bags.castShadow = true;
  bags.receiveShadow = true;
  bags.frustumCulled = false;
  scene.add(bags);
  const wireMat = std(THREE, 0x2c3034, 0.4, 0.75);
  const wire = new THREE.InstancedMesh(new THREE.TorusGeometry(0.11, 0.012, 4, 8), wireMat, 28);
  wire.frustumCulled = false;
  scene.add(wire);

  const barBg = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0x140c0c }));
  const barFg = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.055, 0.05), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
  barBg.position.set(0, 1.28, 0.05);
  barFg.position.set(0, 1.3, 0.08);
  scene.add(barBg, barFg);

  const plasterMat = new THREE.MeshStandardMaterial({ color: 0x6e675f, roughness: 0.92, metalness: 0.02, map: plaster });
  const concMat = new THREE.MeshStandardMaterial({ color: 0x7a756e, roughness: 1, metalness: 0.04, map: concrete, roughnessMap: concreteArm, metalnessMap: concreteArm, aoMap: concreteArm });
  const sootMat = new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: 0.95, metalness: 0.05, map: concrete });
  const darkWinMat = new THREE.MeshStandardMaterial({ color: 0x0c1016, roughness: 0.18, metalness: 0.55, emissive: 0x0a1420, emissiveIntensity: 0.4 });
  const warmWinMat = new THREE.MeshStandardMaterial({ color: 0xffb060, emissive: 0xff7a28, emissiveIntensity: 2.4, roughness: 0.4 });
  const coolWinMat = new THREE.MeshStandardMaterial({ color: 0x9eb6d0, emissive: 0x6a88b0, emissiveIntensity: 0.8, roughness: 0.35 });
  const winDark = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.46, 0.36), darkWinMat, 140);
  const winWarm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.4, 0.32), warmWinMat, 36);
  const winCool = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.38, 0.3), coolWinMat, 24);
  winDark.castShadow = winWarm.castShadow = false;
  scene.add(winDark, winWarm, winCool);

  const rubbleMat = std(THREE, 0x6a645c, 0.96, 0.04);
  rubbleMat.map = concrete;
  const rubble = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.28, 0), rubbleMat, 90);
  rubble.castShadow = true;
  rubble.receiveShadow = true;
  scene.add(rubble);
  const slabMat = std(THREE, 0x5c574f, 0.9, 0.06);
  const slabs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.16, 0.55), slabMat, 16);
  slabs.castShadow = true;
  scene.add(slabs);

  const dummy = new THREE.Object3D();
  let rubbleN = 0, slabN = 0, darkN = 0, warmN = 0, coolN = 0;
  function rock(x, y, z, s, ry) {
    if (rubbleN >= 90) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(ry * 0.3, ry, ry * 0.2);
    dummy.scale.set(s, s * 0.65, s * 1.15);
    dummy.updateMatrix();
    rubble.setMatrixAt(rubbleN, dummy.matrix);
    const shade = 0.55 + (rubbleN % 5) * 0.1;
    rubble.setColorAt(rubbleN, new THREE.Color(shade, shade * 0.96, shade * 0.9));
    rubbleN++;
  }
  function pile(x, z, n, spread) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      rock(x + Math.cos(a) * spread * (0.3 + (i % 3) * 0.25), 0.12 + (i % 3) * 0.08, z + Math.sin(a) * spread * 0.6, 0.35 + (i % 4) * 0.12, a);
    }
  }
  function slab(x, y, z, rx, rz, sx) {
    if (slabN >= 16) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, 0, rz);
    dummy.scale.set(sx, 1, 1);
    dummy.updateMatrix();
    slabs.setMatrixAt(slabN++, dummy.matrix);
  }
  function windowAt(mesh, n, x, y, z, sx) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sx || 1, 1, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(n, dummy.matrix);
  }

  // Facades face the lane. x sign is the street-facing direction.
  const blocks = [
    { x: -4.55, z: 2.6, w: 2.5, d: 2.8, h: 4.4, mat: concMat, broken: 0.2, face: 1 },
    { x: -4.85, z: 6.4, w: 2.3, d: 3.1, h: 6.6, mat: plasterMat, broken: 0, face: 1 },
    { x: -4.4, z: 10.2, w: 2.7, d: 2.6, h: 3.5, mat: sootMat, broken: 0.85, face: 1 },
    { x: -4.7, z: 13.6, w: 2.4, d: 2.9, h: 5.2, mat: concMat, broken: 0.35, face: 1 },
    { x: 4.6, z: 3.4, w: 2.4, d: 3.0, h: 5.4, mat: sootMat, broken: 0.45, face: -1 },
    { x: 4.85, z: 7.3, w: 2.6, d: 2.7, h: 3.8, mat: plasterMat, broken: 0.1, face: -1 },
    { x: 4.5, z: 11.0, w: 2.2, d: 3.2, h: 7.1, mat: concMat, broken: 0.15, face: -1 },
    { x: 4.75, z: 14.4, w: 2.5, d: 2.5, h: 4.1, mat: sootMat, broken: 0.7, face: -1 },
  ];
  for (const b of blocks) {
    const h = b.h * (1 - b.broken * 0.25);
    const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, h, b.d), b.mat);
    body.position.set(b.x, h / 2, b.z);
    body.castShadow = true;
    body.receiveShadow = true;
    const uv = body.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * b.w * 0.45, uv.getY(i) * h * 0.28);
    if (body.geometry.attributes.uv) body.geometry.setAttribute('uv2', body.geometry.attributes.uv);
    scene.add(body);
    const faceX = b.x + b.face * (b.w / 2 + 0.02);
    const floors = Math.max(2, Math.round(h / 1.35));
    const cols = b.w > 2.45 ? 3 : 2;
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) {
        if (((f * 3 + c + Math.abs(b.x * 10) | 0) % 7) === 0) continue;
        const y = 0.7 + f * (h / floors);
        const z = b.z - b.d * 0.28 + c * (b.d * 0.56 / Math.max(1, cols - 1));
        const roll = (f * 5 + c * 3 + (b.z | 0)) % 11;
        if (roll === 0 && warmN < 36) windowAt(winWarm, warmN++, faceX, y, z, 1);
        else if (roll === 1 && coolN < 24) windowAt(winCool, coolN++, faceX, y, z, 1);
        else if (darkN < 140) windowAt(winDark, darkN++, faceX, y, z, cols === 2 ? 1.15 : 1);
      }
    }
    pile(b.x + b.face * 0.3, b.z, b.broken > 0.5 ? 7 : 4, 0.7);
    if (b.broken > 0.3) {
      slab(b.x + b.face * 0.2, h + 0.05, b.z, 0.4, b.face * 0.35, 0.8 + b.broken);
      slab(b.x, h * 0.72, b.z + b.d * 0.2, 0.9, 0.2, 0.6);
    }
  }
  // Far skyline, silhouette only. No lit toy blocks.
  const skyMat = new THREE.MeshBasicMaterial({ color: 0x141a24 });
  const skyline = [[-6.2, 4.2], [-3.4, 6.5], [-0.6, 5.1], [2.2, 7.4], [5.1, 4.6], [7.4, 5.8]];
  skyline.forEach(([x, h], i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.1 + (i % 3) * 0.4, h, 1.2), skyMat);
    m.position.set(x, h / 2, 18.5);
    scene.add(m);
  });
  // Collapsed span across the end of the street, with a gap in the middle.
  for (const side of [-1, 1]) {
    const ruin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 0.8), sootMat);
    ruin.position.set(side * 2.6, 0.7, 16.2);
    ruin.rotation.z = side * 0.08;
    ruin.castShadow = true;
    scene.add(ruin);
    pile(side * 2.2, 15.6, 5, 0.6);
  }

  rubble.count = rubbleN;
  slabs.count = slabN;
  winDark.count = darkN;
  winWarm.count = warmN;
  winCool.count = coolN;
  winDark.visible = darkN > 0;
  winWarm.visible = warmN > 0;
  winCool.visible = coolN > 0;
  rubble.instanceMatrix.needsUpdate = slabs.instanceMatrix.needsUpdate = true;
  winDark.instanceMatrix.needsUpdate = winWarm.instanceMatrix.needsUpdate = winCool.instanceMatrix.needsUpdate = true;
  if (rubble.instanceColor) rubble.instanceColor.needsUpdate = true;

  const rustMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0.7, map: rust, roughnessMap: rustArm, metalnessMap: rustArm });
  const charMat = std(THREE, 0x1c1a18, 0.72, 0.35);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a242c, roughness: 0.12, metalness: 0.7 });
  const rubberMat = std(THREE, 0x141414, 0.95, 0.0);
  const trimMat = std(THREE, 0x3e444c, 0.45, 0.7);
  const bodyGeo = new THREE.BoxGeometry(1.05, 0.32, 2.15);
  const cabGeo = new THREE.BoxGeometry(0.98, 0.36, 1.05);
  const hoodGeo = new THREE.BoxGeometry(0.98, 0.05, 0.72);
  const wheelGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.14, 8);
  wheelGeo.rotateZ(Math.PI / 2);

  function wreck(spec) {
    const g = new THREE.Group();
    const paint = spec.char ? charMat : rustMat.clone();
    if (!spec.char) paint.color.set(spec.color);
    const body = fuse(THREE, [
      { geo: bodyGeo, y: 0.36 },
      { geo: cabGeo, y: 0.66, z: -0.15 },
      { geo: hoodGeo, y: 0.58, z: 0.78, rx: spec.hood || -0.35 },
      { geo: new THREE.BoxGeometry(0.9, 0.22, 0.04), y: 0.7, z: 0.38 },
    ], spec.char ? charMat : paint) || new THREE.Mesh(bodyGeo, paint);
    if (spec.char) body.material = charMat;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.24, 0.05), glassMat);
    glass.position.set(0, 0.7, 0.36);
    const wheels = [];
    const pts = [[-0.52, 0.18, 0.7], [0.52, 0.18, 0.7], [-0.52, 0.18, -0.7], [0.52, spec.flat ? 0.1 : 0.18, -0.7]];
    pts.forEach((p, i) => {
      if (spec.missing === i) return;
      const w = new THREE.Mesh(wheelGeo, rubberMat);
      w.position.set(p[0], p[1], p[2]);
      if (spec.flat && i === 3) w.scale.y = 0.45;
      wheels.push(w);
    });
    g.add(body, glass, ...wheels);
    if (spec.bumper) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.1), trimMat);
      b.position.set(0, 0.22, 1.1);
      b.rotation.x = 0.4;
      g.add(b);
    }
    g.position.set(spec.x, spec.side ? 0.45 : 0, spec.z);
    g.rotation.set(spec.side ? 0 : spec.pitch || 0, spec.ry || 0, spec.side ? spec.side : 0);
    g.scale.setScalar(spec.s || 1);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g);
    return g;
  }
  const wrecks = [
    wreck({ x: -2.15, z: 3.1, ry: 0.45, color: '#2a2420', char: 1, hood: -0.9, flat: 1, bumper: 1 }),
    wreck({ x: 2.05, z: 5.6, ry: -0.55, color: '#8a4e32', hood: -0.15, missing: 1, pitch: 0.06 }),
    wreck({ x: -1.9, z: 8.4, ry: 0.2, color: '#4d5644', hood: -0.5, flat: 1 }),
    wreck({ x: 2.15, z: 11.2, ry: 2.6, color: '#6a5344', side: 1.15, s: 0.92 }),
    wreck({ x: -1.7, z: 13.4, ry: -0.15, color: '#3a3028', char: 1, hood: -0.7, s: 1.25 }),
    wreck({ x: 1.55, z: 15.1, ry: 0.7, color: '#5c5148', missing: 2, pitch: 0.08 }),
  ];
  pile(-2.15, 3.4, 4, 0.45);
  pile(2.1, 11.4, 3, 0.4);
  pile(-1.5, 8.7, 3, 0.35);

  // Broken barricades on the sidewalks, clear of the centre lane.
  const wood = std(THREE, 0x4a3428, 0.9, 0.02);
  const bars = [[-2.7, 4.4, 0.4], [2.75, 7.8, -0.5], [-2.65, 11.6, 0.2], [2.6, 14.2, 1.1]];
  for (const [x, z, rot] of bars) {
    const g = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.12), wood);
    const b = a.clone();
    a.rotation.z = 0.7; b.rotation.z = -0.7;
    a.position.y = b.position.y = 0.28;
    g.add(a, b);
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
  }

  const poleMat = std(THREE, 0x2a2e32, 0.45, 0.72);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb25a, emissiveIntensity: 2.2, roughness: 0.35 });
  const lamps = [];
  const lampAt = [[-3.35, 2.2, 1], [3.35, 6.2, 1], [-3.35, 10.4, 0], [3.35, 14.2, 0]];
  for (const [x, z, lit] of lampAt) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 3.1, 6), poleMat);
    pole.position.y = 1.55;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), poleMat);
    arm.position.set(x > 0 ? -0.22 : 0.22, 3.05, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.2), headMat);
    head.position.set(x > 0 ? -0.4 : 0.4, 3.0, 0);
    const light = new THREE.PointLight(0xffc48a, lit ? 7.5 : 0, 8.5, 2);
    light.position.set(x > 0 ? -0.4 : 0.4, 2.85, 0);
    g.add(pole, arm, head, light);
    g.position.set(x, 0, z);
    scene.add(g);
    lamps.push({ g, light, lit });
  }

  const flameMap = softMap(THREE);
  const fires = [];
  const burnAt = [[-2.15, 3.15], [2.05, 5.7], [-1.7, 13.3], [1.2, 9.6]];
  const flameSprite = new THREE.SpriteMaterial({
    map: flameMap, color: 0xffb15a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  for (let i = 0; i < burnAt.length; i++) {
    const g = new THREE.Group();
    const tongues = [];
    for (let k = 0; k < 3; k++) {
      const s = new THREE.Sprite(flameSprite.clone());
      s.position.y = 0.35 + k * 0.32;
      s.scale.set(0.55 - k * 0.1, 0.8 - k * 0.12, 1);
      g.add(s);
      tongues.push(s);
    }
    const light = new THREE.PointLight(0xff6a28, 8, 6.5, 2);
    light.position.y = 0.55;
    g.add(light);
    g.position.set(burnAt[i][0], 0.1, burnAt[i][1]);
    scene.add(g);
    fires.push({ g, tongues, light });
  }

  const smokeMat = new THREE.SpriteMaterial({ map: flameMap, color: 0x2a2826, transparent: true, opacity: 0.28, depthWrite: false });
  const smokes = [];
  for (let i = 0; i < 4; i++) {
    const column = [];
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Sprite(smokeMat.clone());
      s.position.set(burnAt[i][0] + (k - 1.5) * 0.05, 1.3 + k * 0.85, burnAt[i][1]);
      s.scale.set(1.1 + k * 0.45, 1.4 + k * 0.35, 1);
      scene.add(s);
      column.push(s);
    }
    smokes.push(column);
  }

  const fogTex = softMap(THREE);
  const fogMat = new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, opacity: 0.1, depthWrite: false, color: 0x9aabbc });
  const fogCards = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 1.6), fogMat);
    m.position.set((i % 2 ? -1.2 : 1.1), 0.7, 3.5 + i * 2.8);
    scene.add(m);
    fogCards.push(m);
  }

  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(48 * 3);
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ color: 0xffa040, size: 0.07, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  scene.add(embers);
  const motes = Array.from({ length: 48 }, (_, i) => ({
    x: burnAt[i % 4][0] + ((i * 17) % 10) * 0.08 - 0.4,
    y: (i % 8) * 0.35,
    z: burnAt[i % 4][1] + ((i * 9) % 7) * 0.06,
    v: 0.35 + (i % 5) * 0.08,
  }));

  const api = {
    bags, wire, wallMat, fires, lamps, normal: asphaltNor,
    groundMat,
  };

  api.syncWall = (pct, tint) => {
    const p = pct == null ? 1 : pct;
    let n = 0;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 18; col++) {
        const broken = p < ((col % 6) + 1) * 0.14 && row === 2;
        const x = -3.7 + col * 0.435;
        dummy.position.set(x + (row % 2 ? 0.12 : 0), 0.22 + row * 0.28 - (broken ? 0.18 : 0), (row - 1) * 0.12);
        dummy.rotation.set(broken ? 0.9 : 0.05, col * 0.4, broken ? 0.5 : (col % 2 ? 0.08 : -0.06));
        dummy.scale.set(0.92 + (col % 3) * 0.05, broken ? 0.7 : 1, 1);
        dummy.updateMatrix();
        bags.setMatrixAt(n++, dummy.matrix);
      }
    }
    bags.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 28; i++) {
      const broken = p < ((i % 6) + 1) * 0.16;
      dummy.position.set(-3.6 + i * 0.27, broken ? 0.4 : 1.12, 0.02);
      dummy.rotation.set(Math.PI / 2, i * 0.5, broken ? 1.1 : 0);
      dummy.scale.setScalar(broken ? 0.35 : 1);
      dummy.updateMatrix();
      wire.setMatrixAt(i, dummy.matrix);
    }
    wire.instanceMatrix.needsUpdate = true;
    if (tint) wallMat.color.set('#c6a56a').lerp(new THREE.Color(tint), 0.5);
    const col = p > 0.55 ? 0x4ade80 : p > 0.28 ? 0xfacc15 : 0xef4444;
    barFg.material.color.setHex(col);
    barFg.scale.x = Math.max(0.02, p);
    barFg.position.x = -2.3 * (1 - p);
  };

  api.setQuality = q => {
    const on = !!(q && q.normal);
    groundMat.normalMap = on ? asphaltNor : null;
    groundMat.needsUpdate = true;
    rubble.count = q && q.dpr < 1.05 ? 40 : rubbleN;
    for (let i = 0; i < fires.length; i++) fires[i].light.intensity = i < (q && q.dpr < 1.05 ? 2 : 4) ? fires[i].light.intensity : 0;
  };

  api.update = (t, night) => {
    const n = night || 0;
    fires.forEach((f, i) => {
      const flick = 0.75 + Math.sin(t * 14 + i * 2.2) * 0.2 + Math.sin(t * 29 + i) * 0.08;
      f.tongues.forEach((m, k) => {
        m.scale.set((0.5 - k * 0.08) * (0.85 + flick * 0.35), (0.75 - k * 0.1) * (0.8 + flick * 0.5), 1);
        m.material.opacity = 0.45 + flick * 0.4;
      });
      f.light.intensity = (i < 3 ? 6.5 : 3.2) * flick * (0.85 + n * 0.35);
      f.light.color.setHSL(0.06, 0.85, 0.5 + flick * 0.08);
    });
    lamps.forEach((l, i) => {
      if (!l.lit) return;
      l.light.intensity = 6.5 + Math.sin(t * 7 + i) * 0.35 + n * 1.2;
    });
    smokes.forEach((col, i) => {
      col.forEach((s, k) => {
        const rise = (t * 0.35 + k * 0.25 + i) % 1;
        s.position.y = 1.1 + k * 0.7 + rise * 1.6;
        s.material.opacity = (0.22 - k * 0.03) * (1 - rise * 0.65);
        s.position.x = burnAt[i][0] + Math.sin(t * 0.4 + k) * 0.2;
      });
    });
    fogCards.forEach((m, i) => {
      m.position.x = Math.sin(t * 0.12 + i) * 0.8 + (i % 2 ? -1 : 1);
      m.position.y = 0.55 + Math.sin(t * 0.3 + i) * 0.15;
      m.lookAt(0, m.position.y, -8);
    });
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.y += m.v * 0.016;
      if (m.y > 3.2) m.y = 0.1;
      emberPos[i * 3] = m.x + Math.sin(t + i) * 0.05;
      emberPos[i * 3 + 1] = m.y;
      emberPos[i * 3 + 2] = m.z;
    }
    emberGeo.attributes.position.needsUpdate = true;
  };

  api.syncWall(1, null);
  return api;
}

export function makeGun(THREE, lv, tier, metalMats) {
  const col = new THREE.Color(tier.col || '#c5ccd4');
  const metal = new THREE.MeshStandardMaterial({ color: 0x3e4638, roughness: 0.42, metalness: 0.72 });
  metal.userData.role = 'metal';
  metalMats.push(metal);
  const accent = new THREE.MeshStandardMaterial({ color: col, roughness: 0.32, metalness: 0.55, emissive: col.clone(), emissiveIntensity: lv >= 8 ? 0.85 : 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.5, metalness: 0.45 });
  const glow = new THREE.MeshStandardMaterial({ color: col, emissive: col.clone(), emissiveIntensity: 2.1, roughness: 0.25 });
  const root = new THREE.Group();
  const kind = tier.kind;
  const yoke = new THREE.Group();
  yoke.name = 'yoke';
  yoke.position.y = 0.58;
  const recoil = new THREE.Group();
  recoil.name = 'recoil';
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';

  const base = fuse(THREE, [
    { geo: new THREE.CylinderGeometry(0.38, 0.44, 0.2, 8), y: 0.12 },
    { geo: new THREE.BoxGeometry(0.34, 0.28, 0.42), y: 0.42 },
    { geo: new THREE.BoxGeometry(0.12, 0.16, 0.28), x: -0.28, y: 0.16 },
    { geo: new THREE.BoxGeometry(0.12, 0.16, 0.28), x: 0.28, y: 0.16 },
  ], metal);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 6, 16), accent);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.28;
  if (base) root.add(base);
  root.add(ring);

  const len = 0.36 + Math.min(lv, 9) * 0.045;
  if (kind === 'tesla') {
    for (let i = 0; i < 4; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.14 + i * 0.012, 0.028, 6, 10), i % 2 ? glow : accent);
      coil.rotation.x = Math.PI / 2;
      coil.position.y = 0.08 + i * 0.13;
      recoil.add(coil);
    }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6), dark);
    rod.position.y = 0.32;
    recoil.add(rod);
    muzzle.position.y = 0.66;
  } else if (kind === 'flame') {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.42, 8), dark);
    tank.rotation.z = Math.PI / 2;
    tank.position.set(-0.22, 0.02, -0.02);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.16, 0.55, 7), metal);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.z = 0.34;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 5, 10), accent);
    band.position.z = 0.2;
    recoil.add(tank, nozzle, band);
    muzzle.position.z = 0.64;
  } else if (kind === 'mortar') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.72, 8), dark);
    tube.rotation.x = Math.PI / 2 - 0.95;
    tube.position.set(0, 0.22, 0.12);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.06, 8), metal);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 5, 10), accent);
    band.rotation.x = Math.PI / 2 - 0.95;
    band.position.set(0, 0.28, 0.2);
    recoil.add(tube, plate, band);
    muzzle.position.set(0, 0.52, 0.32);
  } else if (kind === 'laser') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, len, 8), lv >= 12 ? accent : dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = len * 0.32;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(lv >= 12 ? 0.16 : 0.11), glow);
    core.position.set(0, 0.16, 0.02);
    const fins = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.16), accent);
    fins.position.set(0, 0.05, -0.05);
    recoil.add(barrel, core, fins);
    muzzle.position.z = len * 0.7;
  } else {
    const barrels = kind === 'shot' ? 2 : (lv === 3 ? 2 : (lv >= 12 ? 3 : 1));
    const wide = kind === 'shot' ? 0.09 : (lv >= 8 ? 0.045 : 0.055);
    const L = kind === 'shot' ? 0.42 : (lv >= 8 ? len + 0.28 : len);
    for (let b = 0; b < barrels; b++) {
      const off = (b - (barrels - 1) / 2) * (kind === 'shot' ? 0.2 : 0.14);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(wide * 0.55, wide, L, 8), lv >= 8 ? accent : dark);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(off, 0.04, L * 0.38);
      recoil.add(barrel);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(wide * 0.75, wide * 0.6, 0.06, 8), accent);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(off, 0.04, L * 0.78);
      recoil.add(tip);
    }
    if (lv >= 5 && kind !== 'laser') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.28), dark);
      box.position.set(0.22, -0.02, -0.05);
      recoil.add(box);
    }
    if (lv >= 3 && kind !== 'shot') {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, L * 0.7), metal);
      rail.position.set(0, 0.12, L * 0.2);
      recoil.add(rail);
    }
    muzzle.position.z = (kind === 'shot' ? 0.42 : L) * 0.82;
  }
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), flashMat);
  flash.name = 'flash';
  flash.visible = false;
  muzzle.add(flash);
  recoil.add(muzzle);
  yoke.add(recoil);
  root.add(yoke);
  root.userData.lv = lv;
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return root;
}
