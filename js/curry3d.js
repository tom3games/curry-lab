// カレーの3D。レシピと味の計算結果（sim.analyze）から毎回組み立てる（固定の画像は使わない）
// 皿 → ご飯 → ルー（高さの面）→ 具材（種類ごとに形と色を作り分けて並べる）→ トッピング → 湯気
// 同じレシピ・同じ visualSeed なら同じ見た目になる（乱数は種つき）
import * as THREE from 'three'
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import * as D from './db.js?v=4'
import { rng } from './sim.js?v=4'

const V3 = THREE.Vector3, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// ---------- ノイズ ----------
function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295 }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf)
  const c = (a, b, d) => hash3(xi + a, yi + b, zi + d)
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1
}
const fbm = (x, y, z, o = 3) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f, z * f); f *= 2.03; a *= 0.5 } return s }

// ---------- 形の部品 ----------
function smooth(g) { g.deleteAttribute('normal'); g.deleteAttribute('uv'); const m = mergeVertices(g, 1e-5); m.computeVertexNormals(); return m }
function rbox(w, h, d, r, seg = 3) {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2), p = g.attributes.position, v = new V3()
  const ix = w / 2 - r, iy = h / 2 - r, iz = d / 2 - r
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const c = new V3(clamp(v.x, -ix, ix), clamp(v.y, -iy, iy), clamp(v.z, -iz, iz)); const dl = v.clone().sub(c)
    if (dl.lengthSq() > 1e-12) dl.setLength(r); p.setXYZ(i, c.x + dl.x, c.y + dl.y, c.z + dl.z)
  }
  return smooth(g)
}
function displace(g, amp, freq, seed = 0, ridged = false) {
  const p = g.attributes.position, n = g.attributes.normal, v = new V3(), nn = new V3(), dvals = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i)
    let d = fbm(v.x * freq + seed, v.y * freq + seed * 0.7, v.z * freq - seed, 3)
    if (ridged) d = (1 - Math.abs(d) * 2.2) * 0.6
    dvals[i] = d; v.addScaledVector(nn, d * amp); p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals(); g.userData.d = dvals; return g
}
function paint(g, fn) {
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), v = new V3(), nn = new V3()
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i); const k = fn(v, nn, i, g.userData.d ? g.userData.d[i] : 0); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2] }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g
}
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const shade = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
// 色は sRGB で書き、頂点色は linear で入れる
const lin = c => c.map(x => Math.pow(x, 2.2))
function merge(list) { const gs = list.map(g => { const x = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'color'].includes(k)) x.deleteAttribute(k); return x }); return mergeGeometries(gs) }

