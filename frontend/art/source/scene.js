// The site's 3D pictures. x right, y up, z towards the camera. scene.html?name=bait&size=900&samples=400
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { WebGLPathTracer } from "./pathtracer.js";
const q = new URLSearchParams(location.search), name = q.get("name"), size = +q.get("size"), samples = +q.get("samples");
const C = { cobalt: "#2B4BF2", deep: "#1A2FB8", sky: "#7FB4FF", ice: "#DCEAFF", coral: "#FF4314", peach: "#FF9A7A", sun: "#FFC400", mint: "#16B981", white: "#FAFBFF", ink: "#141A46", steel: "#C9D3EA", paper: "#FFFDF6", grey: "#C3CBDE", cream: "#FFF3C4", blush: "#FFD9CC" };
const mats = {}, scene = new T.Scene(), V = (x, y, z = 0) => new T.Vector3(x, y, z);
const mat = (c, rough = 0.42, coat = 0.3) => (mats[c + rough + coat] ??= new T.MeshPhysicalMaterial({ color: C[c], roughness: rough, clearcoat: coat, clearcoatRoughness: 0.2, side: T.DoubleSide }));
const M = (geo, m, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => { const o = new T.Mesh(geo, typeof m === "string" ? mat(m) : m); o.position.set(...p); o.rotation.set(...r); o.scale.set(...s); return o; };
const group = (list, p = [0, 0, 0], r = [0, 0, 0], s = 1) => { const g = new T.Group(); g.add(...list.flat(9)); g.position.set(...p); g.rotation.set(...r); g.scale.setScalar(s); return g; };
const box = (p, d, m, rad = 0.05, r) => M(new RoundedBoxGeometry(...d, 6, Math.min(rad, ...d.map((v) => v / 2 - 1e-3))), m, p, r);
const ball = (p, rad, m, s) => M(new T.SphereGeometry(rad, 72, 48), m, p, undefined, s);
const torus = (p, R, r, m, rot) => M(new T.TorusGeometry(R, r, 48, 160), m, p, rot);
const cyl = (p, r, h, m, rot) => { const b = Math.min(0.06, h / 3); return M(new T.LatheGeometry([[0, -h / 2], [r - b, -h / 2], [r - b * 0.3, -h / 2 + b * 0.3], [r, -h / 2 + b], [r, h / 2 - b], [r - b * 0.3, h / 2 - b * 0.3], [r - b, h / 2], [0, h / 2]].map((a) => new T.Vector2(...a)), 96), m, p, rot); };
/** A round tube through points, with its own radius at each point and rounded ends. */
function tube(pts, rad, m, scale = pts.map(() => 1), n = 260) {
  const curve = new T.CatmullRomCurve3(pts.map((p) => V(...p)), false, "centripetal"), len = curve.getLength(), geo = new T.TubeGeometry(curve, n, 1, 32), pos = geo.attributes.position, at = V(0, 0), v = V(0, 0);
  const r = (t) => { const k = t * (scale.length - 1), i = Math.min(scale.length - 2, Math.floor(k)); const f = k - i, e = f * f * (3 - 2 * f); return rad * (scale[i] * (1 - e) + scale[i + 1] * e); };
  for (let i = 0; i <= n; i++) { const t = i / n; curve.getPointAt(t, at); const d = Math.min(t, 1 - t) * len, R = r(curve.getUtoTmapping(t)); const cap = d < R ? Math.sqrt(Math.max(0, 1 - (1 - d / R) ** 2)) : 1;
    for (let j = 0; j <= 32; j++) { const k = i * 33 + j; v.fromBufferAttribute(pos, k).sub(at).multiplyScalar(R * cap).add(at); pos.setXYZ(k, v.x, v.y, v.z); } }
  geo.computeVertexNormals(); return M(geo, m);
}
/** A soft flat shape such as a fin. */
function fin(pts, m, depth = 0.1, bevel = 0.07, z = 0) {
  const c = new T.CatmullRomCurve3(pts.map((p) => V(...p)), true, "catmullrom", 0.6).getPoints(90), s = new T.Shape(c.map((p) => new T.Vector2(p.x, p.y)));
  const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 8, curveSegments: 40 }); g.translate(0, 0, -depth / 2 + z); return M(g, m);
}

