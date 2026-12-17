import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

// ---------- Seeded PRNG for consistent, graceful tree shape ----------
function createRng(seed = 4219) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------- Soft radial glow texture ----------
function createGlowTexture(
  inner = "rgba(255,255,255,1)",
  mid = "rgba(255,180,215,0.65)",
  outer = "rgba(255,110,165,0)"
) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.32, mid);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// ---------- Custom 3D Sakura Petal Geometry ----------
function createPetalGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.08, 0.05, 0.11, 0.16, 0.04, 0.24);
  shape.lineTo(0.0, 0.20);
  shape.lineTo(-0.04, 0.24);
  shape.bezierCurveTo(-0.11, 0.16, -0.08, 0.05, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, Math.sin((y / 0.24) * Math.PI) * 0.028 - Math.abs(x) * 0.12);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------- DOM References ----------
const canvas = document.getElementById("sakura");
const progressFill = document.getElementById("progress-fill");
const timerEl = document.getElementById("timer");
const stagePills = [...document.querySelectorAll(".stage-pill")];
const camBtns = [...document.querySelectorAll(".cam-btn")];
const replayBtn = document.getElementById("replay-btn");

// ---------- Three.js Renderer + Post-Processing ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x020207, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x04030c, 0.015);

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 260);
camera.position.set(1.2, 4.9, 15.6);

let composer = null;
let bloomPass = null;
try {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.82, 0.58, 0.18);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
} catch (err) {
  console.warn("Post-processing fallback to standard renderer:", err);
  composer = null;
}

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.target.set(0, 3.8, 0);
controls.minDistance = 5.5;
controls.maxDistance = 32;
controls.maxPolarAngle = Math.PI * 0.485;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.38;

// Camera presets
const cameraPresets = {
  default: { pos: new THREE.Vector3(1.2, 4.9, 15.6), target: new THREE.Vector3(0, 3.8, 0) },
  torii: { pos: new THREE.Vector3(-9.2, 2.7, 4.8), target: new THREE.Vector3(-3.8, 2.2, -2.5) },
  bridge: { pos: new THREE.Vector3(9.6, 2.6, 7.6), target: new THREE.Vector3(3.2, 1.8, 1.5) },
  canopy: { pos: new THREE.Vector3(3.2, 7.8, 6.2), target: new THREE.Vector3(0, 5.2, 0) },
};
let camTransition = null;

// Mouse-reactive wind vector
const pointerWind = { x: 0, z: 0, targetX: 0, targetZ: 0 };
canvas.addEventListener("pointermove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  pointerWind.targetX = nx * 1.2;
  pointerWind.targetZ = ny * 0.8;
});
canvas.addEventListener("pointerleave", () => {
  pointerWind.targetX = 0;
  pointerWind.targetZ = 0;
});

// ---------- Lighting ----------
const ambientLight = new THREE.AmbientLight(0x281e3f, 1.6);
scene.add(ambientLight);

const moonLight = new THREE.DirectionalLight(0xcbe0ff, 2.2);
moonLight.position.set(-12, 20, -16);
scene.add(moonLight);

const frontFillLight = new THREE.DirectionalLight(0xffb5d8, 0.72);
frontFillLight.position.set(8, 8, 12);
scene.add(frontFillLight);

const sakuraRimLight = new THREE.PointLight(0xff6aa8, 0, 28, 1.3);
sakuraRimLight.position.set(0, 6.2, 1.5);
scene.add(sakuraRimLight);

const baseGlowLight = new THREE.PointLight(0x39ff88, 3.2, 14, 1.4);
baseGlowLight.position.set(0, 0.8, 0);
scene.add(baseGlowLight);

// ---------- Moon, Stars, Shooting Stars, Distant Mountains & Pagoda ----------
const moonGroup = new THREE.Group();
moonGroup.position.set(-16, 13.5, -42);
scene.add(moonGroup);

moonGroup.add(
  new THREE.Mesh(
    new THREE.SphereGeometry(2.8, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff0f9 })
  )
);

const moonHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: createGlowTexture("rgba(255,240,250,0.9)", "rgba(255,170,220,0.35)", "rgba(0,0,0,0)"),
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
moonHalo.scale.set(18, 18, 1);
moonGroup.add(moonHalo);