// ---------- 食材の形（種類ごとに作り分ける。色付きの球や箱にしない） ----------
// s は1切れの大きさ（m）。c は煮崩れ（0〜1）。opt.sear 焼き目、opt.roux ルーの色（表面が少し染まる）
function piece(vis, s, c, opt, R) {
  const sd = R() * 50, roux = opt.roux, stain = (col, k = 0.22) => mix3(col, roux, k)
  let g
  switch (vis) {
    case 'beef': case 'lamb': {
      g = displace(rbox(s * 1.1, s * 0.78, s * 0.9, s * 0.18), s * 0.12, 30 / s * 0.012, sd)
      const meat = vis === 'lamb' ? [0.46, 0.24, 0.17] : [0.42, 0.24, 0.15], crust = [0.24, 0.13, 0.07], fat = [0.86, 0.74, 0.6]
      paint(g, (v, n, i, d) => { let col = mix3(meat, crust, opt.sear ? sstep(0.2, 0.9, n.y + d) * 0.8 : 0.15); if (fbm(v.x / s * 3, v.y / s * 3, v.z / s * 3 + sd) > 0.38) col = mix3(col, fat, 0.7); return lin(stain(col, 0.28)) })
      break
    }
    case 'suji': {
      g = displace(rbox(s * 1.5, s * 0.5, s * 0.62, s * 0.2), s * 0.16, 26 / s * 0.012, sd)
      paint(g, (v, n, i, d) => { const t = fbm(v.x / s * 4 + sd, v.y / s * 2, v.z / s * 4); return lin(stain(t > 0.05 ? [0.78, 0.66, 0.5] : [0.4, 0.24, 0.14], 0.3)) })
      g.userData.gloss = 1; break
    }
    case 'wagyu': {
      g = displace(rbox(s * 1.25, s * 0.42, s * 0.95, s * 0.08), s * 0.05, 18 / s * 0.012, sd)
      paint(g, (v, n) => { const m = Math.abs(fbm(v.x / s * 6 + sd, v.y / s * 6, v.z / s * 6)) < 0.08; let col = m ? [0.95, 0.88, 0.84] : [0.78, 0.33, 0.32]; if (Math.abs(n.y) < 0.6 || opt.sear && n.y > 0.5) col = mix3(col, [0.36, 0.18, 0.1], c > 0.3 ? 0.9 : 0.55); return lin(col) })
      break
    }
    case 'pork': {
      g = displace(rbox(s * 1.05, s * 0.72, s * 0.85, s * 0.18), s * 0.1, 26 / s * 0.012, sd)
      paint(g, (v, n) => lin(stain(v.y > s * 0.2 ? [0.93, 0.86, 0.74] : [0.78, 0.6, 0.47], 0.3)))
      break
    }
    case 'belly': {
      g = displace(rbox(s * 1.3, s * 0.55, s * 0.8, s * 0.12), s * 0.06, 20 / s * 0.012, sd)
      paint(g, v => lin(stain(Math.sin(v.y / s * 18 + sd) > 0.1 ? [0.94, 0.86, 0.75] : [0.7, 0.45, 0.33], 0.25)))
      break
    }
    case 'thigh': {
      g = displace(rbox(s * 1.15, s * 0.6, s * 0.95, s * 0.25), s * 0.14, 22 / s * 0.012, sd)
      paint(g, (v, n) => lin(stain(n.y > 0.45 ? [0.86, 0.66, 0.38] : [0.88, 0.74, 0.58], 0.3))); g.userData.gloss = 1
      break
    }
    case 'breast': {
      g = displace(rbox(s * 1.05, s * 0.75, s * 0.85, s * 0.12), s * 0.05, 14 / s * 0.012, sd)
      paint(g, (v, n) => lin(stain(c > 0.7 ? [0.88, 0.8, 0.68] : [0.95, 0.9, 0.8], 0.22)))
      break
    }
    case 'drum': {
      const body = new THREE.SphereGeometry(s * 0.55, 18, 14); body.scale(1, 0.85, 1.6); body.translate(0, 0, s * 0.25)
      const bone = new THREE.CylinderGeometry(s * 0.12, s * 0.14, s * 0.9, 10); bone.rotateX(Math.PI / 2); bone.translate(0, 0, -s * 0.85)
      const knob = new THREE.SphereGeometry(s * 0.2, 10, 8); knob.translate(0, 0, -s * 1.3)
      g = displace(smooth(merge([body])), s * 0.07, 20 / s * 0.012, sd)
      paint(g, (v, n) => lin(stain(mix3([0.74, 0.48, 0.22], [0.5, 0.28, 0.12], sstep(0.3, 1, n.y)), 0.35)))
      const b2 = paint(merge([bone, knob]), () => lin([0.93, 0.89, 0.8])); g = merge([g, b2]); g.computeVertexNormals(); g.userData.gloss = 1
      break
    }
    case 'sausage': {
      if (opt.cut === 'slice') { g = new THREE.CylinderGeometry(s * 0.42, s * 0.42, s * 0.28, 18); paint(g, (v, n) => lin(Math.abs(n.y) > 0.7 ? [0.86, 0.55, 0.5] : [0.55, 0.26, 0.17])); break }
      const cap = new THREE.CapsuleGeometry(s * 0.32, s * 1.6, 6, 16); cap.rotateZ(Math.PI / 2)
      const p = cap.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + (x * x) * 0.9 / s) } cap.computeVertexNormals()
      g = paint(cap, (v, n) => lin(mix3([0.62, 0.3, 0.2], [0.42, 0.18, 0.1], sstep(0.3, 1, n.y) * 0.6))); g.userData.gloss = 1
      break
    }
    case 'shrimp': {
      const curve = new THREE.CatmullRomCurve3(Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI * 1.05; return new V3(Math.cos(a) * s * 0.75, 0, Math.sin(a) * s * 0.75) }))
      const tube = new THREE.TubeGeometry(curve, 28, s * 0.24, 12, false)
      const p = tube.attributes.position, uv = tube.attributes.uv
      for (let i = 0; i < p.count; i++) { const t = uv.getX(i), k = 0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.15)), cx = Math.cos(t * Math.PI * 1.05) * s * 0.75, cz = Math.sin(t * Math.PI * 1.05) * s * 0.75; p.setX(i, cx + (p.getX(i) - cx) * k); p.setY(i, p.getY(i) * k * 0.9); p.setZ(i, cz + (p.getZ(i) - cz) * k) }
      tube.computeVertexNormals()
      g = paint(tube, (v, n, i) => { const t = uv.getX(i), seg = Math.sin(t * 40) > 0.6; let col = mix3([0.97, 0.9, 0.84], [0.93, 0.42, 0.24], sstep(-0.3, 0.6, n.y + (v.x * v.x + v.z * v.z) / (s * s) - 0.4)); if (seg) col = shade(col, 0.86); return lin(col) })
      const tail = new THREE.ConeGeometry(s * 0.22, s * 0.4, 3); tail.scale(1.6, 0.35, 1); tail.rotateZ(Math.PI / 2); tail.translate(s * 0.88, 0, -s * 0.12)
      g = merge([g, paint(tail, () => lin([0.82, 0.22, 0.12]))]); g.computeVertexNormals(); g.userData.gloss = 1
      break
    }
    case 'squid': {
      g = new THREE.TorusGeometry(s * 0.55, s * 0.17, 10, 26); g.rotateX(Math.PI / 2); g.scale(1, 1, 0.85)
      g = displace(smooth(g), s * 0.03, 20 / s * 0.012, sd)
      paint(g, (v, n) => lin(stain(Math.hypot(v.x, v.z) > s * 0.62 && fbm(v.x / s * 8, 0, v.z / s * 8) > 0.2 ? [0.86, 0.62, 0.6] : [0.97, 0.95, 0.9], 0.15))); g.userData.gloss = 1
      break
    }
    case 'scallop': {
      g = new THREE.CylinderGeometry(s * 0.55, s * 0.6, s * 0.62, 24, 2); g = displace(smooth(g), s * 0.03, 16 / s * 0.012, sd)
      paint(g, (v, n) => lin(n.y > 0.6 ? mix3([0.97, 0.92, 0.8], [0.8, 0.55, 0.28], opt.sear ? 0.7 : 0.15) : [0.96, 0.92, 0.82])); g.userData.gloss = 1
      break
    }
    case 'clam': {
      const sh = new THREE.SphereGeometry(s * 0.6, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2); sh.scale(1, 0.38, 0.8)
      const sh2 = sh.clone(); sh2.rotateX(Math.PI * 0.72); sh2.translate(0, s * 0.12, -s * 0.42)
      const meat = new THREE.SphereGeometry(s * 0.34, 12, 8); meat.scale(1, 0.5, 0.8); meat.translate(0, s * 0.08, 0)
      const shell = paint(merge([sh, sh2]), v => { const r = Math.hypot(v.x, v.z) / s; return lin(Math.sin(r * 22) > 0.2 ? [0.62, 0.58, 0.52] : [0.42, 0.38, 0.36]) })
      g = merge([shell, paint(meat, () => lin([0.9, 0.6, 0.36]))]); g.computeVertexNormals(); g.userData.gloss = 1
      break
    }
    case 'fish': case 'salmon': {
      g = displace(rbox(s * 1.2, s * 0.6, s * 0.85, s * 0.12), s * 0.06, 14 / s * 0.012, sd)
      const base = vis === 'salmon' ? [0.96, 0.52, 0.36] : [0.97, 0.95, 0.9]
      paint(g, (v, n) => { let col = Math.sin((v.x + v.z * 0.4) / s * 16) > 0.75 ? (vis === 'salmon' ? [0.99, 0.86, 0.78] : [0.86, 0.84, 0.78]) : base; if (n.y < -0.5) col = [0.5, 0.48, 0.48]; return lin(stain(col, 0.18)) })
      break
    }
    case 'tofu': { g = rbox(s * 0.95, s * 0.95, s * 0.95, s * 0.06, 2); paint(g, () => lin(stain([0.98, 0.96, 0.9], 0.22))); break }
    case 'chickpea': {
      g = displace(new THREE.IcosahedronGeometry(s * 0.32, 2), s * 0.05, 10 / s * 0.012, sd); paint(g, () => lin([0.86, 0.72, 0.48])); break
    }
    case 'egg': {
      const w = new THREE.SphereGeometry(s * 0.55, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2); w.rotateX(Math.PI); w.scale(1, 1.3, 0.85)
      const y = new THREE.CircleGeometry(s * 0.3, 20); y.rotateX(-Math.PI / 2); y.translate(0, 0.0004, 0)
      const top = new THREE.RingGeometry(s * 0.3, s * 0.55, 24, 1); top.rotateX(-Math.PI / 2); top.scale(1, 1, 0.85)
      g = merge([paint(w, () => lin([0.97, 0.95, 0.9])), paint(top, () => lin([0.98, 0.97, 0.93])), paint(y, () => lin([0.98, 0.74, 0.18]))])
      break
    }
    case 'natto': { g = displace(new THREE.SphereGeometry(s * 0.2, 8, 6), s * 0.02, 10, sd); g.scale(1, 0.8, 1.25); paint(g, () => lin([0.55, 0.36, 0.18])); g.userData.gloss = 1; break }
    case 'soymeat': { g = displace(new THREE.IcosahedronGeometry(s * 0.45, 2), s * 0.15, 30 / s * 0.012, sd, true); paint(g, (v, n, i, d) => lin(stain(mix3([0.62, 0.46, 0.3], [0.4, 0.28, 0.17], clamp(-d, 0, 1)), 0.25))); break }
    case 'mince': { g = displace(new THREE.IcosahedronGeometry(s * 0.5, 1), s * 0.2, 40 / s * 0.012, sd, true); paint(g, () => lin(stain([0.4, 0.25, 0.16], 0.3))); break }
    case 'onion': {
      const fried = opt.onion === 'amber' || opt.onion === 'burnt'
      g = new THREE.CylinderGeometry(s * 0.8, s * 0.8, s * 0.32, 14, 1, true, 0, 1.3); g.rotateX(Math.PI / 2)
      const back = g.clone(); back.scale(0.92, 0.92, 1); g = merge([g, back]); g.computeVertexNormals()
      paint(g, () => lin(fried ? (opt.onion === 'burnt' ? [0.25, 0.14, 0.08] : [0.66, 0.42, 0.2]) : stain([0.93, 0.9, 0.75], 0.25))); g.userData.trans = 1
      break
    }
    case 'carrot': {
      if (opt.cut === 'small') { g = rbox(s * 0.7, s * 0.7, s * 0.7, s * 0.08, 2) }
      else { g = new THREE.CylinderGeometry(s * 0.42, s * 0.5, s * 0.9, 5, 1); g.rotateZ(0.5 + R() * 0.6); g = smooth(g) }
      g = displace(g, s * 0.03 * (1 + c * 2), 10 / s * 0.012, sd)
      paint(g, v => lin(stain(Math.hypot(v.x, v.z) < s * 0.18 ? [0.98, 0.62, 0.3] : [0.95, 0.46, 0.13], 0.2)))
      break
    }
    case 'potato': {
      g = displace(rbox(s, s * 0.82, s * 0.9, s * (0.2 + c * 0.25)), s * (0.08 + c * 0.12), 16 / s * 0.012, sd)
      paint(g, (v, n, i, d) => lin(stain(mix3([0.95, 0.86, 0.56], [0.86, 0.7, 0.42], clamp(d * 2 + c * 0.4, 0, 1)), 0.25 + c * 0.25)))
      break
    }
    case 'tomato': {
      g = new THREE.SphereGeometry(s * 0.6, 16, 10, 0, Math.PI * 0.6); g = merge([g, new THREE.CircleGeometry(s * 0.6, 12, 0, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI / 2).rotateY(0)]); g.computeVertexNormals()
      paint(g, (v, n) => lin(Math.hypot(v.x, v.y, v.z) < s * 0.5 ? [0.98, 0.5, 0.3] : [0.86, 0.14, 0.08])); g.userData.gloss = 1
      break
    }
    case 'eggplant': {
      g = new THREE.CylinderGeometry(s * 0.55, s * 0.55, s * 0.4, 18, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2)
      paint(g, (v, n) => lin(Math.abs(n.z) > 0.7 || n.x < -0.5 ? stain([0.88, 0.82, 0.6], 0.35) : [0.26, 0.11, 0.26])); g.userData.gloss = 1
      break
    }
    case 'gpepper': case 'paprika': {
      g = new THREE.CylinderGeometry(s * 0.6, s * 0.6, s * 0.45, 12, 1, true, 0, 1.4); const in2 = g.clone(); in2.scale(0.9, 1, 0.9); g = merge([g, in2]); g.computeVertexNormals()
      const col = vis === 'gpepper' ? [0.2, 0.5, 0.12] : (sd > 25 ? [0.92, 0.18, 0.08] : [0.98, 0.76, 0.1])
      paint(g, () => lin(col)); g.userData.gloss = 1
      break
    }
    case 'spinach': {
      g = new THREE.PlaneGeometry(s * 1.4, s * 1.1, 6, 5); g.rotateX(-Math.PI / 2); const p = g.attributes.position
      for (let i = 0; i < p.count; i++) p.setY(i, fbm(p.getX(i) / s * 2 + sd, 0, p.getZ(i) / s * 2) * s * 0.35)
      g.computeVertexNormals(); paint(g, () => lin([0.12, 0.3, 0.08])); g.userData.side = 1
      break
    }
    case 'broccoli': {
      const parts = [new THREE.CylinderGeometry(s * 0.15, s * 0.2, s * 0.6, 8).translate(0, -s * 0.2, 0)]
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, r = i ? s * 0.28 : 0; parts.push(new THREE.SphereGeometry(s * 0.22, 8, 6).translate(Math.cos(a) * r, s * 0.18 + (i ? 0 : s * 0.08), Math.sin(a) * r)) }
      g = displace(smooth(merge(parts)), s * 0.04, 60 / s * 0.012, sd)
      paint(g, (v, n, i, d) => lin(v.y < 0 ? [0.55, 0.68, 0.32] : mix3([0.2, 0.42, 0.13], [0.12, 0.3, 0.08], clamp(-d * 3, 0, 1))))
      break
    }
    case 'pumpkin': {
      g = new THREE.CylinderGeometry(s * 0.7, s * 0.7, s * 0.6, 10, 1, false, 0, 1.2); g.rotateX(Math.PI / 2)
      g = displace(smooth(g), s * 0.03 * (1 + c * 2), 10 / s * 0.012, sd)
      paint(g, (v, n) => lin(Math.hypot(v.x, v.y) > s * 0.62 ? [0.2, 0.3, 0.12] : stain([0.98, 0.66, 0.16], 0.2)))
      break
    }
    case 'lotus': {
      const sh = new THREE.Shape(); sh.absarc(0, 0, s * 0.6, 0, Math.PI * 2, false)
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, h = new THREE.Path(); h.absarc(Math.cos(a) * s * 0.36, Math.sin(a) * s * 0.36, s * 0.1, 0, Math.PI * 2, true); sh.holes.push(h) }
      const ch = new THREE.Path(); ch.absarc(0, 0, s * 0.1, 0, Math.PI * 2, true); sh.holes.push(ch)
      g = new THREE.ExtrudeGeometry(sh, { depth: s * 0.18, bevelEnabled: true, bevelThickness: s * 0.03, bevelSize: s * 0.02, bevelSegments: 1, curveSegments: 18 }); g.rotateX(-Math.PI / 2)
      paint(g, () => lin(stain([0.94, 0.9, 0.78], 0.25)))
      break
    }
    case 'okra': {
      const sh = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2, r = (i % 2 ? 0.36 : 0.5) * s; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
      const len = opt.cut === 'slice' ? s * 0.25 : s * 2.2
      g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.computeVertexNormals()
      paint(g, (v, n) => lin(Math.abs(n.y) > 0.8 && opt.cut === 'slice' ? (Math.hypot(v.x, v.z) < s * 0.2 && fbm(v.x / s * 9, 0, v.z / s * 9) > 0 ? [0.95, 0.95, 0.85] : [0.62, 0.78, 0.45]) : [0.25, 0.5, 0.16]))
      break
    }
    case 'corn': {
      const parts = []; for (let i = 0; i < 6; i++) parts.push(rbox(s * 0.28, s * 0.24, s * 0.26, s * 0.08, 1).translate((i % 3) * s * 0.29 - s * 0.29, 0, Math.floor(i / 3) * s * 0.27))
      g = paint(merge(parts), () => lin([0.99, 0.82, 0.2])); g.computeVertexNormals(); g.userData.gloss = 1
      break
    }
    case 'mushroom': {
      if (opt.cut === 'slice') {
        const sh = new THREE.Shape(); sh.moveTo(-s * 0.15, -s * 0.5); sh.lineTo(-s * 0.15, 0); sh.bezierCurveTo(-s * 0.7, 0, -s * 0.7, s * 0.55, 0, s * 0.55); sh.bezierCurveTo(s * 0.7, s * 0.55, s * 0.7, 0, s * 0.15, 0); sh.lineTo(s * 0.15, -s * 0.5); sh.lineTo(-s * 0.15, -s * 0.5)
        g = new THREE.ExtrudeGeometry(sh, { depth: s * 0.12, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.computeVertexNormals()
        paint(g, (v, n) => lin(stain(Math.abs(n.y) > 0.8 ? [0.93, 0.88, 0.78] : [0.8, 0.68, 0.52], 0.2)))
      } else {
        const cap = new THREE.SphereGeometry(s * 0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.75, 1)
        const st = new THREE.CylinderGeometry(s * 0.18, s * 0.2, s * 0.4, 10).translate(0, -s * 0.18, 0)
        g = merge([paint(cap, () => lin(stain([0.86, 0.78, 0.66], 0.25))), paint(st, () => lin([0.92, 0.88, 0.8]))]); g.computeVertexNormals()
      }
      break
    }
    case 'shimeji': {
      const parts = []; for (let i = 0; i < 3; i++) { const a = i * 2.1, x = Math.cos(a) * s * 0.18, z = Math.sin(a) * s * 0.18, h = s * (0.8 + i * 0.15); parts.push(paint(new THREE.CylinderGeometry(s * 0.06, s * 0.08, h, 6).translate(x, h / 2 - s * 0.4, z), () => lin([0.93, 0.9, 0.84]))); parts.push(paint(new THREE.SphereGeometry(s * 0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1).translate(x, h - s * 0.4, z), () => lin([0.5, 0.38, 0.28]))) }
      g = merge(parts); g.computeVertexNormals()
      break
    }
    case 'garlic': { g = new THREE.SphereGeometry(s * 0.3, 12, 8); g.scale(0.8, 0.7, 1.3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setX(i, p.getX(i) * (1 - p.getZ(i) / (s * 0.5))); g.computeVertexNormals(); paint(g, () => lin(stain([0.96, 0.92, 0.78], 0.15))); break }
    case 'ginger': { g = rbox(s * 0.8, s * 0.08, s * 0.35, s * 0.03, 1); paint(g, () => lin([0.95, 0.85, 0.55])); break }
    case 'apple': {
      g = new THREE.CylinderGeometry(s * 0.55, s * 0.55, s * 0.5, 12, 1, false, 0, 1.1); g.rotateX(Math.PI / 2)
      paint(g, (v, n) => lin(Math.hypot(v.x, v.y) > s * 0.5 ? [0.75, 0.1, 0.1] : stain([0.98, 0.94, 0.78], 0.2)))
      break
    }
    case 'banana': { g = new THREE.CylinderGeometry(s * 0.42, s * 0.42, s * 0.22, 18); paint(g, v => lin(Math.hypot(v.x, v.z) < s * 0.1 ? [0.75, 0.62, 0.4] : stain([0.98, 0.92, 0.7], 0.2))); break }
    default: g = new THREE.IcosahedronGeometry(s * 0.4, 1); paint(g, () => [0.5, 0.4, 0.3])
  }
  return g
}

// トッピング（1個分の形）
function topping(vis, R, opt) {
  const sd = R() * 50
  const crumb = (g, base, dark, s) => { displace(g, s * 0.07, 3.2 / s * 0.06, sd, true); return paint(g, (v, n, i, d) => lin(mix3(base, dark, clamp(-d * 1.6 + (fbm(v.x * 400, v.y * 400, v.z * 400) > 0.35 ? 0.4 : 0), 0, 1)))) }
  let g, gloss = 0
  switch (vis) {
    case 'katsu': case 'ckatsu': {
      const meat = vis === 'katsu' ? [0.95, 0.88, 0.8] : [0.97, 0.94, 0.88], gold = vis === 'katsu' ? [0.84, 0.56, 0.24] : [0.9, 0.66, 0.3], parts = []
      for (let i = 0; i < 5; i++) {
        let s = rbox(0.019, 0.015, 0.062, 0.004, 3); s = displace(s, 0.0012, 140, sd + i, true)
        paint(s, (v, n, j, d) => Math.abs(n.x) > 0.75 && Math.abs(v.x) > 0.006 ? lin(mix3(meat, [0.86, 0.66, 0.4], clamp(Math.abs(v.y) / 0.0075 - 0.6, 0, 1))) : lin(mix3(gold, [0.58, 0.32, 0.12], clamp(-d * 2 + (fbm(v.x * 700, v.y * 700, v.z * 700) > 0.3 ? 0.5 : 0), 0, 1))))
        s.translate((i - 2) * 0.0198, 0, 0); s.rotateZ((i - 2) * 0.025); parts.push(s)
      }
      g = merge(parts); g.computeVertexNormals(); g.userData.h = 0.016; g.userData.r = 0.05; break
    }
    case 'menchi': { g = new THREE.CylinderGeometry(0.03, 0.032, 0.02, 20, 2); g = smooth(g); g.scale(1, 1, 0.8); g = crumb(g, [0.62, 0.38, 0.16], [0.34, 0.18, 0.07], 0.03); g.userData.h = 0.02; g.userData.r = 0.032; break }
    case 'karaage': { g = smooth(new THREE.IcosahedronGeometry(0.0155, 3)); g.scale(1.15, 0.8, 1); g = displace(g, 0.0042, 90, sd, true); paint(g, (v, n, i, d) => lin(mix3([0.78, 0.48, 0.18], [0.4, 0.2, 0.07], clamp(-d * 1.8 + 0.1, 0, 1)))); g.userData.h = 0.024; g.userData.r = 0.017; break }
    case 'ebifry': {
      const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.011 * Math.sin(Math.PI * Math.min(1, t * 1.08)) * (1 - t * 0.35) + 0.0005, t * 0.075 - 0.0375)) }
      g = smooth(new THREE.LatheGeometry(pts, 14)); g = crumb(g, [0.86, 0.6, 0.26], [0.55, 0.32, 0.1], 0.012); g.rotateZ(Math.PI / 2)
      const tail = new THREE.ConeGeometry(0.009, 0.018, 4); tail.scale(1.6, 1, 0.4); tail.rotateZ(Math.PI / 2); tail.translate(0.046, 0, 0)
      g = merge([g, paint(tail, () => lin([0.85, 0.22, 0.1]))]); g.computeVertexNormals(); g.userData.h = 0.02; g.userData.r = 0.045; break
    }
    case 'hamburg': { g = new THREE.SphereGeometry(0.034, 24, 12); g.scale(1, 0.42, 0.78); g = displace(g, 0.0012, 160, sd); paint(g, (v, n) => lin(mix3([0.42, 0.24, 0.13], [0.2, 0.1, 0.05], n.y > 0.7 ? (Math.sin(v.x * 400) > 0.7 ? 1 : 0.3) : 0.1))); gloss = 1; g.userData.h = 0.026; g.userData.r = 0.034; break }
    case 'steak': case 'wagyu_t': {
      const parts = []
      for (let i = 0; i < 5; i++) { let s = rbox(0.011, 0.012, 0.05, 0.002, 2); paint(s, (v, n) => { const m = vis === 'wagyu_t' && Math.abs(fbm(v.x * 900 + i, v.y * 900, v.z * 900)) < 0.07; return lin(Math.abs(n.x) > 0.7 ? (m ? [0.95, 0.85, 0.8] : mix3([0.86, 0.36, 0.36], [0.45, 0.22, 0.14], clamp(Math.abs(v.y) / 0.006 - 0.5, 0, 1))) : [0.33, 0.17, 0.09]) }); s.rotateY(0.25); s.translate((i - 2) * 0.012, 0, (i - 2) * 0.004); parts.push(s) }
      g = merge(parts); g.computeVertexNormals(); gloss = 1; g.userData.h = 0.013; g.userData.r = 0.035; break
    }
    case 'wsausage': { g = piece('sausage', 0.024, 0, { cut: 'whole' }, R); g.userData.h = 0.016; g.userData.r = 0.03; gloss = 1; break }
    case 'friedegg': {
      const sh = new THREE.Shape(); for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2, r = 0.034 * (1 + fbm(Math.cos(a) * 3 + sd, Math.sin(a) * 3, 0) * 0.35); i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
      const wht = new THREE.ExtrudeGeometry(sh, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.002, bevelSegments: 2 }); wht.rotateX(-Math.PI / 2)
      paint(wht, v => { const r = Math.hypot(v.x, v.z); return lin(r > 0.028 ? [0.72, 0.5, 0.26] : [0.99, 0.98, 0.95]) })
      const yolk = new THREE.SphereGeometry(0.012, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2); yolk.scale(1, 0.62, 1); yolk.translate(0.004, 0.004, 0.002)
      g = merge([wht, paint(yolk, () => lin([1, 0.66, 0.08]))]); g.computeVertexNormals(); gloss = 1; g.userData.h = 0.011; g.userData.r = 0.036; break
    }
    case 'onsen': { const w = new THREE.SphereGeometry(0.021, 16, 10); w.scale(1, 0.45, 0.9); const y = new THREE.SphereGeometry(0.011, 14, 8); y.scale(1, 0.75, 1); y.translate(0, 0.006, 0); g = merge([paint(w, () => lin([0.97, 0.96, 0.92])), paint(y, () => lin([1, 0.62, 0.1]))]); g.computeVertexNormals(); gloss = 1; g.userData.h = 0.014; g.userData.r = 0.022; break }
    case 'boiledegg': { g = piece('egg', 0.04, 0, {}, R); g.userData.h = 0.016; g.userData.r = 0.022; break }
    case 'natto_t': { const p = []; for (let i = 0; i < 26; i++) { const b = new THREE.SphereGeometry(0.0042, 6, 5); b.scale(1, 0.8, 1.3); b.translate((R() - 0.5) * 0.03, R() * 0.008, (R() - 0.5) * 0.03); p.push(paint(b, () => lin([0.52, 0.34, 0.17]))) } g = merge(p); g.computeVertexNormals(); gloss = 1; g.userData.h = 0.012; g.userData.r = 0.02; g.userData.threads = 1; break }
    case 'fukujin': { const p = []; for (let i = 0; i < 16; i++) { const b = rbox(0.006, 0.0025, 0.009, 0.0009, 1); b.rotateY(R() * 3); b.translate((R() - 0.5) * 0.022, R() * 0.006, (R() - 0.5) * 0.022); p.push(paint(b, () => lin([0.78, 0.12, 0.12]))) } g = merge(p); g.computeVertexNormals(); gloss = 1; g.userData.h = 0.008; g.userData.r = 0.014; break }
    case 'rakkyo': { const p = []; for (let i = 0; i < 3; i++) { const b = new THREE.SphereGeometry(0.0055, 12, 8); b.scale(1, 1.35, 1); b.rotateZ(1.2); b.translate((i - 1) * 0.009, 0.002, (R() - 0.5) * 0.008); p.push(paint(b, () => lin([0.96, 0.95, 0.88]))) } g = merge(p); g.computeVertexNormals(); gloss = 1; g.userData.h = 0.008; g.userData.r = 0.014; break }
    case 'butter_t': { g = rbox(0.016, 0.009, 0.016, 0.003, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0) { p.setX(i, p.getX(i) * 1.25); p.setZ(i, p.getZ(i) * 1.25) } } g.computeVertexNormals(); paint(g, () => lin([1, 0.92, 0.6])); gloss = 1; g.userData.h = 0.008; g.userData.r = 0.011; break }
    case 'mayo_t': { const pts = []; for (let i = 0; i <= 10; i++) pts.push(new V3((i / 10 - 0.5) * 0.07, 0.002, (i % 2 ? 1 : -1) * 0.012)); g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.0022, 6); paint(g, () => lin([0.98, 0.94, 0.78])); gloss = 1; g.userData.h = 0.004; g.userData.r = 0.036; break }
    case 'fries': { const p = []; for (let i = 0; i < 4; i++) { const b = rbox(0.006, 0.006, 0.045, 0.0012, 1); b.rotateY((R() - 0.5) * 1.2); b.translate((i - 1.5) * 0.007, i % 2 * 0.004, 0); p.push(paint(b, (v, n) => lin(Math.abs(n.z) > 0.8 ? [0.98, 0.9, 0.6] : [0.9, 0.66, 0.28]))) } g = merge(p); g.computeVertexNormals(); g.userData.h = 0.01; g.userData.r = 0.025; break }
    case 'avocado': { const p = []; for (let i = 0; i < 4; i++) { const b = new THREE.CylinderGeometry(0.012, 0.012, 0.004, 14, 1, false, 0, Math.PI); b.scale(1, 1, 2.2); b.rotateY((i - 1.5) * 0.22); b.translate((i - 1.5) * 0.008, 0.002 + i * 0.001, 0); p.push(paint(b, v => lin(Math.hypot(v.x, v.z / 2.2) > 0.0105 ? [0.2, 0.32, 0.1] : [0.74, 0.8, 0.36]))) } g = merge(p); g.computeVertexNormals(); gloss = 1; g.userData.h = 0.008; g.userData.r = 0.03; break }
    case 'truffle': { const p = []; for (let i = 0; i < 6; i++) { const b = new THREE.CylinderGeometry(0.009, 0.009, 0.0008, 14); b.rotateX((R() - 0.5) * 0.4); b.translate((R() - 0.5) * 0.03, i * 0.0008, (R() - 0.5) * 0.03); p.push(paint(b, v => lin(fbm(v.x * 900, 0, v.z * 900) > 0.1 ? [0.55, 0.45, 0.36] : [0.14, 0.1, 0.08]))) } g = merge(p); g.computeVertexNormals(); g.userData.h = 0.005; g.userData.r = 0.02; break }
    case 'gold': { const p = []; for (let i = 0; i < 4; i++) { const b = new THREE.PlaneGeometry(0.012, 0.012, 3, 3); const q = b.attributes.position; for (let j = 0; j < q.count; j++) q.setZ(j, (R() - 0.5) * 0.003); b.rotateX(-Math.PI / 2 + (R() - 0.5) * 0.6); b.rotateY(R() * 3); b.translate((R() - 0.5) * 0.02, 0.001 + i * 0.002, (R() - 0.5) * 0.02); p.push(paint(b, () => lin([1, 0.8, 0.3]))) } g = merge(p); g.computeVertexNormals(); g.userData.gold = 1; g.userData.h = 0.006; g.userData.r = 0.014; break }
    case 'negi': { const p = []; for (let i = 0; i < 10; i++) { const b = new THREE.TorusGeometry(0.0035, 0.0011, 4, 10); b.rotateX(Math.PI / 2 + (R() - 0.5) * 0.6); b.translate((R() - 0.5) * 0.026, R() * 0.003, (R() - 0.5) * 0.026); p.push(paint(b, () => lin(R() < 0.5 ? [0.36, 0.62, 0.2] : [0.74, 0.86, 0.5]))) } g = merge(p); g.computeVertexNormals(); g.userData.h = 0.005; g.userData.r = 0.016; break }
    case 'cilantro': { const p = []; for (let i = 0; i < 5; i++) { const b = new THREE.CircleGeometry(0.007, 3); b.scale(1, 1.3, 1); b.rotateX(-Math.PI / 2 + (R() - 0.5) * 0.6); b.rotateY(R() * 6); b.translate((R() - 0.5) * 0.024, 0.002 + R() * 0.004, (R() - 0.5) * 0.024); p.push(paint(b, () => lin([0.22, 0.48, 0.14]))) } g = merge(p); g.computeVertexNormals(); g.userData.h = 0.006; g.userData.r = 0.016; g.userData.side = 1; break }
    case 'parsley': case 'parmesan': case 'fonion': {
      const p = [], cnt = vis === 'parmesan' ? 70 : vis === 'fonion' ? 24 : 40, col = vis === 'parmesan' ? [0.98, 0.95, 0.85] : vis === 'fonion' ? [0.6, 0.36, 0.14] : [0.2, 0.45, 0.12]
      for (let i = 0; i < cnt; i++) { const b = vis === 'fonion' ? displace(new THREE.TorusGeometry(0.0028, 0.001, 3, 6, 4), 0.0006, 500, i) : new THREE.IcosahedronGeometry(vis === 'parmesan' ? 0.0009 : 0.0012, 0); b.translate((R() - 0.5) * 0.06, R() * 0.002, (R() - 0.5) * 0.06); p.push(paint(b, () => lin(shade(col, 0.85 + R() * 0.3)))) }
      g = merge(p); g.computeVertexNormals(); g.userData.h = 0.003; g.userData.r = 0.03; g.userData.sprinkle = 1; break
    }
    default: g = new THREE.SphereGeometry(0.01, 8, 6); paint(g, () => [0.5, 0.5, 0.5])
  }
  g.userData.gloss = g.userData.gloss || gloss
  return g
}