const HOOK = [[0, 1.9, 0], [0, 1.2, 0], [0, 0.4, 0], [0, -0.3, 0], [-0.2, -0.92, 0], [-0.75, -1.2, 0], [-1.3, -0.92, 0], [-1.5, -0.35, 0], [-1.47, 0.3, 0]];
function hook(m = "coral", line = 7) {
  const k = mat(m, 0.24, 0.8);
  const o = [tube(HOOK, 0.17, k, [1, 1, 1, 1, 1.06, 1.1, 1.05, 0.85, 0.12]), tube([[-1.5, -0.12, 0], [-1.33, -0.3, 0], [-1.13, -0.5, 0]], 0.13, k, [1, 0.75, 0.15]), torus([0, 2.1, 0], 0.25, 0.095, k)];
  if (line) o.push(tube([[0, 2.32, 0], [0, 2.32 + line / 2, 0], [0, 2.32 + line, 0]], 0.035, mat("white", 0.5)));
  return o;
}
function ad() {
  const b = (x, y, w, h, m, d = 0.06, z = 0.09, r = 0.03) => box([x, y, z], [w, h, d], m, r);
  return [box([0, 0, 0], [2.5, 3.2, 0.13], mat("paper", 0.6, 0.05), 0.06), b(-0.72, 1.05, 0.66, 0.66, "cobalt", 0.14, 0.1, 0.07), b(0.4, 1.22, 1.16, 0.2, "ink"), b(0.24, 0.9, 0.84, 0.13, "grey"),
    ball([-0.72, 1.16, 0.2], 0.125, "white", [1, 1, 0.8]), ball([-0.72, 0.89, 0.17], 0.2, "white", [1, 0.62, 0.5]),
    [2.0, 1.72, 1.92].map((w, i) => b(-(2 - w) / 2, 0.42 - i * 0.26, w, 0.12, "grey")),
    b(0, -0.52, 2, 0.36, "sun", 0.12, 0.1, 0.055), b(-0.38, -0.52, 0.88, 0.1, "ink", 0.05, 0.16, 0.02), b(0, -1.12, 2, 0.5, "coral", 0.2, 0.12, 0.095), b(0, -1.12, 0.92, 0.11, "white", 0.06, 0.22, 0.02)];
}
function fish(color = "sun", mood = "happy") {
  const finM = mood === "sad" ? "cobalt" : { sun: "coral", coral: "sun" }[color], belly = new T.Color(C[{ sun: "cream", coral: "blush" }[color]]), top = new T.Color(C[color]);
  const g = new T.SphereGeometry(1, 128, 96), p = g.attributes.position, c = new T.Color(), tw = 1024, th = 512, px = new Uint8Array(tw * th * 4);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), taper = 1 - 0.2 * Math.max(0, -x) ** 1.5;
    p.setXYZ(i, x * 1.2, y * 0.95 * taper, z * 0.74 * taper); }
  g.computeVertexNormals();
  for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) { // belly colour, painted on the sphere's own texture map
    const a = ((i + 0.5) / tw) * 2 * Math.PI, b = (1 - (j + 0.5) / th) * Math.PI, x = -Math.cos(a) * Math.sin(b), y = Math.cos(b);
    c.copy(top).lerp(belly, T.MathUtils.smoothstep(-y + 0.14 * x, 0.32, 0.38)).convertLinearToSRGB(); px.set([c.r * 255, c.g * 255, c.b * 255, 255], (j * tw + i) * 4); }
  const map = new T.DataTexture(px, tw, th); map.colorSpace = T.SRGBColorSpace; map.minFilter = map.magFilter = T.LinearFilter; map.wrapS = T.RepeatWrapping; map.needsUpdate = true;
  const skin = new T.MeshPhysicalMaterial({ map, roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.2 });
  const o = [M(g, skin), fin([[-0.95, 0.16], [-1.45, 0.62], [-1.95, 0.86], [-1.86, 0.4], [-1.66, 0], [-1.86, -0.4], [-1.95, -0.86], [-1.45, -0.62], [-0.95, -0.16]], finM), fin([[0.5, 0.72], [0.3, 1.16], [-0.2, 1.36], [-0.5, 1.2], [-0.42, 0.95], [-0.55, 0.68]], finM), fin([[0.1, -0.8], [-0.15, -1.2], [-0.5, -1.22], [-0.45, -0.75]], finM, 0.08)];
  const side = fin([[0.1, 0.12], [-0.3, 0.2], [-0.72, 0.02], [-0.62, -0.26], [-0.2, -0.3], [0.08, -0.12]], finM, 0.05, 0.06); side.position.set(-0.1, -0.16, 0.76); side.rotation.set(0.1, -0.45, mood === "happy" ? 0 : 0.35); o.push(side);
  o.push(ball([0.56, 0.24, 0.56], 0.29, mat("white", 0.15, 1), [1, 1, 0.75]), mood === "happy" ? ball([0.66, 0.26, 0.71], 0.165, mat("ink", 0.08, 1), [1, 1, 0.6]) : ball([0.66, 0.25, 0.745], 0.105, mat("ink", 0.08, 1), [1, 1, 0.5]), ball(mood === "happy" ? [0.72, 0.34, 0.8] : [0.7, 0.3, 0.8], mood === "happy" ? 0.055 : 0.036, mat("white", 0.2), [1, 1, 0.5]));
  const on = (x, y, k = 1.0) => [x, y, 0.74 * k * Math.sqrt(Math.max(0, 1 - (x / 1.2) ** 2 - (y / 0.95) ** 2))];
  if (mood === "happy") o.push(tube([on(0.72, -0.2), on(0.85, -0.3), on(0.98, -0.28), on(1.06, -0.16)], 0.042, "ink"));
  else { const [x, y, z] = on(0.9, -0.3), k = mat("sky", 0.1, 1);
    o.push(ball([x, y, z], 0.1, "ink", [0.75, 1.15, 0.5]), tube([[0.24, 0.62, 0.66], [0.4, 0.75, 0.58], [0.62, 0.84, 0.48]], 0.05, "ink"), ball([-0.12, 0.52, 0.72], 0.1, k), tube([[-0.12, 0.54, 0.72], [-0.12, 0.66, 0.7], [-0.12, 0.78, 0.66]], 0.09, k, [1, 0.6, 0.08])); }
  return o;
}
function lifering() {
  const R = 1.35, r = 0.5, o = [torus([0, 0, 0], R, r, mat("coral", 0.32, 0.6))], ring = (a, k) => [(R + r * k) * Math.cos(a), (R + r * k) * Math.sin(a), 0];
  for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2;
    o.push(M(new T.TorusGeometry(R, r * 1.035, 48, 60, 0.62), mat("white", 0.35, 0.5), [0, 0, 0], [0, 0, a - 0.31]));
    o.push(tube([[0, 1.0], [0.2, 1.2], [0.5, 1.36], [0.785, 1.4], [1.07, 1.36], [1.37, 1.2], [1.571, 1.0]].map(([t, g]) => ring(a + t, g)), 0.075, mat("sun", 0.55))); }
  return o;
}
function bobber() {
  const h = (a, m) => M(new T.SphereGeometry(1.3, 96, 48, 0, Math.PI * 2, a, Math.PI / 2), mat(m, 0.24, 0.8));
  return [h(0, "coral"), h(Math.PI / 2, "white"), torus([0, 0, 0], 1.295, 0.085, "ink", [Math.PI / 2, 0, 0]), cyl([0, 1.5, 0], 0.22, 0.62, "cobalt"), ball([0, 1.9, 0], 0.27, "cobalt"), cyl([0, -1.44, 0], 0.15, 0.5, "cobalt")];
}
function magnifier() {
  const at = (t) => [0.707 * t, -0.707 * t, 0];
  return [torus([0, 0, 0], 1.15, 0.2, mat("cobalt", 0.24, 0.8)), cyl([0, 0, 0], 1.12, 0.1, mat("ice", 0.08, 1), [Math.PI / 2, 0, 0]),
    box([-0.1, 0.42, 0.1], [1.05, 0.15, 0.06], "grey", 0.028), box([0, 0.03, 0.12], [1.5, 0.34, 0.12], "sun", 0.055), box([0, 0.03, 0.2], [1.05, 0.13, 0.05], "ink", 0.022), box([-0.18, -0.36, 0.1], [0.9, 0.15, 0.06], "grey", 0.028),
    tube([at(1.25), at(1.45), at(1.7)], 0.15, mat("steel", 0.2, 1)), tube([at(1.55), at(1.9), at(2.4), at(2.95)], 0.27, mat("coral", 0.3, 0.6), [0.9, 1.05, 1, 1.05])];
}
/** Four satin ribbons with stitched hems, one behind the other: the sea. */
function waves() {
  const W = 26, n = 520, o = [];
  for (const [top, hem, z, y, amp, L, ph] of [["ice", "white", -5, 0.75, 0.34, 6.5, 0.4], ["sky", "ice", -3.4, 0.1, 0.4, 5.6, 2.4], ["cobalt", "sky", -1.7, -0.62, 0.44, 6.1, 0.2], ["deep", "cobalt", 0, -1.45, 0.4, 5.2, 1.7]]) {
    const h = (x) => y + amp * Math.sin((x * 2 * Math.PI) / L + ph) + 0.14 * Math.sin(x * 1.25 + ph), bulge = (x) => 0.55 * Math.cos((x * 2 * Math.PI) / L + ph);
    const g = new T.PlaneGeometry(W, 1, n, 24), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = 0.5 - p.getY(i); p.setXYZ(i, x + 0.12 * t * Math.sin(x), h(x) - t * 3.6, z + bulge(x) * t * 1.1 + 0.35 * Math.sin(t * Math.PI * 0.8)); }
    g.computeVertexNormals(); o.push(M(g, mat(top, 0.46, 0.18)));
    const line = (d, r, m) => tube(Array.from({ length: 131 }, (_, i) => { const x = -W / 2 + (W * i) / 130; return [x, h(x) - d, z + bulge(x) * (d / 3.6) * 1.1 + 0.35 * Math.sin((d / 3.6) * Math.PI * 0.8) + 0.02]; }), r, m, undefined, 900);
    o.push(line(0, 0.055, top), line(0.24, 0.026, mat(hem, 0.5)));
  }
  return o;
}

