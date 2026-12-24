// 味・原価・客の判断・1日の営業・口コミ・称号。画面や3Dに一切さわらない（node でもそのまま動く）
// 同じレシピ・同じ種なら必ず同じ結果。営業は1分きざみで進め、早送りや飛ばしは「何分進めるか」を変えるだけ
import * as D from './db.js?v=5'

export const SCHEMA = 1
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d)

// ---------- 乱数（種つき） ----------
export function rng(seed) {
  let a = (seed >>> 0) || 1
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }

// ---------- レシピ ----------
export function newRecipe() {
  return {
    schemaVersion: SCHEMA, recipeId: '', productName: '', description: '', createdAt: 0, updatedAt: 0,
    base: 'japanese', broth: [{ id: 'chicken', p: 100 }], rouxAmount: 'm',
    // レベル番号 0〜4
    spices: { turmeric: 2, cumin: 1, coriander: 1, bay: 1 },
    // 細かく決めた g（あればレベルより優先）
    spiceFine: {},
    ingredients: [{ id: 'beef', g: 100, cut: 'normal' }, { id: 'onion', g: 100, cut: 'slice' }, { id: 'carrot', g: 50, cut: 'normal' }, { id: 'potato', g: 90, cut: 'normal' }],
    secrets: [],
    cooking: { onion: 'well', meat: 'sear', spice: 'toast', timing: 'start', heat: 'mid' },
    simmer: 60, staple: 'white', stapleSize: 'm',
    toppings: [], plate: 'oval', layout: { rice: 'left', roux: 'side', top: 'center' },
    price: 980, visualSeed: 1,
  }
}
export function cloneRecipe(r) { return JSON.parse(JSON.stringify(r)) }

// 保存データや入力をそのまま信じない。知らない id は捨て、量は上限で切る
export function normalize(r0) {
  const r = Object.assign(newRecipe(), r0 && typeof r0 === 'object' ? cloneRecipe(r0) : {})
  if (!D.BAS[r.base]) r.base = 'japanese'
  r.broth = (Array.isArray(r.broth) ? r.broth : []).filter(b => b && D.BRO[b.id]).slice(0, 2).map(b => ({ id: b.id, p: clamp(num(b.p, 50), 0, 100) }))
  if (!r.broth.length) r.broth = [{ id: 'water', p: 100 }]
  const tot = r.broth.reduce((s, b) => s + b.p, 0) || 1; r.broth.forEach(b => b.p = Math.round(b.p / tot * 100))
  if (!D.RXA[r.rouxAmount]) r.rouxAmount = 'm'
  const sp = {}; for (const k in (r.spices || {})) if (D.SPI[k]) sp[k] = clamp(Math.round(num(r.spices[k])), 0, 4); r.spices = sp
  const sf = {}; for (const k in (r.spiceFine || {})) if (D.SPI[k]) sf[k] = clamp(num(r.spiceFine[k]), 0, 20); r.spiceFine = sf
  r.ingredients = (Array.isArray(r.ingredients) ? r.ingredients : []).filter(x => x && D.ING[x.id]).slice(0, 16).map(x => {
    const I = D.ING[x.id]; return { id: x.id, g: clamp(Math.round(num(x.g, I.g)), 0, I.max), cut: I.cuts.includes(x.cut) ? x.cut : I.cuts[Math.min(1, I.cuts.length - 1)] }
  })
  r.secrets = (Array.isArray(r.secrets) ? r.secrets : []).filter(x => x && D.SEC[x.id]).slice(0, 12).map(x => ({ id: x.id, g: clamp(num(x.g, D.SEC[x.id].g), 0, D.SEC[x.id].max) }))
  const c = r.cooking || {}
  r.cooking = { onion: D.ONI[c.onion] ? c.onion : 'well', meat: D.MEA[c.meat] ? c.meat : 'sear', spice: D.SPM[c.spice] ? c.spice : 'toast', timing: D.TIM[c.timing] ? c.timing : 'start', heat: D.HEA[c.heat] ? c.heat : 'mid' }
  r.simmer = D.SIMMER_STEPS.includes(r.simmer) ? r.simmer : 60
  if (!D.STA[r.staple]) r.staple = 'white'
  if (!D.SSZ[r.stapleSize]) r.stapleSize = 'm'
  r.toppings = (Array.isArray(r.toppings) ? r.toppings : []).filter(x => x && D.TOP[x.id]).slice(0, 12).map(x => ({ id: x.id, n: clamp(Math.round(num(x.n, 1)), 1, D.TOP[x.id].max) }))
  if (!D.PLA[r.plate]) r.plate = 'oval'
  const L = r.layout || {}
  r.layout = { rice: D.RICE_POS.some(p => p.id === L.rice) ? L.rice : 'left', roux: D.ROUX_POS.some(p => p.id === L.roux) ? L.roux : 'side', top: D.TOP_POS.some(p => p.id === L.top) ? L.top : 'center' }
  r.price = clamp(Math.round(num(r.price, 980)), 10, 100000)
  r.productName = String(r.productName || '').slice(0, 40)
  r.description = String(r.description || '').slice(0, 80)
  r.visualSeed = (num(r.visualSeed, 1) >>> 0) || 1
  r.schemaVersion = SCHEMA
  return r
}
// 味と見た目に関わる部分だけの指紋（名前・値段・日時は入れない）
export function recipeKey(r) {
  const { base, broth, rouxAmount, spices, spiceFine, ingredients, secrets, cooking, simmer, staple, stapleSize, toppings, plate, layout } = r
  return JSON.stringify({ base, broth, rouxAmount, spices, spiceFine, ingredients, secrets, cooking, simmer, staple, stapleSize, toppings, plate, layout })
}
export const spiceGrams = (r, id) => (r.spiceFine && r.spiceFine[id] != null) ? r.spiceFine[id] : D.SPI[id].lv[r.spices[id] || 0]

// ---------- 味の計算 ----------
const KEYS = ['sw', 'sa', 'so', 'bi', 'um', 'ko', 'ar', 'sp', 'oi', 'fi', 'pr', 'lux', 'odd', 'cur', 'fresh', 'harsh', 'harm', 'spcut', 'look', 'visc']
const zero = () => Object.fromEntries(KEYS.map(k => [k, 0]))
const addEff = (acc, eff, k = 1) => { for (const key in eff) if (key in acc) acc[key] += eff[key] * k }
const sat = (raw, s = 45) => raw <= 0 ? 0 : 100 * (1 - Math.exp(-raw / s))