// 高さの面。fn が負を返した点を含む三角形は作らない（皿の外に板が見えないように）
function heightMesh(cx, cz, hw, hh, nx, nz, fn) {
  const pos = [], ok = [], idx = []
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = cx - hw + 2 * hw * i / nx, z = cz - hh + 2 * hh * j / nz, y = fn(x, z); pos.push(x, y < 0 ? 0 : y, z); ok.push(y >= 0) }
  const W = nx + 1
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (ok[a] && ok[c] && ok[b]) idx.push(a, c, b); if (ok[b] && ok[c] && ok[d]) idx.push(b, c, d) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const uv = []; for (let k = 0; k < pos.length; k += 3) uv.push(pos[k] * 6, pos[k + 2] * 6); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals(); return g
}

// ---------- テクスチャ ----------
function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t }
const woodTex = () => canvasTex(1024, 1024, (g, w, h) => {
  g.fillStyle = '#6b4327'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#734a2c' : '#62391f'; g.fillRect(0, i * h / 9, w, h / 9 - 3); g.fillStyle = 'rgba(30,15,6,.55)'; g.fillRect(0, (i + 1) * h / 9 - 3, w, 3) }
  for (let i = 0; i < 900; i++) { const y = Math.random() * h; g.strokeStyle = `rgba(${Math.random() < 0.5 ? '40,20,8' : '150,100,60'},${Math.random() * 0.18})`; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); g.moveTo(0, y); for (let x = 0; x < w; x += 64) g.lineTo(x, y + Math.sin(x * 0.01 + i) * 4); g.stroke() }
})
const riceTex = (col, speck, long) => canvasTex(512, 512, (g, w, h) => {
  const c = col.map(x => Math.round(x * 255)); g.fillStyle = `rgb(${c.map(x => x * 0.82 | 0)})`; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * w, y = Math.random() * h, a = Math.random() * Math.PI, L = long ? 13 : 9, k = 0.86 + Math.random() * 0.22
    g.save(); g.translate(x, y); g.rotate(a); const gr = g.createLinearGradient(0, -3, 0, 3); gr.addColorStop(0, `rgb(${c.map(v => Math.min(255, v * k * 1.08) | 0)})`); gr.addColorStop(1, `rgb(${c.map(v => v * k * 0.8 | 0)})`)
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, L, 3.4, 0, 0, Math.PI * 2); g.fill(); g.restore()
  }
  if (speck) for (let i = 0; i < 500; i++) { g.fillStyle = speck === 1 ? ['#5a2b2b', '#2b1d18', '#8a6a3a'][i % 3] : '#7a4a1e'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 4, 2.6, Math.random() * 3, 0, Math.PI * 2); g.fill() }
})
const speckTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h)
  for (let i = 0; i < 2600; i++) { const k = Math.random(); g.fillStyle = `rgba(${k < 0.5 ? '60,30,10' : k < 0.8 ? '120,60,20' : '20,10,5'},${0.25 + Math.random() * 0.5})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 1.6, 0, Math.PI * 2); g.fill() }
  for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(255,190,80,.18)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 0, Math.PI * 2); g.fill() }
})
const steamTex = () => canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h) })
const naanTex = () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#e9cf98'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const x = Math.random() * w, y = Math.random() * h, r = 3 + Math.random() * 12, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(90,45,15,.85)'); gr.addColorStop(1, 'rgba(150,90,40,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2) } })

// ---------- 本体 ----------
export function createCurryView(canvas, opt = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: !!opt.keep })
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const low = opt.low || (Math.min(screen.width, screen.height) < 500)
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1.6 : 2))
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x2a1d14)
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55
  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 10)
  const key = new THREE.DirectionalLight(0xffe2bf, 2.3); key.position.set(-0.5, 0.9, 0.35); key.castShadow = true
  key.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -0.32, right: 0.32, top: 0.32, bottom: -0.32, near: 0.1, far: 3 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.002
  scene.add(key); scene.add(new THREE.HemisphereLight(0xfff1dc, 0x3a2414, 0.55))
  const rim = new THREE.DirectionalLight(0xffc890, 0.9); rim.position.set(0.6, 0.4, -0.7); scene.add(rim)
  // 机
  const wt = woodTex(); wt.repeat.set(2, 2)
  const table = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshStandardMaterial({ map: wt, roughness: 0.62, metalness: 0 })); table.rotation.x = -Math.PI / 2; table.receiveShadow = true; scene.add(table)
  // スプーン（大きさの手がかり）
  const spoon = (() => {
    const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 1, roughness: 0.22 })
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m); bowl.scale.set(0.75, 0.35, 1.1); bowl.position.set(0, 0.008, 0); g.add(bowl)
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.003, 0.13), m); h.position.set(0, 0.006, 0.09); h.rotation.x = -0.05; g.add(h)
    g.traverse(o => { if (o.isMesh) o.castShadow = true }); return g
  })()
  scene.add(spoon)
  const food = new THREE.Group(); scene.add(food)
  const steamT = steamTex(), speckT = speckTex()
  const steam = []
  for (let i = 0; i < 12; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamT, transparent: true, depthWrite: false, opacity: 0 })); s.userData.ph = i / 12; scene.add(s); steam.push(s) }
  const V = { yaw: -0.5, pitch: 0.62, dist: 0.62, target: new V3(0, 0.02, 0), auto: true, t: 0, info: {}, steamOn: 1 }

  function frame() {
    const p = Math.cos(V.pitch); camera.position.set(V.target.x + Math.sin(V.yaw) * p * V.dist, V.target.y + Math.sin(V.pitch) * V.dist, V.target.z + Math.cos(V.yaw) * p * V.dist); camera.lookAt(V.target)
  }
  function resize() {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300
    renderer.setSize(w, h, false); camera.aspect = w / h
    camera.fov = w / h < 0.9 ? 40 : 32; camera.updateProjectionMatrix()
  }

  // ---- 組み立て ----
  let built = null
  function disposeFood() { food.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map && m.map !== speckT) m.map.dispose(); m.dispose() }) } }); food.clear() }

  function build(r, P) {
    disposeFood(); V.info = {}
    const R = rng((r.visualSeed || 1) * 7919 + 13)
    const plate = D.PLA[r.plate], sc = plate.scale || 1, sx = plate.sx || (plate.wood ? 1.3 : 1)
    const Rp = (plate.wide ? 0.165 : plate.deep ? 0.12 : 0.135) * sc, Rw = (plate.wide ? 0.088 : plate.deep ? 0.098 : 0.108) * sc
    const baseY = plate.deep ? 0.008 : plate.wood ? 0.02 : 0.0065
    const rouxCol = new THREE.Color().setRGB(...P.color.map(c => c * 0.8), THREE.SRGBColorSpace)
    // 染まり用（sRGBの値）
    const rouxLin = [rouxCol.r, rouxCol.g, rouxCol.b].map(x => Math.pow(x, 1 / 2.2))
    // 皿
    if (plate.wood) {
      const sh = new THREE.Shape(), W = Rp * sx * 1.05, H = Rp * 0.95, rr = 0.03
      sh.moveTo(-W + rr, -H); sh.lineTo(W - rr, -H); sh.quadraticCurveTo(W, -H, W, -H + rr); sh.lineTo(W, H - rr); sh.quadraticCurveTo(W, H, W - rr, H); sh.lineTo(-W + rr, H); sh.quadraticCurveTo(-W, H, -W, H - rr); sh.lineTo(-W, -H + rr); sh.quadraticCurveTo(-W, -H, -W + rr, -H)
      const g = new THREE.ExtrudeGeometry(sh, { depth: baseY, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 }); g.rotateX(-Math.PI / 2)
      const t = woodTex(); t.repeat.set(4, 4)
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, color: 0xd8b088, roughness: 0.55 })); m.castShadow = m.receiveShadow = true; food.add(m)
    } else {
      const pts = plate.deep
        ? [[0, 0.008], [Rw, 0.009], [Rw + 0.01, 0.02], [Rp - 0.004, 0.05], [Rp, 0.051], [Rp + 0.002, 0.048], [Rp - 0.006, 0.02], [Rw * 0.6, 0.002], [0, 0]]
        : [[0, baseY], [Rw, baseY], [Rw + 0.012 * sc, baseY + 0.005], [Rp - 0.006, baseY + 0.012], [Rp, baseY + 0.013], [Rp + 0.002, baseY + 0.01], [Rp - 0.01, baseY + 0.003], [Rw * 0.7, 0.0005], [0, 0]]
      const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 96); g.scale(sx, 1, 1)
      const mat = new THREE.MeshPhysicalMaterial({ color: plate.col, roughness: plate.metal ? 0.25 : 0.18, metalness: plate.metal ? 0.9 : 0, clearcoat: plate.metal ? 0 : 0.8, clearcoatRoughness: 0.12 })
      if (plate.line) { const c = new Float32Array(g.attributes.position.count * 3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const rr = Math.hypot(p.getX(i) / sx, p.getZ(i)); const ln = rr > Rp - 0.012 && rr < Rp - 0.007; c[i * 3] = ln ? 0.12 : 1; c[i * 3 + 1] = ln ? 0.3 : 1; c[i * 3 + 2] = ln ? 0.65 : 1 } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); mat.vertexColors = true }
      const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; food.add(m)
      if (plate.wide) { const ring = new THREE.Mesh(new THREE.RingGeometry(Rp - 0.004, Rp - 0.002, 96), new THREE.MeshStandardMaterial({ color: 0xb8954a, metalness: 1, roughness: 0.3 })); ring.rotation.x = -Math.PI / 2; ring.position.y = baseY + 0.0132; food.add(ring) }
    }
    // ---- 高さの関数（皿の中を -1〜1 にした座標 U,V で考える）----
    const st = D.STA[r.staple], sg = D.SSZ[r.stapleSize].g, sizeK = Math.cbrt(sg / 220)
    const L = r.layout, rx = L.roux === 'ring' || L.roux === 'full' ? 'center' : L.rice
    const RP = { left: [-0.4, 0, 0.52, 0.042, 0.62], right: [0.4, 0, 0.52, 0.042, 0.62], center: [0, 0, 0.5, 0.044, 0.6], dome: [-0.2, 0, 0.42, 0.055, 0.5], mound: [-0.15, 0, 0.5, 0.085, 0.42], flat: [-0.2, 0, 0.7, 0.016, 0.9] }[rx]
    const hasRice = st.vis === 'rice'
    const rc = { u: RP[0] * (L.rice === 'right' && rx !== 'center' ? 1 : 1), v: RP[1], r: RP[2] * sizeK, h: RP[3] * sizeK * (plate.small ? 0.9 : 1) * (sc < 1 ? 0.8 : 1), pw: RP[4] }
    const toU = (x, z) => [x / (Rw * sx), z / Rw]
    const riceH = (x, z) => {
      if (!hasRice) return -1
      const [U, Vv] = toU(x, z), d = Math.hypot(U - rc.u, Vv - rc.v) / rc.r; if (d >= 1) return -1
      const n = fbm(x * 90, 0, z * 90) * 0.06 + fbm(x * 300, 1, z * 300) * 0.02
      return baseY + rc.h * Math.pow(1 - d * d, rc.pw) * (1 + n)
    }
    // ルー
    const ml = P.ml, visc = P.visc, thin = visc < 0.25
    const sideSign = rc.u <= 0 ? 1 : -1
    const area = { side: 0.52, over: 0.55, full: 0.92, ring: 0.78, neat: 0.22 }[L.roux]
    let depth = clamp(ml * 1e-6 / (Math.PI * Rw * Rw * sx * area) * 0.75, 0.0018, plate.deep ? 0.036 : 0.016)
    const edge = 0.08 + visc * 0.3
    const rouxMask = (U, Vv) => {
      const well = 0.95 - Math.hypot(U, Vv)
      if (L.roux === 'neat') { const d = Math.hypot(U - 0.38 * sideSign, Vv + 0.1) / 0.36; return 1 - d }
      if (L.roux === 'side') return Math.min(well, (U * sideSign + 0.45) * 1.4)
      if (L.roux === 'over') return Math.min(well, (U * sideSign + 0.12) * 1.6)
      return well
    }
    const covered = (U, Vv) => L.roux === 'over' ? sstep(-0.25, 0.15, (U - rc.u) * sideSign / rc.r) : L.roux === 'full' ? 0.35 : 0
    const bumpA = 0.001 + visc * 0.0035
    const rouxTop = (x, z) => {
      const [U, Vv] = toU(x, z), m = rouxMask(U, Vv)
      if (m <= 0) return -1
      const sh = thin ? sstep(0, 0.03, m) : Math.pow(sstep(0, edge, m), 0.6)
      let y = baseY + depth * sh + fbm(x * 70, 2, z * 70) * bumpA * sh
      const rh = riceH(x, z)
      if (rh > 0) { const cv = covered(U, Vv); if (cv > 0) y = Math.max(y, lerp(y, rh + 0.002 + visc * 0.004, cv) + fbm(x * 120, 3, z * 120) * 0.0015 * cv) }
      return y
    }
    // ルーの面
    const RW = Rw * sx * 1.02, RH = Rw * 1.02, NX = low ? 90 : 130, NZ = Math.round(NX * RH / RW)
    const rg = heightMesh(0, 0, RW, RH, NX, NZ, (x, z) => { const y = rouxTop(x, z); if (y >= 0) return y; const [U, Vv] = toU(x, z); return Math.hypot(U, Vv) < 0.985 ? baseY - 0.0025 : -1 })
    const rouxMat = new THREE.MeshPhysicalMaterial({ color: rouxCol, map: speckT, roughness: thin ? 0.12 : 0.32, clearcoat: 0.7 + (P.S.oi / 300), clearcoatRoughness: thin ? 0.05 : 0.2, sheen: 0.2, sheenColor: rouxCol })
    speckT.repeat.set(3, 3)
    const rouxMesh = new THREE.Mesh(rg, rouxMat); rouxMesh.receiveShadow = true; rouxMesh.castShadow = true; food.add(rouxMesh)
    // 表面の油
    if (P.S.oi > 40 || thin) {
      const n = Math.round(clamp((P.S.oi - 30) * 1.2 + (thin ? 30 : 0), 0, 80)), og = new THREE.CircleGeometry(1, 14); og.rotateX(-Math.PI / 2)
      const om = new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(1, 0.62, 0.2), transparent: true, opacity: 0.55, roughness: 0.05, clearcoat: 1 })
      const inst = new THREE.InstancedMesh(og, om, n); const M = new THREE.Matrix4(); let k = 0
      for (let i = 0; i < n * 4 && k < n; i++) { const x = (R() * 2 - 1) * RW, z = (R() * 2 - 1) * RH, y = rouxTop(x, z); if (y < 0 || riceH(x, z) > y - 0.001) continue; const s = 0.0012 + R() * 0.004; M.compose(new V3(x, y + 0.0004, z), new THREE.Quaternion(), new V3(s, 1, s * (0.7 + R() * 0.5))); inst.setMatrixAt(k++, M) }
      inst.count = k; food.add(inst)
    }
    // ご飯
    if (hasRice) {
      const NR = low ? 60 : 90, size = rc.r * Math.max(Rw * sx, Rw) * 1.05
      const cx = rc.u * Rw * sx, cz = rc.v * Rw
      const g = heightMesh(cx, cz, size * 1.1, size * 1.1, NR, NR, (x, z) => { const h = riceH(x, z); if (h >= 0) return Math.max(h, baseY + 0.0015); const [U, Vv] = toU(x, z); return Math.hypot(U - rc.u, Vv - rc.v) / rc.r < 1.12 && Math.hypot(U, Vv) < 0.985 ? baseY - 0.003 : -1 })
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: riceTex(st.col, st.speck, st.long), roughness: 0.55, color: 0xffffff })); m.material.map.repeat.set(3, 3); m.castShadow = m.receiveShadow = true; food.add(m)
      // 粒（表面に並べる。粒の向きはばらばら）
      const N = Math.round((low ? 500 : 900) * sizeK * sizeK), gg = new THREE.SphereGeometry(1, 7, 5)
      const gm = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...st.col, THREE.SRGBColorSpace), roughness: 0.42 })
      const inst = new THREE.InstancedMesh(gg, gm, N), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0
      for (let i = 0; i < N * 3 && k < N; i++) {
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * 0.97, x = cx + Math.cos(a) * d * rc.r * Rw * sx, z = cz + Math.sin(a) * d * rc.r * Rw
        const h = riceH(x, z); if (h < 0) continue; const rt = rouxTop(x, z); if (rt > h + 0.0005) continue
        e.set(R() * 3, R() * 3, R() * 3); q.setFromEuler(e); const L_ = st.long ? 0.0055 : 0.0034
        M.compose(new V3(x, h + 0.0006, z), q, new V3(0.0016, 0.0016, L_)); inst.setMatrixAt(k, M); inst.setColorAt(k, new THREE.Color().setScalar(0.88 + R() * 0.2)); k++
      }
      inst.count = k; inst.castShadow = true; food.add(inst)
      V.info.riceGrains = k
    } else if (st.vis === 'naan' || st.vis === 'bread') {
      const n = sg >= 450 ? 3 : sg >= 320 ? 2 : 1, tx = st.vis === 'naan' ? naanTex() : null
      for (let i = 0; i < n; i++) {
        let g
        if (st.vis === 'naan') {
          const sh = new THREE.Shape(); sh.moveTo(0, -0.11); sh.bezierCurveTo(0.075, -0.06, 0.06, 0.07, 0, 0.085); sh.bezierCurveTo(-0.06, 0.07, -0.075, -0.06, 0, -0.11)
          g = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.005, bevelSegments: 3, curveSegments: 20 }); g.rotateX(-Math.PI / 2)
          g = displace(smooth(g), 0.0025, 60, i * 3)
          const uv = new Float32Array(g.attributes.position.count * 2); const p = g.attributes.position; for (let j = 0; j < p.count; j++) { uv[j * 2] = p.getX(j) * 6; uv[j * 2 + 1] = p.getZ(j) * 6 } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
          if (st.cheese) paint(g, v => fbm(v.x * 60, 0, v.z * 60) > 0.2 ? [1, 0.9, 0.55] : [1, 1, 1])
        } else { g = rbox(0.085, 0.014, 0.09, 0.006, 2); paint(g, (v, n) => lin(n.y > 0.7 || n.y < -0.7 ? [0.96, 0.9, 0.78] : [0.62, 0.38, 0.16])) }
        const mat = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.75, vertexColors: !!g.attributes.color })
        const m = new THREE.Mesh(g, mat); m.position.set(-sideSign * Rw * sx * 0.55 + i * 0.012, baseY + 0.004 + i * 0.008, (i - (n - 1) / 2) * 0.03); m.rotation.y = 0.5 * sideSign + i * 0.25; m.rotation.z = 0.06 * sideSign; m.castShadow = m.receiveShadow = true; food.add(m)
      }
    } else if (st.vis === 'udon') {
      const mat = new THREE.MeshStandardMaterial({ color: 0xf6f1e4, roughness: 0.4 }), parts = []
      for (let i = 0; i < 26; i++) { const pts = []; let x = (R() - 0.5) * Rw * sx, z = (R() - 0.5) * Rw; for (let j = 0; j < 6; j++) { x += (R() - 0.5) * 0.03; z += (R() - 0.5) * 0.03; const t = rouxTop(x, z); pts.push(new V3(x, (t > 0 ? t : baseY) - 0.0015 + R() * 0.003, z)) } parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.0028, 6)) }
      const m = new THREE.Mesh(merge(parts), mat); m.castShadow = true; food.add(m)
    }
    // ---- 具材 ----
    // 置いた場所（重ならないように）
    const places = []
    const findSpot = (rad, preferRice) => {
      for (let tries = 0; tries < 40; tries++) {
        const x = (R() * 2 - 1) * RW * 0.92, z = (R() * 2 - 1) * RH * 0.92, y = rouxTop(x, z); if (y < 0) continue
        const rh = riceH(x, z); if (rh > y + 0.001 && !preferRice) continue
        if (places.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < (p[2] + rad) ** 2 * 0.55)) continue
        places.push([x, z, rad]); return [x, y, z]
      }
      return null
    }
    let pieceCount = 0
    const opts = { roux: rouxLin, sear: r.cooking.meat !== 'simmer', onion: r.cooking.onion }
    for (const pc of P.pieces) {
      const I = D.ING[pc.id], cut = D.CUTS[pc.cut]; if (!cut.size || pc.g <= 0) continue
      const unit = { beef: 0.022, suji: 0.021, wagyu: 0.026, pork: 0.022, belly: 0.023, mince: 0.007, thigh: 0.024, breast: 0.022, drum: 0.026, lamb: 0.022, sausage: 0.024, shrimp: 0.026, squid: 0.026, scallop: 0.022, clam: 0.026, fish: 0.026, salmon: 0.026, tofu: 0.024, chickpea: 0.024, egg: 0.04, natto: 0.022, soymeat: 0.02, onion: 0.024, carrot: 0.02, potato: 0.026, tomato: 0.026, eggplant: 0.026, gpepper: 0.022, paprika: 0.022, spinach: 0.026, broccoli: 0.026, pumpkin: 0.026, lotus: 0.026, okra: 0.012, corn: 0.016, mushroom: 0.024, shimeji: 0.02, garlic: 0.02, ginger: 0.02, apple: 0.024, banana: 0.024 }[I.vis] || 0.022
      const wPer = { mince: 1.2, natto: 0.6, chickpea: 2.5, corn: 4, egg: 30, okra: 6, garlic: 5, ginger: 2, shimeji: 6, clam: 8, shrimp: 12, drum: 65, sausage: 20 }[I.vis] || 14
      const collapse = pc.c * (cut.melt ? 1 : 0.85), sizeF = cut.size * (1 - collapse * 0.55)
      let n = Math.round(pc.g / (wPer * Math.pow(cut.size, 2.2)) * (1 - collapse * 0.6)); if (n < 1 && pc.g > 0 && collapse < 0.95) n = 1
      if (collapse > 0.97) continue
      let s = unit * 1.25 * sizeF * (1 + (R() - 0.5) * 0.1)
      const cap = I.vis === 'mince' || I.vis === 'natto' ? 120 : 40; if (n > cap) { s *= Math.cbrt(n / cap); n = cap }
      const variants = I.vis === 'mince' || I.vis === 'natto' ? 2 : 3
      const geos = Array.from({ length: variants }, () => { const g = piece(I.vis, s, collapse, { ...opts, cut: pc.cut }, R); g.computeBoundingBox(); return g })
      for (let vi = 0; vi < variants; vi++) {
        const g = geos[vi], cnt = Math.ceil(n / variants) - (vi < n % variants || n % variants === 0 ? 0 : 1); if (cnt <= 0) continue
        const gl = g.userData.gloss, tr = g.userData.trans
        const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: gl ? 0.34 : 0.72, clearcoat: gl ? 0.5 : 0.2, clearcoatRoughness: 0.45, transparent: !!tr, opacity: tr ? 0.88 : 1, side: g.userData.side ? THREE.DoubleSide : THREE.FrontSide })
        const inst = new THREE.InstancedMesh(g, mat, cnt), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0
        for (let i = 0; i < cnt; i++) {
          const spot = findSpot(s * 0.6, L.roux === 'over'); if (!spot) break
          const sink = s * (thin ? 0.4 : 0.12 + (1 - visc) * 0.15) * (I.vis === 'spinach' || I.vis === 'okra' ? 0.3 : 1)
          e.set((R() - 0.5) * 0.8, R() * Math.PI * 2, (R() - 0.5) * 0.8); if (['lotus', 'banana', 'egg', 'okra'].includes(I.vis) && pc.cut !== 'whole') e.set((R() - 0.5) * 0.4, R() * 6, (R() - 0.5) * 0.4)
          q.setFromEuler(e); const low_ = baseY + 0.002 + Math.max(-g.boundingBox.min.y, (g.boundingBox.max.y - g.boundingBox.min.y) * 0.5); M.compose(new V3(spot[0], Math.max(spot[1] - sink, low_), spot[2]), q, new V3(1, 1, 1)); inst.setMatrixAt(k++, M)
        }
        inst.count = k; inst.castShadow = true; inst.receiveShadow = true; food.add(inst); pieceCount += k
        if (I.vis === 'natto' && k) addThreads(inst, k, s)
      }
    }
    V.info.pieces = pieceCount
    function addThreads(inst, k, s) {
      const pos = []; const M = new THREE.Matrix4(), p = new V3()
      for (let i = 0; i < Math.min(k, 40); i++) { inst.getMatrixAt(i, M); p.setFromMatrixPosition(M); const q = new V3(p.x + (R() - 0.5) * 0.03, p.y + 0.004 + R() * 0.01, p.z + (R() - 0.5) * 0.03); pos.push(p.x, p.y + 0.002, p.z, q.x, q.y, q.z) }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      food.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf2ead8, transparent: true, opacity: 0.6 })))
    }
    // ---- トッピング ----
    const surf = (x, z) => Math.max(rouxTop(x, z), riceH(x, z), baseY)
    const topSpots = []
    const total = r.toppings.reduce((s, t) => s + t.n, 0)
    let pileH = 0, idx = 0, cheeseN = 0
    const anchor = { center: [0.05 * sideSign, 0], left: [-0.45, 0], right: [0.45, 0], around: [0, 0], pile: [rc.u * 0.6, rc.v], random: [0, 0] }[L.top]
    for (const tp of r.toppings) {
      const T = D.TOP[tp.id]
      if (T.vis === 'cheese') { cheeseN += tp.n; continue }
      const g = topping(T.vis, R, {})
      const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: g.userData.gloss ? 0.3 : 0.62, metalness: g.userData.gold ? 1 : 0, clearcoat: g.userData.gloss ? 0.6 : 0.15, side: g.userData.side || g.userData.gold ? THREE.DoubleSide : THREE.FrontSide })
      const inst = new THREE.InstancedMesh(g, mat, tp.n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
      for (let i = 0; i < tp.n; i++, idx++) {
        let U, Vv
        if (L.top === 'around') { const a = idx / Math.max(total, 1) * Math.PI * 2; U = Math.cos(a) * 0.68; Vv = Math.sin(a) * 0.68 }
        else if (L.top === 'random') { U = (R() * 2 - 1) * 0.75; Vv = (R() * 2 - 1) * 0.65 }
        else if (L.top === 'pile') { U = anchor[0] + (R() - 0.5) * 0.12; Vv = anchor[1] + (R() - 0.5) * 0.12 }
        else { const spread = Math.min(0.55, 0.12 + total * 0.05); U = anchor[0] + (R() - 0.5) * spread; Vv = anchor[1] + (R() - 0.5) * spread * 1.2 }
        const x = U * Rw * sx, z = Vv * Rw
        let y = surf(x, z)
        if (L.top === 'pile') { y += pileH; pileH += (g.userData.h || 0.01) * 0.7 }
        else { const near = topSpots.filter(s => Math.hypot(s[0] - x, s[1] - z) < (g.userData.r || 0.02)); if (near.length) y = Math.min(Math.max(y, ...near.map(s => s[2])), surf(x, z) + 0.022) }
        e.set((R() - 0.5) * (g.userData.sprinkle ? 0 : 0.25), R() * Math.PI * 2, (R() - 0.5) * 0.25); q.setFromEuler(e)
        M.compose(new V3(x, y + (g.userData.h || 0.01) * 0.35, z), q, new V3(1, 1, 1)); inst.setMatrixAt(i, M)
        topSpots.push([x, z, y + (g.userData.h || 0.01) * 0.8])
      }
      inst.castShadow = true; inst.receiveShadow = true; food.add(inst)
      if (g.userData.threads) addThreads(inst, tp.n, 0.02)
    }
    // チーズ（溶けて下の形に沿って広がる）
    if (cheeseN) {
      const NX2 = 200
      const blobs = Array.from({ length: Math.min(cheeseN, 8) }, (_, i) => { const a = i * 2.4 + R(), d = Math.min(0.55, 0.15 + cheeseN * 0.05) * Math.sqrt(R()); return [Math.cos(a) * d + anchor[0] * 0.5, Math.sin(a) * d * 0.8, 0.28 + cheeseN * 0.035] })
      const cg = heightMesh(0, 0, RW, RH, NX2, Math.round(NX2 * RH / RW), (x, z) => {
        const [U, Vv] = toU(x, z); let m = 0
        for (const b of blobs) m = Math.max(m, 1 - Math.hypot(U - b[0], Vv - b[1]) / b[2])
        m += fbm(x * 40, 5, z * 40) * 0.06
        return m > 0 && Math.hypot(U, Vv) < 1.02 ? surf(x, z) + 0.0016 + 0.004 * sstep(0, 0.4, m) * Math.min(1, cheeseN / 3) : -1
      })
      const cm = new THREE.Mesh(cg, new THREE.MeshPhysicalMaterial({ color: 0xf5c84a, roughness: 0.28, clearcoat: 0.8, sheen: 0.4, sheenColor: new THREE.Color(0xffe6a0) }))
      cm.castShadow = true; cm.receiveShadow = true; food.add(cm)
    }
    V.info.toppings = total
    // スプーンは皿の外に
    spoon.position.set(Rp * sx + 0.045, 0, 0.02); spoon.rotation.y = 0.15
    // 視点（皿の大きさと盛りの高さで合わせる）
    const top = Math.max(rc.h * 1.2, pileH + 0.02, 0.03)
    V.target.set(0, baseY + top * 0.35, 0)
    V.fit = Math.max(Rp * sx, Rp) * 3.3 + top * 1.5
    V.dist = V.fit
    built = { r, P, Rp, sx, steamY: baseY + top }
    V.steamOn = 1
  }

  // ---- 毎フレーム ----
  let last = performance.now()
  function render(now = performance.now()) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; V.t += dt
    if (V.auto) V.yaw += dt * 0.25
    frame()
    // 湯気
    if (built) for (const s of steam) {
      const ph = (s.userData.ph + V.t * 0.12) % 1, a = s.userData.ph * 20
      s.position.set(Math.sin(a) * built.Rp * 0.35 + Math.sin(V.t * 0.7 + a) * 0.01, built.steamY + ph * 0.16, Math.cos(a) * built.Rp * 0.3)
      const sc = 0.04 + ph * 0.09; s.scale.set(sc, sc, sc); s.material.opacity = Math.sin(ph * Math.PI) * 0.22 * V.steamOn
    }
    renderer.render(scene, camera)
  }
  // ---- 触って回す・寄る ----
  let drag = null, pinch = null
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: V.yaw, pitch: V.pitch }; V.auto = false; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId) })
  canvas.addEventListener('pointermove', e => { if (!drag || pinch) return; V.yaw = drag.yaw - (e.clientX - drag.x) * 0.008; V.pitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.006, 0.18, 1.45) })
  const up = () => { drag = null }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('wheel', e => { e.preventDefault(); V.dist = clamp(V.dist * (1 + e.deltaY * 0.001), (V.fit || 0.6) * 0.45, (V.fit || 0.6) * 1.6) }, { passive: false })
  canvas.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), dist: V.dist } }, { passive: true })
  canvas.addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); V.dist = clamp(pinch.dist * pinch.d / d, (V.fit || 0.6) * 0.45, (V.fit || 0.6) * 1.6) } }, { passive: true })
  canvas.addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null })

  // 撮影（共有画像・保存用の縮小画像）。いまの見た目を真上寄りの決まった角度で撮る
  function snapshot(w, h, o = {}) {
    const old = { yaw: V.yaw, pitch: V.pitch, dist: V.dist, auto: V.auto, w: canvas.width, h: canvas.height, pr: renderer.getPixelRatio(), bg: scene.background, op: V.steamOn }
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = 30; camera.updateProjectionMatrix()
    V.yaw = o.yaw ?? -0.35; V.pitch = o.pitch ?? 0.78; V.dist = (V.fit || 0.6) * (o.zoom ?? 0.92); V.auto = false; V.steamOn = 0.7
    frame(); renderer.render(scene, camera)
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(renderer.domElement, 0, 0, w, h)
    Object.assign(V, { yaw: old.yaw, pitch: old.pitch, dist: old.dist, auto: old.auto, steamOn: old.op })
    renderer.setPixelRatio(old.pr); resize(); render()
    return c
  }
  resize(); frame()
  return {
    renderer, scene, camera, V, build, render, resize, snapshot, food,
    setAuto(a) { V.auto = a },
    // 検証用: 画面の輝度の散らばり（ほぼ単色＝何も描けていない）
    stats() { return { ...V.info, children: food.children.length } },
  }
}

// 食材の小さな3D見本（カードの絵）。1つの描画器で順に撮って画像にする
let thumbR = null
export function ingredientThumb(kind, id, size = 96) {
  if (!thumbR) {
    const c = document.createElement('canvas'); c.width = c.height = size
    const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true }); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.setSize(size, size, false); r.setClearColor(0, 0)
    const s = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.7
    const l = new THREE.DirectionalLight(0xfff0dd, 2.4); l.position.set(-1, 2, 1.4); s.add(l); s.add(new THREE.HemisphereLight(0xffffff, 0x553322, 0.6))
    const cam = new THREE.PerspectiveCamera(30, 1, 0.001, 5)
    thumbR = { r, s, cam, c }
  }
  const { r, s, cam, c } = thumbR
  const R = rng(hashS(id))
  let g, gloss
  if (kind === 'ing') { const I = D.ING[id]; g = piece(I.vis, 0.03, 0, { roux: [0.9, 0.8, 0.6], sear: true, cut: I.cuts.includes('normal') ? 'normal' : I.cuts[0], onion: 'well' }, R) }
  else { const T = D.TOP[id]; g = T.vis === 'cheese' ? (() => { const x = new THREE.CylinderGeometry(0.02, 0.022, 0.006, 20); paint(x, () => lin([1, 0.86, 0.45])); return x })() : topping(T.vis, R, {}) }
  gloss = g.userData.gloss
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: gloss ? 0.3 : 0.55, clearcoat: 0.4, metalness: g.userData.gold ? 1 : 0, side: THREE.DoubleSide }))
  g.computeBoundingSphere(); const bs = g.boundingSphere
  m.position.sub(bs.center); s.add(m)
  const d = bs.radius / Math.sin(15 * Math.PI / 180) * 1.05
  cam.position.set(0, d * 0.75, d * 0.66); cam.lookAt(0, 0, 0)
  r.render(s, cam)
  const url = c.toDataURL('image/png')
  s.remove(m); g.dispose(); m.material.dispose()
  return url
}
function hashS(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
