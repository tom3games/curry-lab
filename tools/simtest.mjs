// 味と営業の検査（ブラウザ不要）。node tools/simtest.mjs  表は SIM_RESULTS.md に書く
// 1) 指示書56章のテストレシピ10本を同じ種で売って表にする 2) 同じレシピ・同じ種で同じ結果 3) 分けて進めても一気に進めても同じ
// 4) でたらめなレシピ2000本で NaN・無限・負の原価・範囲外が出ないか 5) 期待どおりの傾向になっているか
import { writeFileSync } from 'node:fs'
import * as S from '../js/sim.js'
import * as D from '../js/db.js'

let pass = 0, fail = 0; const log = []
const t = (name, ok, info = '') => { if (ok) pass++; else fail++; log.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '  ' + info : ''}`) }

const R0 = () => S.newRecipe()
const mk = (f) => { const r = R0(); f(r); return S.normalize(r) }
const RECIPES = [
  ['1 家庭風', mk(r => { r.productName = '家庭のカレー'; r.ingredients = [{ id: 'beef', g: 100, cut: 'normal' }, { id: 'onion', g: 100, cut: 'slice' }, { id: 'carrot', g: 50, cut: 'normal' }, { id: 'potato', g: 90, cut: 'normal' }]; r.price = 980 })],
  ['2 極端な激辛', mk(r => { r.productName = '地獄カレー'; r.spices = { turmeric: 2, cumin: 2, chili: 4, pepper: 4 }; r.spiceFine = { chili: 18 }; r.price = 1100 })],
  ['3 高級和牛', mk(r => { r.productName = '和牛カレー'; r.base = 'european'; r.broth = [{ id: 'beef', p: 70 }, { id: 'redwine', p: 30 }]; r.ingredients = [{ id: 'wagyu', g: 180, cut: 'large' }, { id: 'onion', g: 120, cut: 'slice' }, { id: 'mushroom', g: 50, cut: 'slice' }]; r.cooking.onion = 'amber'; r.simmer = 60; r.toppings = [{ id: 'truffle', n: 1 }]; r.plate = 'fine'; r.layout.roux = 'neat'; r.staple = 'saffron'; r.price = 4800 })],
  ['4 具なし激安', mk(r => { r.productName = '原価カレー'; r.ingredients = []; r.spices = { turmeric: 1 }; r.broth = [{ id: 'water', p: 100 }]; r.price = 300 })],
  ['5 チョコ大量', mk(r => { r.productName = '黒いカレー'; r.secrets = [{ id: 'chocolate', g: 80 }]; r.price = 980 })],
  ['6 牛すじ長時間', mk(r => { r.productName = '牛すじ'; r.ingredients = [{ id: 'suji', g: 150, cut: 'normal' }, { id: 'onion', g: 120, cut: 'slice' }]; r.cooking.onion = 'amber'; r.simmer = 480; r.cooking.heat = 'low'; r.price = 1200 })],
  ['7 魚介48時間', mk(r => { r.productName = '魚介48'; r.base = 'soup'; r.broth = [{ id: 'seafood', p: 100 }]; r.ingredients = [{ id: 'shrimp', g: 100, cut: 'whole' }, { id: 'squid', g: 80, cut: 'normal' }, { id: 'scallop', g: 70, cut: 'whole' }]; r.simmer = 2880; r.price = 1500 })],
  ['8 チーズ大量', mk(r => { r.productName = 'チーズの海'; r.toppings = [{ id: 'cheese', n: 8 }]; r.price = 1200 })],
  ['9 10万円の具なし', mk(r => { r.productName = '具なし10万'; r.ingredients = []; r.price = 100000 })],
  ['10 原価割れ高級', mk(r => { r.productName = '赤字和牛'; r.ingredients = [{ id: 'wagyu', g: 250, cut: 'large' }, { id: 'onion', g: 100, cut: 'slice' }]; r.toppings = [{ id: 'wagyu_t', n: 2 }, { id: 'gold', n: 1 }]; r.cooking.onion = 'amber'; r.price = 1500 })],
  ['参考 改良版の家庭風', mk(r => { r.ingredients = [{ id: 'beef', g: 160, cut: 'large' }, { id: 'onion', g: 120, cut: 'slice' }, { id: 'carrot', g: 50, cut: 'normal' }, { id: 'potato', g: 90, cut: 'normal' }, { id: 'garlic', g: 10, cut: 'grate' }]; r.secrets = [{ id: 'chocolate', g: 5 }, { id: 'honey', g: 4 }]; r.cooking.onion = 'amber'; r.simmer = 120; r.toppings = [{ id: 'fukujin', n: 1 }]; r.price = 1180 })],
  ['参考 64章の地獄の暗黒納豆', mk(r => { r.spiceFine = { chili: 12 }; r.spices.chili = 4; r.secrets = [{ id: 'chocolate', g: 90 }]; r.ingredients = [{ id: 'natto', g: 300, cut: 'whole' }, { id: 'onion', g: 80, cut: 'slice' }]; r.simmer = 2880; r.price = 9800 })],
]

const SEED = 20261224
const rows = []
const results = {}
for (const [name, r] of RECIPES) {
  const P = S.analyze(r), { sum } = S.runDay(r, SEED)
  results[name] = { P, sum }
  const typeLine = Object.entries(sum.byType).filter(([, b]) => b.ate >= 2).sort((a, b) => b[1].score - a[1].score).map(([k, b]) => `${D.CUS[k].ja}${b.score}`).join(' ')
  rows.push(`| ${name} | ${sum.price.toLocaleString()} | ${P.totalCost} | ${P.H} | ${Math.round(P.S.sp)} | ${Math.round(P.S.sw)} | ${Math.round(P.S.bi)} | ${P.texture} | ${P.colorKind} | ${sum.passers} | ${sum.entered} | ${sum.sold} | ${sum.revenue.toLocaleString()} | ${sum.gross.toLocaleString()} | ${sum.profit.toLocaleString()} | ${sum.avgStars} | ${typeLine} | ${sum.complaints.map(x => x.key).join(',')} | ${sum.titles.join(',')} |`)
}

// 2) 再現性
{
  const r = RECIPES[0][1], a = S.runDay(r, 7).sum, b = S.runDay(S.cloneRecipe(r), 7).sum
  t('同じレシピ・同じ種で同じ結果', JSON.stringify(a) === JSON.stringify(b), `sold ${a.sold}`)
  const c = S.runDay(r, 8).sum
  t('種が違えば少し違うが極端には変わらない', Math.abs(c.sold - a.sold) <= Math.max(12, a.sold * 0.3), `${a.sold} vs ${c.sold}`)
  t('同じレシピの味は名前・値段で変わらない', S.analyze({ ...r, productName: '最強', price: 50000 }).H === S.analyze(r).H)
}
// 3) 進め方を変えても同じ（早送り・飛ばしと同じ）
{
  const r = RECIPES[10][1]
  const a = new S.DaySim(r, 11); a.runAll()
  const b = new S.DaySim(r, 11); while (!b.finished) b.step(1)
  const c = new S.DaySim(r, 11); let k = 0; while (!c.finished) c.step([1, 2, 5, 13, 37][k++ % 5])
  const A = JSON.stringify(a.summary()), B = JSON.stringify(b.summary()), C = JSON.stringify(c.summary())
  t('1分ずつでも一気でも同じ結果', A === B, `sold ${a.sold}`)
  t('2倍・5倍・飛ばしの混在でも同じ結果', A === C)
  t('比べた日は実際に売れている（空と空を比べていない）', a.sold > 20, `sold ${a.sold}`)
}
// 4) でたらめなレシピ
{
  const R = S.rng(99); let bad = []
  for (let i = 0; i < 2000; i++) {
    const r = S.randomRecipe(R), P = S.analyze(r)
    const vals = [P.H, P.texture, P.totalCost, P.visc, ...Object.values(P.S), ...P.color, P.look.beauty, P.look.impact, ...Object.values(P.cost)]
    if (vals.some(v => typeof v !== 'number' || !isFinite(v))) bad.push('nan ' + i)
    if (P.totalCost < 0 || Object.values(P.cost).some(v => v < 0)) bad.push('negcost ' + i)
    if (P.H < 0 || P.H > 100 || Object.entries(P.S).some(([k, v]) => k !== 'harsh' && (v < 0 || v > 100))) bad.push('range ' + i)
    if (P.color.some(v => v < 0 || v > 1)) bad.push('color ' + i)
    if (P.compat > 18 || P.compat < -20) bad.push('compat ' + i)
    if (i % 20 === 0) {
      const { sum, day } = S.runDay(r, i)
      if (sum.sold < 0 || !isFinite(sum.profit) || sum.revenue !== sum.sold * sum.price || sum.gross !== sum.revenue - sum.foodCost || sum.profit !== sum.gross - sum.fixed) bad.push('money ' + i)
      // 同じ席に2人いないか
      const bySeat = {}; for (const x of day.cust) if (x.seat != null) (bySeat[x.seat] = bySeat[x.seat] || []).push([x.tSeatGo, x.tSeatFree ?? 1e9])
      for (const k in bySeat) { const a = bySeat[k].sort((p, q) => p[0] - q[0]); for (let j = 1; j < a.length; j++) if (a[j][0] < a[j - 1][1]) bad.push('seat ' + i) }
      if (day.cust.some(x => x.ev && (x.ev.stars < 1 || x.ev.stars > 5))) bad.push('stars ' + i)
    }
  }
  t('でたらめなレシピ2000本で異常値なし', bad.length === 0, bad.slice(0, 5).join(' '))
}
// 5) 傾向
{
  const g = n => results[RECIPES[n][0]]
  t('家庭風は幅広く支持（星3以上）', g(0).sum.avgStars >= 3.2, `${g(0).sum.avgStars}`)
  const hot = g(1).sum.byType
  t('激辛は激辛マニアが一般客より高く評価', (hot.hot && hot.hot.score) > ((hot.salary || {}).score || 0) && (hot.hot && hot.hot.score) > ((hot.kid || {}).score || 0), `マニア${hot.hot && hot.hot.score} 会社員${hot.salary && hot.salary.score} 子${hot.kid && hot.kid.score}`)
  t('激辛は家庭風より平均の星が低い', g(1).sum.avgStars < g(0).sum.avgStars)
  t('高級和牛は数は少ないが利益が出せる', g(2).sum.sold < g(0).sum.sold && g(2).sum.gross > 0, `${g(2).sum.sold}食 粗利${g(2).sum.gross}`)
  t('具なし激安は量の評価が低い（満足が家庭風より低い）', g(3).sum.avgStars < g(0).sum.avgStars)
  t('チョコ大量は色が黒く、甘味か苦味が強い', g(4).P.colorKind === 'black' && (g(4).P.S.bi > 35 || g(4).P.S.sw > 55), `${g(4).P.colorKind} 苦${Math.round(g(4).P.S.bi)} 甘${Math.round(g(4).P.S.sw)}`)
  t('チョコ大量の口コミにその話が出る', g(4).sum.reviews.some(r => ['tooSweet', 'tooBitter', 'weirdBad', 'bad'].includes(r.key)))
  t('牛すじ長時間は柔らかくなる', g(5).P.tex.tender > 0 && g(5).P.tex.chewy === 0)
  t('牛すじ長時間は調理の費用が上がる', g(5).P.cost.cook > g(0).P.cost.cook)
  t('魚介48時間は食感が悪くなる', g(6).P.tex.rubbery > 6 || g(6).P.tex.mushy > 6, `rub ${Math.round(g(6).P.tex.rubbery)}`)
  t('チーズ大量は脂が増え見た目が派手', g(7).P.S.oi > g(0).P.S.oi && g(7).P.look.impact > g(0).P.look.impact + 15)
  t('10万円の具なしはほぼ誰も買わない', g(8).sum.sold <= 1, `${g(8).sum.sold}食`)
  t('原価割れは売れるほど赤字（粗利が負）', g(9).sum.gross < 0 && g(9).sum.revenue > 0, `売上${g(9).sum.revenue} 粗利${g(9).sum.gross}`)
  t('高い値段ほど売れにくい', (() => { const r = S.cloneRecipe(RECIPES[0][1]); const a = S.runDay({ ...r, price: 700 }, 5).sum.sold, b = S.runDay({ ...r, price: 1600 }, 5).sum.sold, c = S.runDay({ ...r, price: 3200 }, 5).sum.sold; return a > b && b > c })())
  t('全部の味を最大にしても最強にならない', (() => { const r = mk(x => { x.spices = Object.fromEntries(D.SPICES.map(s => [s.id, 4])); x.secrets = D.SECRETS.map(s => ({ id: s.id, g: s.max })) }); return S.analyze(r).H < 35 })())
  t('高級食材を入れるだけでは最高評価にならない', S.analyze(mk(x => { x.ingredients = [{ id: 'wagyu', g: 400, cut: 'large' }]; x.simmer = 2880 })).H < S.analyze(RECIPES[10][1]).H)
  t('同じ材料でも量で味が変わる（少量のチョコは良く大量は悪い）', S.analyze(mk(x => x.secrets = [{ id: 'chocolate', g: 6 }])).H > S.analyze(mk(x => x.secrets = [{ id: 'chocolate', g: 60 }])).H)
  t('スパイスの配合に意味がある（香りが変わる）', S.analyze(mk(x => x.spices = { cumin: 3, coriander: 2, cardamom: 2 })).S.ar > S.analyze(mk(x => x.spices = {})).S.ar + 10)
  t('煮込み時間で食感が変わる', S.analyze(mk(x => { x.ingredients = [{ id: 'suji', g: 150, cut: 'normal' }]; x.simmer = 30 })).texture < S.analyze(mk(x => { x.ingredients = [{ id: 'suji', g: 150, cut: 'normal' }]; x.simmer = 480 })).texture)
  t('相性が効く（飴色玉ねぎと牛肉）', S.analyze(mk(x => x.cooking.onion = 'amber')).comb.some(c => c.key === 'beefAmber'))
  t('客層で評価が違う', (() => { const b = g(1).sum.byType; const v = Object.values(b).filter(x => x.ate >= 2).map(x => x.score); return Math.max(...v) - Math.min(...v) >= 15 })())
  t('改良（肉を増やし隠し味を少し）で家庭風より星が上がる', results['参考 改良版の家庭風'].sum.avgStars > g(0).sum.avgStars, `${g(0).sum.avgStars} → ${results['参考 改良版の家庭風'].sum.avgStars}`)
  t('何もしない（初期のまま）でも売れる', g(0).sum.sold > 30)
}

const md = `# 味と営業の検査の結果（node tools/simtest.mjs で作り直す）

種 ${SEED}・1日 11:00〜21:00・営業経費 ${D.FIXED_COST.toLocaleString()} 円。H は「だれにとっても美味しいか」の内部点（客ごとの辛さ・甘さの好みは別に足す）。

| レシピ | 値段 | 原価 | H | 辛 | 甘 | 苦 | 食感 | 色 | 通行 | 入店 | 販売 | 売上 | 粗利 | 営業利益 | 星 | 客層の点（2人以上食べた層） | 不満 | 称号 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

## 検査
\`\`\`
${log.join('\n')}
\`\`\`
${pass} 通過 / ${fail} 失敗
`
writeFileSync(new URL('../SIM_RESULTS.md', import.meta.url), md)
console.log(rows.join('\n'))
console.log(log.join('\n'))
console.log(`${pass} pass / ${fail} fail`)
process.exitCode = fail ? 1 : 0