// Stars
const starCount = 850;
const starGeo = new THREE.BufferGeometry();
const starPos = new Float32Array(starCount * 3);
const starColors = new Float32Array(starCount * 3);
const starRng = createRng(991);
for (let i = 0; i < starCount; i++) {
  const r = 38 + starRng() * 75;
  const theta = starRng() * Math.PI * 2;
  const phi = starRng() * Math.PI * 0.52;
  starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  starPos[i * 3 + 1] = Math.max(1.8, r * Math.cos(phi) + 1.5);
  starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  const tint = 0.75 + starRng() * 0.25;
  starColors[i * 3] = tint;
  starColors[i * 3 + 1] = tint * (0.9 + starRng() * 0.1);
  starColors[i * 3 + 2] = 1.0;
}
starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
starGeo.setAttribute("color", new THREE.BufferAttribute(starColors, 3));
const stars = new THREE.Points(
  starGeo,
  new THREE.PointsMaterial({
    size: 0.28,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    map: createGlowTexture("rgba(255,255,255,1)", "rgba(210,228,255,0.5)", "rgba(0,0,0,0)"),
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
);
scene.add(stars);

// Shooting star
const shootMat = new THREE.LineBasicMaterial({
  color: 0xffe4f5,
  transparent: true,
  opacity: 0,
  blending: THREE.AdditiveBlending,
});
const shootingStar = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(3.0, 1.2, 0)]),
  shootMat
);
scene.add(shootingStar);
let shootTimer = 3.5;
let shootActive = false;
let shootLife = 0;
const shootVel = new THREE.Vector3(-28, -11, 4);

// Distant Misty Mountains & 3-Tier Pagoda Silhouette
const horizonGroup = new THREE.Group();
scene.add(horizonGroup);

const mountainMat = new THREE.MeshStandardMaterial({
  color: 0x0b0918,
  roughness: 1,
  flatShading: true,
});
const mRng = createRng(104);
for (let i = 0; i < 18; i++) {
  const angle = (i / 18) * Math.PI * 2;
  const dist = 36 + mRng() * 10;
  const h = 5 + mRng() * 9;
  const r = 7 + mRng() * 6;
  const mtn = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), mountainMat);
  mtn.position.set(Math.cos(angle) * dist, h * 0.35 - 0.5, Math.sin(angle) * dist);
  mtn.rotation.y = mRng() * Math.PI;
  horizonGroup.add(mtn);
}

// Distant 3-tier Pagoda on a far hill
const pagodaGroup = new THREE.Group();
pagodaGroup.position.set(18, 2.2, -30);
horizonGroup.add(pagodaGroup);
const pagodaMat = new THREE.MeshStandardMaterial({ color: 0x151026, roughness: 0.9, flatShading: true });
const pagodaWinMat = new THREE.MeshBasicMaterial({ color: 0xffb36b, transparent: true, opacity: 0.85 });

for (let tier = 0; tier < 3; tier++) {
  const w = 1.6 - tier * 0.32;
  const y = tier * 1.45;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, w), pagodaMat);
  body.position.y = y + 0.5;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 1.08, 0.65, 4), pagodaMat);
  roof.position.y = y + 1.2;
  roof.rotation.y = Math.PI / 4;
  const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.35, 0.32), pagodaWinMat);
  win.position.set(0, y + 0.5, w * 0.51);
  pagodaGroup.add(body, roof, win);
}
const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 1.2, 6), pagodaMat);
spire.position.y = 4.9;
pagodaGroup.add(spire);

// ---------- Reflective Moonlit Pond + Ripples ----------
const pondMirror = new Reflector(new THREE.CircleGeometry(38, 64), {
  clipBias: 0.003,
  textureWidth: 512,
  textureHeight: 512,
  color: 0x352a45,
});
pondMirror.rotation.x = -Math.PI / 2;
pondMirror.position.y = -0.02;
scene.add(pondMirror);

const waterTint = new THREE.Mesh(
  new THREE.CircleGeometry(38, 64),
  new THREE.MeshBasicMaterial({ color: 0x05040d, transparent: true, opacity: 0.6 })
);
waterTint.rotation.x = -Math.PI / 2;
waterTint.position.y = -0.01;
scene.add(waterTint);

const ripples = [];
for (let i = 0; i < 7; i++) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff9ec7,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.23, 32), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.005;
  scene.add(mesh);
  ripples.push({ mesh, mat, age: i * 0.55, maxAge: 3.6 });
}

// ---------- Procedural Organic Sakura Tree Builder ----------
const rng = createRng(2026);
const branches = [];
const canopyCenters = [];