export function analyze(r0) {
  const r = normalize(r0)
  const A = zero(), cost = { base: 0, broth: 0, spice: 0, meat: 0, sea: 0, veg: 0, other: 0, secret: 0, staple: 0, topping: 0, cook: 0 }
  const flags = {}, tex = { chewy: 0, dry: 0, rubbery: 0, mushy: 0, tender: 0, crunchy: 0 }, notes = { chewy: [], rubbery: [], tender: [], mushy: [], dry: [] }
  const tags = new Map(); const tag = (t, w) => tags.set(t, (tags.get(t) || 0) + w)
  const base = D.BAS[r.base], ml = D.RXA[r.rouxAmount].ml, volK = ml / 250
  const heat = D.HEA[r.cooking.heat].f, t = r.simmer
  // 煮詰まり（長く煮るほど水が減って味が濃く・とろみが増える）
  const reduce = clamp(1 + 0.16 * Math.log2(1 + t * heat / 120), 1, 1.75)
  // 溶けた物の濃さ（同じ量の塩でもルーが少なければ濃い）
  const conc = clamp(Math.pow(250 / ml, 0.6), 0.6, 2.4) * reduce
  // 1. ベース
  addEff(A, base.d); base.tags.forEach(x => tag(x, 1)); A.visc += base.visc
  let col = { r: base.col[0], g: base.col[1], b: base.col[2], w: 1 }
  const mixCol = (c, w) => { if (!c || w <= 0) return; const W = col.w + w; col = { r: (col.r * col.w + c[0] * w) / W, g: (col.g * col.w + c[1] * w) / W, b: (col.b * col.w + c[2] * w) / W, w: W } }
  cost.base = base.cost * volK
  // 2. 出汁
  for (const b of r.broth) { const B = D.BRO[b.id], p = b.p / 100; addEff(A, B.d, p * reduce); B.tags.forEach(x => tag(x, p)); if (B.col) mixCol(B.col, B.col[3] * p * 1.6); cost.broth += B.cost * p * volK }
  if (r.broth.some(b => b.id === 'milk' || b.id === 'coconut')) A.visc += 0.04
  // 3. スパイス
  const meth = D.SPM[r.cooking.spice]; let harmN = 0, spiceKinds = 0, spiceG = 0
  for (const S of D.SPICES) {
    const g = spiceGrams(r, S.id); if (g <= 0) continue
    spiceKinds++; spiceG += g; S.tags.forEach(x => tag(x, 1))
    const eff = Math.min(g, S.opt), over = Math.max(0, g - S.opt * 1.2)
    // 仕上げに入れた物以外は煮るほど香りが飛ぶ
    const m = meth[S.kind] * (meth.keep ? 1 : Math.exp(-t * heat / 1100))
    for (const k in S.per) A[k] += S.per[k] * eff * (k === 'ar' ? m : 1) * (k === 'sp' ? conc : 1)
    for (const k in S.over) A[k] += S.over[k] * Math.pow(over, 1.15) * (k === 'sp' ? conc : 1)
    // 唐辛子は上限なし（per で量に比例）
    if (S.id === 'chili') A.sp += 0
    // 生の粉っぽさ
    if (meth.raw && S.kind === 'powder') A.bi += 0.5 * g * meth.raw
    if (g >= S.opt * 0.3 && g <= S.opt * 1.5) harmN++
    if (S.col) mixCol(S.col, S.col[3] * g)
    cost.spice += S.cost * g
  }
  A.oi += meth.oi * (spiceKinds ? 1 : 0)
  A.harm += clamp(harmN, 0, 6) * 2.5 - Math.max(0, spiceKinds - 9) * 2
  flags.spiceKinds = spiceKinds; flags.spiceG = spiceG
  // 4. 具材
  const tim = D.TIM[r.cooking.timing].f, mc = D.MEA[r.cooking.meat], oni = D.ONI[r.cooking.onion]
  let meatK = 0, foodG = 0, visiblePieces = 0, meltVisc = 0; const pieces = []
  for (const x of r.ingredients) {
    const I = D.ING[x.id], k = x.g / I.g, cut = D.CUTS[x.cut]; if (k <= 0) continue
    foodG += x.g; I.tags.forEach(y => tag(y, Math.min(k, 2)))
    const isMeat = I.cat === 'meat', isSea = I.cat === 'sea'
    const ti = isMeat ? t * heat : Math.max(5, t * heat * (I.cat === 'veg' || isSea ? tim : 1))
    // 煮崩れ（0〜1）
    let col_ = 0
    if (I.hold) col_ = 1 - Math.exp(-ti / (I.hold * cut.hold * 1.4))
    if (cut.melt) col_ = Math.max(col_, cut.melt)
    const absorb = 0.7 + 0.3 * cut.abs + 0.25 * col_
    for (const key in I.d) {
      const v = I.d[key] * k
      if (key === 'fi' || key === 'pr' || key === 'lux' || key === 'odd') A[key] += v
      else if (key === 'visc') A.visc += v * (0.3 + col_)
      else A[key] += v * absorb
    }
    if (I.col) mixCol(I.col, I.col[3] * k * (0.3 + col_ * 1.4))
    if (x.id === 'onion') { A.sw += I.d.sw * k * (oni.sw - 1); A.ko += oni.ko * Math.min(k, 2); A.bi += oni.bi * Math.min(k, 2); if (r.cooking.onion === 'amber' || r.cooking.onion === 'burnt') mixCol([0.35, 0.18, 0.06], 0.15 * k); meltVisc += 0.03 * k * col_ }
    if (x.id === 'potato' || x.id === 'pumpkin') meltVisc += 0.07 * k * col_
    if (x.id === 'spinach' && x.cut === 'paste') mixCol([0.2, 0.42, 0.1], 0.9 * k)
    // 肉: 柔らかさ・パサつき
    if (isMeat) {
      meatK += k
      if (I.tough > 0) {
        const T = clamp(ti * mc.tender / I.tough, 0, 1)
        if (T < 0.8) { tex.chewy += (0.8 - T) * Math.min(k, 2) * 18; notes.chewy.push(x.id) }
        else if (I.tough >= 120 && T >= 1) { tex.tender += Math.min(k, 2) * 8; notes.tender.push(x.id) }
      }
      if (I.dry && ti > I.dry) { tex.dry += clamp((ti - I.dry) / (I.dry * 3), 0, 1) * Math.min(k, 2) * 14; notes.dry.push(x.id); if (x.id === 'wagyu') A.lux -= I.d.lux * k * clamp((ti - I.dry) / 600, 0, 0.6) }
      if (ti > 1440 && I.tough < 240) { tex.mushy += 4 * Math.min(k, 2); notes.mushy.push(x.id) }
    }
    if (isSea && I.rub && ti > I.rub) { tex.rubbery += clamp(Math.log2(ti / I.rub) / 3, 0, 1) * Math.min(k, 2) * 16; notes.rubbery.push(x.id) }
    if (!isMeat && col_ > 0.9 && !cut.melt) {
      const delicate = I.tags.includes('green') || isSea || x.id === 'tofu' || x.id === 'tomato'
      if (delicate || ti > 1440) { tex.mushy += (delicate ? 5 : 2.5) * Math.min(k, 2); notes.mushy.push(x.id) }
    }
    if (I.cat === 'veg' && col_ < 0.3 && !cut.melt && ['carrot', 'potato', 'lotus', 'pumpkin'].includes(x.id) && ti < 20) { tex.crunchy += 4 * Math.min(k, 2) }
    if (!cut.melt) visiblePieces += k * (1 - col_ * 0.8)
    pieces.push({ id: x.id, g: x.g, cut: x.cut, c: col_, ti, k })
    cost[I.cat === 'meat' ? 'meat' : I.cat === 'sea' ? 'sea' : I.cat === 'veg' ? 'veg' : 'other'] += I.c * x.g / 100
  }
  if (meatK > 0) { const mk = Math.min(meatK, 2); A.ar += mc.ar * mk * 0.7; A.ko += mc.ko * mk * 0.7; A.oi += mc.oi * mk * 0.7 }
  A.visc += meltVisc
  // 5. 隠し味（量で効き方が変わる。opt を超えた分は逆効果）
  for (const x of r.secrets) {
    const S = D.SEC[x.id], g = x.g; if (g <= 0) continue
    S.tags.forEach(y => tag(y, g / S.opt))
    const eff = Math.min(g, S.opt), over = Math.max(0, g - S.opt * 1.15)
    for (const k in S.per) A[k] += S.per[k] * eff * (k === 'fi' || k === 'odd' ? 1 : conc)
    for (const k in S.over) A[k] += S.over[k] * Math.pow(over, 1.1) * (k === 'odd' || k === 'cur' ? 1 : conc)
    if (S.col) mixCol(S.col, S.col[3] * g * 4)
    cost.secret += S.c * g
  }
  // 6. 主食
  const st = D.STA[r.staple], sg = D.SSZ[r.stapleSize].g
  addEff(A, st.d); st.tags.forEach(y => tag(y, 1))
  if (st.vis !== 'none') { A.fi += 22 * sg / 220 * (st.vis === 'naan' || st.vis === 'bread' ? 0.85 : 1); foodG += sg }
  cost.staple = st.vis === 'none' ? 0 : st.c * sg / 100 * (st.vis === 'naan' || st.vis === 'bread' ? 2.2 : 1)
  // 7. トッピング
  let topN = 0, topKinds = 0, cheeseN = 0, friedN = 0
  for (const x of r.toppings) {
    const T = D.TOP[x.id]; topN += x.n; topKinds++
    addEff(A, T.d, x.n); T.tags.forEach(y => tag(y, x.n))
    if (T.tags.includes('cheese')) cheeseN += x.n
    if (T.tags.includes('fried')) friedN += x.n
    cost.topping += T.c * x.n
  }
  // 8. 調理の費用（長く煮るほど光熱費が上がる）
  cost.cook = 12 + 2.2 * (t * heat) / 60 + oni.cost + (mc.cost || 0)
  // 9. ルーの量による満腹・バランス
  A.fi += ml / 250 * 14 + foodG / 100 * 4.2
  const riceLike = ['rice', 'udon'].includes(st.vis), ratio = st.vis === 'none' ? 9 : ml / sg
  flags.lowRoux = (riceLike || st.vis === 'naan' || st.vis === 'bread') && ratio < 0.45
  flags.soupy = riceLike && ratio > 2.4 && r.base !== 'soup'
  flags.noIng = r.ingredients.filter(x => x.g > 0 && !D.CUTS[x.cut].melt).length === 0 && topN === 0
  flags.cheeseN = cheeseN; flags.topN = topN; flags.friedN = friedN
  // 10. 粘り
  let visc = A.visc * Math.pow(reduce, 1.2) * (ml < 120 ? 1.05 : 1)
  if (r.broth.some(b => b.id === 'water')) visc -= 0.05 * (r.broth.find(b => b.id === 'water').p / 100)
  visc = clamp(visc, 0.04, 1)
  // 11. 相性（タグ同士＋大事な組み合わせだけ個別）
  const T = id => tags.get(id) || 0, has = id => T(id) > 0
  const gOf = id => (r.secrets.find(s => s.id === id) || {}).g || 0
  const iOf = id => (r.ingredients.find(s => s.id === id) || {}).g || 0
  const comb = []
  const rule = (ok, v, key) => { if (ok) comb.push({ key, v }) }
  rule(iOf('beef') + iOf('suji') + iOf('wagyu') > 0 && iOf('onion') > 0 && r.cooking.onion === 'amber', 6, 'beefAmber')
  rule(iOf('suji') > 0 && t * heat >= 240, 7, 'sujiLong')
  rule(iOf('tomato') > 0 && (iOf('thigh') + iOf('breast') + iOf('drum')) > 0, 5, 'tomatoChicken')
  rule(has('coconut') && A.sp > 20, 5, 'coconutChili')
  rule(A.sp > 28 && cheeseN > 0, 4, 'hotCheese')
  rule(iOf('spinach') > 0 && (cheeseN > 0 || T('dairy') > 0.5), 5, 'spinachCheese')
  rule(has('seafood') && r.broth.some(b => b.id === 'seafood'), 6, 'seaStock')
  rule(r.broth.some(b => b.id === 'dashi') && gOf('soy') > 0 && gOf('soy') <= 10, 6, 'dashiSoy')
  rule(gOf('yogurt') > 0 && spiceKinds >= 3, 5, 'yogurtSpice')
  rule(gOf('butter') > 0 && gOf('butter') <= 14 && r.base === 'european', 4, 'butterEuro')
  rule(iOf('garlic') > 0 && meatK > 0, 4, 'garlicMeat')
  rule(T('katsu') > 0 && A.ko > 30, 4, 'katsuRich')
  rule(r.base === 'soup' && r.ingredients.some(x => ['large', 'whole'].includes(x.cut) && D.ING[x.id].cat === 'veg'), 5, 'soupBigVeg')
  rule(gOf('chocolate') > 0 && gOf('chocolate') <= 10 && (iOf('beef') + iOf('suji')) > 0, 4, 'chocoBeef')
  rule(gOf('coffee') > 0 && gOf('coffee') <= 3 && r.base === 'european', 4, 'coffeeEuro')
  rule(gOf('honey') > 0 && gOf('honey') <= 8 && A.sp > 30, 4, 'honeyHot')
  rule(iOf('apple') > 0 && iOf('onion') > 0, 3, 'appleOnion')
  rule(gOf('miso') > 0 && gOf('miso') <= 12 && (iOf('pork') + iOf('belly')) > 0, 5, 'misoPork')
  rule((has('natto') || iOf('natto') > 0) && (r.base === 'wafu' || r.broth.some(b => b.id === 'dashi')), 3, 'nattoWafu')
  rule(iOf('banana') > 0 && has('coconut'), 3, 'bananaCoconut')
  rule(gOf('fishsauce') > 0 && r.base === 'thai', 4, 'fishsauceThai')
  rule(iOf('chickpea') > 0 && r.base === 'indian', 3, 'chickpeaIndian')
  rule(r.staple === 'naan' && r.base === 'indian', 3, 'naanIndian')
  rule(r.staple === 'udon' && (r.base === 'wafu' || r.broth.some(b => b.id === 'dashi')), 4, 'udonDashi')
  // 悪い組み合わせ（量が多い時だけ）
  rule(gOf('sugar') > 15 && gOf('salt') > 4, -8, 'sugarSalt')
  rule(gOf('coffee') > 6 && A.sp > 55, -8, 'coffeeChili')
  rule(gOf('cream') > 50 && gOf('butter') > 25, -6, 'creamButter')
  rule((gOf('ketchup') > 30) + (gOf('yogurt') > 70) + (gOf('ume') > 12) + (r.broth.some(b => b.id === 'tomato')) >= 2 && A.so > 35, -6, 'sourPile')
  rule(gOf('chocolate') > 0 && has('seafood'), -5, 'chocoSea')
  rule(gOf('coffee') > 0 && has('seafood'), -4, 'coffeeSea')
  rule(gOf('wasabi') > 6 && A.sw > 40, -4, 'wasabiSweet')
  rule(gOf('mayo') > 25 && cheeseN >= 3, -5, 'mayoCheese')
  rule(gOf('icecream') > 60 && A.sp > 40, -4, 'iceHot')
  let compat = comb.reduce((s, c) => s + c.v, 0)
  // 重なっても異常に上がらない
  compat = clamp(compat, -20, 18)
  // 12. 数値（0〜100）に直す
  const spRaw = Math.max(0, A.sp - A.spcut * 1.0)
  const S = {
    sp: sat(spRaw, 42), sw: sat(A.sw, 50), sa: sat(A.sa, 40), so: sat(A.so, 36), bi: sat(A.bi, 34),
    um: sat(A.um, 45), ko: sat(A.ko, 48), ar: sat(A.ar, 42), oi: sat(A.oi, 50),
    fi: sat(A.fi, 80), pr: sat(A.pr, 55), lux: clamp(sat(A.lux + D.PLA[r.plate].lux, 45), 0, 100), odd: clamp(sat(A.odd + (has('weird') ? 6 : 0), 40), 0, 100),
    fresh: sat(A.fresh, 20), harsh: A.harsh,
  }
  S.cur = clamp(A.cur * 0.85 + Math.min(spiceKinds, 5) * 3 - Math.max(0, S.sw - 62) * 0.9 - Math.max(0, S.bi - 45) * 0.6, 0, 100)
  // 13. 食感の点（0〜100。高いほど良い）
  const texPen = tex.chewy + tex.dry + tex.rubbery + tex.mushy
  const texture = clamp(62 + tex.tender + tex.crunchy * 0.5 + Math.min(visiblePieces, 4) * 4 - texPen, 0, 100)
  // 14. 調和（だれにとっても美味しいか。辛さの好みは客ごとに別で見る）
  let H = 40 + 0.2 * S.um + 0.17 * S.ko + 0.1 * Math.min(S.ar, 80) + 0.1 * S.cur + A.harm + compat
  H -= Math.max(0, Math.abs(S.sa - 50) - 14) * 0.75
  H -= Math.max(0, S.bi - 22) * 1.05
  H -= Math.max(0, S.so - (r.base === 'thai' ? 42 : 32)) * 0.8
  H -= Math.max(0, S.sw - 58) * 0.65
  H -= Math.max(0, S.oi - 62) * 0.6
  H -= A.harsh * 0.85
  H -= texPen * 0.55
  const bland = (S.um + S.ko + S.sa) / 3; if (bland < 30) H -= (30 - bland) * 0.9
  if (flags.lowRoux) H -= 6
  if (S.ar > 85 && A.harsh > 6) H -= 4
  H = clamp(H, 0, 100)
  // 15. 色
  const tdark = clamp(Math.log2(1 + t * heat / 240) * 0.07, 0, 0.32)
  const C = [col.r * (1 - tdark), col.g * (1 - tdark * 1.15), col.b * (1 - tdark * 1.2)]
  const lum = 0.3 * C[0] + 0.59 * C[1] + 0.11 * C[2]
  const colorKind = lum < 0.115 ? 'black' : lum > 0.72 ? 'white' : (C[1] > C[0] * 0.95 && C[1] > C[2]) ? 'green' : (C[0] > 0.6 && C[1] < 0.3) ? 'red' : (C[0] > 0.7 && C[1] > 0.55) ? 'yellow' : 'brown'
  // 16. 見た目（買う前に客が見る物）
  const plate = D.PLA[r.plate]
  let beauty = 44 + plate.look + Math.min(topKinds, 4) * 3 + Math.min(visiblePieces, 5) * 2.4 + (A.look || 0)
  if (colorKind === 'brown' || colorKind === 'yellow') beauty += 8
  if (colorKind === 'black') beauty -= 10; if (colorKind === 'green') beauty -= 4
  if (r.layout.roux === 'neat' && plate.lux >= 6) beauty += 8
  if (r.layout.rice === 'mound' || r.layout.top === 'pile') beauty -= 3
  if (topN > 10) beauty -= (topN - 10) * 1.5
  if (flags.lowRoux) beauty -= 6
  if (S.fresh > 30) beauty += 4
  let impact = 18 + topN * 3.2 + (r.stapleSize === 'xl' ? 10 : r.stapleSize === 'xxl' ? 22 : 0) + (ml >= 520 ? 8 : 0) + (colorKind === 'black' ? 26 : colorKind === 'green' || colorKind === 'white' ? 16 : 0) + S.odd * 0.3 + (cheeseN >= 4 ? 14 : 0) + (r.plate === 'giant' ? 10 : 0) + (r.toppings.some(x => x.id === 'gold') ? 14 : 0)
  if (r.layout.top === 'pile' && topN >= 4) impact += 10
  beauty = clamp(beauty, 0, 100); impact = clamp(impact, 0, 100)
  const totalCost = Math.round(Object.values(cost).reduce((s, v) => s + v, 0))
  for (const k in cost) cost[k] = Math.round(cost[k])
  // 17. 注意書き
  const warn = []
  if (S.bi > 42) warn.push('bitter'); if (S.sa > 72) warn.push('salty'); if (S.sw > 66) warn.push('sweet')
  if (S.sp > 72) warn.push('hot'); if (flags.lowRoux) warn.push('lowRoux'); if (S.odd > 45) warn.push('unique')
  if (S.lux > 45) warn.push('luxury'); if (tex.rubbery > 6) warn.push('rubbery'); if (tex.chewy > 6) warn.push('chewy'); if (tex.mushy > 8) warn.push('mushy')
  if (bland < 26) warn.push('bland'); if (A.harsh > 8) warn.push('harsh'); if (flags.noIng) warn.push('noIng'); if (S.oi > 72) warn.push('oily')
  return {
    r, S, H: Math.round(H), compat, comb, texture: Math.round(texture), tex, notes, visc, color: C, colorKind,
    look: { beauty: Math.round(beauty), impact: Math.round(impact) }, fill: S.fi, cost, totalCost, warn, flags, conc, reduce,
    tags: Object.fromEntries(tags), ml, stapleG: sg, simmer: t, pieces,
  }
}