const rad = (d) => (d * Math.PI) / 180;
const [objects, view, at, aspect] = {
  bait: () => [[group(hook(), [0.62, 1.55, -0.62], [0, rad(42), 0]), group(ad(), [0, -0.62, 0], [0, 0, rad(5)], 1.12)], 7.2, [0, 0.75], 0.62],
  hook: () => [[group(hook("cobalt"), [0.62, 0, 0], [0, rad(18), 0], 1.2), group([cyl([0, 0, 0], 0.62, 0.17, mat("sun", 0.2, 0.9), [Math.PI / 2, 0, 0]), torus([0, 0, 0.09], 0.47, 0.035, "sun"), ...[[[-0.29, 0.25], [-0.29, 0], [-0.29, -0.25]], [[-0.29, 0.25], [-0.14, 0.25], [-0.05, 0.14], [-0.14, 0.02], [-0.29, 0.02]], [[-0.29, 0.02], [-0.11, 0.02], [0, -0.115], [-0.11, -0.25], [-0.29, -0.25]], [[0.13, 0.08], [0.13, -0.08], [0.13, -0.25]], [[0.13, -0.05], [0.19, 0.05], [0.31, 0.06]]].map((l) => tube(l.map(([x, y]) => [x, y, 0.1]), 0.042, "ink"))], [-0.3, -0.42, 0.1], [0, rad(-22), rad(-10)])], 5.4, [0, 0.5], 0.85],
  lifering: () => [[group(lifering(), [0, 0, 0], [rad(-12), rad(-26), rad(8)])], 4.9, [0, 0], 1],
  bobber: () => [[group(bobber(), [0, 0, 0], [rad(14), 0, rad(-17)])], 4.9, [0.1, 0.15], 1],
  magnifier: () => [[group(magnifier(), [-0.7, 0.7, 0], [rad(-6), rad(-16), 0])], 5.4, [0, 0], 1],
  "fish-sun": () => [[group(fish("sun"), [0.3, 0, 0], [rad(4), rad(-14), rad(6)])], 4.1, [0, 0], 1],
  "fish-coral": () => [[group(fish("coral"), [0.3, 0, 0], [rad(4), rad(-20), rad(3)])], 4.1, [0, 0], 1],
  "fish-worried": () => [[group(fish("sun", "sad"), [0.3, 0, 0], [rad(4), rad(-14), rad(-6)])], 4.1, [0, 0], 1],
  ad: () => [[group(ad(), [0, 0, 0], [rad(-8), rad(-26), rad(6)])], 4.4, [0, 0], 0.9],
  waves: () => [[group(waves())], 4.7, [0, -0.35], 4.2],
}[name]();
scene.add(...objects);

