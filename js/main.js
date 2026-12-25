// 画面の流れ: 読み込み → タイトル → 遊び方 → 研究室（レシピ）→ 調理 → 完成（名前・値段）→ 店 → 結果 → 改良
import '../sfx.js?v=5'
import * as THREE from 'three'
import * as D from './db.js?v=5'
import * as S from './sim.js?v=5'
import { createCurryView, ingredientThumb } from './curry3d.js?v=5'
import { createShop, loadChars } from './shop.js?v=5'
import { t, nm, yen, LANG, setLang, reviewText, titleName, react } from './i18n.js?v=5'
window.__jsUp = true

const $ = id => document.getElementById(id)
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }
const Snd = window.Snd
const STAR = 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z'
function starsEl(n) { const s = el('span', 'st'); s.setAttribute('aria-label', n + '/5'); for (let i = 0; i < 5; i++) s.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 24 24" width="13" height="13"><path d="${STAR}" fill="${i < n ? '#f0a53a' : 'none'}" stroke="#f0a53a" stroke-width="1.6"/></svg>`); return s }
function drawStars(g, n, x, y, size) { const p = new Path2D(STAR); for (let i = 0; i < 5; i++) { g.save(); g.translate(x + i * size * 1.1, y - size); g.scale(size / 24, size / 24); g.lineWidth = 2; g.strokeStyle = '#f0a53a'; g.fillStyle = '#f0a53a'; if (i < n) g.fill(p); g.stroke(p); g.restore() } return x + 5 * size * 1.1 }
Snd.def({ click: 'snd/click.mp3', sizzle: 'snd/sizzle.mp3', cut: ['snd/cut1.mp3', 'snd/cut2.mp3', 'snd/cut3.mp3'], dish: 'snd/dish1.mp3', shake: ['snd/shake1.mp3', 'snd/shake2.mp3'], bub: ['snd/bub1.mp3', 'snd/bub2.mp3'], bell: 'snd/bell.mp3', coin: 'snd/coin.mp3', dishes: ['snd/dishes1.mp3', 'snd/dishes2.mp3'], glass: 'snd/glass.mp3', ok: 'snd/jingle_ok.mp3', bad: 'snd/jingle_bad.mp3', grunt: ['snd/grunt_01.mp3', 'snd/grunt_02.mp3', 'snd/grunt_03.mp3'] })
const tap = () => Snd.play('click', { vol: 0.65 })
addEventListener('pointerdown', () => Snd.init(), { capture: true })

// ---------- 保存 ----------
const KEY = 'curry.v1'
let store = { recipes: [], day: 1, muted: false }
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && Array.isArray(s.recipes)) store = Object.assign(store, s) } catch (e) {}
function persist() {
  for (let k = 0; k < 4; k++) {
    try { localStorage.setItem(KEY, JSON.stringify(store)); return true } catch (e) {
      const big = store.recipes.find(r => r.versions.length > 3); if (big) big.versions.splice(1, 1); else if (store.recipes.length > 1) store.recipes.pop(); else return false
    }
  }
  return false
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

// ---------- 状態 ----------
let recipe = S.newRecipe(), P = S.analyze(recipe), entry = null, lastSum = null, lastDay = null, prevSum = null
let tab = 'base'

// ---------- 画面の切り替え ----------
const VIEWS = ['vLoad', 'vTitle', 'vHow', 'vLab', 'vDone', 'vShop', 'vResult']
let cur = 'vLoad'
function show(v) { for (const x of VIEWS) $(x).hidden = x !== v; cur = v; window.curry.view = v; onShow(v) }

// ---------- 3D（カレーは1つの描画器を画面ごとに付け替える） ----------
const curryCv = $('curryCv')
const view3d = createCurryView(curryCv, {})
function mount(host) { if (curryCv.parentElement !== host) host.insertBefore(curryCv, host.firstChild); requestAnimationFrame(() => view3d.resize()) }
let rebuildT = 0, dirty3d = true
function rebuild(now) { P = S.analyze(recipe); recipe = P.r; dirty3d = true; if (now) { view3d.build(recipe, P); dirty3d = false } else { clearTimeout(rebuildT); rebuildT = setTimeout(() => { if (dirty3d) { view3d.build(recipe, P); dirty3d = false } }, 160) } }

// ---------- 文言 ----------
function texts() {
  document.documentElement.lang = LANG
  $('tLogo').firstChild.textContent = LANG === 'ja' ? 'カレー研究所' : 'CURRY LAB'
  $('tLogo').querySelector('small').textContent = LANG === 'ja' ? 'CURRY LAB' : 'カレー研究所'
  $('tLead').textContent = t('sub'); $('bStart').textContent = t('start'); $('bCol').textContent = t('collection'); $('bHow').textContent = t('how')
  $('bLang').textContent = t('lang'); $('bCook').textContent = t('cook'); $('bSkipCook').textContent = t('skip')
  $('lName').textContent = t('name'); $('lDesc').textContent = t('desc'); $('lPrice').textContent = t('price'); $('inName').placeholder = t('namePh'); $('inDesc').placeholder = t('descPh')
  $('bBackLab').textContent = t('back'); $('bOpen').textContent = t('open')
  $('lSold').textContent = t('sold'); $('lSales').textContent = t('sales'); $('lQueue').textContent = t('queue')
  $('bAgain').textContent = t('improve'); $('bResell').textContent = t('resell'); $('bShare').textContent = t('share'); $('bResCol').textContent = t('collection')
  $('shareH').textContent = t('shareT'); $('bShareGo').textContent = t('save'); $('bShareX').textContent = 'X'; $('bShareCopy').textContent = t('copy'); $('bShareClose').textContent = t('close2')
  $('colH').textContent = t('collection'); $('bColClose').textContent = t('close2'); $('bColNew').textContent = t('newR')
  $('loadTxt').textContent = t('loading')
  soundIcon()
}
function soundIcon() { $('bSound').innerHTML = store.muted ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 8a5 5 0 010 8M19.5 5.5a9 9 0 010 13"/></svg>' }

// ---------- タイトル ----------
$('bLang').onclick = () => { tap(); setLang(LANG === 'ja' ? 'en' : 'ja'); texts(); if (cur === 'vLab') renderPanel(); if (cur === 'vHow') howPage(howI) }
$('bSound').onclick = () => { store.muted = !store.muted; Snd.setMute(store.muted); persist(); soundIcon() }
let howSeen = false
$('bStart').onclick = () => { tap(); if (!howSeen) { howI = 0; show('vHow') } else startNew() }
$('bHow').onclick = () => { tap(); howI = 0; show('vHow') }
$('bCol').onclick = () => { tap(); openCol() }

// ---------- 遊び方 ----------
const HOW_ICO = [
  '<svg viewBox="0 0 64 64" fill="none" stroke="#f0a53a" stroke-width="3"><circle cx="20" cy="40" r="12"/><circle cx="44" cy="22" r="9"/><path d="M36 46h20M46 36v20"/></svg>',
  '<svg viewBox="0 0 64 64" fill="none" stroke="#f0a53a" stroke-width="3"><path d="M8 26h48l-4-12H12z"/><path d="M12 26v30h40V26M26 56V40h12v16"/></svg>',
  '<svg viewBox="0 0 64 64" fill="none" stroke="#f0a53a" stroke-width="3"><path d="M10 52V12M10 52h46"/><path d="M16 44l10-12 9 6 15-20"/><path d="M42 18h8v8"/></svg>']
let howI = 0
function howPage(i) { $('howIco').innerHTML = HOW_ICO[i]; $('howH').textContent = t('how' + (i + 1) + 'h'); $('howP').textContent = t('how' + (i + 1)); $('howPg').textContent = (i + 1) + '/3'; $('bHowNext').textContent = i < 2 ? t('next') : t('go') }
$('bHowNext').onclick = () => { tap(); if (howI < 2) { howI++; howPage(howI) } else { howSeen = true; startNew() } }

function startNew() {
  const last = store.recipes[0]
  if (last) { entry = last; recipe = S.normalize(S.cloneRecipe(last.versions[last.versions.length - 1].recipe)); prevSum = last.versions[last.versions.length - 1].sum || null }
  else { entry = null; recipe = S.newRecipe(); recipe.visualSeed = (Math.random() * 1e9) >>> 0; prevSum = null }
  rebuild(true); tab = 'base'; show('vLab')
}

// ---------- 研究室 ----------
const TABS = [
  ['base', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11h18a9 9 0 01-18 0z"/><path d="M8 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4"/></svg>'],
  ['spice', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 3h6v4l2 3v11H7V10l2-3z"/><path d="M7 14h10"/></svg>'],
  ['ing', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 18l9-9 4 4-9 9H4z"/><path d="M15 7l3-3 2 2-3 3"/></svg>'],
  ['secret', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="9" width="14" height="12" rx="2"/><path d="M9 9V6a3 3 0 016 0v3"/></svg>'],
  ['cook', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 10h16v6a5 5 0 01-5 5H9a5 5 0 01-5-5z"/><path d="M2 10h2M20 10h2M9 6c0-2 2-2 2-3M14 6c0-2 2-2 2-3"/></svg>'],
  ['staple', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 14a8 8 0 0116 0z"/><path d="M2 14h20M8 10l1 1M12 8l1 1M15 10l1 1"/></svg>'],
  ['top', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/></svg>'],
  ['plate', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="13" rx="10" ry="6"/><ellipse cx="12" cy="13" rx="5" ry="3"/></svg>'],
]
function renderTabs() {
  const n = $('tabs'); n.textContent = ''
  for (const [id, ico] of TABS) { const b = el('button', tab === id ? 'on' : ''); b.innerHTML = ico; b.appendChild(el('span', '', t('cats.' + id))); b.dataset.tab = id; b.onclick = () => { tap(); tab = id; renderTabs(); renderPanel(); $('panel').scrollTop = 0 }; n.appendChild(b) }
}
const thumbs = new Map()
function thumb(kind, id) { const k = kind + ':' + id; if (!thumbs.has(k)) { try { thumbs.set(k, ingredientThumb(kind, id, 112)) } catch (e) { thumbs.set(k, '') } } return thumbs.get(k) }
function chips(list, on, pick, label = nm) {
  const c = el('div', 'chips')
  for (const o of list) { const b = el('button', on(o) ? 'on' : '', label(o)); b.onclick = () => { tap(); pick(o); changed() }; c.appendChild(b) }
  return c
}
function sec(title, body) { const s = el('div', 'sec'); s.appendChild(el('h3', '', title)); s.appendChild(body); return s }
function changed(soft) { rebuild(); updateReadout(); if (!soft) renderPanel() }
function slider(min, max, step, val, oninput) { const r = el('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = val; r.oninput = () => oninput(+r.value); return r }
const simLabel = m => m < 60 ? m + (LANG === 'ja' ? '分' : ' min') : (m / 60) + (LANG === 'ja' ? '時間' : ' h')

function renderPanel() {
  const p = $('panel'); p.textContent = ''; const r = recipe
  if (tab === 'base') {
    p.appendChild(sec(t('cats.base'), chips(D.BASES, o => r.base === o.id, o => r.base = o.id)))
    p.appendChild(sec(t('broth'), chips(D.BROTHS, o => r.broth.some(b => b.id === o.id), o => {
      const i = r.broth.findIndex(b => b.id === o.id)
      if (i >= 0) { if (r.broth.length > 1) r.broth.splice(i, 1) } else { if (r.broth.length >= 2) r.broth.shift(); r.broth.push({ id: o.id, p: 50 }) }
      r.broth.forEach(b => b.p = 100 / r.broth.length)
    })))
    if (r.broth.length === 2) { const row = el('div', 'item'); row.style.gridTemplateColumns = '1fr 3fr 1fr'; const a = el('span', 'sub', nm(D.BRO[r.broth[0].id]) + ' ' + Math.round(r.broth[0].p) + '%'), b = el('span', 'sub', Math.round(r.broth[1].p) + '% ' + nm(D.BRO[r.broth[1].id])); row.append(a, slider(10, 90, 10, r.broth[0].p, v => { r.broth[0].p = v; r.broth[1].p = 100 - v; a.textContent = nm(D.BRO[r.broth[0].id]) + ' ' + v + '%'; b.textContent = (100 - v) + '% ' + nm(D.BRO[r.broth[1].id]); changed(true) }), b); p.appendChild(row) }
    p.appendChild(sec(t('roux'), chips(D.ROUX_AMOUNTS, o => r.rouxAmount === o.id, o => r.rouxAmount = o.id, o => nm(o) + ' ' + o.ml + 'ml')))
  } else if (tab === 'spice') {
    p.appendChild(sec(t('presets'), chips(D.PRESETS, () => false, o => { r.spices = { ...o.s }; r.spiceFine = {} })))
    const box = el('div')
    for (const sp of D.SPICES) {
      const row = el('div', 'lv'); row.appendChild(el('span', '', nm(sp)))
      for (let i = 0; i < 5; i++) { const b = el('button', (r.spices[sp.id] || 0) === i ? 'on' : '', D.SPICE_LEVEL_NAMES[LANG][i]); b.onclick = () => { tap(); r.spices[sp.id] = i; delete r.spiceFine[sp.id]; changed() }; row.appendChild(b) }
      box.appendChild(row)
    }
    p.appendChild(sec(t('cats.spice'), box))
    p.appendChild(sec(t('spiceM'), chips(D.SPICE_METHOD, o => r.cooking.spice === o.id, o => r.cooking.spice = o.id)))
  } else if (tab === 'ing') {
    const list = el('div')
    r.ingredients.forEach((x, i) => {
      const I = D.ING[x.id], row = el('div', 'item'), img = el('img'); img.src = thumb('ing', x.id); img.alt = ''
      const mid = el('div'); const lab = el('div', 'nm', nm(I) + ' ' + x.g + 'g'); mid.appendChild(lab)
      mid.appendChild(slider(0, I.max, I.max > 200 ? 10 : 5, x.g, v => { x.g = v; lab.textContent = nm(I) + ' ' + v + 'g'; changed(true) }))
      const cs = el('div', 'cutsel'); for (const c of I.cuts) { const b = el('button', x.cut === c ? 'on' : '', nm(D.CUTS[c])); b.onclick = () => { tap(); x.cut = c; changed() }; cs.appendChild(b) } mid.appendChild(cs)
      const del = el('button', 'x', '×'); del.setAttribute('aria-label', t('remove')); del.onclick = () => { tap(); r.ingredients.splice(i, 1); changed() }
      row.append(img, mid, del); list.appendChild(row)
    })
    p.appendChild(list)
    for (const cat of ['meat', 'sea', 'other', 'veg']) {
      const g = el('div', 'grid')
      for (const I of D.INGREDIENTS.filter(x => x.cat === cat)) {
        const on = r.ingredients.some(x => x.id === I.id), c = el('button', 'card' + (on ? ' on' : '')), img = el('img'); img.src = thumb('ing', I.id); img.alt = ''
        c.append(img, el('span', '', nm(I))); c.dataset.ing = I.id
        c.onclick = () => { tap(); const i = r.ingredients.findIndex(x => x.id === I.id); if (i >= 0) r.ingredients.splice(i, 1); else if (r.ingredients.length < 16) { r.ingredients.push({ id: I.id, g: I.g, cut: I.cuts.includes('normal') ? 'normal' : I.cuts[0] }); Snd.play('cut', { vol: 0.52 }) } changed() }
        g.appendChild(c)
      }
      p.appendChild(sec({ meat: LANG === 'ja' ? '肉' : 'Meat', sea: LANG === 'ja' ? '魚介' : 'Seafood', other: LANG === 'ja' ? 'その他' : 'Other', veg: LANG === 'ja' ? '野菜・果物' : 'Veg & fruit' }[cat], g))
    }
  } else if (tab === 'secret') {
    r.secrets.forEach((x, i) => {
      const Sx = D.SEC[x.id], row = el('div', 'item'); row.style.gridTemplateColumns = '1fr auto'
      const mid = el('div'); const lab = el('div', 'nm', nm(Sx) + ' ' + x.g + 'g'); mid.appendChild(lab)
      mid.appendChild(slider(0, Sx.max, Sx.max > 50 ? 5 : 1, x.g, v => { x.g = v; lab.textContent = nm(Sx) + ' ' + v + 'g'; changed(true) }))
      const del = el('button', 'x', '×'); del.onclick = () => { tap(); r.secrets.splice(i, 1); changed() }
      row.append(mid, del); p.appendChild(row)
    })
    p.appendChild(sec(t('add'), chips(D.SECRETS, o => r.secrets.some(x => x.id === o.id), o => { const i = r.secrets.findIndex(x => x.id === o.id); if (i >= 0) r.secrets.splice(i, 1); else if (r.secrets.length < 12) r.secrets.push({ id: o.id, g: o.g }) })))
  } else if (tab === 'cook') {
    p.appendChild(sec(t('onion'), chips(D.ONION_FRY, o => r.cooking.onion === o.id, o => { r.cooking.onion = o.id; Snd.play('sizzle', { vol: 0.45 }) })))
    p.appendChild(sec(t('meat'), chips(D.MEAT_COOK, o => r.cooking.meat === o.id, o => r.cooking.meat = o.id)))
    p.appendChild(sec(t('timing'), chips(D.TIMING, o => r.cooking.timing === o.id, o => r.cooking.timing = o.id)))
    p.appendChild(sec(t('heat'), chips(D.HEAT, o => r.cooking.heat === o.id, o => r.cooking.heat = o.id)))
    const lab = el('b', '', simLabel(r.simmer)), wrap = el('div'); wrap.appendChild(lab)
    wrap.appendChild(slider(0, D.SIMMER_STEPS.length - 1, 1, D.SIMMER_STEPS.indexOf(r.simmer), v => { r.simmer = D.SIMMER_STEPS[v]; lab.textContent = simLabel(r.simmer); changed(true) }))
    wrap.querySelector('input').style.width = '100%'
    p.appendChild(sec(t('simmer'), wrap))
  } else if (tab === 'staple') {
    p.appendChild(sec(t('cats.staple'), chips(D.STAPLES, o => r.staple === o.id, o => r.staple = o.id)))
    p.appendChild(sec(t('size'), chips(D.STAPLE_SIZES, o => r.stapleSize === o.id, o => r.stapleSize = o.id, o => nm(o) + ' ' + o.g + 'g')))
  } else if (tab === 'top') {
    const g = el('div', 'grid')
    for (const T of D.TOPPINGS) {
      const x = r.toppings.find(q => q.id === T.id), c = el('button', 'card' + (x ? ' on' : '')), img = el('img'); img.src = thumb('top', T.id); img.alt = ''
      c.append(img, el('span', '', nm(T))); if (x) c.appendChild(el('span', 'n', '×' + x.n)); c.dataset.top = T.id
      c.onclick = () => { tap(); const i = r.toppings.findIndex(q => q.id === T.id); if (i < 0) { if (r.toppings.length < 12) r.toppings.push({ id: T.id, n: 1 }) } else if (r.toppings[i].n < T.max) r.toppings[i].n++; else r.toppings.splice(i, 1); Snd.play('dish', { vol: 0.45 }); changed() }
      g.appendChild(c)
    }
    p.appendChild(sec(t('cats.top') + (LANG === 'ja' ? '（押すたびに1個増える）' : ' (tap again to add more)'), g))
  } else if (tab === 'plate') {
    const g = el('div', 'grid')
    for (const o of D.PLATES) { const c = el('button', 'card' + (r.plate === o.id ? ' on' : '')), sw = el('span', 'sw'); sw.style.background = '#' + o.col.toString(16).padStart(6, '0'); sw.style.border = '3px solid ' + (o.wide ? '#b8954a' : o.line ? '#1f4da6' : '#00000033'); c.append(sw, el('span', '', nm(o))); c.onclick = () => { tap(); r.plate = o.id; Snd.play('dish', { vol: 0.52 }); changed() }; g.appendChild(c) }
    p.appendChild(sec(t('cats.plate'), g))
    p.appendChild(sec(t('ricePos'), chips(D.RICE_POS, o => r.layout.rice === o.id, o => r.layout.rice = o.id)))
    p.appendChild(sec(t('rouxPos'), chips(D.ROUX_POS, o => r.layout.roux === o.id, o => r.layout.roux = o.id)))
    p.appendChild(sec(t('topPos'), chips(D.TOP_POS, o => r.layout.top === o.id, o => r.layout.top = o.id)))
    const rs = el('button', 'btn sub', LANG === 'ja' ? '盛り付けを変える' : 'Re-plate'); rs.onclick = () => { tap(); r.visualSeed = (Math.random() * 1e9) >>> 0; changed() }; p.appendChild(rs)
  }
}
function updateReadout() {
  const w = S.words(P), box = $('taste'); box.textContent = ''
  const vals = { sp: P.S.sp, sw: P.S.sw, ko: P.S.ko, ar: P.S.ar, visc: P.visc * 100 }
  for (const k of ['sp', 'sw', 'ko', 'ar', 'visc']) { const d = el('div'); d.appendChild(el('span', '', t('taste.' + k))); d.appendChild(el('b', '', t('lv.' + k)[w[k]])); const i = el('i'), u = el('u'); u.style.width = Math.round(Math.min(100, vals[k])) + '%'; i.appendChild(u); d.appendChild(i); box.appendChild(d) }
  $('costChip').textContent = t('cost') + ' ' + yen(P.totalCost)
  const wn = $('warns'); wn.textContent = ''
  for (const k of P.warn.slice(0, 4)) wn.appendChild(el('span', k === 'luxury' ? 'g' : '', t('warn.' + k)))
}

// ---------- 調理 ----------
let cooking = null
$('bCook').onclick = () => {
  tap(); rebuild(true); $('cookOv').hidden = false; view3d.V.steamOn = 0
  const steps = t('cooking'), sounds = ['sizzle', 'shake', 'cut', 'bub', 'dish']
  let i = 0, t0 = performance.now()
  const next = () => { if (i >= steps.length) return finishCook(); $('cookTxt').textContent = steps[i]; $('cookBar').style.width = ((i + 1) / steps.length * 100) + '%'; Snd.play(sounds[i], { vol: 0.65 }); i++; cooking = setTimeout(next, 700) }
  next()
}
$('bSkipCook').onclick = () => { tap(); finishCook() }
function finishCook() { clearTimeout(cooking); cooking = null; $('cookOv').hidden = true; view3d.V.steamOn = 1; Snd.play('dish', { vol: 0.78 }); openDone() }

// ---------- 完成 ----------
function fairPrice() { return Math.max(100, Math.round((260 + P.H * 9.5 + P.fill * 3 + P.S.lux * 14 + P.look.beauty * 1.2) / 10) * 10) }
function priceStep(p, dir) { const s = p < 1000 ? 10 : p < 3000 ? 50 : p < 10000 ? 100 : 1000; return Math.max(10, Math.min(100000, (dir > 0 ? Math.floor(p / s) * s + s : Math.ceil(p / s) * s - s))) }
function openDone() {
  $('inName').value = recipe.productName || ''; $('inDesc').value = recipe.description || ''
  if (!recipe.price) recipe.price = fairPrice()
  priceUI(); show('vDone'); mount($('doneStage')); view3d.V.auto = true
}
function priceUI() {
  const f = fairPrice(); $('priceTxt').textContent = yen(recipe.price)
  const m = recipe.price - P.totalCost
  $('fairTxt').textContent = `${t('fair')} ${yen(Math.round(f * 0.85 / 10) * 10)}〜${yen(Math.round(f * 1.15 / 10) * 10)} / ${t('unit')} ${yen(P.totalCost)} / ${LANG === 'ja' ? '1皿の利益' : 'Margin'} ${yen(m)}`
  $('fairTxt').className = 'fair ' + (m < 0 ? 'neg' : '')
}
let holdT = 0
for (const [id, dir] of [['pDown', -1], ['pUp', 1]]) {
  const b = $(id); const stepOnce = () => { recipe.price = priceStep(recipe.price, dir); priceUI() }
  b.addEventListener('pointerdown', e => { e.preventDefault(); tap(); stepOnce(); clearInterval(holdT); let n = 0; holdT = setInterval(() => { if (++n > 4) stepOnce() }, 90) })
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => clearInterval(holdT))
}
$('inName').oninput = () => { recipe.productName = $('inName').value.slice(0, 40) }
$('inDesc').oninput = () => { recipe.description = $('inDesc').value.slice(0, 80) }
$('bBackLab').onclick = () => { tap(); show('vLab') }
$('bOpen').onclick = () => { tap(); recipe.productName = ($('inName').value || '').trim().slice(0, 40) || t('unnamed'); recipe.description = ($('inDesc').value || '').trim().slice(0, 80); openShop(false) }

// ---------- 店 ----------
let shop = null, day = null, gameT = 0, speed = 1, acc = 0, lastF = 0, photo = null, shopRaf = 0
const shopCv = $('shopCv')
function snapshotPhoto(size) { mount($('doneStage')); return view3d.snapshot(size, size, { zoom: 0.8 }) }
function openShop(same) {
  recipe = S.normalize(recipe); P = S.analyze(recipe)
  if (!entry || (!same && entry._new)) {}
  if (!entry) { entry = { recipeId: uid(), versions: [] }; store.recipes.unshift(entry) }
  const vNo = same ? entry.versions.length : entry.versions.length + 1
  const seed = S.hashStr(entry.recipeId + ':' + (same && lastDay ? lastDay.seedTag : store.day))
  day = new S.DaySim(recipe, seed); day.seedTag = same && lastDay ? lastDay.seedTag : store.day; day.vNo = vNo; day.same = same
  photo = snapshotPhoto(480)
  if (!shop) shop = createShop(shopCv)
  show('vShop'); shop.resize()
  const col = new THREE.Color().setRGB(...P.color.map(c => c * 0.8), THREE.SRGBColorSpace)
  shop.setDay(day, { name: recipe.productName, priceText: yen(recipe.price), photo, rouxColor: col })
  gameT = D.OPEN - 12; acc = 0; lastF = performance.now(); setSpeed(1); $('custCard').hidden = true
  Snd.loop('amb', 'snd/street.mp3', 0.12); Snd.loop('bgm', 'snd/bgm.mp3', 0.36); Snd.play('bell', { vol: 0.65 })
  cancelAnimationFrame(shopRaf); shopRaf = requestAnimationFrame(shopLoop)
}
function setSpeed(s) {
  if (s === 99) { day.runAll(); gameT = day.t; return endDay() }
  speed = s; for (const b of $('speed').children) b.classList.toggle('on', +b.dataset.s === s)
}
$('speed').onclick = e => { const b = e.target.closest('button'); if (!b) return; tap(); setSpeed(+b.dataset.s) }
$('bCam').onclick = () => { tap(); shop.nextCam() }
const DT = 1 / 60
let soldShown = 0
function shopLoop(now) {
  if (cur !== 'vShop') return
  shopRaf = requestAnimationFrame(shopLoop)
  acc += Math.min(0.25, (now - lastF) / 1000); lastF = now
  while (acc >= DT) {
    acc -= DT
    const rate = (gameT < D.OPEN || gameT > D.CLOSE ? 3 : 1) * speed * 10
    gameT += rate * DT
    while (!day.done && day.t <= gameT + 2) day.step(1)
    if (day.done && gameT >= day.t) { endDay(); return }
  }
  const bub = shop.draw(gameT)
  drawBubbles(bub)
  const hh = Math.floor(Math.min(gameT, D.CLOSE) / 60), mm = Math.floor(Math.min(gameT, D.CLOSE) % 60)
  $('clock').textContent = (gameT >= D.CLOSE ? t('close') + ' ' : '') + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0')
  const sold = day.sales.filter(s => s[0] <= gameT)
  const n = sold.length, rev = n ? sold[n - 1][1] : 0
  if (n > soldShown) { Snd.play('coin', { vol: 0.33, jitter: 0.08 }); soldShown = n }
  if (n < soldShown) soldShown = n
  $('sSold').textContent = n; $('sSales').textContent = yen(rev)
  $('sQueue').textContent = day.cust.filter(c => c.tQueue != null && c.tQueue <= gameT && gameT < Math.min(c.tSeatGo ?? Infinity, c.tLeaveQ ?? Infinity)).length
}
const bubEls = new Map(), heard = new Set()
function drawBubbles(list) {
  const host = $('bubbles'), W = host.clientWidth, H = host.clientHeight, keep = new Set()
  for (const b of list.slice(0, 14)) {
    let text = b.key === 'in' ? (LANG === 'ja' ? '入ろう' : "Let's go") : b.key === 'thanks' ? (LANG === 'ja' ? 'ごちそうさま' : 'Thanks!') : react(b.key)
    if (!text) continue
    const k = b.id + ':' + b.key; keep.add(k)
    let e = bubEls.get(k); if (!e) { e = el('div', 'bub ' + (['great', 'spicyhappy', 'thanks', 'photo', 'in'].includes(b.key) ? 'good' : ['bad', 'bitter', 'spicy', 'shock', 'sweet'].includes(b.key) ? 'bad' : ''), text); host.appendChild(e); bubEls.set(k, e)
      if (!heard.has(k) && speed <= 2) { heard.add(k); if (['spicy', 'bad', 'bitter', 'shock'].includes(b.key)) Snd.play('grunt', { vol: 0.45, jitter: 0.1 }); else if (b.key === 'great' || b.key === 'spicyhappy') Snd.play('glass', { vol: 0.33 }) } }
    e.style.left = (b.x * W) + 'px'; e.style.top = (b.y * H) + 'px'
  }
  for (const [k, e] of bubEls) if (!keep.has(k)) { e.remove(); bubEls.delete(k) }
}
shopCv.addEventListener('pointerup', e => {
  if (!shop || !day) return
  const r = shopCv.getBoundingClientRect(), c = shop.pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
  const card = $('custCard'); card.textContent = ''
  if (!c) { card.hidden = true; return }
  card.appendChild(el('b', '', nm(D.CUS[c.type]))); card.appendChild(document.createTextNode('  ' + c.name + ' / ' + (LANG === 'ja' ? '予算' : 'Budget') + ' ' + yen(c.budget)))
  const lines = []
  if (c.ev && gameT >= c.tServed) { card.appendChild(el('br')); card.appendChild(starsEl(c.ev.stars)); if (c.review) lines.push(reviewText(c.review)) }
  else if (!c.entered && gameT >= c.tDecide) lines.push(t('passLook.' + (c.look || 'pass')))
  for (const l of lines) card.appendChild(el('div', '', l))
  card.hidden = false
})
function endDay() {
  cancelAnimationFrame(shopRaf); for (const [, e] of bubEls) e.remove(); bubEls.clear()
  Snd.loop('amb', null); Snd.loop('bgm', null)
  lastDay = day; lastSum = day.summary()
  const small = snapshotPhoto(200).toDataURL('image/jpeg', 0.8)
  const compact = { sold: lastSum.sold, revenue: lastSum.revenue, gross: lastSum.gross, profit: lastSum.profit, avgStars: lastSum.avgStars, price: lastSum.price, titles: lastSum.titles, unit: lastSum.unit }
  if (!day.same) { entry.versions.push({ v: day.vNo, at: Date.now(), recipe: S.cloneRecipe(recipe), sum: compact, img: small }); store.day++ }
  else if (entry.versions.length) entry.versions[entry.versions.length - 1].sum = compact
  if (entry.versions.length > 20) entry.versions.splice(1, entry.versions.length - 20)
  store.recipes = [entry, ...store.recipes.filter(x => x !== entry)].slice(0, 30)
  persist()
  Snd.play(lastSum.profit >= 0 ? 'ok' : 'bad', { vol: 0.65 })
  renderResult(); show('vResult')
}

// ---------- 結果 ----------
function renderResult() {
  const s = lastSum, b = $('resBody'); b.textContent = ''
  const head = el('div', 'resHead'), img = el('img'); img.src = photo ? photo.toDataURL('image/jpeg', 0.85) : ''; img.alt = ''
  const hx = el('div'); hx.appendChild(el('div', 'pg', t('resultT') + (lastDay ? ' / v' + lastDay.vNo : ''))); hx.appendChild(el('h2', '', recipe.productName)); if (recipe.description) hx.appendChild(el('div', 'fair', recipe.description))
  const pf = el('div', 'big ' + (s.profit >= 0 ? 'pos' : 'neg'), yen(s.profit)); hx.appendChild(pf); hx.appendChild(el('div', 'fair', t('profit')))
  head.append(img, hx); b.appendChild(head)
  const tl = el('div', 'titles'); for (const id of s.titles) tl.appendChild(el('span', '', titleName(id))); b.appendChild(tl)
  if (s.sold === 0) b.appendChild(el('div', 'rv', t('tipNoSale')))
  const prev = prevSum
  const kv = el('div', 'kv')
  const rowKV = (k, v, pv) => { kv.appendChild(el('span', '', k)); kv.appendChild(el('span', '', v)); kv.appendChild(el('span', '', pv != null ? t('vs') + ' ' + pv : '')) }
  rowKV(t('passers'), s.passers); rowKV(t('entered'), s.entered); rowKV(t('soldN'), s.sold, prev ? prev.sold : null)
  rowKV(t('price'), yen(s.price), prev ? yen(prev.price) : null); rowKV(t('unit'), yen(s.unit), prev ? yen(prev.unit) : null)
  rowKV(t('revenue'), yen(s.revenue), prev ? yen(prev.revenue) : null); rowKV(t('foodCost'), '-' + yen(s.foodCost)); rowKV(t('gross'), yen(s.gross), prev ? yen(prev.gross) : null)
  rowKV(t('fixed'), '-' + yen(s.fixed)); rowKV(t('profit'), yen(s.profit), prev ? yen(prev.profit) : null)
  rowKV(t('stars'), s.sold ? s.avgStars.toFixed(1) : '-', prev ? prev.avgStars : null); rowKV(t('finish'), s.sold ? s.finish + '%' : '-'); rowKV(t('ret'), s.sold ? s.ret + '%' : '-')
  b.appendChild(kv)
  // 客層
  const ty = el('div', 'types'), rows = Object.entries(s.byType).filter(([, x]) => x.seen > 0).sort((a, c) => (c[1].score ?? -1) - (a[1].score ?? -1))
  for (const [k, x] of rows) { ty.appendChild(el('span', '', nm(D.CUS[k]) + ' ' + x.ate + '/' + x.seen)); const i = el('i'), u = el('u'); u.style.width = (x.score ?? 0) + '%'; i.appendChild(u); ty.appendChild(i); ty.appendChild(el('span', '', x.score != null ? String(x.score) : '-')) }
  b.appendChild(sec(LANG === 'ja' ? '客層ごとの満足（食べた人/見た人）' : 'Satisfaction by type (ate/saw)', ty))
  // 入らなかった理由
  const pl = Object.entries(s.passLooks).filter(([k]) => k !== 'pass').sort((a, c) => c[1] - a[1]).slice(0, 3)
  if (pl.length) b.appendChild(sec(LANG === 'ja' ? '入らなかった人' : 'Why people walked by', el('div', 'fair', pl.map(([k, n]) => t('passLook.' + k) + ' ' + n).join(' / '))))
  // 口コミ
  const rvBox = el('div')
  for (const r of s.reviews.slice(0, 6)) { const d = el('div', 'rv'); const who = el('div', 'who'); who.appendChild(starsEl(r.stars)); who.appendChild(document.createTextNode(' ' + nm(D.CUS[r.type]))); d.appendChild(who); d.appendChild(el('div', '', reviewText(r))); rvBox.appendChild(d) }
  if (s.reviews.length) b.appendChild(sec(t('reviews'), rvBox))
  b.scrollTop = 0
}
$('bAgain').onclick = () => { tap(); prevSum = entry && entry.versions.length ? entry.versions[entry.versions.length - 1].sum : null; rebuild(true); tab = 'base'; show('vLab') }
$('bResell').onclick = () => { tap(); openShop(true) }
$('bResCol').onclick = () => { tap(); openCol() }

// ---------- 自慢画像 ----------
let shareFmt = 0, shareCv = null
$('bShare').onclick = () => { tap(); shareFmt = 0; openShare() }
function openShare() {
  const f = $('shareFmt'); f.textContent = ''
  t('shareFmt').forEach((n, i) => { const b = el('button', i === shareFmt ? 'on' : '', n); b.onclick = () => { tap(); shareFmt = i; openShare() }; f.appendChild(b) })
  shareCv = makeShareImage(shareFmt); const pv = $('sharePrev'); pv.textContent = ''; pv.appendChild(shareCv); $('mShare').hidden = false
}
function wrapText(g, text, x, y, maxW, lh, maxLines) {
  const chars = [...text]; let line = '', n = 0
  for (const ch of chars) { if (g.measureText(line + ch).width > maxW && line) { g.fillText(line, x, y); y += lh; line = ''; if (++n >= maxLines - 1) { const rest = chars.slice(chars.indexOf(ch)).join(''); let l2 = rest; while (g.measureText(l2 + '…').width > maxW && l2.length) l2 = l2.slice(0, -1); g.fillText(l2 + (l2 !== rest ? '…' : ''), x, y); return y + lh } } line += ch }
  if (line) { g.fillText(line, x, y); y += lh } return y
}
function makeShareImage(fmt) {
  const W = 1080, H = [1920, 1080, 1350][fmt], c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), s = lastSum
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2c1a0e'); gr.addColorStop(1, '#140b06'); g.fillStyle = gr; g.fillRect(0, 0, W, H)
  const ph = fmt === 1 ? 560 : fmt === 2 ? 700 : 1000, big = snapshotPhoto(ph)
  const px = fmt === 1 ? 40 : (W - ph) / 2, py = fmt === 1 ? 260 : 150
  g.save(); g.beginPath(); g.roundRect(px, py, ph, ph, 36); g.clip(); g.drawImage(big, px, py, ph, ph); g.restore()
  g.fillStyle = '#f0a53a'; g.font = '900 44px sans-serif'; g.textAlign = 'left'; g.fillText('CURRY LAB', 50, 90)
  g.fillStyle = '#bba78c'; g.font = '700 30px sans-serif'; g.textAlign = 'right'; g.fillText(t('by'), W - 50, 90)
  const tx = fmt === 1 ? 640 : 70, tw = fmt === 1 ? W - 680 : W - 140
  let y = fmt === 1 ? 300 : py + ph + 90
  g.textAlign = 'left'; g.fillStyle = '#f6ecd9'; g.font = `900 ${fmt === 1 ? 54 : 70}px sans-serif`
  y = wrapText(g, recipe.productName, tx, y, tw, fmt === 1 ? 64 : 84, 2)
  if (recipe.description) { g.fillStyle = '#bba78c'; g.font = `600 ${fmt === 1 ? 30 : 38}px sans-serif`; y = wrapText(g, recipe.description, tx, y + 4, tw, 48, 2) }
  g.fillStyle = '#ffd36b'; g.font = `900 ${fmt === 1 ? 50 : 64}px sans-serif`; g.fillText(yen(recipe.price), tx, y + 50); y += fmt === 1 ? 100 : 120
  const stat = [[t('soldN'), String(s.sold)], [t('profit'), yen(s.profit)], [t('stars'), s.sold ? s.avgStars.toFixed(1) : '-']]
  const colW = tw / 3
  stat.forEach(([k, v], i) => { g.fillStyle = '#bba78c'; g.font = '700 28px sans-serif'; g.fillText(k, tx + i * colW, y); g.fillStyle = i === 1 ? (s.profit >= 0 ? '#9be07f' : '#ff8a7a') : '#f6ecd9'; g.font = `900 ${fmt === 1 ? 42 : 52}px sans-serif`; g.fillText(v, tx + i * colW, y + 58) })
  y += 110
  if (s.titles[0]) { g.font = '900 36px sans-serif'; const tt = titleName(s.titles[0]), w = g.measureText(tt).width + 50; g.fillStyle = '#e89a2c'; g.beginPath(); g.roundRect(tx, y, w, 60, 30); g.fill(); g.fillStyle = '#2a1606'; g.fillText(tt, tx + 25, y + 43); y += 90 }
  const rvs = s.reviews.slice(0, fmt === 0 ? 2 : 1)
  if (y < H - 140) for (const r of rvs) { const sx = drawStars(g, r.stars, tx, y + 22, 28); g.fillStyle = '#f0a53a'; g.font = '700 30px sans-serif'; g.fillText(nm(D.CUS[r.type]), sx + 16, y + 20); g.fillStyle = '#f6ecd9'; g.font = '600 34px sans-serif'; y = wrapText(g, '「' + reviewText(r) + '」', tx, y + 70, tw, 46, 2) + 16; if (y > H - 140) break }
  g.fillStyle = '#7d6a55'; g.font = '700 28px sans-serif'; g.textAlign = 'center'; g.fillText('#CURRYLAB', W / 2, H - 50)
  return c
}
function shareText() { return t('shareText', { name: recipe.productName, price: yen(recipe.price), sold: lastSum.sold, profit: yen(lastSum.profit) }) + '\n' + t('by') + '\n#CURRYLAB #カレー研究所\n' + 'https://tom3games.com/play/curry-lab/' }
function toast(msg) { const e = el('div', 'toast', msg); document.body.appendChild(e); setTimeout(() => e.remove(), 1400) }
$('bShareGo').onclick = async () => {
  tap()
  const blob = await new Promise(ok => shareCv.toBlob(ok, 'image/png')), file = new File([blob], 'curry-lab.png', { type: 'image/png' })
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: shareText() }); return } } catch (e) { if (e && e.name === 'AbortError') return }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'curry-lab.png'; document.body.appendChild(a); a.click(); a.remove(); toast(t('saved'))
}
$('bShareX').onclick = () => { tap(); window.open('https://x.com/intent/post?text=' + encodeURIComponent(shareText()), '_blank', 'noopener') }
$('bShareCopy').onclick = async () => { tap(); try { await navigator.clipboard.writeText(shareText()); toast(t('copied')) } catch (e) { toast(shareText()) } }
$('bShareClose').onclick = () => { tap(); $('mShare').hidden = true }

// ---------- コレクション ----------
function openCol() {
  const L = $('colList'); L.textContent = ''
  if (!store.recipes.length) L.appendChild(el('div', 'fair', t('empty')))
  for (const e of store.recipes) {
    const v = e.versions[e.versions.length - 1]; if (!v) continue
    const it = el('div', 'colItem'), img = el('img'); img.src = v.img || ''; img.alt = ''
    const mid = el('div'); mid.appendChild(el('div', 'nm', v.recipe.productName || t('unnamed')))
    const s = v.sum || {}
    mid.appendChild(el('div', 'sub', `v${v.v} / ${yen(v.recipe.price)} / ${t('soldN')} ${s.sold ?? '-'} / ${t('profit')} ${s.profit != null ? yen(s.profit) : '-'}`))
    if (e.versions.length > 1) { const hist = e.versions.map(x => `v${x.v}:${x.sum ? yen(x.sum.profit) : '-'}`).join('  '); mid.appendChild(el('div', 'sub', t('versions') + ' ' + hist)) }
    const row = el('div', 'row')
    const bo = el('button', '', t('edit')); bo.onclick = () => { tap(); entry = e; recipe = S.normalize(S.cloneRecipe(v.recipe)); prevSum = v.sum || null; $('mCol').hidden = true; rebuild(true); tab = 'base'; show('vLab') }
    const bd = el('button', '', t('dup')); bd.onclick = () => { tap(); const n = { recipeId: uid(), versions: [{ ...JSON.parse(JSON.stringify(v)), v: 1 }] }; n.versions[0].recipe.productName = (v.recipe.productName || '') + (LANG === 'ja' ? ' のコピー' : ' copy'); store.recipes.unshift(n); persist(); openCol() }
    const bx = el('button', '', t('del')); bx.onclick = () => { tap(); if (bx.dataset.sure) { store.recipes = store.recipes.filter(x => x !== e); if (entry === e) entry = null; persist(); openCol() } else { bx.dataset.sure = 1; bx.textContent = LANG === 'ja' ? '本当に削除' : 'Really delete' } }
    row.append(bo, bd, bx); mid.appendChild(row); it.append(img, mid); L.appendChild(it)
  }
  $('mCol').hidden = false
}
$('bColClose').onclick = () => { tap(); $('mCol').hidden = true }
$('bColNew').onclick = () => { tap(); $('mCol').hidden = true; entry = null; recipe = S.newRecipe(); recipe.visualSeed = (Math.random() * 1e9) >>> 0; recipe.price = 0; prevSum = null; rebuild(true); recipe.price = 980; tab = 'base'; show('vLab') }

// ---------- 画面が出た時 ----------
function onShow(v) {
  if (v === 'vTitle') { mount($('titleStage')); view3d.V.auto = true }
  if (v === 'vHow') howPage(howI)
  if (v === 'vLab') { mount($('labStage')); view3d.V.auto = true; renderTabs(); renderPanel(); updateReadout() }
  if (v === 'vShop') soldShown = 0
}
// カレーの描画（店の画面では止める）
function loop() { requestAnimationFrame(loop); if (cur === 'vTitle' || cur === 'vLab' || cur === 'vDone') view3d.render() }
addEventListener('resize', () => { view3d.resize(); if (shop) shop.resize() })

// ---------- 起動 ----------
window.curry = { view: 'vLoad', S, D, get recipe() { return recipe }, set recipe(r) { recipe = S.normalize(r); rebuild(true); if (cur === 'vLab') { renderPanel(); updateReadout() } }, get P() { return P }, get day() { return day }, get sum() { return lastSum }, get gameT() { return gameT }, store, view3d, setSpeed: s => setSpeed(s), get shop() { return shop }, open: same => { if (cur !== 'vShop' && !recipe.productName) recipe.productName = 'test'; openShop(!!same) } }
texts(); Snd.setMute(store.muted)
;(async () => {
  const bar = $('loadBar')
  try { await loadChars(p => bar.style.width = Math.round(p * 90) + '%') } catch (e) { console.error(e) }
  recipe = store.recipes[0] ? S.normalize(S.cloneRecipe(store.recipes[0].versions.at(-1).recipe)) : (() => { const r = S.newRecipe(); r.toppings = [{ id: 'katsu', n: 1 }, { id: 'fukujin', n: 1 }]; return r })()
  rebuild(true); bar.style.width = '100%'
  show('vTitle'); loop()
  window.__curryReady = true
})()
