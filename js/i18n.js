// 画面の言葉と口コミの文型（日本語・英語）。商品名などの入力文字は textContent でだけ出す
import * as D from './db.js?v=5'

export let LANG = (() => { try { const s = localStorage.getItem('curry.lang'); if (s) return s } catch (e) {} return /^ja/i.test(navigator.language || '') ? 'ja' : 'en' })()
export function setLang(l) { LANG = l; try { localStorage.setItem('curry.lang', l) } catch (e) {} }
export const nm = o => (o ? (LANG === 'ja' ? o.ja : o.en) : '')
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] != null ? v[k] : '')
export const yen = n => (n < 0 ? '-' : '') + (LANG === 'ja' ? '' : '¥') + Math.abs(Math.round(n)).toLocaleString('en-US') + (LANG === 'ja' ? '円' : '')

const T = {
  ja: {
    title: 'カレー研究所', sub: '自分だけのカレーを作って、店で売る。', start: '研究をはじめる', how: '遊び方', cont: '続きから', collection: 'コレクション',
    loading: 'スパイスを炒めています', next: '次へ', go: 'はじめる',
    how1h: '材料と作り方を決める', how1: 'ベース・スパイス・具材・隠し味・煮込み時間・盛り付け。量と組み合わせで味が変わります。',
    how2h: '名前と値段をつけて売る', how2: '11時から21時まで、店の前を色んなお客さんが通ります。高すぎると入ってくれません。',
    how3h: '結果を見て直す', how3: '売上・利益・口コミが出ます。直した版はすべて残るので、前と比べながら改良できます。',
    cats: { base: 'ベース', spice: 'スパイス', ing: '具材', secret: '隠し味', cook: '調理', staple: 'ご飯', top: 'トッピング', plate: '盛り付け' },
    broth: '出汁', roux: 'ルーの量', simmer: '煮込み', onion: '玉ねぎ', meat: '肉', spiceM: 'スパイスの扱い', timing: '具を入れる時', heat: '火力', size: '量', ricePos: 'ご飯', rouxPos: 'ルー', topPos: 'トッピング',
    presets: 'おすすめ配合', add: '追加', amount: '量', cut: '切り方', none: 'なし', remove: '外す',
    taste: { sp: '辛さ', sw: '甘さ', ko: 'コク', ar: '香り', visc: 'とろみ' },
    lv: { sp: ['なし', '甘口', '中辛', '辛口', '激辛'], sw: ['控えめ', '少し', '普通', '甘め', 'とても甘い'], ko: ['軽い', '少し', '普通', '濃い', 'とても濃い'], ar: ['弱い', '少し', '普通', '強い', 'とても強い'], visc: ['さらさら', '軽い', '普通', 'とろとろ', 'もったり'] },
    cost: '原価', cook: '作る', name: '商品名', namePh: '例: 飴色玉ねぎの牛すじカレー', desc: 'ひとこと説明', descPh: '例: 8時間煮込んだ牛すじ', price: '値段', fair: '目安', open: '店を開ける',
    warn: { bitter: '苦味が強い', salty: 'しょっぱい', sweet: 'かなり甘い', hot: 'かなり辛い', lowRoux: 'ルーが少ない', unique: 'かなり個性的', luxury: '高級感がある', rubbery: '魚介が硬くなりそう', chewy: '肉が硬そう', mushy: '具が崩れそう', bland: '味が薄い', harsh: 'スパイスがとがっている', noIng: '具がない', oily: '脂っこい' },
    cooking: ['玉ねぎを炒めています', 'スパイスを炒めています', '具を入れています', '煮込んでいます', '盛り付けています'], skip: '飛ばす',
    done: '完成', toShop: '販売する', back: 'レシピに戻る', rotate: '回す',
    shop: '営業中', speed: '速さ', seats: '席', queue: '行列', sold: '販売', sales: '売上', close: '閉店',
    resultT: '今日の結果', revenue: '売上', foodCost: '材料費', gross: '粗利益', fixed: '営業経費', profit: '営業利益', unit: '1皿の原価', passers: '通行人', entered: '入店', soldN: '販売数', stars: '平均の評価', finish: '完食率', ret: 'また来たい',
    reviews: '口コミ', fans: '好評だった客層', critics: '不満が多かった客層', praise: '良かった点', complaints: '不満', titles: '称号',
    again: 'もう一回', improve: '改良する', resell: '同じ条件で売る', share: 'Xで自慢', save: '画像', copy: '文をコピー', copied: 'コピーしました',
    compare: '前の版と比べる', versions: '版', dup: '複製', del: '削除', edit: '開く', newR: '新しいカレー', empty: 'まだカレーがありません',
    shareT: '自慢画像', shareFmt: ['縦長', '正方形', '4:5'], shareGo: '共有する', close2: '閉じる', saved: '保存しました', unnamed: '名前のないカレー',
    passLook: { shock: '値段に驚いた', hot: '辛そうで避けた', photo: '写真だけ撮った', think: '迷ってやめた', pass: '通り過ぎた', full: '行列で諦めた' },
    noName: '名前をつけてください',
    sound: '音', lang: 'EN',
    tipNoSale: '誰も買わなかった。値段か見た目を見直そう。',
    vs: '前回',
    by: '作 @ktomo_dev',
    shareText: '{name}を{price}で売ったら、{sold}食売れて利益{profit}。',
  },
  en: {
    title: 'CURRY LAB', sub: 'Invent a curry. Open a shop. See who comes back.', start: 'Start cooking', how: 'How to play', cont: 'Continue', collection: 'Collection',
    loading: 'Toasting the spices', next: 'Next', go: 'Start',
    how1h: 'Pick ingredients and methods', how1: 'Base, spices, meat and veg, secret ingredients, simmer time, plating. Amounts and pairings change the taste.',
    how2h: 'Name it, price it, sell it', how2: 'From 11:00 to 21:00 all kinds of people walk past. Price it too high and they keep walking.',
    how3h: 'Read the results and improve', how3: 'You get sales, profit and reviews. Every version is kept, so you can compare and refine.',
    cats: { base: 'Base', spice: 'Spices', ing: 'Ingredients', secret: 'Secret', cook: 'Method', staple: 'Rice', top: 'Toppings', plate: 'Plating' },
    broth: 'Stock', roux: 'Sauce', simmer: 'Simmer', onion: 'Onion', meat: 'Meat', spiceM: 'Spice method', timing: 'Add veg', heat: 'Heat', size: 'Portion', ricePos: 'Rice', rouxPos: 'Sauce', topPos: 'Toppings',
    presets: 'Spice blends', add: 'Add', amount: 'Amount', cut: 'Cut', none: 'None', remove: 'Remove',
    taste: { sp: 'Heat', sw: 'Sweet', ko: 'Richness', ar: 'Aroma', visc: 'Thickness' },
    lv: { sp: ['None', 'Mild', 'Medium', 'Hot', 'Extreme'], sw: ['Low', 'Light', 'Normal', 'Sweet', 'Very sweet'], ko: ['Light', 'Some', 'Normal', 'Rich', 'Very rich'], ar: ['Faint', 'Some', 'Normal', 'Strong', 'Intense'], visc: ['Watery', 'Light', 'Normal', 'Thick', 'Heavy'] },
    cost: 'Cost', cook: 'Cook', name: 'Name', namePh: 'e.g. Slow beef tendon curry', desc: 'Tagline', descPh: 'e.g. Tendon simmered for 8 hours', price: 'Price', fair: 'Guide', open: 'Open the shop',
    warn: { bitter: 'Very bitter', salty: 'Too salty', sweet: 'Very sweet', hot: 'Very hot', lowRoux: 'Not much sauce', unique: 'Very unusual', luxury: 'Feels luxurious', rubbery: 'Seafood may turn rubbery', chewy: 'Meat may be tough', mushy: 'Veg may fall apart', bland: 'Bland', harsh: 'Spices taste harsh', noIng: 'No ingredients', oily: 'Oily' },
    cooking: ['Frying the onions', 'Toasting the spices', 'Adding ingredients', 'Simmering', 'Plating'], skip: 'Skip',
    done: 'Done', toShop: 'Sell it', back: 'Back to recipe', rotate: 'Turn',
    shop: 'Open', speed: 'Speed', seats: 'Seats', queue: 'Queue', sold: 'Sold', sales: 'Sales', close: 'Closed',
    resultT: "Today's results", revenue: 'Revenue', foodCost: 'Ingredients', gross: 'Gross profit', fixed: 'Running costs', profit: 'Operating profit', unit: 'Cost per plate', passers: 'Passers-by', entered: 'Came in', soldN: 'Plates sold', stars: 'Avg rating', finish: 'Clean plates', ret: 'Would return',
    reviews: 'Reviews', fans: 'Loved by', critics: 'Least happy', praise: 'Liked', complaints: 'Complaints', titles: 'Titles',
    again: 'Play again', improve: 'Improve', resell: 'Sell again, same day', share: 'Post on X', save: 'Image', copy: 'Copy text', copied: 'Copied',
    compare: 'Compare with last', versions: 'Versions', dup: 'Copy', del: 'Delete', edit: 'Open', newR: 'New curry', empty: 'No curries yet',
    shareT: 'Share image', shareFmt: ['Story', 'Square', '4:5'], shareGo: 'Share', close2: 'Close', saved: 'Saved', unnamed: 'Unnamed curry',
    passLook: { shock: 'Shocked by price', hot: 'Looked too hot', photo: 'Took a photo only', think: 'Hesitated', pass: 'Walked by', full: 'Queue too long' },
    noName: 'Give it a name',
    sound: 'Sound', lang: '日本語',
    tipNoSale: 'Nobody bought it. Check the price or the look.',
    vs: 'Last',
    by: 'by @ktomo_dev',
    shareText: 'I sold {name} for {price}: {sold} plates, profit {profit}.',
  },
}
export const t = (k, v) => { const s = k.split('.').reduce((o, x) => o && o[x], T[LANG]); return typeof s === 'string' && v ? fill(s, v) : s }