function buildBranchTree(start, dir, length, radius, depth, maxDepth, orderOffset) {
  const steps = depth === 0 ? 5 : 3;
  let currPos = start.clone();
  let currDir = dir.clone().normalize();
  const segLen = length / steps;

  for (let i = 0; i < steps; i++) {
    currDir.x += (rng() - 0.5) * (depth === 0 ? 0.18 : 0.26);
    currDir.z += (rng() - 0.5) * (depth === 0 ? 0.18 : 0.26);
    currDir.y += depth === 0 ? 0.2 : 0.05;
    currDir.normalize();

    const nextPos = currPos.clone().addScaledVector(currDir, segLen);
    branches.push({
      start: currPos.clone(),
      end: nextPos.clone(),
      r0: THREE.MathUtils.lerp(radius, radius * 0.62, i / steps),
      r1: THREE.MathUtils.lerp(radius, radius * 0.62, (i + 1) / steps),
      depth,
      order: orderOffset + (i / steps) * 0.2,
    });
    currPos = nextPos;
  }

  if (depth >= maxDepth) {
    canopyCenters.push(currPos.clone());
    return;
  }

  const childCount = depth === 0 ? 4 : depth === 1 ? 3 : 2;
  for (let c = 0; c < childCount; c++) {
    const angle = (c / childCount) * Math.PI * 2 + rng() * 0.85;
    const spread = depth === 0 ? 0.65 : 0.58 + rng() * 0.25;
    const childDir = new THREE.Vector3(
      currDir.x * 0.5 + Math.cos(angle) * spread,
      Math.max(0.24, currDir.y * 0.72 + rng() * 0.25),
      currDir.z * 0.5 + Math.sin(angle) * spread
    ).normalize();

    buildBranchTree(
      currPos,
      childDir,
      length * (0.68 + rng() * 0.12),
      radius * 0.6,
      depth + 1,
      maxDepth,
      orderOffset + 0.22
    );
  }
}

buildBranchTree(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.08, 1, -0.05), 3.45, 0.37, 0, 3, 0);

// ---------- Stage 1: Skeleton ----------
const skeletonGroup = new THREE.Group();
scene.add(skeletonGroup);

function makeRing(radius, segs, color, opacity) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0.04, Math.sin(a) * radius));
  }
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return { line: new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat), mat };
}

const outerRing = makeRing(2.7, 48, 0x39ff88, 0.95);
const midRing = makeRing(1.75, 32, 0x22e578, 0.55);
skeletonGroup.add(outerRing.line, midRing.line);

const skelPositions = new Float32Array(branches.length * 6);
branches.forEach((b, idx) => {
  skelPositions[idx * 6] = b.start.x;
  skelPositions[idx * 6 + 1] = b.start.y;
  skelPositions[idx * 6 + 2] = b.start.z;
  skelPositions[idx * 6 + 3] = b.end.x;
  skelPositions[idx * 6 + 4] = b.end.y;
  skelPositions[idx * 6 + 5] = b.end.z;
});
const skelGeo = new THREE.BufferGeometry();
skelGeo.setAttribute("position", new THREE.BufferAttribute(skelPositions, 3));
skelGeo.setDrawRange(0, 0);

const skelLineMat = new THREE.LineBasicMaterial({ color: 0x4bff9c, transparent: true, opacity: 0.95 });
skeletonGroup.add(new THREE.LineSegments(skelGeo, skelLineMat));

const wireCanopyGroup = new THREE.Group();
skeletonGroup.add(wireCanopyGroup);
const wireCanopyMat = new THREE.MeshBasicMaterial({
  color: 0x39ff88,
  wireframe: true,
  transparent: true,
  opacity: 0,
});
canopyCenters.forEach((center, i) => {
  if (i % 2 !== 0) return;
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0 + (i % 3) * 0.2, 1), wireCanopyMat);
  mesh.position.copy(center);
  mesh.scale.setScalar(0.01);
  wireCanopyGroup.add(mesh);
});

// ---------- Stage 2: Wood, Island, Torii Gate, Arched Bridge & Stone Lantern ----------
const woodGroup = new THREE.Group();
scene.add(woodGroup);

const islandMat = new THREE.MeshStandardMaterial({
  color: 0x1c1220,
  roughness: 0.92,
  metalness: 0.08,
  transparent: true,
  opacity: 0,
});
const islandMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.55, 0.45, 36), islandMat);
islandMesh.position.y = 0.02;
woodGroup.add(islandMesh);

// Rocks
const rockMat = new THREE.MeshStandardMaterial({
  color: 0x2c2238,
  roughness: 0.85,
  metalness: 0.12,
  flatShading: true,
  transparent: true,
  opacity: 0,
});
const rockRng = createRng(777);
for (let i = 0; i < 16; i++) {
  const angle = (i / 16) * Math.PI * 2 + rockRng() * 0.28;
  const dist = 0.85 + rockRng() * 1.95;
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + rockRng() * 0.34, 0), rockMat);
  rock.position.set(Math.cos(angle) * dist, 0.18, Math.sin(angle) * dist);
  rock.scale.set(1 + rockRng() * 0.7, 0.52 + rockRng() * 0.4, 1 + rockRng() * 0.6);
  rock.rotation.set(rockRng() * 2, rockRng() * 2, rockRng() * 2);
  woodGroup.add(rock);
}

