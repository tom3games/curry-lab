// 店と通りの3D。客の動きは DaySim が決めた時刻表から位置を出すだけ（描画は結果を変えない）
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import * as D from './db.js?v=5'
import { LAYOUT } from './sim.js?v=5'

const FILES = ['male-a', 'male-b', 'male-c', 'male-d', 'male-e', 'male-f', 'female-a', 'female-b', 'female-c', 'female-d', 'female-e', 'female-f']
const A = { src: {}, clips: {}, h: 1, ready: false }
export function loadChars(onProgress) {
  const L = new GLTFLoader(); let n = 0
  return Promise.all(FILES.map(f => new Promise((ok, ng) => L.load('assets/chars/character-' + f + '.glb', g => {
    g.scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true } })
    A.src[f] = g.scene; for (const c of g.animations) A.clips[c.name] = c
    onProgress && onProgress(++n / FILES.length); ok()
  }, undefined, ng)))).then(() => {
    const b = new THREE.Box3().setFromObject(A.src['male-a']); A.h = b.max.y - b.min.y; A.ready = true
  })
}

// 人の背の高さ（m）
const SC = 1.0
const Lw = LAYOUT
// 店の配置（m）。通りは x 方向、店は z<0 側で正面が開いている
const P = {
  street: 3.2, walkZ: [2.2, 3.6], board: [Lw.boardX, 1.7], door: [Lw.doorX, 0.4], reg: [4.6, -0.9],
  seats: [], kitchen: [[-1.2, -4.6], [0.6, -4.6]], queue: i => [Lw.doorX + 0.75 + i * 0.62, 1.05],
}
// カウンター（奥を向く）
for (let i = 0; i < 6; i++) P.seats.push({ p: [-3.3 + i * 0.95, -3.1], face: Math.PI })
// 2人がけの机
for (let i = 0; i < 3; i++) { P.seats.push({ p: [-3.6 + i * 2.0, -0.95], face: 0 }); P.seats.push({ p: [-3.6 + i * 2.0, -1.95], face: Math.PI }) }

function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }

