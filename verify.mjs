import './mute-auto.mjs'
// 画面の通し検査。node verify.mjs [port]  スクショは shots/（幅は端末の幅のまま 430px 以下）
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const PORT = process.argv[2] || 5371, URL = `http://localhost:${PORT}/`
mkdirSync('shots', { recursive: true })
let pass = 0, fail = 0
const ok = (name, cond, info = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`) }
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] })

async function open(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'ja-JP' })
  const p = await ctx.newPage(), errs = []
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); p.on('pageerror', e => errs.push(e.message))
  await p.goto(URL); await p.waitForFunction('window.__curryReady', null, { timeout: 30000 })
  return { p, errs, ctx }
}
// 本物の指のタップ（見えていて押せる場所の中心）
async function tapEl(p, sel) {
  const loc = typeof sel === 'string' ? p.locator(sel).first() : sel
  await loc.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {}); await p.waitForTimeout(60)
  const b = await loc.boundingBox(); if (!b) throw new Error('not visible: ' + sel)
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(120)
}
const shot = (p, n) => p.screenshot({ path: `shots/${n}.png` })
// 画面からはみ出している物・スクロールが出ている所
const overflow = p => p.evaluate(() => {
  const v = [...document.querySelectorAll('.view')].find(x => !x.hidden); if (!v) return 'no view'
  const W = innerWidth, H = innerHeight, bad = []
  if (document.documentElement.scrollHeight > H + 1 || document.documentElement.scrollWidth > W + 1) bad.push('page scroll')
  for (const e of v.querySelectorAll('button,h1,h2,input,.clock,.chipCost')) { const r = e.getBoundingClientRect(); if (!r.width) continue; if (e.closest('.panel,.resScroll,.tabs,.form,.colList')) continue; if (r.right > W + 1 || r.left < -1 || r.bottom > H + 1) bad.push((e.id || e.className || e.tagName) + ' ' + Math.round(r.right) + 'x' + Math.round(r.bottom)) }
  return bad.join(', ')
})

// ---- 1. 通し（390x844） ----
{
  const { p, errs } = await open(390, 844)
  ok('タイトルが出る', await p.evaluate(() => curry.view) === 'vTitle')
  await p.waitForTimeout(600); await shot(p, '01_title')
  ok('タイトルではみ出しなし', !(await overflow(p)), await overflow(p))
  await tapEl(p, '#bStart')
  ok('遊び方が出る', await p.evaluate(() => curry.view) === 'vHow')
  ok('遊び方の下に広告の枠', await p.evaluate(() => { const r = document.getElementById('howAd').getBoundingClientRect(); return r.height >= 100 }))
  await shot(p, '02_how')
  for (let i = 0; i < 3; i++) await tapEl(p, '#bHowNext')
  ok('研究室に入る', await p.evaluate(() => curry.view) === 'vLab')
  await p.waitForTimeout(400); await shot(p, '03_lab_base')
  ok('研究室ではみ出しなし', !(await overflow(p)), await overflow(p))
  // 具材を足すと味と原価が変わる
  const c0 = await p.evaluate(() => curry.P.totalCost)
  await tapEl(p, '#tabs button[data-tab="ing"]'); await p.waitForTimeout(300)
  await tapEl(p, '.card[data-ing="shrimp"]'); await p.waitForTimeout(400)
  const c1 = await p.evaluate(() => curry.P.totalCost)
  ok('具材を足すと原価が上がる', c1 > c0, `${c0} → ${c1}`)
  await shot(p, '04_lab_ing')
  ok('具材の見本が画像になっている', await p.evaluate(() => [...document.querySelectorAll('.card img')].filter(i => i.src.startsWith('data:image/png') && i.src.length > 1500).length >= 30))
  await tapEl(p, '#tabs button[data-tab="spice"]'); await p.waitForTimeout(200)
  const sp0 = await p.evaluate(() => curry.P.S.sp)
  await tapEl(p, p.locator('.lv').nth(5).locator('button').nth(4))
  const sp1 = await p.evaluate(() => curry.P.S.sp)
  ok('唐辛子を大量にすると辛さが上がる', sp1 > sp0 + 15, `${Math.round(sp0)} → ${Math.round(sp1)}`)
  await shot(p, '05_lab_spice')
  for (const tb of ['secret', 'cook', 'staple', 'top', 'plate']) { await tapEl(p, `#tabs button[data-tab="${tb}"]`); await p.waitForTimeout(200) }
  await tapEl(p, p.locator('.card').nth(6)); await p.waitForTimeout(300)
  await shot(p, '06_lab_plate')
  await tapEl(p, '#tabs button[data-tab="top"]'); await tapEl(p, '.card[data-top="katsu"]'); await p.waitForTimeout(300)
  // 調理 → 完成
  await tapEl(p, '#bCook'); await p.waitForTimeout(800); await shot(p, '07_cooking')
  await tapEl(p, '#bSkipCook')
  ok('完成の画面', await p.evaluate(() => curry.view) === 'vDone')
  await tapEl(p, '#inName'); await p.keyboard.type('<b>地獄</b>のえびカツカレー')
  await tapEl(p, '#pUp'); await tapEl(p, '#pUp')
  await p.waitForTimeout(500); await shot(p, '08_done')
  ok('完成ではみ出しなし', !(await overflow(p)), await overflow(p))
  await tapEl(p, '#bOpen')
  ok('店が開く', await p.evaluate(() => curry.view) === 'vShop')
  ok('名前は入力のまま（タグとして解釈しない）', await p.evaluate(() => curry.recipe.productName) === '<b>地獄</b>のえびカツカレー')
  await p.waitForTimeout(2500); await shot(p, '09_shop_open')
  await tapEl(p, '#speed button[data-s="5"]'); await p.waitForTimeout(4000)
  const live = await p.evaluate(() => ({ t: curry.gameT, n: curry.shop.liveCount }))
  ok('5倍で時間が進み、客が歩いている', live.t > 700 && live.n > 3, JSON.stringify(live))
  await shot(p, '10_shop_busy')
  ok('店ではみ出しなし', !(await overflow(p)), await overflow(p))
  // 客をタップ
  await tapEl(p, '#speed button[data-s="0"]')
  const pt = await p.evaluate(() => { const sh = curry.shop; for (let y = 0.3; y < 0.9; y += 0.02) for (let x = 0.05; x < 0.95; x += 0.02) { const c = sh.pick(x, y); if (c) return [x, y] } return null })
  if (pt) { const cv = await p.locator('#shopCv').boundingBox(); await p.touchscreen.tap(cv.x + pt[0] * cv.width, cv.y + pt[1] * cv.height); await p.waitForTimeout(200) }
  ok('客をタップすると情報が出る', pt && await p.evaluate(() => !document.getElementById('custCard').hidden))
  await shot(p, '11_shop_tap')
  await tapEl(p, '#bSkip'); await p.waitForTimeout(800)
  ok('結果の画面', await p.evaluate(() => curry.view) === 'vResult')
  const s = await p.evaluate(() => curry.sum)
  ok('売上 = 値段 × 販売数', s.revenue === s.price * s.sold, `${s.price}x${s.sold}=${s.revenue}`)
  ok('営業利益 = 粗利 - 20000', s.profit === s.gross - 20000)
  const txt = await p.locator('#resBody').innerText()
  ok('結果に商品名が出る', txt.includes('<b>地獄</b>のえびカツカレー'))
  ok('結果に NaN や undefined がない', !/NaN|undefined|Infinity/.test(txt))
  await shot(p, '12_result')
  ok('結果ではみ出しなし', !(await overflow(p)), await overflow(p))
  // 同じ条件で売ると同じ結果
  await tapEl(p, '#bResell'); await p.waitForTimeout(300); await tapEl(p, '#bSkip'); await p.waitForTimeout(500)
  const s2 = await p.evaluate(() => curry.sum)
  ok('同じ条件で売ると同じ結果', s2.sold === s.sold && s2.profit === s.profit, `${s.sold}/${s2.sold}`)
  // 共有画像
  await tapEl(p, '#bShare'); await p.waitForTimeout(600)
  const sz = await p.evaluate(() => { const c = document.querySelector('#sharePrev canvas'); return [c.width, c.height] })
  ok('共有画像が 9:16 で作られる', sz[0] === 1080 && sz[1] === 1920, sz.join('x'))
  await shot(p, '13_share')
  const big = await p.evaluate(() => document.querySelector('#sharePrev canvas').toDataURL('image/jpeg', 0.7))
  const { writeFileSync } = await import('node:fs'); writeFileSync('shots/14_share_full.jpg', Buffer.from(big.split(',')[1], 'base64'))
  await tapEl(p, p.locator('#shareFmt button').nth(1)); await p.waitForTimeout(400)
  ok('正方形に切り替わる', await p.evaluate(() => document.querySelector('#sharePrev canvas').height === 1080))
  await tapEl(p, '#bShareClose')
  // 改良 → 2版目
  await tapEl(p, '#bAgain'); await p.waitForTimeout(300)
  ok('改良で研究室に戻る', await p.evaluate(() => curry.view) === 'vLab')
  await tapEl(p, '#bCook'); await tapEl(p, '#bSkipCook'); await tapEl(p, '#bOpen'); await tapEl(p, '#bSkip'); await p.waitForTimeout(500)
  const vers = await p.evaluate(() => curry.store.recipes[0].versions.length)
  ok('改良した版が残る（2版）', vers === 2, String(vers))
  ok('前回との比較が出る', (await p.locator('#resBody').innerText()).includes('前回'))
  await tapEl(p, '#bResCol'); await p.waitForTimeout(300); await shot(p, '15_collection')
  ok('コレクションに出る', await p.locator('.colItem').count() >= 1)
  // 再読み込みしても残る
  await p.reload(); await p.waitForFunction('window.__curryReady')
  ok('再読み込み後も保存が残る', await p.evaluate(() => curry.store.recipes.length >= 1 && curry.store.recipes[0].versions.length === 2))
  ok('コンソールエラーなし', errs.length === 0, errs.slice(0, 3).join(' | '))
  // 極端なレシピ（64章の地獄の暗黒納豆）の見た目と性能
  await p.evaluate(() => { const r = curry.S.newRecipe(); r.spices.chili = 4; r.spiceFine = { chili: 12 }; r.secrets = [{ id: 'chocolate', g: 90 }]; r.ingredients = [{ id: 'natto', g: 300, cut: 'whole' }, { id: 'onion', g: 80, cut: 'slice' }]; r.toppings = [{ id: 'natto_t', n: 3 }, { id: 'cheese', n: 5 }]; r.simmer = 2880; r.price = 9800; r.productName = '地獄の暗黒納豆カレー'; curry.recipe = r })
  await p.waitForTimeout(500); await shot(p, '16_extreme')
  const ex = await p.evaluate(() => ({ color: curry.P.colorKind, H: curry.P.H }))
  ok('暗黒納豆は黒くなり評価が低い', ex.color === 'black' && ex.H < 30, JSON.stringify(ex))
  // 具材を全部・トッピングを全部入れても描画が壊れない（時間を測る）
  const heavy = await p.evaluate(() => { const r = curry.S.newRecipe(); r.ingredients = curry.D.INGREDIENTS.slice(0, 16).map(I => ({ id: I.id, g: I.max, cut: I.cuts[0] })); r.toppings = curry.D.TOPPINGS.slice(0, 12).map(T => ({ id: T.id, n: T.max })); const t0 = performance.now(); curry.recipe = r; const t1 = performance.now(); return { ms: Math.round(t1 - t0), ...curry.view3d.stats() } })
  ok('具材16種・トッピング12種でも組み立てられる', heavy.pieces > 50, JSON.stringify(heavy))
  await shot(p, '17_heavy')
  // 何度売っても記憶が増え続けない
  const mem = []
  for (let i = 0; i < 4; i++) { await p.evaluate(() => curry.go && curry.go()); mem.push(await p.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0)) }
  // 店のコマ数（1倍で2秒）
  await p.evaluate(() => { curry.recipe = curry.S.newRecipe() })
  await p.evaluate(() => curry.open())
  await p.waitForTimeout(1500)
  const fps = await p.evaluate(() => new Promise(ok => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else ok(Math.round(n / 2)) }; requestAnimationFrame(f) }))
  console.log('info 店のコマ数(fps)', fps)
  for (let i = 0; i < 5; i++) { await p.evaluate(() => curry.setSpeed(99)); await p.waitForTimeout(150); await p.evaluate(() => curry.open(true)); await p.waitForTimeout(400); mem.push(await p.evaluate(() => { if (window.gc) gc(); return performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0 })) }
  console.log('info JS の記憶(MB)', mem.join(' '))
  ok('5回続けて売っても記憶が大きく増えない', mem.at(-1) - mem[4] < 40, mem.join(' '))
  await p.evaluate(() => curry.setSpeed(99))
  await p.reload(); await p.waitForFunction('window.__curryReady')
  // 英語
  await tapEl(p, '#bLang'); await p.waitForTimeout(200); await shot(p, '18_title_en')
  ok('英語に切り替わる', (await p.locator('#bStart').innerText()).includes('Start'))
}
// ---- 2. 画面の大きさ ----
for (const [w, h] of [[360, 640], [430, 932]]) {
  const { p, errs } = await open(w, h)
  await tapEl(p, '#bStart'); for (let i = 0; i < 3; i++) await tapEl(p, '#bHowNext')
  await p.waitForTimeout(300)
  ok(`${w}x${h} 研究室ではみ出しなし`, !(await overflow(p)), await overflow(p))
  await shot(p, `20_lab_${w}`)
  await tapEl(p, '#bCook'); await tapEl(p, '#bSkipCook')
  ok(`${w}x${h} 完成ではみ出しなし`, !(await overflow(p)), await overflow(p))
  await tapEl(p, '#bOpen'); await p.waitForTimeout(1200)
  ok(`${w}x${h} 店ではみ出しなし`, !(await overflow(p)), await overflow(p))
  await tapEl(p, '#bSkip'); await p.waitForTimeout(500)
  ok(`${w}x${h} 結果ではみ出しなし`, !(await overflow(p)), await overflow(p))
  await shot(p, `21_result_${w}`)
  ok(`${w}x${h} コンソールエラーなし`, errs.length === 0, errs.slice(0, 3).join(' | '))
}
await browser.close()
console.log(`${pass} pass / ${fail} fail`)
process.exitCode = fail ? 1 : 0