// Swaying Grass Tufts on the Island
const grassCount = 120;
const grassGeo = new THREE.ConeGeometry(0.035, 0.32, 3);
grassGeo.translate(0, 0.16, 0);
const grassMat = new THREE.MeshStandardMaterial({
  color: 0x26483e,
  roughness: 0.8,
  transparent: true,
  opacity: 0,
});
const grassInstanced = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
const grassData = [];
const grassDummy = new THREE.Object3D();
const gRng = createRng(612);
for (let i = 0; i < grassCount; i++) {
  const a = gRng() * Math.PI * 2;
  const d = 0.5 + gRng() * 2.15;
  const x = Math.cos(a) * d;
  const z = Math.sin(a) * d;
  grassData.push({ x, z, scale: 0.6 + gRng() * 0.9, phase: gRng() * Math.PI * 2 });
}
woodGroup.add(grassInstanced);

// Stone Lantern (Toro)
const lanternGroup = new THREE.Group();
lanternGroup.position.set(1.75, 0.22, 1.15);
woodGroup.add(lanternGroup);

const stoneMat = new THREE.MeshStandardMaterial({
  color: 0x3a3248,
  roughness: 0.9,
  flatShading: true,
  transparent: true,
  opacity: 0,
});
const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.2, 6), stoneMat);
const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.52, 6), stoneMat);
lanternPost.position.y = 0.35;
const lanternBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.28), stoneMat);
lanternBox.position.y = 0.72;
const lanternRoof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.22, 6), stoneMat);
lanternRoof.position.y = 0.95;

const lanternFlameMat = new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0 });
const lanternCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), lanternFlameMat);
lanternCore.position.y = 0.72;

const lanternLight = new THREE.PointLight(0xffa048, 0, 8, 1.6);
lanternLight.position.set(1.75, 0.95, 1.15);
scene.add(lanternLight);
lanternGroup.add(lanternBase, lanternPost, lanternBox, lanternRoof, lanternCore);

// Crimson Torii Gate in the Moonlit Pond
const toriiGroup = new THREE.Group();
toriiGroup.position.set(-4.6, 0, -3.4);
toriiGroup.rotation.y = Math.PI * 0.24;
woodGroup.add(toriiGroup);

const toriiRedMat = new THREE.MeshStandardMaterial({
  color: 0xb8223a,
  emissive: 0x26040b,
  roughness: 0.65,
  transparent: true,
  opacity: 0,
});
const toriiDarkMat = new THREE.MeshStandardMaterial({
  color: 0x18131d,
  roughness: 0.85,
  transparent: true,
  opacity: 0,
});

[-0.95, 0.95].forEach((x) => {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.35, 12), toriiDarkMat);
  base.position.set(x, 0.17, 0);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.75, 12), toriiRedMat);
  pillar.position.set(x, 1.5, 0);
  toriiGroup.add(base, pillar);
});
const nukiBeam = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.13, 0.14), toriiRedMat);
nukiBeam.position.set(0, 2.35, 0);
const kasagiBeam = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.18, 0.24), toriiRedMat);
kasagiBeam.position.set(0, 2.85, 0);
const kasagiCap = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.1, 0.28), toriiDarkMat);
kasagiCap.position.set(0, 2.98, 0);
toriiGroup.add(nukiBeam, kasagiBeam, kasagiCap);

// Wooden Arched Bridge (Taiko-bashi) over the Pond
const bridgeGroup = new THREE.Group();
bridgeGroup.position.set(4.3, 0, 2.2);
bridgeGroup.rotation.y = -Math.PI * 0.28;
woodGroup.add(bridgeGroup);

const bridgeWoodMat = new THREE.MeshStandardMaterial({
  color: 0x38202b,
  roughness: 0.85,
  transparent: true,
  opacity: 0,
});
const plankCount = 13;
for (let i = 0; i < plankCount; i++) {
  const t = i / (plankCount - 1) - 0.5; // -0.5 -> 0.5
  const x = t * 3.8;
  const y = 0.12 + Math.cos(t * Math.PI) * 0.62;
  const plank = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.08, 1.05), bridgeWoodMat);
  plank.position.set(x, y, 0);
  plank.rotation.z = -Math.sin(t * Math.PI) * 0.45;
  bridgeGroup.add(plank);

  if (i % 3 === 0) {
    [-0.5, 0.5].forEach((z) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.55, 8), toriiRedMat);
      post.position.set(x, y + 0.28, z);
      bridgeGroup.add(post);
    });
  }
}