// 開発中に出す言葉（辛さ: かなり辛い など）
export function words(P) {
  const lv = (v, a) => v < a[0] ? 0 : v < a[1] ? 1 : v < a[2] ? 2 : v < a[3] ? 3 : 4
  return { sp: lv(P.S.sp, [12, 32, 55, 78]), sw: lv(P.S.sw, [15, 32, 52, 70]), ko: lv(P.S.ko, [20, 38, 58, 78]), ar: lv(P.S.ar, [20, 40, 62, 82]), visc: lv(P.visc * 100, [18, 38, 62, 85]) }
}

// ---------- 客 ----------
const NAMES = ['Tanaka', 'Sato', 'Suzuki', 'Takahashi', 'Ito', 'Watanabe', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Yoshida', 'Yamada', 'Sasaki', 'Yamaguchi', 'Matsumoto', 'Inoue', 'Kimura', 'Hayashi', 'Shimizu', 'Yamazaki', 'Mori', 'Abe', 'Ikeda', 'Hashimoto', 'Ishikawa', 'Ogawa', 'Fujita', 'Okada', 'Goto', 'Hasegawa']
const hourSlot = m => m < 12 * 60 ? 0 : m < 13 * 60 ? 1 : m < 14 * 60 ? 2 : m < 17 * 60 ? 3 : m < 18 * 60 ? 4 : m < 20 * 60 ? 5 : 6
const pickType = (R, minute) => {
  const s = hourSlot(minute); let tot = 0; for (const c of D.CUSTOMERS) tot += c.mix[s]
  let x = R() * tot; for (const c of D.CUSTOMERS) { x -= c.mix[s]; if (x <= 0) return c } return D.CUSTOMERS[0]
}
export function makeCustomer(R, minute, id) {
  const T = pickType(R, minute)
  // 辛い物が好きな高齢の人もいる
  const odd = T.id === 'elder' && R() < 0.2
  const c = {
    id, type: T.id, name: NAMES[Math.floor(R() * NAMES.length)],
    budget: Math.round((T.bud[0] + (T.bud[1] - T.bud[0]) * R()) / 10) * 10,
    sp: clamp(T.sp + (R() - 0.5) * 30 + (odd ? 45 : 0), 0, 100), tol: clamp(T.tol + (R() - 0.5) * 0.3 + (odd ? 0.5 : 0), 0, 1),
    fill: clamp(T.fill + (R() - 0.5) * 24, 20, 110), hunger: 0.75 + R() * 0.5, noise: (R() - 0.5) * 12, mood: (R() - 0.5) * 0.3,
    char: T.chars[Math.floor(R() * T.chars.length)], dir: R() < 0.5 ? 1 : -1, pat: T.pat * (0.7 + R() * 0.6),
  }
  // 今日は特別な日（ときどき予算が大きい人がいる）
  if (R() < 0.05) c.budget *= 3
  return c
}

// 食べた後の評価（味・値段・量・見た目…を客の好みで重みづけ）
export function evaluate(P, c, price) {
  const T = D.CUS[c.type], w = T.w, S = P.S, rs = []
  const why = (key, v, extra) => rs.push({ key, v, ...(extra || {}) })
  let taste = P.H + c.noise
  // 辛さ
  const d = S.sp - c.sp
  let spicePen = 0
  if (d > 0) spicePen = d * (1.15 - c.tol) * 0.95
  else spicePen = -d * (c.type === 'hot' ? 0.75 : 0.18)
  taste -= spicePen
  if (d > 18 && c.tol < 0.7) why('tooSpicy', -spicePen)
  if (d < -25 && c.type === 'hot') why('tooMild', -spicePen)
  // 甘さ
  const swIdeal = 34 + c.sweet
  if (S.sw > swIdeal + 22) { const p = (S.sw - swIdeal - 22) * 0.7; taste -= p; why('tooSweet', -p) }
  if (w.sweet && S.sw > 25) taste += Math.min(S.sw - 25, 30) * 0.3 * w.sweet
  if (S.bi > 36) why('tooBitter', -(S.bi - 36))
  if (S.sa > 70) why('tooSalty', -(S.sa - 70))
  if (S.so > 50) why('tooSour', -(S.so - 50))
  if (S.oi > 70) why('tooOily', -(S.oi - 70) * 0.8)
  if ((S.um + S.ko + S.sa) / 3 < 28) why('bland', -12)
  if (w.aroma) { taste += (S.ar - 50) * 0.18 * w.aroma - P.S.harsh * 0.4 * w.aroma; if (S.ar > 62 && P.S.harsh < 6) why('aroma', 10) }
  if (w.tender) { taste -= (P.tex.chewy + P.tex.rubbery) * 0.6 * w.tender; if (P.tex.tender > 6) why('tender', 8) }
  if (w.easy) taste -= Math.max(0, S.oi - 55) * 0.3 * w.easy + (P.r.ingredients.some(x => x.id === 'drum') ? 3 : 0) * w.easy
  if (P.tex.chewy > 6) why('chewy', -P.tex.chewy, { ing: P.notes.chewy[0] })
  if (P.tex.rubbery > 6) why('rubbery', -P.tex.rubbery, { ing: P.notes.rubbery[0] })
  if (P.tex.mushy > 8) why('mushy', -P.tex.mushy, { ing: P.notes.mushy[0] })
  if (P.tex.dry > 6) why('dry', -P.tex.dry, { ing: P.notes.dry[0] })
  if (P.tex.tender > 6 && !w.tender) why('tender', 6)
  const meatG = P.r.ingredients.filter(x => D.ING[x.id].cat === 'meat').reduce((a, x) => a + x.g, 0)
  if (meatG > 0 && meatG < 130 && taste > 50 && !P.r.toppings.some(x => D.TOP[x.id].tags.includes('meat'))) { taste -= 3 + (w.pr || 0) * 4; why('moreMeat', -6) }
  taste = clamp(taste, 0, 100)
  // 激辛マニアは辛さの中の旨味を見る（唐辛子だけでは喜ばない）
  let heat = 0
  if (w.heat) { heat = clamp(S.sp * 1.05, 0, 100) * (0.35 + 0.65 * P.H / 100); if (S.sp > 80 && P.H > 55) why('hotGood', 12) }
  // 値段
  const fair = 260 + taste * 9.5 + P.fill * 3 + S.lux * 14 + P.look.beauty * 1.2 + (c.type === 'rich' ? S.lux * 30 : 0)
  const rel = (price - fair) / fair
  let value = rel > 0 ? 100 - rel * 85 : 100 + Math.min(-rel, 0.6) * 30
  value = clamp(value, 0, 100)
  if (value < 38) why('expensive', -(60 - value), { price })
  if (value > 92 && price <= 900) why('cheap', 10, { price })
  // 量
  let fillS = 100 - Math.abs(P.fill - c.fill) * 1.4
  if (c.type === 'bigeater' || c.type === 'student') fillS = P.fill >= c.fill ? 100 : 100 - (c.fill - P.fill) * 1.6
  fillS = clamp(fillS, 0, 100)
  if (P.fill < c.fill - 28) why('small', -12)
  if (P.fill > c.fill + 30) why(c.type === 'bigeater' || c.type === 'student' ? 'bigGood' : 'tooBig', c.type === 'bigeater' || c.type === 'student' ? 10 : -8)
  if (P.flags.lowRoux) why('lowRoux', -14)
  if (P.flags.noIng) why('noIng', -14)
  // 見た目・意外さ・たんぱく・高級感
  const lookS = w.look > 1 ? P.look.beauty * 0.4 + P.look.impact * 0.6 : P.look.beauty
  if (w.look > 1 && P.look.impact > 70) why('photo', 10)
  let oddS = S.odd
  if (c.type !== 'weird' && c.type !== 'influencer') oddS = S.odd * (P.H > 55 ? 1 : 0.3)
  if (S.odd > 40 && taste > 62) why('weirdGood', 12)
  if (S.odd > 40 && taste < 38) why('weirdBad', -12)
  const prS = S.pr, luxS = clamp(S.lux * (0.5 + P.H / 200), 0, 100)
  if (w.pr && S.pr > 60) why('protein', 8); if (w.pr && S.pr < 30) why('lowProtein', -8)
  if (w.lux && S.lux > 50 && P.H > 55) why('luxury', 10)
  if (P.flags.cheeseN >= 4) why('cheese', P.H > 45 ? 6 : -6)
  if (P.simmer >= 1440) why('longSimmer', taste > 55 ? 4 : -6, { hours: Math.round(P.simmer / 60) })
  if (taste > 78) why('great', 14); else if (taste < 32) why('bad', -14)
  // まとめ
  const parts = [[taste, w.taste || 1], [value, w.value || 0], [fillS, w.fill || 0], [lookS, w.look || 0], [oddS, w.odd || 0], [prS, w.pr || 0], [luxS, w.lux || 0], [heat, w.heat || 0]]
  let num_ = 0, den = 0; for (const [s, k] of parts) { num_ += s * k; den += k }
  let satis = clamp(num_ / den + c.mood * 10, 0, 100)
  // まずい物は他で取り返せない
  if (taste < 25) satis = Math.min(satis, 40)
  const stars = satis < 30 ? 1 : satis < 47 ? 2 : satis < 63 ? 3 : satis < 79 ? 4 : 5
  // 見せる反応
  let react = 'ok'
  if (spicePen > 26 && c.type !== 'hot') react = 'spicy'
  else if (c.type === 'hot' && S.sp > 75 && taste > 55) react = 'spicyhappy'
  else if (rs.some(x => x.key === 'tooSweet' && x.v < -10)) react = 'sweet'
  else if (S.bi > 45) react = 'bitter'
  else if (taste < 34) react = 'bad'
  else if (P.fill > c.fill + 38 && c.type !== 'bigeater') react = 'toomuch'
  else if (P.fill < c.fill - 32) react = 'toolittle'
  else if (satis >= 78) react = 'great'
  const leftover = react === 'bad' || react === 'bitter' ? 0.55 : react === 'spicy' ? 0.4 : react === 'toomuch' ? 0.3 : react === 'sweet' ? 0.25 : 0
  const priceShock = value < 25
  rs.sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
  return { taste: Math.round(taste), value: Math.round(value), fill: Math.round(fillS), satis: Math.round(satis), stars, react, leftover, priceShock, reasons: rs.slice(0, 4), returnIntent: satis >= 66 }
}

// 店の前での判断（食べる前なので、値段・見た目・評判・好きな具材だけで決める）
export function decide(P, c, price, ctx, R) {
  const T = D.CUS[c.type], w = T.w
  const r = price / c.budget
  let pf = r <= 0.6 ? 1.1 : r <= 1 ? 1.1 - (r - 0.6) * 0.45 : r <= 1.6 ? 0.92 * Math.exp(-(r - 1) * 3.4) : 0.92 * Math.exp(-0.6 * 3.4) * Math.exp(-(r - 1.6) * 5)
  // 変わった物好きは予算を少し超えても気になる
  const curious = (w.odd || 0) * (P.look.impact + P.S.odd) / 200
  if (r > 1 && curious > 0.6) pf = Math.max(pf, 0.06 * curious)
  const lookA = P.look.beauty * (0.6 - Math.min(w.look || 0, 1.6) * 0.15) + P.look.impact * (0.15 + (w.look || 0) * 0.2 + (w.odd || 0) * 0.15)
  let p = 0.2 * c.hunger * pf * (0.45 + lookA / 75)
  const visHot = P.S.sp > 62 || P.r.spices.chili >= 3
  if (visHot && c.sp < 40) p *= 0.4
  if (visHot && c.type === 'hot') p *= 1.8
  if (w.pr && P.S.pr > 50) p *= 1.25
  if (w.lux && P.S.lux > 45) p *= 1.5
  if (c.type === 'kid' && P.S.sw > 40 && !visHot) p *= 1.2
  p *= 0.55 + 0.15 * ctx.rep
  if (ctx.queue > 0) p *= 1 + 0.07 * Math.min(ctx.queue, 6)
  if (ctx.queue >= 6 && c.pat < 20) p *= 0.4
  p = clamp(p, 0, 0.9)
  const enter = R() < p
  let look = 'pass'
  if (!enter) {
    if (r > 2.2) look = 'shock'
    else if (visHot && c.sp < 40) look = 'hot'
    else if (P.look.impact > 62 && R() < 0.35) look = 'photo'
    else if (R() < 0.3) look = 'think'
  }
  return { enter, p, look }
}

// ---------- 1日の営業 ----------
// 距離はメートル、時間はゲームの分。描画はこの表の時刻から位置を出すだけ（描画が結果を変えない）
export const LAYOUT = { walk: 0.45, streetHalf: 17, boardX: 2.0, doorX: 3.6, toBoard: 2, boardStop: [3, 6], doorWalk: 4, seatWalk: 7, regWalk: 5, outWalk: 4, order: 2, pay: 2, kitchens: 2, queueMax: 8 }

export class DaySim {
  constructor(recipe, seed, opts = {}) {
    this.P = analyze(recipe); this.price = this.P.r.price; this.seed = seed >>> 0
    this.R = rng(this.seed ^ 0x9e3779b9); this.t = D.OPEN - 40; this.end = D.CLOSE + 120
    this.cust = []; this.queue = []; this.seats = new Array(D.SEATS).fill(null); this.kitchen = []
    // 店の前に着く予定の通行人
    this.pending = []
    this.rep = opts.rep != null ? opts.rep : 3; this.repN = 0; this.repSum = 0
    // [分, 売上累計, 販売数]
    this.reviews = []; this.done = false; this.nextId = 1; this.sales = []
    this.revenue = 0; this.sold = 0
    // 通行人の到着（店の前の看板に着く時刻）を先に全部決める
    for (let m = D.OPEN - 40; m < D.CLOSE; m++) {
      const s = hourSlot(m), lam = [0.62, 1.3, 0.92, 0.5, 0.72, 1.08, 0.6][s]
      let n = Math.floor(lam); if (this.R() < lam - n) n++
      for (let i = 0; i < n; i++) this.pending.push({ at: m + this.R(), c: makeCustomer(this.R, m, this.nextId++) })
    }
  }
  get finished() { return this.done }
  // n 分進める（何回に分けて呼んでも結果は同じ）
  step(n = 1) { for (let i = 0; i < n && !this.done; i++) this.tick(); return this }
  runAll() { while (!this.done) this.tick(); return this }
  tick() {
    const t = this.t, L = LAYOUT, R = this.R
    // 1. 看板の前に来た人
    while (this.pending.length && this.pending[0].at < t + 1) {
      const { at, c } = this.pending.shift(); const x = c
      x.tBoard = at; x.tSpawn = at - (L.streetHalf + (x.dir > 0 ? L.boardX : -L.boardX)) / L.walk
      x.stop = L.boardStop[0] + R() * (L.boardStop[1] - L.boardStop[0])
      if (at < D.OPEN || at >= D.LAST_ORDER) { x.closed = 1; x.entered = false; x.stop = at < D.OPEN ? 0 : 1.5; x.look = 'pass' }
      else {
        const dcs = decide(this.P, x, this.price, { rep: this.rep, queue: this.queue.length }, R)
        x.entered = dcs.enter; x.look = dcs.look; x.pEnter = dcs.p
        if (x.entered && this.queue.length >= L.queueMax) { x.entered = false; x.look = 'full' }
      }
      x.tDecide = at + x.stop
      if (x.entered) { x.tDoor = x.tDecide + L.doorWalk; x.state = 'toDoor' }
      else { x.tGone = x.tDecide + (L.streetHalf + (x.dir > 0 ? -L.boardX : L.boardX)) / L.walk; x.state = 'gone' }
      this.cust.push(x)
    }
    // 2. 入口に着いた人は列へ
    for (const x of this.cust) if (x.state === 'toDoor' && x.tDoor <= t) { x.state = 'queue'; x.tQueue = x.tDoor; this.queue.push(x) }
    // 3. 列の人: 待ちきれなければ帰る
    for (const x of [...this.queue]) if (t - x.tQueue > x.pat && this.queue.indexOf(x) > 0) {
      this.queue.splice(this.queue.indexOf(x), 1); x.state = 'gone'; x.abandon = 1; x.tLeaveQ = t; x.tGone = t + (L.streetHalf) / L.walk
    }
    // 4. 席が空いていれば案内（同じ席に2人座らない）
    for (let s = 0; s < this.seats.length && this.queue.length; s++) if (!this.seats[s]) {
      const x = this.queue.shift(); this.seats[s] = x; x.seat = s; x.tSeatGo = t; x.tSeat = t + L.seatWalk; x.state = 'toSeat'
    }
    // 5. 座った→注文→厨房
    for (const x of this.cust) {
      if (x.state === 'toSeat' && x.tSeat <= t) { x.state = 'order'; x.tOrder = x.tSeat + L.order }
      if (x.state === 'order' && x.tOrder <= t) { x.state = 'wait'; this.kitchen.push(x) }
    }
    // 厨房は同時に2皿まで
    const cooking = this.cust.filter(x => x.state === 'cooking')
    while (cooking.length < L.kitchens && this.kitchen.length) {
      const x = this.kitchen.shift(); x.state = 'cooking'; x.tCook = t; x.tServed = t + 4 + Math.min(this.P.flags.topN, 12) * 0.35 + R() * 2; cooking.push(x)
    }
    // 6. 食べる
    for (const x of this.cust) {
      if (x.state === 'cooking' && x.tServed <= t) {
        x.state = 'eat'; const e = evaluate(this.P, x, this.price); x.ev = e
        const dur = (13 + this.P.fill * 0.1 + (e.react === 'spicy' ? 6 : 0) + (e.react === 'toomuch' ? 6 : 0) - (e.react === 'great' ? 2 : 0) + R() * 4) * (1 - e.leftover * 0.5)
        x.tEatEnd = x.tServed + dur
      }
      if (x.state === 'eat' && x.tEatEnd <= t) { x.state = 'toReg'; x.tReg = t + L.regWalk; this.seats[x.seat] = null; x.tSeatFree = t }
      if (x.state === 'toReg' && x.tReg <= t) {
        x.state = 'pay'; x.tPaid = t + L.pay
      }
      if (x.state === 'pay' && x.tPaid <= t) {
        x.state = 'out'; x.tOut = t + L.outWalk; this.revenue += this.price; this.sold++; this.sales.push([t, this.revenue, this.sold])
        // 口コミ（強い気持ちの人ほど書く）
        const e = x.ev, pPost = c => (c.type === 'critic' || c.type === 'influencer') ? 0.9 : 0.22 + Math.abs(e.satis - 55) / 90
        if (R() < pPost(x)) { const rv = makeReview(this.P, x, e, R); x.review = rv; this.reviews.push(rv) }
        this.repSum += e.stars; this.repN++; this.rep = (this.repSum + 3 * 4) / (this.repN + 4)
      }
      if (x.state === 'out' && x.tOut <= t) { x.state = 'gone'; x.tGone = x.tOut + (L.streetHalf - L.doorX * x.dir) / L.walk }
    }
    this.t++
    const busy = this.cust.some(x => !['gone'].includes(x.state)) || this.queue.length
    if (this.t >= D.CLOSE && !busy) this.done = true
    // 念のため打ち切り
    if (this.t >= this.end) {
      for (const x of this.cust) if (x.state !== 'gone') { x.state = 'gone'; x.tGone = this.t; x.cut = 1 }
      this.done = true
    }
  }
  summary() { return summarize(this) }
}

export function runDay(recipe, seed, opts) { const d = new DaySim(recipe, seed, opts); d.runAll(); return { day: d, sum: d.summary() } }

function summarize(d) {
  const P = d.P, price = d.price, unit = P.totalCost
  const passers = d.cust.length, entered = d.cust.filter(x => x.entered).length
  const ate = d.cust.filter(x => x.ev), sold = d.sold
  const revenue = sold * price, foodCost = sold * unit, gross = revenue - foodCost, fixed = D.FIXED_COST, profit = gross - fixed
  const byType = {}
  for (const x of d.cust.filter(x => !x.closed)) {
    const b = byType[x.type] || (byType[x.type] = { seen: 0, entered: 0, ate: 0, satSum: 0, stars: 0 })
    b.seen++; if (x.entered) b.entered++
    if (x.ev) { b.ate++; b.satSum += x.ev.satis; b.stars += x.ev.stars }
  }
  for (const k in byType) { const b = byType[k]; b.score = b.ate ? Math.round(b.satSum / b.ate) : null }
  const scored = Object.entries(byType).filter(([, b]) => b.ate >= 2).sort((a, b) => b[1].score - a[1].score)
  const avgStars = ate.length ? ate.reduce((s, x) => s + x.ev.stars, 0) / ate.length : 0
  const finish = ate.length ? ate.filter(x => x.ev.leftover === 0).length / ate.length : 0
  const ret = ate.length ? ate.filter(x => x.ev.returnIntent).length / ate.length : 0
  const reasonCount = {}
  for (const x of ate) for (const r of x.ev.reasons) { const k = r.key; reasonCount[k] = reasonCount[k] || { n: 0, v: 0 }; reasonCount[k].n++; reasonCount[k].v += r.v }
  const why = Object.entries(reasonCount).map(([k, v]) => ({ key: k, n: v.n, v: v.v / v.n })).sort((a, b) => Math.abs(b.v * b.n) - Math.abs(a.v * a.n))
  // 入らなかった理由
  const lookCount = {}; for (const x of d.cust) if (!x.entered && !x.closed) lookCount[x.look] = (lookCount[x.look] || 0) + 1
  const s = {
    price, unit, passers, entered, ordered: ate.length, sold, revenue, foodCost, gross, fixed, profit,
    avgStars: Math.round(avgStars * 10) / 10, finish: Math.round(finish * 100), ret: Math.round(ret * 100),
    abandoned: d.cust.filter(x => x.abandon).length, full: d.cust.filter(x => x.look === 'full').length,
    byType, top: scored.slice(0, 2).map(x => x[0]), worst: scored.length > 2 ? scored.slice(-1).map(x => x[0]) : [],
    praise: why.filter(x => x.v > 0).slice(0, 3), complaints: why.filter(x => x.v < 0).slice(0, 3), passLooks: lookCount,
    reviews: pickReviews(d.reviews), allReviews: d.reviews.length, sales: d.sales, H: P.H, seed: d.seed,
  }
  s.titles = titles(P, s)
  return s
}

// ---------- 口コミ ----------
// 文はここでは作らない（言語ごとの文型は i18n.js）。何について言うか（key）と差し込む値だけを決める
function makeReview(P, x, e, R) {
  const neg = e.reasons.filter(r => r.v < 0), pos = e.reasons.filter(r => r.v > 0)
  let pick
  if (e.stars <= 2 && neg.length) pick = neg[0]
  else if (e.stars >= 4 && pos.length) pick = pos[Math.floor(R() * Math.min(2, pos.length))]
  else pick = (neg[0] && R() < 0.6) ? neg[0] : (pos[0] || { key: e.stars >= 4 ? 'great' : e.stars <= 2 ? 'bad' : 'fine' })
  if (!pick) pick = { key: 'fine' }
  // 差し込む具材は実際に入っている物だけ（矛盾を出さない）
  const ings = P.r.ingredients.filter(i => i.g > 0).map(i => i.id), tops = P.r.toppings.map(t => t.id), secs = P.r.secrets.filter(s => s.g > 0).sort((a, b) => b.g / D.SEC[b.id].opt - a.g / D.SEC[a.id].opt).map(s => s.id)
  const main = ings.find(i => ['meat', 'sea'].includes(D.ING[i].cat)) || tops.find(t => D.TOP[t].tags.includes('meat')) || ings[0] || null
  const loud = secs.find(s => P.r.secrets.find(q => q.id === s).g > D.SEC[s].opt * 1.5) || null
  return { type: x.type, name: x.name, stars: e.stars, key: pick.key, ing: pick.ing || main, sec: loud, top: tops[0] || null, price: P.r.price, hours: Math.round(P.simmer / 60), v: Math.floor(R() * 3), seat: x.seat }
}
function pickReviews(all) {
  // 同じ話題ばかり並べない。星の高い物と低い物を混ぜる
  const seen = new Map(), out = []
  const sorted = [...all].sort((a, b) => (b.type === 'critic') - (a.type === 'critic'))
  for (const r of sorted) { const n = seen.get(r.key) || 0; if (n >= 2) continue; seen.set(r.key, n + 1); out.push(r); if (out.length >= 10) break }
  return out
}

// ---------- 称号 ----------
export function titles(P, s) {
  const out = [], S = P.S, add = (id, ok) => { if (ok) out.push(id) }
  add('nobody', s.sold === 0)
  add('redMachine', s.profit < -30000 && s.sold > 10)
  add('closing', s.profit < -15000 && !out.includes('redMachine') && s.sold > 0)
  add('wrongPrice', s.price >= 5000 && s.sold <= 3)
  add('cheapest', P.totalCost < 120)
  add('profitDemon', s.profit > 90000)
  add('revolution', s.avgStars >= 4.5 && s.sold >= 60)
  add('genius', s.avgStars >= 4.3 && !out.includes('revolution'))
  add('fireLord', S.sp > 82)
  add('sweetMaster', S.sw > 60 && S.sp < 25 && s.avgStars >= 3.5)
  add('meatViolence', P.r.ingredients.filter(i => D.ING[i.id].cat === 'meat').reduce((a, i) => a + i.g, 0) + P.r.toppings.filter(t => D.TOP[t.id].tags.includes('meat')).length * 120 > 450)
  add('cheeseSea', P.flags.cheeseN >= 4)
  add('traffic', P.r.ingredients.length >= 9)
  add('richOnly', s.byType.rich && s.byType.rich.ate >= 3 && s.price >= 3000)
  add('studentSavior', s.byType.student && s.byType.student.score >= 75 && s.price <= 900)
  add('muscle', S.pr > 70)
  add('photoGenius', P.look.impact > 75)
  add('heretic', S.odd > 55 && s.avgStars >= 3.5)
  add('experiment', S.odd > 45 && s.avgStars < 2.5)
  add('whatIsCurry', S.cur < 30)
  add('rouxMissing', P.flags.lowRoux)
  add('riceMountain', P.r.stapleSize === 'xxl')
  add('overSimmer', P.simmer >= 1440)
  add('spiceWizard', P.flags.spiceKinds >= 6 && S.ar > 60 && P.S.harsh < 5)
  if (!out.length) out.push(s.avgStars >= 3.5 ? 'solid' : 'ordinary')
  return out
}

// ---------- 品質チェック用（テストから使う）----------
export function randomRecipe(R) {
  const r = newRecipe(), pick = a => a[Math.floor(R() * a.length)]
  r.base = pick(D.BASES).id
  r.broth = [{ id: pick(D.BROTHS).id, p: 100 }]; if (R() < 0.4) { r.broth[0].p = 60; r.broth.push({ id: pick(D.BROTHS).id, p: 40 }) }
  r.rouxAmount = pick(D.ROUX_AMOUNTS).id
  r.spices = {}; for (const S of D.SPICES) if (R() < 0.4) r.spices[S.id] = Math.floor(R() * 5)
  r.ingredients = []; const n = Math.floor(R() * 8); for (let i = 0; i < n; i++) { const I = pick(D.INGREDIENTS); if (!r.ingredients.some(x => x.id === I.id)) r.ingredients.push({ id: I.id, g: Math.round(R() * I.max), cut: pick(I.cuts) }) }
  r.secrets = []; const m = Math.floor(R() * 5); for (let i = 0; i < m; i++) { const S = pick(D.SECRETS); if (!r.secrets.some(x => x.id === S.id)) r.secrets.push({ id: S.id, g: Math.round(R() * S.max) }) }
  r.cooking = { onion: pick(D.ONION_FRY).id, meat: pick(D.MEAT_COOK).id, spice: pick(D.SPICE_METHOD).id, timing: pick(D.TIMING).id, heat: pick(D.HEAT).id }
  r.simmer = pick(D.SIMMER_STEPS); r.staple = pick(D.STAPLES).id; r.stapleSize = pick(D.STAPLE_SIZES).id
  r.toppings = []; const k = Math.floor(R() * 5); for (let i = 0; i < k; i++) { const T = pick(D.TOPPINGS); if (!r.toppings.some(x => x.id === T.id)) r.toppings.push({ id: T.id, n: 1 + Math.floor(R() * T.max) }) }
  r.plate = pick(D.PLATES).id; r.layout = { rice: pick(D.RICE_POS).id, roux: pick(D.ROUX_POS).id, top: pick(D.TOP_POS).id }
  r.price = pick([10, 100, 300, 500, 980, 1500, 3000, 9800, 50000, 100000, Math.round(R() * 5000)])
  return r
}