// Light comes from a painted studio: soft boxes on a pale sky.
const ew = 512, eh = 256, sky = new Float32Array(ew * eh * 4);
const boxes = [[-0.55, 0.62, 0.5, 8.5, [1, 0.97, 0.92]], [0.95, 0.25, 0.4, 3.2, [0.9, 0.95, 1]], [2.9, 0.6, 0.5, 6, [1, 1, 1]], [-1.7, 0.1, 0.35, 2, [0.85, 0.92, 1]]].map(([az, el, r, e, c]) => ({ d: V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), r, e, c }));
for (let j = 0; j < eh; j++) for (let i = 0; i < ew; i++) {
  const el = ((j + 0.5) / eh - 0.5) * Math.PI, az = ((i + 0.5) / ew - 0.5) * 2 * Math.PI, d = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), k = Math.max(0.36, 0.47 + 0.33 * Math.sin(el));
  const c = [k * 0.95, k * 0.98, k * 1.06]; for (const b of boxes) { const f = T.MathUtils.smoothstep(d.dot(b.d), Math.cos(b.r), Math.cos(b.r * 0.72)); for (let n = 0; n < 3; n++) c[n] += b.e * b.c[n] * f; }
  sky.set([...c, 1], (j * ew + i) * 4);
}
const env = new T.DataTexture(sky, ew, eh, T.RGBAFormat, T.FloatType); env.mapping = T.EquirectangularReflectionMapping; env.minFilter = env.magFilter = T.LinearFilter; env.wrapS = T.RepeatWrapping; env.needsUpdate = true;
scene.environment = env; scene.environmentIntensity = +(q.get("light") ?? 0.95);