// Tree trunk & branches
const woodMat = new THREE.MeshStandardMaterial({
  color: 0x2b1724,
  emissive: 0x12060e,
  roughness: 0.82,
  metalness: 0.1,
  transparent: true,
  opacity: 0,
});
const upVec = new THREE.Vector3(0, 1, 0);
const branchMeshes = branches.map((b) => {
  const vec = new THREE.Vector3().subVectors(b.end, b.start);
  const len = vec.length();
  const geo = new THREE.CylinderGeometry(b.r1, b.r0, len * 1.05, 10, 1);
  const mesh = new THREE.Mesh(geo, woodMat);
  mesh.position.copy(b.start).addScaledVector(vec, 0.5);
  mesh.quaternion.setFromUnitVectors(upVec, vec.clone().normalize());
  mesh.scale.set(0.01, 0.01, 0.01);
  woodGroup.add(mesh);
  return { mesh, order: b.order };
});

// ---------- Stage 3: Blossoms & Fallen Petal Carpet ----------
const blossomParticlesPerCluster = 54;
const totalBlossoms = canopyCenters.length * blossomParticlesPerCluster;
const blossomPositions = new Float32Array(totalBlossoms * 3);
const blossomColors = new Float32Array(totalBlossoms * 3);
const blossomOriginOffsets = [];

const palette = [
  new THREE.Color(0xffb7d5),
  new THREE.Color(0xff6fa5),
  new THREE.Color(0xffeaf4),
  new THREE.Color(0xff428e),
];
const bRng = createRng(551);

let bIdx = 0;
canopyCenters.forEach((center) => {
  for (let i = 0; i < blossomParticlesPerCluster; i++) {
    const rad = 0.2 + Math.pow(bRng(), 0.58) * 1.4;
    const theta = bRng() * Math.PI * 2;
    const phi = Math.acos(2 * bRng() - 1);
    const ox = rad * Math.sin(phi) * Math.cos(theta);
    const oy = rad * Math.cos(phi) * 0.7;
    const oz = rad * Math.sin(phi) * Math.sin(theta);

    blossomPositions[bIdx * 3] = center.x + ox;
    blossomPositions[bIdx * 3 + 1] = center.y + oy;
    blossomPositions[bIdx * 3 + 2] = center.z + oz;
    blossomOriginOffsets.push({ cx: center.x, cy: center.y, cz: center.z, ox, oy, oz });

    const col = palette[Math.floor(bRng() * palette.length)];
    blossomColors[bIdx * 3] = col.r;
    blossomColors[bIdx * 3 + 1] = col.g;
    blossomColors[bIdx * 3 + 2] = col.b;
    bIdx++;
  }
});

const blossomGeo = new THREE.BufferGeometry();
blossomGeo.setAttribute("position", new THREE.BufferAttribute(blossomPositions, 3));
blossomGeo.setAttribute("color", new THREE.BufferAttribute(blossomColors, 3));

const blossomMat = new THREE.PointsMaterial({
  size: 0.7,
  vertexColors: true,
  transparent: true,
  opacity: 0,
  map: createGlowTexture("rgba(255,255,255,1)", "rgba(255,165,205,0.78)", "rgba(255,100,160,0)"),
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
scene.add(new THREE.Points(blossomGeo, blossomMat));

// ---------- Stage 4: 3D Instanced Petals, Floating Water Lanterns & Fireflies ----------
const petalCount = 340;
const petalGeo = createPetalGeometry();
const petalMat = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0,
});
const petalInstanced = new THREE.InstancedMesh(petalGeo, petalMat, petalCount);
scene.add(petalInstanced);

const petalDummy = new THREE.Object3D();
const petalStates = [];
const pRng = createRng(884);