// 口コミの文型。{ing} は実際に入っている具材、{sec} は効きすぎた隠し味、{price} は値段、{hours} は煮込み時間
const RV = {
  ja: {
    great: ['また食べに来ます。全部のバランスがいい。', '一口目で当たりだと分かった。', '静かに完食しました。'],
    fine: ['普通においしい。', '悪くない。また機会があれば。', '安心できる味。'],
    bad: ['正直、何の料理か分からなかった。', '最後まで食べられなかった。', '味がまとまっていない。'],
    tooSpicy: ['辛すぎて汗が止まらない。', '一口目で水を全部飲んだ。', '辛さで味が分からなかった。'],
    tooMild: ['辛さが全然足りない。', '甘口すぎる。もっと攻めてほしい。', '激辛を期待したのに。'],
    tooSweet: ['デザートのように甘い。', '甘すぎて途中で手が止まった。', '{sec}が強すぎて甘い。'],
    tooBitter: ['苦味が強すぎる。', '{sec}を入れすぎだと思う。', '後味がずっと苦い。'],
    tooSalty: ['しょっぱい。水が欲しくなる。', '塩気が強すぎる。', '味が濃すぎて疲れた。'],
    tooSour: ['酸っぱさが前に出すぎている。', '酸味が強くて驚いた。', 'トマトか何かが強すぎる。'],
    tooOily: ['脂が重い。', '油が浮いていて胃にきた。', 'こってりしすぎ。'],
    bland: ['味が薄い。', 'ぼんやりした味。', 'もう一押し欲しい。'],
    aroma: ['スパイスの香りが立っている。', '香りだけで食欲が出る。', '店の外まで良い匂い。'],
    tender: ['{ing}がほろほろで柔らかい。', '{ing}が口の中でほどけた。', '{ing}の柔らかさに驚いた。'],
    chewy: ['{ing}が硬くて噛み切れない。', '{ing}がもう少し柔らかければ。', '{ing}に煮込みが足りない。'],
    rubbery: ['{ing}がゴムみたいに硬い。', '{ing}を煮込みすぎだと思う。', '{ing}がかわいそう。'],
    mushy: ['具が溶けて形がない。', '{ing}が崩れてしまっている。', '煮込みすぎて具がどこにもない。'],
    dry: ['{ing}がパサパサ。', '{ing}を煮すぎて硬い。', '{ing}がもったいない。'],
    expensive: ['{price}は高すぎる。', 'おいしいけど{price}は出せない。', '値段の割に普通。'],
    cheap: ['この味で{price}は安い。', '{price}でこれなら毎日来る。', 'お得すぎる。'],
    small: ['量が少ない。', 'すぐ食べ終わってしまった。', '大盛りが欲しい。'],
    tooBig: ['量が多すぎて残した。', '一人では食べきれない。', 'お腹が苦しい。'],
    bigGood: ['量が多くて満足。', 'お腹いっぱいになった。', 'この量はうれしい。'],
    lowRoux: ['ルーが足りずにご飯が余った。', 'ルーをもっとください。', 'ご飯に対してルーが少ない。'],
    noIng: ['具が何もない。', 'ルーとご飯だけだった。', '具を探したけど見つからなかった。'],
    photo: ['見た目が強烈で写真を撮った。', '見た瞬間に撮った。', '盛り付けが派手で楽しい。'],
    weirdGood: ['意外な組み合わせなのにおいしい。', '{sec}が入っているとは思えない。', '変なのにまた食べたい。'],
    weirdBad: ['人生で初めて、カレーに謝ってほしいと思いました。', '{sec}は合っていないと思う。', '実験に付き合わされた気分。'],
    moreMeat: ['普通においしいけど、もう少し肉が欲しかった。', '{ing}がもう少し多ければ文句なし。', '肉が少なくて寂しい。'],
    protein: ['たんぱく質がしっかり取れる。', '{ing}がたっぷりで満足。', '筋トレ後にちょうどいい。'],
    lowProtein: ['たんぱく質が足りない。', '肉がもっと欲しい。', '具が軽すぎる。'],
    luxury: ['高級感があって特別な日に良い。', '{ing}の質が良い。', 'ちゃんとした料理という感じ。'],
    cheese: ['チーズの量がすごい。', 'チーズが主役になっている。', 'チーズが重い。'],
    longSimmer: ['{hours}時間煮込んだ深さがある。', '{hours}時間の重みを感じる。', '煮込み時間が長すぎるかも。'],
    hotGood: ['辛いのに旨味がある。最高。', 'この辛さは本物。', '汗をかきながら完食。'],
  },
  en: {
    great: ['Coming back for sure. Everything is balanced.', 'Knew it was good from the first bite.', 'Ate every last spoonful.'],
    fine: ['Good, solid curry.', 'Not bad. Might come again.', 'Comforting taste.'],
    bad: ["Honestly couldn't tell what dish this was.", "Couldn't finish it.", "The flavors don't come together."],
    tooSpicy: ["So hot I couldn't stop sweating.", 'Drank all my water on the first bite.', "Too hot to taste anything."],
    tooMild: ['Not nearly hot enough.', 'Way too mild. Be braver.', 'I expected real heat.'],
    tooSweet: ['Sweet like a dessert.', 'Too sweet to finish.', 'Too much {sec}. Very sweet.'],
    tooBitter: ['Far too bitter.', 'Way too much {sec}.', 'Bitter aftertaste that lingers.'],
    tooSalty: ['Salty. I needed water.', 'Too much salt.', 'So strong it wore me out.'],
    tooSour: ['The sourness takes over.', 'Surprisingly sour.', 'Something acidic is too strong.'],
    tooOily: ['Heavy with fat.', 'Oil slick on top. Rough on the stomach.', 'Too rich.'],
    bland: ['Bland.', 'Flat taste.', 'Needs one more push.'],
    aroma: ['The spices really sing.', 'The smell alone made me hungry.', 'You can smell it from the street.'],
    tender: ['The {ing} falls apart. So tender.', 'The {ing} melted in my mouth.', 'Amazed by how soft the {ing} is.'],
    chewy: ["The {ing} is too tough to bite through.", 'The {ing} needed to be softer.', 'The {ing} needs more simmering.'],
    rubbery: ['The {ing} is like rubber.', 'The {ing} was cooked way too long.', 'Poor {ing}.'],
    mushy: ['Everything melted away.', 'The {ing} fell apart.', 'Simmered so long the veg vanished.'],
    dry: ['The {ing} is dry.', 'The {ing} went tough.', 'Waste of good {ing}.'],
    expensive: ['{price} is too much.', 'Tasty, but not worth {price}.', 'Ordinary for the price.'],
    cheap: ['A steal at {price}.', "At {price} I'd come every day.", 'Great value.'],
    small: ['Too small.', 'Gone in a minute.', 'I wanted a bigger plate.'],
    tooBig: ["Too much. Couldn't finish.", 'Way too big for one person.', 'I am so full it hurts.'],
    bigGood: ['Huge plate. Happy.', 'Totally full.', 'Love the portion.'],
    lowRoux: ['Ran out of sauce before rice.', 'More sauce, please.', 'Not enough sauce for the rice.'],
    noIng: ['There is nothing in it.', 'Just sauce and rice.', 'I searched for ingredients. Nothing.'],
    photo: ['Wild look. Had to take a photo.', 'Snapped it right away.', 'Fun, loud plating.'],
    weirdGood: ['Odd combo, but it works.', "Can't believe there's {sec} in it.", 'Weird, and I want more.'],
    weirdBad: ['First time in my life I wanted a curry to apologize to me.', '{sec} does not belong here.', 'Felt like a lab experiment.'],
    moreMeat: ['Tasty, but I wanted more meat.', 'A bit more {ing} and it would be perfect.', 'Too little meat.'],
    protein: ['Lots of protein.', 'Plenty of {ing}.', 'Perfect after the gym.'],
    lowProtein: ['Not enough protein.', 'Needs more meat.', 'Too light.'],
    luxury: ['Feels special. Good for a celebration.', 'The {ing} is top quality.', 'A proper restaurant dish.'],
    cheese: ['So much cheese.', 'The cheese is the star.', 'The cheese is heavy.'],
    longSimmer: ['You can taste {hours} hours of simmering.', '{hours} hours shows.', 'Maybe simmered too long.'],
    hotGood: ['Hot but full of flavor. Perfect.', 'Real heat.', 'Finished it drenched in sweat.'],
  },
}
const itemName = (id, tbl) => id && tbl[id] ? nm(tbl[id]) : ''
export function reviewText(rv) {
  const arr = (RV[LANG][rv.key] || RV[LANG].fine)
  let s = arr[rv.v % arr.length]
  const ing = itemName(rv.ing, D.ING) || itemName(rv.ing, D.TOP) || (LANG === 'ja' ? '具' : 'filling')
  const sec = itemName(rv.sec, D.SEC)
  if (s.includes('{sec}') && !sec) s = arr.find(x => !x.includes('{sec}')) || RV[LANG].fine[0]
  return fill(s, { ing, sec, price: yen(rv.price), hours: rv.hours })
}