export function createShop(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75))
  const scene = new THREE.Scene()
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120)
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.2); sun.position.set(-8, 14, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 1, far: 40 }); sun.shadow.bias = -0.0005; scene.add(sun)
  const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x6b5a48, 0.7); scene.add(hemi)
  const inside = new THREE.PointLight(0xffc27a, 0, 12, 1.6); inside.position.set(0, 2.6, -2.2); scene.add(inside)
  const M = (c, r = 0.8, extra) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra })
  const box = (w, h, d, m, x, y, z, parent = scene) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o }
  // 地面・道・歩道
  const asphalt = tex(256, 256, (g, w, h) => { g.fillStyle = '#3d3f44'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2) } }); asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping; asphalt.repeat.set(16, 3)
  const road = new THREE.Mesh(new THREE.PlaneGeometry(60, 8), M(0xffffff, 0.95, { map: asphalt })); road.rotation.x = -Math.PI / 2; road.position.set(0, 0, 8); road.receiveShadow = true; scene.add(road)
  for (let i = -14; i <= 14; i++) box(1.4, 0.01, 0.14, M(0xe8e4d8), i * 2.2, 0.006, 8)
  const tiles = tex(256, 256, (g, w, h) => { g.fillStyle = '#b9b2a6'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(80,70,60,.35)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke() } }); tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(30, 2.2)
  const walk = new THREE.Mesh(new THREE.BoxGeometry(60, 0.12, 4.2), M(0xffffff, 0.9, { map: tiles })); walk.position.set(0, 0.06, 2.0); walk.receiveShadow = true; scene.add(walk)
  box(60, 0.16, 0.2, M(0x8d877c), 0, 0.08, 4.1)
  // 店
  const shop = new THREE.Group(); scene.add(shop)
  const wood = tex(512, 512, (g, w, h) => { g.fillStyle = '#8a5a35'; g.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '50,25,10' : '170,120,70'},${Math.random() * 0.2})`; g.lineWidth = 1 + Math.random() * 2; const y = Math.random() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w / 3, y + 6, w * 2 / 3, y - 6, w, y); g.stroke() } }); wood.wrapS = wood.wrapT = THREE.RepeatWrapping
  const floorT = tex(256, 256, (g, w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#d9cdb8' : '#efe6d4'; g.fillRect(x * 32, y * 32, 32, 32) } }); floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(5, 3)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 5.6), M(0xffffff, 0.6, { map: floorT })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.125, -2.6); floor.receiveShadow = true; shop.add(floor)
  const wallM = M(0xf2e7d4, 0.9), darkWood = M(0x5b3820, 0.7, { map: wood })
  box(10.6, 3.4, 0.2, wallM, 0, 1.7, -5.5, shop); box(0.2, 3.4, 5.6, wallM, -5.2, 1.7, -2.7, shop); box(0.2, 3.4, 5.6, wallM, 5.2, 1.7, -2.7, shop)
  box(10.6, 0.25, 5.8, M(0xe9dfcf), 0, 3.45, -2.7, shop)
  // 正面の柱と看板（正面はガラスなしで中が見える）
  box(0.3, 3.4, 0.3, darkWood, -5.2, 1.7, 0.05, shop); box(0.3, 3.4, 0.3, darkWood, 5.2, 1.7, 0.05, shop); box(0.3, 3.4, 0.3, darkWood, 2.95, 1.7, 0.05, shop)
  box(10.8, 0.9, 0.35, darkWood, 0, 3.0, 0.1, shop)
  const signTex = { t: null }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.7), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })); sign.position.set(0, 3.0, 0.29); shop.add(sign)
  // のれん
  const noren = tex(256, 128, (g, w, h) => { g.fillStyle = '#1f3a66'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4efe4'; g.font = 'bold 56px sans-serif'; g.textAlign = 'center'; g.fillText('CURRY', w / 2, 84); g.fillStyle = '#16294a'; for (let i = 1; i < 4; i++) g.fillRect(i * w / 4 - 2, 30, 4, h) })
  const nr = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.8, 8, 2), new THREE.MeshStandardMaterial({ map: noren, side: THREE.DoubleSide, roughness: 0.9 })); nr.position.set(Lw.doorX, 2.15, 0.22); shop.add(nr)
  // カウンターと厨房
  box(6.4, 1.05, 0.6, darkWood, -0.9, 0.6, -3.75, shop); box(6.6, 0.06, 0.75, M(0xd8c3a0, 0.5), -0.9, 1.15, -3.72, shop)
  box(6.4, 0.9, 0.6, M(0xc9ccd0, 0.35, { metalness: 0.6 }), -0.9, 0.55, -5.05, shop)
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.45, 24, 1, true), M(0xb8bcc2, 0.3, { metalness: 0.9, side: THREE.DoubleSide })); pot.position.set(-1.2, 1.25, -5.0); shop.add(pot)
  const potIn = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), M(0x6b3c12, 0.25)); potIn.rotation.x = -Math.PI / 2; potIn.position.set(-1.2, 1.4, -5.0); shop.add(potIn); const potCol = potIn.material
  const pot2 = pot.clone(); pot2.position.x = 0.6; shop.add(pot2)
  const potIn2 = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), M(0xf4f1ea, 0.5)); potIn2.rotation.x = -Math.PI / 2; potIn2.position.set(0.6, 1.4, -5.0); shop.add(potIn2)
  // 席
  const stoolM = M(0x7b2d26, 0.6)
  for (let i = 0; i < 6; i++) { const s = P.seats[i]; box(0.42, 0.06, 0.42, stoolM, s.p[0], 0.62, s.p[1], shop); box(0.08, 0.5, 0.08, M(0x333333, 0.4, { metalness: 0.7 }), s.p[0], 0.35, s.p[1], shop) }
  for (let i = 0; i < 3; i++) {
    const x = -3.6 + i * 2.0; box(1.0, 0.06, 0.7, M(0xdcc8a4, 0.5, { map: wood }), x, 0.88, -1.45, shop); box(0.1, 0.75, 0.1, M(0x333333, 0.4), x, 0.48, -1.45, shop)
    for (const z of [-0.95, -1.95]) { box(0.44, 0.06, 0.44, stoolM, x, 0.55, z, shop); box(0.44, 0.5, 0.06, stoolM, x, 0.8, z + (z > -1.45 ? 0.22 : -0.22), shop) }
  }
  // レジ
  box(1.0, 1.0, 0.55, darkWood, P.reg[0] + 0.1, 0.62, P.reg[1] - 0.75, shop); box(0.35, 0.22, 0.3, M(0x222222, 0.4), P.reg[0] + 0.1, 1.23, P.reg[1] - 0.75, shop)
  // 皿（食べている間だけ見える）
  const dishG = new THREE.CylinderGeometry(0.17, 0.12, 0.04, 20), dishM = M(0xffffff, 0.3), rouxM = M(0x7a4a1a, 0.35)
  const dishes = P.seats.map((s, i) => { const g = new THREE.Group(); const d = new THREE.Mesh(dishG, dishM); g.add(d); const r = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16), rouxM); r.position.set(0.04, 0.025, 0); g.add(r); const rice = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), M(0xf8f6ef, 0.7)); rice.scale.y = 0.5; rice.position.set(-0.06, 0.03, 0); g.add(rice); g.userData.roux = r; const tz = i < 6 ? -3.72 : (s.p[1] > -1.45 ? -1.27 : -1.63); g.position.set(s.p[0], i < 6 ? 1.2 : 0.93, tz); g.visible = false; shop.add(g); return g })
  // 看板（メニュー）
  const boardG = new THREE.Group(); boardG.position.set(P.board[0], 0, P.board[1]); scene.add(boardG)
  box(0.08, 1.4, 0.08, darkWood, -0.42, 0.7, 0, boardG); box(0.08, 1.4, 0.08, darkWood, 0.42, 0.7, 0, boardG)
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 })); boardFace.position.set(0, 1.05, 0.05); boardG.add(boardFace)
  // 通りの向かい側の建物と木（にぎやかさ）
  const cols = [0xc9b79c, 0x9fb3c8, 0xd8c7b5, 0xb8a089, 0xa7b59a, 0xcfc3ae]
  for (let i = -5; i <= 5; i++) { if (i === 0) continue; const h = 4 + ((i * 7 + 11) % 5); box(5.2, h, 4, M(cols[(i + 6) % cols.length], 0.9), i * 5.6 + (i > 0 ? 2.6 : -2.6) * 0, h / 2, -3.2, i === 0 ? scene : scene).visible = Math.abs(i * 5.6) > 7 }
  for (let i = -5; i <= 5; i++) { const h = 5 + ((i * 5 + 13) % 4); box(5.4, h, 4, M(cols[(i + 9) % cols.length], 0.9), i * 5.8, h / 2, 14.5) }
  for (let i = -4; i <= 4; i++) { if (Math.abs(i) < 3) continue; const t = new THREE.Group(); t.position.set(i * 4.2, 0, 3.8); box(0.18, 1.8, 0.18, M(0x5b4030), 0, 0.9, 0, t); const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), M(0x4f7a3a, 0.9, { flatShading: true })); c.position.y = 2.3; c.castShadow = true; t.add(c); scene.add(t) }
  // 空
  scene.background = new THREE.Color(0x9cc6e8); scene.fog = new THREE.Fog(0x9cc6e8, 22, 55)

  // ---- 人 ----
  const pool = {}, live = new Map()
  function getPerson(file) {
    const list = pool[file] || (pool[file] = [])
    const p = list.pop(); if (p) { p.g.visible = true; return p }
    const ch = skClone(A.src[file]); const s = SC / A.h; ch.scale.setScalar(s)
    ch.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.roughness = 0.85 } })
    const g = new THREE.Group(); g.add(ch); scene.add(g)
    const mixer = new THREE.AnimationMixer(ch), acts = {}
    for (const k of ['idle', 'walk', 'sit', 'emote-yes', 'emote-no', 'interact-right', 'pick-up']) if (A.clips[k]) acts[k] = mixer.clipAction(A.clips[k])
    // 食べる時のスプーン（右手の先）
    let armR = null; ch.traverse(o => { if (o.name === 'arm-right') armR = o })
    let spoon = null
    if (armR) {
      spoon = new THREE.Group(); const sm = M(0xd4d7dc, 0.25, { metalness: 0.9 })
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.14, 0.02), sm); h.position.y = -0.07; spoon.add(h)
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 6), sm); b.scale.set(1, 0.35, 1.3); b.position.set(0, -0.15, 0.01); spoon.add(b)
      spoon.position.set(-0.27, 0, 0.05); spoon.rotation.x = Math.PI / 2; spoon.visible = false; armR.add(spoon)
    }
    return { g, ch, mixer, acts, cur: null, file, armR, spoon }
  }
  function play(p, name) { if (p.cur === name || !p.acts[name]) return; const a = p.acts[name]; a.reset().fadeIn(0.15).play(); if (p.cur && p.acts[p.cur]) p.acts[p.cur].fadeOut(0.15); p.cur = name }
  function release(id) { const p = live.get(id); if (!p) return; p.g.visible = false; (pool[p.file] = pool[p.file] || []).push(p); live.delete(id) }
  // 店員
  const staff = []
  if (A.ready) for (const [f, x, z, face] of [['male-c', -1.2, -4.45, 0], ['female-d', 0.9, -4.45, 0], ['female-c', P.reg[0] + 0.1, P.reg[1] - 1.25, 0]]) { const p = getPerson(f); p.g.position.set(x, 0.12, z); p.g.rotation.y = face; play(p, f === 'female-c' ? 'idle' : 'interact-right'); staff.push(p) }

  // 時刻表から位置
  const lerp2 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
  const seg = (t, t0, t1, a, b) => lerp2(a, b, Math.max(0, Math.min(1, (t - t0) / Math.max(0.001, t1 - t0))))
  const laneZ = c => P.walkZ[0] + ((c.id * 37) % 10) / 10 * (P.walkZ[1] - P.walkZ[0])
  function where(c, t, qIdx) {
    const z = laneZ(c), sx = c.dir > 0 ? -P.street * 6 : P.street * 6, ex = -sx
    const boardP = [P.board[0] + (c.dir > 0 ? -0.5 : 0.5) + ((c.id % 3) - 1) * 0.25, P.board[1] + 0.75]
    if (t < c.tSpawn || (c.tGone != null && t > c.tGone)) return null
    if (t < c.tBoard) return { p: seg(t, c.tSpawn, c.tBoard, [sx, z], boardP), a: 'walk' }
    if (t < c.tDecide) return { p: boardP, a: 'idle', face: Math.PI, look: true }
    if (!c.entered) { if (t < c.tDecide + 1.2 && c.look && c.look !== 'pass') return { p: boardP, a: c.look === 'photo' ? 'interact-right' : 'emote-no', face: Math.PI, bubble: c.look }
      return { p: seg(t, c.tDecide + 1.2, c.tGone, boardP, [ex, z]), a: 'walk', bubble: t - c.tDecide < 3 ? c.look : null } }
    if (t < c.tDoor) return { p: seg(t, c.tDecide, c.tDoor, boardP, P.queue(0)), a: 'walk', bubble: t - c.tDecide < 2 ? 'in' : null }
    const seatGo = c.tSeatGo ?? Infinity
    if (t < Math.min(seatGo, c.tLeaveQ ?? Infinity)) return { p: P.queue(qIdx), a: 'idle', face: Math.PI / 2, queue: true }
    if (c.abandon) return { p: seg(t, c.tLeaveQ, c.tGone, P.queue(qIdx), [ex, z]), a: 'walk', bubble: t - c.tLeaveQ < 3 ? 'full' : null }
    const seat = P.seats[c.seat]
    if (t < c.tSeat) { const k = (t - c.tSeatGo) / (c.tSeat - c.tSeatGo); return { p: k < 0.4 ? seg(k, 0, 0.4, P.queue(0), P.door) : seg(k, 0.4, 1, P.door, [seat.p[0], seat.p[1] + (seat.face === 0 ? 0.3 : -0.3) * 0]), a: 'walk' } }
    if (c.tEatEnd == null || t < c.tEatEnd) { const eating = c.tServed != null && t >= c.tServed; return { p: seat.p, a: 'sit', face: seat.face, seat: c.seat, eating, bubble: eating && c.ev && t - c.tServed > 2 && t - c.tServed < 7 ? 'react' : null } }
    if (t < c.tReg) return { p: seg(t, c.tEatEnd, c.tReg, seat.p, P.reg), a: 'walk' }
    if (t < c.tPaid) return { p: P.reg, a: 'idle', face: Math.PI, pay: true }
    if (t < c.tOut) return { p: seg(t, c.tPaid, c.tOut, P.reg, P.door), a: 'walk', bubble: c.ev && c.ev.stars >= 4 && t - c.tPaid < 2 ? 'thanks' : null }
    return { p: seg(t, c.tOut, c.tGone, P.door, [ex, z]), a: 'walk' }
  }

  // ---- カメラ ----
  const CAMS = [{ p: [4.2, 8.6, 12.2], t: [1.0, 0.4, -1.0] }, { p: [3.5, 3.4, 3.2], t: [-1, 0.9, -2.6] }, { p: [-11, 4.2, 6.5], t: [1.5, 0.8, 1] }, { p: [0, 15, 3], t: [0, 0, -1.2] }]
  let camI = 0; const camCur = { p: new THREE.Vector3(...CAMS[0].p), t: new THREE.Vector3(...CAMS[0].t) }
  function resize() { const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 0.8 ? 58 : 42; camera.updateProjectionMatrix() }

  let day = null, frameT = performance.now()
  const tmpV = new THREE.Vector3()
  function setDay(d, info) {
    for (const id of [...live.keys()]) release(id)
    day = d
    // 看板と店の名前
    const name = info.name || '', price = info.price
    const bt = tex(512, 640, (g, w, h) => {
      g.fillStyle = '#1d2a22'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a88a5a'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14)
      if (info.photo) g.drawImage(info.photo, 40, 40, w - 80, w - 80)
      g.fillStyle = '#f4ecd8'; g.textAlign = 'center'; let fs = 54; g.font = `bold ${fs}px sans-serif`; while (g.measureText(name).width > w - 60 && fs > 22) { fs -= 2; g.font = `bold ${fs}px sans-serif` }
      g.fillText(name, w / 2, w + 20); g.fillStyle = '#ffd36b'; g.font = 'bold 64px sans-serif'; g.fillText(info.priceText, w / 2, w + 100)
    })
    boardFace.material.map && boardFace.material.map.dispose(); boardFace.material.map = bt; boardFace.material.needsUpdate = true
    const st = tex(1024, 112, (g, w, h) => { g.fillStyle = '#2a1a10'; g.fillRect(0, 0, w, h); g.fillStyle = '#f6e3b4'; g.textAlign = 'center'; let fs = 66; g.font = `bold ${fs}px serif`; while (g.measureText(name).width > w - 80 && fs > 24) { fs -= 2; g.font = `bold ${fs}px serif` } g.fillText(name, w / 2, 78) })
    sign.material.map && sign.material.map.dispose(); sign.material.map = st; sign.material.needsUpdate = true
    potCol.color.copy(info.rouxColor); rouxM.color.copy(info.rouxColor)
  }
  // 時刻 t（ゲームの分）の様子を描く。bubbles は画面の上に出す吹き出しの一覧を返す
  function draw(t) {
    const now = performance.now(), dt = Math.min(0.05, (now - frameT) / 1000); frameT = now
    // 空と明かり（夕方から夜）
    const k = Math.max(0, Math.min(1, (t - 17 * 60) / 180))
    scene.background.setRGB(0.55 - k * 0.45, 0.74 - k * 0.6, 0.92 - k * 0.6, THREE.SRGBColorSpace); scene.fog.color.copy(scene.background)
    sun.intensity = 2.2 * (1 - k * 0.85); hemi.intensity = 0.7 - k * 0.35; inside.intensity = 3 + k * 14
    const cam = CAMS[camI]; camCur.p.lerp(tmpV.set(...cam.p), 0.08); camCur.t.lerp(tmpV.set(...cam.t), 0.08); camera.position.copy(camCur.p); camera.lookAt(camCur.t)
    const bubbles = []
    if (day) {
      // 列の順番（列に入った順）
      const inQ = day.cust.filter(c => c.entered && c.tQueue != null && c.tQueue <= t && t < Math.min(c.tSeatGo ?? Infinity, c.tLeaveQ ?? Infinity)).sort((a, b) => a.tQueue - b.tQueue)
      const qIdx = new Map(inQ.map((c, i) => [c.id, i]))
      const seen = new Set()
      for (let i = 0; i < 6; i++) dishes[i].visible = false; for (let i = 6; i < 12; i++) dishes[i].visible = false
      for (const c of day.cust) {
        if (t < c.tSpawn - 1 || (c.tGone != null && t > c.tGone + 1)) continue
        const w = where(c, t, qIdx.get(c.id) ?? 0); if (!w) continue
        seen.add(c.id)
        let p = live.get(c.id); if (!p) { p = getPerson(c.char); live.set(c.id, p) }
        const y = w.a === 'sit' ? (c.seat < 6 ? 0.42 : 0.36) : 0.12
        const nx = w.p[0], nz = w.p[1], ox = p.g.position.x, oz = p.g.position.z
        p.g.position.set(nx, y, nz)
        let face = w.face
        if (face == null) { const dx = nx - ox, dz = nz - oz; if (dx * dx + dz * dz > 1e-6) face = Math.atan2(dx, dz); else face = p.g.rotation.y }
        let d = face - p.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.g.rotation.y += d * Math.min(1, dt * 10)
        play(p, w.a === 'walk' ? 'walk' : w.a === 'sit' ? 'sit' : w.a === 'emote-no' || w.a === 'interact-right' ? w.a : (w.bubble && c.ev && c.ev.stars >= 4 ? 'emote-yes' : 'idle'))
        p.mixer.update(dt)
        if (p.spoon) p.spoon.visible = !!w.eating
        if (w.eating && p.armR) {
          // すくう→口へ運ぶ→下ろす を繰り返す（座る動きの上に腕の角度を足す）
          const ph = ((now / 1000) * 0.75 + c.id * 0.37) % 1
          const up = ph < 0.15 ? 0 : ph < 0.45 ? Math.sin((ph - 0.15) / 0.3 * Math.PI / 2) : ph < 0.6 ? 1 : ph < 0.85 ? Math.cos((ph - 0.6) / 0.25 * Math.PI / 2) : 0
          const scoop = ph < 0.15 ? Math.sin(ph / 0.15 * Math.PI) * 0.15 : 0
          p.armR.rotation.x += -0.8 - up * 0.8 + scoop
          p.armR.rotation.z += up * 0.7
        }
        if (w.eating) { const dsh = dishes[c.seat]; dsh.visible = true; dsh.userData.roux.scale.setScalar(Math.max(0.2, 1 - (t - c.tServed) / Math.max(1, c.tEatEnd - c.tServed))) }
        if (w.bubble) {
          const key = w.bubble === 'react' ? c.ev.react : w.bubble === 'in' ? 'in' : w.bubble === 'thanks' ? 'thanks' : w.bubble
          tmpV.set(nx, y + SC * 1.12, nz).project(camera)
          if (tmpV.z < 1) bubbles.push({ id: c.id, key, x: (tmpV.x + 1) / 2, y: (1 - tmpV.y) / 2, stars: c.ev ? c.ev.stars : 0 })
        }
        p.screen = (tmpV.set(nx, y + SC * 0.6, nz).project(camera), [(tmpV.x + 1) / 2, (1 - tmpV.y) / 2])
      }
      for (const id of [...live.keys()]) if (!seen.has(id)) release(id)
    }
    for (const s of staff) s.mixer.update(dt)
    renderer.render(scene, camera)
    return bubbles
  }
  // 画面の点（0〜1）に一番近い客
  function pick(x, y) { let best = null, bd = 0.004; for (const [id, p] of live) { if (!p.screen) continue; const d = (p.screen[0] - x) ** 2 + (p.screen[1] - y) ** 2; if (d < bd) { bd = d; best = id } } return best && day ? day.cust.find(c => c.id === best) : null }
  resize()
  return { renderer, setDay, draw, resize, pick, nextCam() { camI = (camI + 1) % CAMS.length; return camI }, get liveCount() { return live.size } }
}