for (let i = 0; i < petalCount; i++) {
  const anchor = canopyCenters[Math.floor(pRng() * canopyCenters.length)];
  const col = palette[Math.floor(pRng() * palette.length)];
  petalInstanced.setColorAt(i, col);

  petalStates.push({
    x: anchor.x + (pRng() - 0.5) * 5.2,
    y: anchor.y + (pRng() - 0.5) * 2.0,
    z: anchor.z + (pRng() - 0.5) * 5.2,
    rx: pRng() * Math.PI * 2,
    ry: pRng() * Math.PI * 2,
    rz: pRng() * Math.PI * 2,
    spinX: (pRng() - 0.5) * 2.2,
    spinY: (pRng() - 0.5) * 2.5,
    speedY: 0.48 + pRng() * 0.85,
    swayAmp: 0.45 + pRng() * 0.75,
    swayFreq: 0.9 + pRng() * 1.4,
    phase: pRng() * Math.PI * 2,
    scale: 0.65 + pRng() * 0.75,
    anchor,
  });
}
petalInstanced.instanceColor.needsUpdate = true;

// Floating Paper Lanterns (Toro Nagashi) on the Pond
const floatLanterns = [];
const floatBoxMat = new THREE.MeshBasicMaterial({ color: 0xffc878, transparent: true, opacity: 0 });
const floatBaseMat = new THREE.MeshStandardMaterial({ color: 0x2b1824, transparent: true, opacity: 0 });
const flRng = createRng(411);
for (let i = 0; i < 9; i++) {
  const grp = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.32), floatBaseMat);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.24), floatBoxMat);
  paper.position.y = 0.16;
  grp.add(base, paper);

  const angle = (i / 9) * Math.PI * 2 + flRng() * 0.4;
  const radius = 4.2 + flRng() * 5.2;
  grp.position.set(Math.cos(angle) * radius, 0.01, Math.sin(angle) * radius);
  scene.add(grp);
  floatLanterns.push({ grp, angle, radius, speed: 0.03 + flRng() * 0.04, phase: flRng() * Math.PI * 2 });
}