const w = Math.round(aspect < 1 ? size * aspect : size), h = Math.round(aspect > 1 ? size / aspect : size), D = 26;
const cam = new T.PerspectiveCamera((2 * Math.atan(view / 2 / D) * 180) / Math.PI, w / h, 1, 100); const up = name === "waves" ? 3.4 : 2.2; cam.position.set(at[0], at[1] + up, D); cam.lookAt(at[0], at[1], 0); cam.updateMatrixWorld();
const gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); gl.setSize(w, h); gl.setClearAlpha(0); gl.toneMapping = T.NeutralToneMapping; document.body.append(gl.domElement);
const info = gl.getContext().getExtension("WEBGL_debug_renderer_info"); window.gpu = info && gl.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL);
if (q.get("fast")) { gl.render(scene, cam); window.done = true; } else {
  const pt = new WebGLPathTracer(gl); pt.bounces = 6; pt.renderDelay = 0; pt.fadeDuration = 0; pt.minSamples = 1; pt.rasterizeScene = false; pt.dynamicLowRes = false; pt.tiles.set(+(q.get("tiles") ?? 1), 1); pt.filterGlossyFactor = 0.3; pt.setScene(scene, cam); pt.renderSample();
  const step = () => { if (pt.isCompiling) { pt.renderSample(); if (!pt.isCompiling) pt.reset(); return requestAnimationFrame(step); } for (let i = 0; i < +(q.get("per") ?? 3); i++) pt.renderSample(); window.count = pt.samples; pt.samples < samples ? requestAnimationFrame(step) : (window.done = true); }; step();
}
window.png = () => gl.domElement.toDataURL("image/png");