export const TITLES = {
  ja: { nobody: '誰も来ない店', redMachine: '赤字製造機', closing: '閉店寸前', wrongPrice: '値段設定ミス', cheapest: '原価の鬼', profitDemon: '利益の鬼', revolution: 'カレー界の革命児', genius: '天才料理人', fireLord: '激辛の支配者', sweetMaster: '甘口マスター', meatViolence: '肉の暴力', cheeseSea: 'チーズの海', traffic: '具材渋滞', richOnly: '富裕層御用達', studentSavior: '学生の味方', muscle: '筋肉のためのカレー', photoGenius: '写真映えの天才', heretic: '異端のカレー職人', experiment: '実験失敗', whatIsCurry: 'これはカレーなのか', rouxMissing: 'ルーが行方不明', riceMountain: 'ご飯の山', overSimmer: '煮込みすぎ', spiceWizard: 'スパイスの魔術師', solid: '町の名店', ordinary: '普通のカレー屋' },
  en: { nobody: 'Empty Shop', redMachine: 'Money Pit', closing: 'About to Close', wrongPrice: 'Price Typo?', cheapest: 'Cost Cutter', profitDemon: 'Profit Monster', revolution: 'Curry Revolutionary', genius: 'Genius Cook', fireLord: 'Lord of Fire', sweetMaster: 'Mild Master', meatViolence: 'Meat Overload', cheeseSea: 'Sea of Cheese', traffic: 'Ingredient Traffic Jam', richOnly: 'For the Rich Only', studentSavior: "Students' Hero", muscle: 'Gym Fuel', photoGenius: 'Photogenic Genius', heretic: 'Curry Heretic', experiment: 'Failed Experiment', whatIsCurry: 'Is This Even Curry?', rouxMissing: 'Missing Sauce', riceMountain: 'Rice Mountain', overSimmer: 'Simmered to Death', spiceWizard: 'Spice Wizard', solid: 'Local Favorite', ordinary: 'Ordinary Curry Shop' },
}
export const titleName = id => TITLES[LANG][id] || id
// 客の頭上に出す短い反応（記号つき）
export const REACT = {
  ja: { great: 'うまい!', ok: 'ふむ', spicy: '辛っ!', spicyhappy: '辛うま!', sweet: '甘い…', bitter: '苦い…', bad: 'うーん', toomuch: '多い…', toolittle: '足りない', shock: '高っ!', hot: '辛そう', photo: '撮ろ', think: '…', pass: '', full: '並んでる' },
  en: { great: 'Yum!', ok: 'Hmm', spicy: 'Hot!', spicyhappy: 'Hot & good!', sweet: 'Sweet...', bitter: 'Bitter', bad: 'Meh', toomuch: 'Too much', toolittle: 'Small', shock: 'Pricey!', hot: 'Too hot', photo: 'Pic!', think: '...', pass: '', full: 'Long line' },
}
export const react = k => REACT[LANG][k] || ''