// Fireflies
const fireflyCount = 55;
const fireflyPos = new Float32Array(fireflyCount * 3);
const fireflyData = [];
const fRng = createRng(314);
for (let i = 0; i < fireflyCount; i++) {
  const angle = fRng() * Math.PI * 2;
  const radius = 1.2 + fRng() * 5.5;
  const y = 0.35 + fRng() * 3.8;
  fireflyPos[i * 3] = Math.cos(angle) * radius;
  fireflyPos[i * 3 + 1] = y;
  fireflyPos[i * 3 + 2] = Math.sin(angle) * radius;
  fireflyData.push({ angle, radius, y, speed: 0.25 + fRng() * 0.4, phase: fRng() * Math.PI * 2 });
}
const fireflyGeo = new THREE.BufferGeometry();
fireflyGeo.setAttribute("position", new THREE.BufferAttribute(fireflyPos, 3));
const fireflyMat = new THREE.PointsMaterial({
  color: 0xffd28a,
  size: 0.25,
  transparent: true,
  opacity: 0,
  map: createGlowTexture("rgba(255,250,210,1)", "rgba(255,195,110,0.65)", "rgba(0,0,0,0)"),
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
scene.add(new THREE.Points(fireflyGeo, fireflyMat));

// ---------- Timeline & Stage Management ----------
const STAGE_DURATION = 3.5;
const TOTAL_TIMELINE = STAGE_DURATION * 4;
let elapsed = 0;
let lastTime = performance.now();

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function formatTimer(sec) {
  const s = Math.floor(sec);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function updateTimelineUI(sec) {
  const clamped = Math.min(sec, TOTAL_TIMELINE);
  progressFill.style.width = `${(clamped / TOTAL_TIMELINE) * 100}%`;
  timerEl.textContent = formatTimer(sec);

  const currentStage = Math.min(3, Math.floor(sec / STAGE_DURATION));
  stagePills.forEach((pill, idx) => {
    pill.classList.toggle("active", idx === currentStage);
    pill.classList.toggle("completed", idx < currentStage);
  });
}

function applyGrowthState(sec, dt) {
  pointerWind.x += (pointerWind.targetX - pointerWind.x) * Math.min(1, dt * 4);
  pointerWind.z += (pointerWind.targetZ - pointerWind.z) * Math.min(1, dt * 4);

  // Stage 1: Skeleton
  const skelP = clamp01(sec / 2.8);
  skelGeo.setDrawRange(0, Math.floor(easeOutCubic(skelP) * branches.length) * 2);

  const wireCanopyP = clamp01((sec - 1.6) / 1.9);
  const wireFadeOut = 1 - clamp01((sec - 4.2) / 2.2);
  wireCanopyMat.opacity = easeOutCubic(wireCanopyP) * 0.4 * wireFadeOut;
  wireCanopyGroup.children.forEach((m) => {
    m.scale.setScalar(0.01 + easeOutCubic(wireCanopyP) * 0.99);
  });

  const ringFade = 1 - clamp01((sec - 4.5) / 2.5);
  outerRing.mat.opacity = 0.95 * ringFade;
  midRing.mat.opacity = 0.55 * ringFade;
  outerRing.line.rotation.y += dt * 0.35;
  midRing.line.rotation.y -= dt * 0.5;
  skelLineMat.opacity = 0.95 * (1 - clamp01((sec - 4.5) / 2.4));
  baseGlowLight.intensity = 3.2 * ringFade;

  // Stage 2: Wood, Island, Grass, Torii, Bridge, Stone Lantern
  const woodP = clamp01((sec - 3.2) / 3.2);
  const woodEase = easeOutCubic(woodP);
  woodMat.opacity = woodEase;
  islandMat.opacity = easeOutCubic(clamp01((sec - 3.4) / 2.6));
  rockMat.opacity = easeOutCubic(clamp01((sec - 3.8) / 2.5));
  grassMat.opacity = easeOutCubic(clamp01((sec - 4.0) / 2.4));
  stoneMat.opacity = easeOutCubic(clamp01((sec - 4.2) / 2.4));
  toriiRedMat.opacity = easeOutCubic(clamp01((sec - 4.2) / 2.6));
  toriiDarkMat.opacity = easeOutCubic(clamp01((sec - 4.2) / 2.6));
  bridgeWoodMat.opacity = easeOutCubic(clamp01((sec - 4.4) / 2.6));

  // Sway grass tufts
  for (let i = 0; i < grassCount; i++) {
    const g = grassData[i];
    grassDummy.position.set(g.x, 0.22, g.z);
    grassDummy.rotation.set(
      Math.sin(sec * 1.8 + g.phase) * 0.14 + pointerWind.z * 0.1,
      g.phase,
      Math.cos(sec * 1.5 + g.phase) * 0.12 - pointerWind.x * 0.1
    );
    grassDummy.scale.setScalar(g.scale * woodEase);
    grassDummy.updateMatrix();
    grassInstanced.setMatrixAt(i, grassDummy.matrix);
  }
  grassInstanced.instanceMatrix.needsUpdate = true;

  const lanternGlow = easeOutCubic(clamp01((sec - 5.2) / 2.2));
  const flicker = 0.85 + Math.sin(sec * 9.5) * 0.1 + Math.sin(sec * 17.3) * 0.05;
  lanternFlameMat.opacity = lanternGlow;
  lanternLight.intensity = lanternGlow * 2.4 * flicker;

  branchMeshes.forEach(({ mesh, order }) => {
    const localP = clamp01((woodP - order * 0.55) / 0.45);
    const s = Math.max(0.01, easeOutCubic(localP));
    mesh.scale.set(s, s, s);
  });

  // Stage 3: Blossoms
  const blossomP = clamp01((sec - 6.8) / 3.3);
  const bEase = easeOutCubic(blossomP);
  blossomMat.opacity = bEase * 0.92;
  sakuraRimLight.intensity = bEase * 3.1;

  const posAttr = blossomGeo.getAttribute("position");
  for (let i = 0; i < totalBlossoms; i++) {
    const o = blossomOriginOffsets[i];
    const scale = 0.15 + bEase * 0.85;
    posAttr.array[i * 3] = o.cx + o.ox * scale;
    posAttr.array[i * 3 + 1] = o.cy + o.oy * scale;
    posAttr.array[i * 3 + 2] = o.cz + o.oz * scale;
  }
  posAttr.needsUpdate = true;

  // Stage 4: Petals, Floating Lanterns, Ripples, Fireflies
  const petalP = clamp01((sec - 10.0) / 2.0);
  const pEase = easeOutCubic(petalP);
  petalMat.opacity = pEase * 0.92;
  fireflyMat.opacity = pEase * (0.55 + Math.sin(sec * 2.5) * 0.2);
  floatBoxMat.opacity = pEase * 0.92;
  floatBaseMat.opacity = pEase;

  if (petalP > 0.01) {
    for (let i = 0; i < petalCount; i++) {
      const s = petalStates[i];
      s.x += (Math.sin(sec * s.swayFreq + s.phase) * s.swayAmp + pointerWind.x) * dt;
      s.y -= s.speedY * dt;
      s.z += (Math.cos(sec * s.swayFreq * 0.8 + s.phase) * s.swayAmp * 0.65 + pointerWind.z) * dt;
      s.rx += s.spinX * dt;
      s.ry += s.spinY * dt;

      if (s.y < 0.02) {
        s.x = s.anchor.x + Math.sin(i * 12.9898 + sec) * 2.3;
        s.y = s.anchor.y + 0.35;
        s.z = s.anchor.z + Math.cos(i * 78.233 + sec) * 2.3;
      }

      petalDummy.position.set(s.x, s.y, s.z);
      petalDummy.rotation.set(s.rx, s.ry, s.rz);
      petalDummy.scale.setScalar(s.scale * pEase);
      petalDummy.updateMatrix();
      petalInstanced.setMatrixAt(i, petalDummy.matrix);
    }
    petalInstanced.instanceMatrix.needsUpdate = true;

    floatLanterns.forEach((fl) => {
      const a = fl.angle + sec * fl.speed;
      fl.grp.position.set(
        Math.cos(a) * fl.radius,
        0.01 + Math.sin(sec * 1.6 + fl.phase) * 0.02,
        Math.sin(a) * fl.radius
      );
      fl.grp.rotation.y = -a;
    });

    ripples.forEach((r, idx) => {
      r.age += dt;
      if (r.age > r.maxAge) {
        r.age = 0;
        const a = (idx * 1.9 + sec) % (Math.PI * 2);
        const dist = 3.8 + ((idx * 1.37) % 4.8);
        r.mesh.position.set(Math.cos(a) * dist, 0.006, Math.sin(a) * dist);
      }
      const t = r.age / r.maxAge;
      r.mesh.scale.setScalar(1 + t * 8.5);
      r.mat.opacity = pEase * (1 - t) * 0.25;
    });

    const fAttr = fireflyGeo.getAttribute("position");
    for (let i = 0; i < fireflyCount; i++) {
      const f = fireflyData[i];
      const a = f.angle + sec * f.speed * 0.25;
      fAttr.array[i * 3] = Math.cos(a) * f.radius;
      fAttr.array[i * 3 + 1] = f.y + Math.sin(sec * 1.4 + f.phase) * 0.28;
      fAttr.array[i * 3 + 2] = Math.sin(a) * f.radius;
    }
    fAttr.needsUpdate = true;
  }

  // Shooting stars
  shootTimer -= dt;
  if (shootTimer <= 0 && !shootActive) {
    shootActive = true;
    shootLife = 0;
    shootingStar.position.set(14 + Math.random() * 10, 14 + Math.random() * 6, -30);
    shootTimer = 5.0 + Math.random() * 5.0;
  }
  if (shootActive) {
    shootLife += dt;
    shootingStar.position.addScaledVector(shootVel, dt);
    shootMat.opacity = Math.sin((shootLife / 0.85) * Math.PI) * 0.9;
    if (shootLife >= 0.85) {
      shootActive = false;
      shootMat.opacity = 0;
    }
  }
}

// ---------- Resize Handler ----------
function resizeRenderer() {
  const stage = canvas.parentElement;
  const w = (stage && stage.clientWidth) || window.innerWidth;
  const h = (stage && stage.clientHeight) || window.innerHeight;
  if (w === 0 || h === 0) return;
  renderer.setSize(w, h, false);
  if (composer) composer.setSize(w, h);
  if (bloomPass) bloomPass.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resizeRenderer);
resizeRenderer();

// ---------- Controls & Events ----------
stagePills.forEach((pill) => {
  pill.addEventListener("click", () => {
    const stageIdx = Number(pill.dataset.stage);
    elapsed = stageIdx * STAGE_DURATION + 1.8;
    updateTimelineUI(elapsed);
  });
});

camBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    camBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const preset = cameraPresets[btn.dataset.cam];
    if (preset) {
      camTransition = {
        fromPos: camera.position.clone(),
        fromTarget: controls.target.clone(),
        toPos: preset.pos.clone(),
        toTarget: preset.target.clone(),
        t: 0,
      };
    }
  });
});

replayBtn.addEventListener("click", () => {
  elapsed = 0;
  updateTimelineUI(0);
});

// ---------- Main Animation Loop ----------
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  elapsed += dt;
  applyGrowthState(elapsed, dt);
  updateTimelineUI(elapsed);

  if (camTransition) {
    camTransition.t = Math.min(1, camTransition.t + dt * 1.4);
    const e = easeOutCubic(camTransition.t);
    camera.position.lerpVectors(camTransition.fromPos, camTransition.toPos, e);
    controls.target.lerpVectors(camTransition.fromTarget, camTransition.toTarget, e);
    if (camTransition.t >= 1) camTransition = null;
  }

  stars.rotation.y += dt * 0.008;

  controls.update();
  if (composer) {
    try {
      composer.render();
    } catch {
      composer = null;
      renderer.render(scene, camera);
    }
  } else {
    renderer.render(scene, camera);
  }
}

requestAnimationFrame(animate);
