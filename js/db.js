// カレー研究所のデータ（食材・スパイス・客層）。計算の式は sim.js、見た目は curry3d.js。ここを直せば味と値段の調整ができる
// 単位はすべて「1食分」。g・ml・個。値段はゲーム内の円（現実の値段ではない）
// 効果の書き方: 標準量（g）を入れた時の効き目。量が変われば比で伸び縮みする（スパイスと隠し味は opt を超えると逆効果）
// 効果の鍵: sw 甘味 sa 塩味 so 酸味 bi 苦味 um 旨味 ko コク ar 香り sp 辛味 oi 脂 fi 満腹 pr たんぱく lux 高級感 odd 意外さ cur カレーらしさ visc とろみ fresh 爽やかさ spcut 辛さを和らげる

export const BASES = [
  { id: 'japanese', ja: '日本風', en: 'Japanese', d: { sw: 14, sa: 20, um: 12, ko: 16, ar: 10, sp: 8, bi: 2, so: 2, oi: 12, cur: 70 }, visc: 0.62, col: [0.50, 0.29, 0.10], cost: 55, tags: ['japanese'] },
  { id: 'european', ja: '欧風', en: 'European', d: { sw: 10, sa: 20, um: 16, ko: 26, ar: 10, sp: 7, bi: 5, oi: 18, cur: 64, lux: 8 }, visc: 0.70, col: [0.33, 0.17, 0.07], cost: 90, tags: ['european', 'rich'] },
  { id: 'indian', ja: 'インド風', en: 'Indian', d: { sw: 4, sa: 16, um: 8, ko: 10, ar: 24, sp: 16, bi: 4, so: 4, oi: 16, cur: 80 }, visc: 0.48, col: [0.62, 0.34, 0.09], cost: 70, tags: ['indian', 'spice'] },
  { id: 'wafu', ja: '和風', en: 'Dashi', d: { sw: 10, sa: 18, um: 20, ko: 10, ar: 8, sp: 5, so: 1, cur: 55 }, visc: 0.55, col: [0.58, 0.40, 0.14], cost: 60, tags: ['wafu'] },
  { id: 'thai', ja: 'タイ風', en: 'Thai', d: { sw: 14, sa: 18, um: 12, ko: 14, ar: 20, sp: 20, so: 8, oi: 14, cur: 58 }, visc: 0.34, col: [0.86, 0.44, 0.17], cost: 85, tags: ['thai', 'coconut'] },
  { id: 'soup', ja: 'スープ', en: 'Soup', d: { sw: 6, sa: 18, um: 14, ko: 8, ar: 18, sp: 12, so: 3, oi: 10, cur: 70 }, visc: 0.12, col: [0.60, 0.32, 0.12], cost: 65, tags: ['soup'] },
  { id: 'original', ja: 'オリジナル', en: 'Freestyle', d: { sw: 6, sa: 12, um: 6, ko: 6, ar: 4, sp: 2, cur: 30, odd: 8 }, visc: 0.45, col: [0.62, 0.46, 0.26], cost: 40, tags: ['original'] },
]

// 出汁は2つまで混ぜられる（割合の合計は100%）
export const BROTHS = [
  { id: 'water', ja: '水', en: 'Water', d: {}, col: null, cost: 0, tags: [] },
  { id: 'beef', ja: '牛骨', en: 'Beef stock', d: { um: 12, ko: 12, oi: 4 }, col: [0.30, 0.17, 0.08, 0.25], cost: 40, tags: ['meat'] },
  { id: 'chicken', ja: '鶏ガラ', en: 'Chicken stock', d: { um: 10, ko: 6, oi: 2 }, col: [0.75, 0.6, 0.3, 0.1], cost: 30, tags: ['meat'] },
  { id: 'tonkotsu', ja: '豚骨', en: 'Pork bone', d: { um: 10, ko: 14, oi: 8 }, col: [0.92, 0.86, 0.74, 0.35], cost: 35, tags: ['meat', 'rich'] },
  { id: 'seafood', ja: '魚介', en: 'Seafood stock', d: { um: 14, ko: 4, so: 1 }, col: [0.7, 0.45, 0.2, 0.1], cost: 45, tags: ['seafood'] },
  { id: 'dashi', ja: 'かつお昆布', en: 'Bonito dashi', d: { um: 14, sa: 2 }, col: [0.8, 0.62, 0.3, 0.1], cost: 30, tags: ['wafu'] },
  { id: 'veg', ja: '野菜ブイヨン', en: 'Veg stock', d: { um: 6, sw: 4, ar: 2 }, col: null, cost: 25, tags: ['veg'] },
  { id: 'tomato', ja: 'トマト', en: 'Tomato', d: { so: 10, um: 8, sw: 4 }, col: [0.78, 0.16, 0.08, 0.6], cost: 30, tags: ['tomato', 'sour'] },
  { id: 'coconut', ja: 'ココナッツミルク', en: 'Coconut milk', d: { sw: 10, ko: 10, oi: 8 }, col: [0.97, 0.93, 0.82, 0.9], cost: 50, tags: ['coconut', 'dairy'] },
  { id: 'milk', ja: '牛乳', en: 'Milk', d: { sw: 6, ko: 6 }, col: [0.98, 0.96, 0.9, 0.6], cost: 20, tags: ['dairy'] },
  { id: 'redwine', ja: '赤ワイン', en: 'Red wine', d: { so: 6, ko: 10, bi: 2, lux: 4 }, col: [0.35, 0.06, 0.1, 0.35], cost: 60, tags: ['wine', 'rich'] },
]

// スパイス。量は g（1食分）。lv は「なし・少量・普通・多め・大量」の5段の値。opt を超えると香りが崩れる（harsh）
// kind: seed（ホール。油で香りを出すと伸びる）／powder（粉）
export const SPICES = [
  { id: 'turmeric', ja: 'ターメリック', en: 'Turmeric', kind: 'powder', lv: [0, 0.5, 1.5, 3, 7], opt: 2, per: { ar: 1.5, cur: 4 }, over: { bi: 4.5, harsh: 1.5 }, col: [0.98, 0.72, 0.02, 0.32], cost: 3, tags: ['spice'] },
  { id: 'cumin', ja: 'クミン', en: 'Cumin', kind: 'seed', lv: [0, 0.5, 1.5, 3, 7], opt: 2.5, per: { ar: 5, cur: 6, ko: 1 }, over: { harsh: 4, bi: 1.2 }, col: [0.45, 0.3, 0.12, 0.05], cost: 3, tags: ['spice'] },
  { id: 'coriander', ja: 'コリアンダー', en: 'Coriander', kind: 'seed', lv: [0, 0.5, 1.5, 3, 7], opt: 3, per: { ar: 3.5, cur: 3, harm: 1 }, over: { harsh: 2 }, col: null, cost: 3, tags: ['spice', 'fresh'] },
  { id: 'chili', ja: '唐辛子', en: 'Chili', kind: 'powder', lv: [0, 0.3, 1, 3, 10], opt: 99, per: { sp: 9, ar: 0.4 }, over: {}, col: [0.75, 0.1, 0.04, 0.12], cost: 4, tags: ['spice', 'hot'] },
  { id: 'garam', ja: 'ガラムマサラ', en: 'Garam masala', kind: 'powder', lv: [0, 0.5, 1.5, 3, 6], opt: 2, per: { ar: 6, cur: 5, sp: 1 }, over: { harsh: 4 }, col: [0.35, 0.2, 0.1, 0.06], cost: 5, tags: ['spice'] },
  { id: 'pepper', ja: 'ブラックペッパー', en: 'Black pepper', kind: 'powder', lv: [0, 0.3, 1, 2, 5], opt: 1.5, per: { sp: 5, ar: 3 }, over: { sp: 3, harsh: 3 }, col: null, cost: 4, tags: ['spice', 'hot'] },
  { id: 'cardamom', ja: 'カルダモン', en: 'Cardamom', kind: 'seed', lv: [0, 0.2, 0.6, 1.5, 4], opt: 0.8, per: { ar: 8, lux: 3 }, over: { harsh: 6 }, col: null, cost: 12, tags: ['spice', 'fresh'] },
  { id: 'cinnamon', ja: 'シナモン', en: 'Cinnamon', kind: 'seed', lv: [0, 0.2, 0.6, 1.5, 4], opt: 0.6, per: { ar: 5, sw: 2 }, over: { harsh: 6, odd: 2 }, col: [0.45, 0.25, 0.12, 0.05], cost: 6, tags: ['spice', 'sweet'] },
  { id: 'clove', ja: 'クローブ', en: 'Clove', kind: 'seed', lv: [0, 0.1, 0.3, 0.8, 2], opt: 0.3, per: { ar: 8 }, over: { harsh: 12, bi: 4 }, col: null, cost: 8, tags: ['spice'] },
  { id: 'fenugreek', ja: 'フェヌグリーク', en: 'Fenugreek', kind: 'seed', lv: [0, 0.2, 0.6, 1.5, 4], opt: 0.6, per: { ar: 4, ko: 3, cur: 2 }, over: { bi: 6 }, col: null, cost: 6, tags: ['spice'] },
  { id: 'mustard', ja: 'マスタードシード', en: 'Mustard seed', kind: 'seed', lv: [0, 0.3, 1, 2, 5], opt: 1.2, per: { ar: 4, sp: 1 }, over: { bi: 3, harsh: 1 }, col: null, cost: 4, tags: ['spice'] },
  { id: 'paprika', ja: 'パプリカ', en: 'Paprika', kind: 'powder', lv: [0, 0.5, 1.5, 3, 7], opt: 4, per: { ar: 1, sw: 0.5 }, over: { harsh: 0.6 }, col: [0.8, 0.2, 0.06, 0.2], cost: 3, tags: ['spice'] },
  { id: 'sichuan', ja: '花椒', en: 'Sichuan pepper', kind: 'seed', lv: [0, 0.2, 0.6, 1.5, 4], opt: 0.6, per: { sp: 3, ar: 4, odd: 3 }, over: { harsh: 5, odd: 2 }, col: null, cost: 8, tags: ['spice', 'hot'] },
  { id: 'fennel', ja: 'フェンネル', en: 'Fennel', kind: 'seed', lv: [0, 0.3, 1, 2, 5], opt: 1, per: { ar: 4, sw: 1 }, over: { harsh: 4 }, col: null, cost: 4, tags: ['spice', 'fresh'] },
  { id: 'bay', ja: 'ローリエ', en: 'Bay leaf', kind: 'seed', lv: [0, 0.5, 1, 2, 4], opt: 1.2, per: { ar: 3, harm: 1 }, over: { bi: 2 }, col: null, cost: 5, tags: ['spice'] },
]
export const SPICE_LEVEL_NAMES = { ja: ['なし', '少量', '普通', '多め', '大量'], en: ['None', 'Pinch', 'Normal', 'Extra', 'Tons'] }

// おすすめ配合（レベル番号 0〜4）。選んだ後は自由に動かせる。プリセットだけで最高評価にはならない
export const PRESETS = [
  { id: 'home', ja: '家庭的', en: 'Homestyle', s: { turmeric: 2, cumin: 1, coriander: 1, bay: 1 } },
  { id: 'spice', ja: '本格スパイス', en: 'Authentic', s: { turmeric: 2, cumin: 3, coriander: 2, chili: 2, garam: 2, cardamom: 2, clove: 1, mustard: 2 } },
  { id: 'euro', ja: '欧風濃厚', en: 'Rich euro', s: { turmeric: 1, cumin: 1, garam: 2, pepper: 2, bay: 2, clove: 1 } },
  { id: 'mild', ja: '甘口', en: 'Mild', s: { turmeric: 2, coriander: 1, cinnamon: 1 } },
  { id: 'hot', ja: '辛口', en: 'Hot', s: { turmeric: 2, cumin: 2, chili: 3, pepper: 2, garam: 1 } },
  { id: 'fire', ja: '激辛', en: 'Inferno', s: { turmeric: 1, cumin: 2, chili: 4, pepper: 3, sichuan: 2 } },
  { id: 'aroma', ja: '香り重視', en: 'Fragrant', s: { cumin: 2, coriander: 3, cardamom: 2, fennel: 2, garam: 2, bay: 2 } },
]

// 切り方。size は見た目の大きさ、abs は味の染み込み、hold は煮崩れまでの時間の倍率、melt はルーに溶ける割合
export const CUTS = {
  whole: { ja: '丸ごと', en: 'Whole', size: 2.0, abs: 0.6, hold: 2.4, melt: 0 },
  large: { ja: '大きめ', en: 'Large', size: 1.35, abs: 0.85, hold: 1.5, melt: 0 },
  normal: { ja: '普通', en: 'Normal', size: 1, abs: 1, hold: 1, melt: 0 },
  small: { ja: '小さめ', en: 'Small', size: 0.7, abs: 1.15, hold: 0.6, melt: 0 },
  slice: { ja: '薄切り', en: 'Sliced', size: 0.8, abs: 1.15, hold: 0.55, melt: 0 },
  mince: { ja: 'みじん切り', en: 'Minced', size: 0.3, abs: 1.3, hold: 0.25, melt: 0.6 },
  grate: { ja: 'すりおろし', en: 'Grated', size: 0, abs: 1.3, hold: 0.05, melt: 1 },
  paste: { ja: 'ペースト', en: 'Paste', size: 0, abs: 1.3, hold: 0.02, melt: 1 },
}

// 具材。cat: meat 肉 / sea 魚介 / other その他 / veg 野菜。g は1食あたりの標準量、max は上限、c は100gあたりの円
// tough: 柔らかくなるまでの煮込み（分）。dry: これを超えるとパサつく。rub: 魚介が硬くなり始める時間。hold: 煮崩れ（分・普通の切り方）
// vis: 3Dの形（curry3d.js の作り方の名前）
export const INGREDIENTS = [
  // 肉
  { id: 'beef', cat: 'meat', ja: '牛肉', en: 'Beef', g: 100, max: 400, c: 150, d: { um: 14, ko: 10, oi: 6, fi: 14, pr: 22 }, tough: 90, cuts: ['large', 'normal', 'small', 'slice'], tags: ['meat', 'beef'], vis: 'beef' },
  { id: 'suji', cat: 'meat', ja: '牛すじ', en: 'Beef tendon', g: 100, max: 400, c: 90, d: { um: 16, ko: 14, oi: 8, fi: 12, pr: 18 }, tough: 240, cuts: ['large', 'normal', 'small'], tags: ['meat', 'beef'], vis: 'suji' },
  { id: 'wagyu', cat: 'meat', ja: '高級和牛', en: 'Wagyu', g: 120, max: 400, c: 900, d: { um: 22, ko: 16, oi: 14, fi: 14, pr: 22, lux: 40 }, tough: 0, dry: 120, cuts: ['large', 'normal', 'slice'], tags: ['meat', 'beef', 'luxury'], vis: 'wagyu' },
  { id: 'pork', cat: 'meat', ja: '豚肉', en: 'Pork', g: 100, max: 400, c: 110, d: { um: 12, ko: 8, oi: 7, fi: 13, pr: 20, sw: 2 }, tough: 60, cuts: ['large', 'normal', 'small', 'slice'], tags: ['meat', 'pork'], vis: 'pork' },
  { id: 'belly', cat: 'meat', ja: '豚バラ', en: 'Pork belly', g: 90, max: 400, c: 120, d: { um: 12, ko: 12, oi: 16, fi: 12, pr: 14, sw: 3 }, tough: 120, cuts: ['large', 'normal', 'slice'], tags: ['meat', 'pork', 'fat'], vis: 'belly' },
  { id: 'mince', cat: 'meat', ja: '合いびき肉', en: 'Ground meat', g: 90, max: 400, c: 100, d: { um: 12, ko: 10, oi: 9, fi: 12, pr: 18 }, tough: 0, cuts: ['mince'], tags: ['meat', 'beef', 'pork'], vis: 'mince' },
  { id: 'thigh', cat: 'meat', ja: '鶏もも肉', en: 'Chicken thigh', g: 110, max: 400, c: 90, d: { um: 12, ko: 7, oi: 7, fi: 13, pr: 21 }, tough: 30, cuts: ['large', 'normal', 'small'], tags: ['meat', 'chicken'], vis: 'thigh' },
  { id: 'breast', cat: 'meat', ja: '鶏むね肉', en: 'Chicken breast', g: 110, max: 400, c: 60, d: { um: 9, ko: 3, oi: 2, fi: 13, pr: 26 }, tough: 15, dry: 50, cuts: ['large', 'normal', 'small', 'slice'], tags: ['meat', 'chicken', 'lean'], vis: 'breast' },
  { id: 'drum', cat: 'meat', ja: '手羽元', en: 'Drumsticks', g: 130, max: 450, c: 70, d: { um: 13, ko: 9, oi: 8, fi: 12, pr: 18 }, tough: 60, cuts: ['whole'], tags: ['meat', 'chicken'], vis: 'drum' },
  { id: 'lamb', cat: 'meat', ja: 'ラム肉', en: 'Lamb', g: 100, max: 400, c: 180, d: { um: 13, ko: 11, oi: 9, fi: 13, pr: 20, ar: 4, odd: 3 }, tough: 90, cuts: ['large', 'normal', 'small'], tags: ['meat', 'lamb'], vis: 'lamb' },
  { id: 'sausage', cat: 'meat', ja: 'ソーセージ', en: 'Sausage', g: 60, max: 300, c: 120, d: { um: 9, sa: 6, oi: 9, fi: 9, pr: 9 }, tough: 0, cuts: ['whole', 'slice'], tags: ['meat', 'pork', 'processed'], vis: 'sausage' },
  // 魚介
  { id: 'shrimp', cat: 'sea', ja: 'エビ', en: 'Shrimp', g: 80, max: 300, c: 220, d: { um: 14, sw: 3, fi: 9, pr: 16, lux: 8 }, rub: 25, cuts: ['whole'], tags: ['seafood'], vis: 'shrimp' },
  { id: 'squid', cat: 'sea', ja: 'イカ', en: 'Squid', g: 70, max: 300, c: 140, d: { um: 10, fi: 8, pr: 13 }, rub: 15, cuts: ['normal'], tags: ['seafood'], vis: 'squid' },
  { id: 'scallop', cat: 'sea', ja: 'ホタテ', en: 'Scallop', g: 70, max: 300, c: 320, d: { um: 16, sw: 4, fi: 8, pr: 13, lux: 14 }, rub: 20, cuts: ['whole', 'normal'], tags: ['seafood', 'luxury'], vis: 'scallop' },
  { id: 'clam', cat: 'sea', ja: 'アサリ', en: 'Clams', g: 60, max: 250, c: 160, d: { um: 18, sa: 4, fi: 4, pr: 8 }, rub: 30, cuts: ['whole'], tags: ['seafood'], vis: 'clam' },
  { id: 'fish', cat: 'sea', ja: '白身魚', en: 'White fish', g: 90, max: 300, c: 150, d: { um: 11, fi: 10, pr: 17 }, rub: 40, hold: 50, cuts: ['large', 'normal'], tags: ['seafood'], vis: 'fish' },
  { id: 'salmon', cat: 'sea', ja: 'サーモン', en: 'Salmon', g: 90, max: 300, c: 200, d: { um: 12, ko: 6, oi: 8, fi: 10, pr: 18 }, rub: 40, hold: 60, cuts: ['large', 'normal'], tags: ['seafood'], vis: 'salmon' },
  // その他
  { id: 'tofu', cat: 'other', ja: '豆腐', en: 'Tofu', g: 100, max: 400, c: 30, d: { um: 3, fi: 8, pr: 7 }, hold: 180, cuts: ['large', 'normal', 'small'], tags: ['soy', 'wafu'], vis: 'tofu' },
  { id: 'chickpea', cat: 'other', ja: 'ひよこ豆', en: 'Chickpeas', g: 70, max: 300, c: 60, d: { um: 4, ko: 4, fi: 12, pr: 7 }, hold: 900, cuts: ['whole'], tags: ['beans', 'indian'], vis: 'chickpea' },
  { id: 'egg', cat: 'other', ja: 'ゆで卵', en: 'Boiled egg', g: 60, max: 360, c: 50, d: { um: 6, ko: 6, fi: 8, pr: 8 }, cuts: ['whole', 'normal'], tags: ['egg'], vis: 'egg' },
  { id: 'natto', cat: 'other', ja: '納豆', en: 'Natto', g: 45, max: 400, c: 60, d: { um: 10, ko: 6, bi: 2, fi: 6, pr: 7, odd: 14 }, hold: 999, cuts: ['whole'], tags: ['soy', 'ferment', 'wafu', 'weird'], vis: 'natto' },
  { id: 'soymeat', cat: 'other', ja: '大豆ミート', en: 'Soy meat', g: 70, max: 300, c: 70, d: { um: 5, ko: 4, fi: 10, pr: 15 }, cuts: ['normal', 'mince'], tags: ['soy', 'lean'], vis: 'soymeat' },
  // 野菜
  { id: 'onion', cat: 'veg', ja: '玉ねぎ', en: 'Onion', g: 100, max: 400, c: 25, d: { sw: 8, um: 4, ko: 4, fi: 3 }, hold: 50, cuts: ['large', 'normal', 'slice', 'mince', 'grate'], tags: ['veg', 'onion', 'sweet'], vis: 'onion' },
  { id: 'carrot', cat: 'veg', ja: 'にんじん', en: 'Carrot', g: 50, max: 300, c: 30, d: { sw: 5, fi: 3 }, hold: 260, cuts: ['large', 'normal', 'small', 'grate'], tags: ['veg', 'sweet'], vis: 'carrot' },
  { id: 'potato', cat: 'veg', ja: 'じゃがいも', en: 'Potato', g: 90, max: 400, c: 30, d: { sw: 2, fi: 12, visc: 0.04 }, hold: 110, cuts: ['whole', 'large', 'normal', 'small'], tags: ['veg', 'potato'], vis: 'potato' },
  { id: 'tomato', cat: 'veg', ja: 'トマト', en: 'Tomato', g: 70, max: 300, c: 60, d: { so: 7, um: 6, sw: 2 }, hold: 25, col: [0.85, 0.15, 0.08, 0.25], cuts: ['large', 'normal', 'grate'], tags: ['veg', 'tomato', 'sour'], vis: 'tomato' },
  { id: 'eggplant', cat: 'veg', ja: 'なす', en: 'Eggplant', g: 60, max: 300, c: 50, d: { ko: 3, oi: 3, fi: 3 }, hold: 50, cuts: ['large', 'normal'], tags: ['veg'], vis: 'eggplant' },
  { id: 'gpepper', cat: 'veg', ja: 'ピーマン', en: 'Green pepper', g: 40, max: 200, c: 60, d: { bi: 3, ar: 2, fresh: 4 }, hold: 35, cuts: ['normal', 'small'], tags: ['veg', 'green'], vis: 'gpepper' },
  { id: 'paprikav', cat: 'veg', ja: 'パプリカ', en: 'Bell pepper', g: 40, max: 200, c: 90, d: { sw: 3, fresh: 3 }, hold: 35, cuts: ['normal', 'small'], tags: ['veg'], vis: 'paprika' },
  { id: 'spinach', cat: 'veg', ja: 'ほうれん草', en: 'Spinach', g: 40, max: 300, c: 80, d: { um: 2, bi: 1, fresh: 3 }, hold: 12, col: [0.18, 0.4, 0.08, 0.5], cuts: ['normal', 'paste'], tags: ['veg', 'green'], vis: 'spinach' },
  { id: 'broccoli', cat: 'veg', ja: 'ブロッコリー', en: 'Broccoli', g: 50, max: 250, c: 80, d: { fi: 3, fresh: 3 }, hold: 22, cuts: ['large', 'normal'], tags: ['veg', 'green'], vis: 'broccoli' },
  { id: 'pumpkin', cat: 'veg', ja: 'かぼちゃ', en: 'Pumpkin', g: 70, max: 300, c: 40, d: { sw: 9, fi: 8, visc: 0.03 }, hold: 80, cuts: ['large', 'normal', 'paste'], tags: ['veg', 'sweet'], vis: 'pumpkin' },
  { id: 'lotus', cat: 'veg', ja: 'れんこん', en: 'Lotus root', g: 50, max: 250, c: 90, d: { fi: 4, odd: 3 }, hold: 600, cuts: ['slice', 'large'], tags: ['veg', 'wafu'], vis: 'lotus' },
  { id: 'okra', cat: 'veg', ja: 'オクラ', en: 'Okra', g: 40, max: 200, c: 100, d: { fresh: 2, visc: 0.03 }, hold: 25, cuts: ['whole', 'slice'], tags: ['veg', 'green'], vis: 'okra' },
  { id: 'corn', cat: 'veg', ja: 'とうもろこし', en: 'Corn', g: 40, max: 200, c: 60, d: { sw: 6, fi: 4 }, hold: 9999, cuts: ['whole'], tags: ['veg', 'sweet'], vis: 'corn' },
  { id: 'mushroom', cat: 'veg', ja: 'マッシュルーム', en: 'Mushroom', g: 50, max: 250, c: 120, d: { um: 8, ar: 2 }, hold: 240, cuts: ['whole', 'slice'], tags: ['veg', 'mushroom'], vis: 'mushroom' },
  { id: 'shimeji', cat: 'veg', ja: 'しめじ', en: 'Shimeji', g: 50, max: 250, c: 90, d: { um: 7, ar: 2 }, hold: 240, cuts: ['whole'], tags: ['veg', 'mushroom', 'wafu'], vis: 'shimeji' },
  { id: 'garlic', cat: 'veg', ja: 'にんにく', en: 'Garlic', g: 10, max: 80, c: 150, d: { ar: 8, um: 4, ko: 3 }, hold: 60, cuts: ['whole', 'mince', 'grate'], tags: ['garlic'], vis: 'garlic' },
  { id: 'ginger', cat: 'veg', ja: 'しょうが', en: 'Ginger', g: 8, max: 60, c: 150, d: { ar: 6, sp: 2, fresh: 3 }, hold: 999, cuts: ['slice', 'mince', 'grate'], tags: ['ginger'], vis: 'ginger' },
  { id: 'apple', cat: 'veg', ja: 'りんご', en: 'Apple', g: 50, max: 250, c: 70, d: { sw: 7, so: 2, fresh: 2 }, hold: 50, cuts: ['normal', 'grate'], tags: ['fruit', 'sweet', 'apple'], vis: 'apple' },
  { id: 'banana', cat: 'veg', ja: 'バナナ', en: 'Banana', g: 50, max: 250, c: 40, d: { sw: 10, fi: 6, odd: 8 }, hold: 25, cuts: ['slice', 'paste'], tags: ['fruit', 'sweet', 'weird'], vis: 'banana' },
]

// 隠し味。opt を超えると逆効果（over は opt を超えた量 1g あたり）。少量なら良い、大量なら逆効果、を全部に持たせる
export const SECRETS = [
  { id: 'salt', ja: '塩', en: 'Salt', g: 1, max: 12, opt: 1.5, per: { sa: 10 }, over: { sa: 9 }, c: 2, tags: ['salty'] },
  { id: 'sugar', ja: '砂糖', en: 'Sugar', g: 3, max: 40, opt: 4, per: { sw: 2.5, ko: 0.6 }, over: { sw: 2.6 }, c: 0.6, tags: ['sweet'] },
  { id: 'soy', ja: '醤油', en: 'Soy sauce', g: 5, max: 50, opt: 7, per: { sa: 1.6, um: 1.4, ko: 0.4 }, over: { sa: 2.2 }, c: 1, tags: ['wafu', 'ferment', 'salty', 'soysauce'] },
  { id: 'miso', ja: '味噌', en: 'Miso', g: 6, max: 60, opt: 8, per: { sa: 1.2, um: 1.6, ko: 1.2 }, over: { sa: 1.4, odd: 0.5 }, c: 1.5, tags: ['wafu', 'ferment', 'miso'] },
  { id: 'worcester', ja: 'ウスターソース', en: 'Worcestershire', g: 6, max: 60, opt: 8, per: { so: 0.6, um: 1, ko: 1, sw: 0.4 }, over: { so: 1, sa: 0.8 }, c: 1, tags: ['sour'] },
  { id: 'ketchup', ja: 'ケチャップ', en: 'Ketchup', g: 10, max: 80, opt: 12, per: { sw: 0.8, so: 0.6, um: 0.5 }, over: { sw: 0.8, so: 0.7, cur: -0.6 }, c: 0.6, col: [0.8, 0.12, 0.06, 0.012], tags: ['tomato', 'sour', 'sweet'] },
  { id: 'fishsauce', ja: 'ナンプラー', en: 'Fish sauce', g: 4, max: 40, opt: 5, per: { sa: 2, um: 2.2 }, over: { sa: 2.4, odd: 0.6 }, c: 2, tags: ['thai', 'ferment'] },
  { id: 'oyster', ja: 'オイスターソース', en: 'Oyster sauce', g: 5, max: 50, opt: 7, per: { um: 2, ko: 1.2, sa: 1 }, over: { sa: 1.4 }, c: 2, tags: [] },
  { id: 'butter', ja: 'バター', en: 'Butter', g: 8, max: 80, opt: 10, per: { ko: 1.6, oi: 1.4, ar: 0.4 }, over: { oi: 1.8 }, c: 2, tags: ['dairy', 'fat', 'butter'] },
  { id: 'cream', ja: '生クリーム', en: 'Cream', g: 15, max: 150, opt: 25, per: { ko: 0.8, sw: 0.3, oi: 0.5 }, over: { oi: 0.6, cur: -0.3 }, c: 1.2, col: [0.98, 0.95, 0.88, 0.02], tags: ['dairy', 'fat', 'cream'] },
  { id: 'yogurt', ja: 'ヨーグルト', en: 'Yogurt', g: 20, max: 150, opt: 30, per: { so: 0.25, ko: 0.4, ar: 0.1 }, over: { so: 0.5 }, c: 0.6, col: [0.96, 0.94, 0.88, 0.012], tags: ['dairy', 'sour', 'yogurt'] },
  { id: 'honey', ja: 'はちみつ', en: 'Honey', g: 5, max: 60, opt: 6, per: { sw: 2.2, ko: 0.6, spcut: 0.8 }, over: { sw: 2.8, oi: 0.2 }, c: 2, tags: ['sweet', 'honey'] },
  { id: 'chocolate', ja: 'チョコレート', en: 'Chocolate', g: 5, max: 100, opt: 8, per: { ko: 1.6, bi: 0.4, sw: 0.5 }, over: { sw: 0.9, bi: 0.9, cur: -1 }, c: 3, col: [0.1, 0.045, 0.03, 0.1], tags: ['sweet', 'bitter', 'chocolate'] },
  { id: 'coffee', ja: 'コーヒー', en: 'Coffee', g: 2, max: 30, opt: 2.5, per: { ar: 2, ko: 2, bi: 1 }, over: { bi: 5, cur: -1.5 }, c: 4, col: [0.1, 0.06, 0.03, 0.08], tags: ['bitter', 'coffee'] },
  { id: 'ume', ja: '梅干し', en: 'Umeboshi', g: 5, max: 60, opt: 6, per: { so: 2.4, sa: 1 }, over: { so: 3.2, sa: 1, odd: 0.4 }, c: 4, tags: ['wafu', 'sour', 'weird'] },
  { id: 'wasabi', ja: 'わさび', en: 'Wasabi', g: 2, max: 30, opt: 2.5, per: { sp: 3, ar: 2, odd: 2 }, over: { sp: 4, odd: 1, harsh: 2 }, c: 6, tags: ['wafu', 'hot', 'weird'] },
  { id: 'matcha', ja: '抹茶', en: 'Matcha', g: 2, max: 30, opt: 2, per: { bi: 1, ar: 2, odd: 4 }, over: { bi: 2.2, odd: 1 }, c: 10, col: [0.35, 0.55, 0.15, 0.08], tags: ['wafu', 'bitter', 'weird'] },
  { id: 'peanut', ja: 'ピーナッツバター', en: 'Peanut butter', g: 10, max: 80, opt: 12, per: { ko: 1.2, sw: 0.4, oi: 0.5 }, over: { oi: 0.8, sw: 0.4, odd: 0.4 }, c: 2, col: [0.6, 0.38, 0.2, 0.01], tags: ['nut', 'fat'] },
  { id: 'cola', ja: 'コーラ', en: 'Cola', g: 30, max: 300, opt: 40, per: { sw: 0.35, ko: 0.1 }, over: { sw: 0.3, odd: 0.15, cur: -0.2 }, c: 0.3, col: [0.2, 0.1, 0.05, 0.004], tags: ['sweet', 'weird'] },
  { id: 'condensed', ja: '練乳', en: 'Condensed milk', g: 8, max: 80, opt: 8, per: { sw: 1.8, ko: 0.8 }, over: { sw: 2.4, odd: 0.3 }, c: 1.5, col: [0.98, 0.95, 0.85, 0.02], tags: ['sweet', 'dairy', 'weird'] },
  { id: 'mayo', ja: 'マヨネーズ', en: 'Mayonnaise', g: 10, max: 100, opt: 10, per: { ko: 0.8, so: 0.3, oi: 1 }, over: { oi: 1.3, odd: 0.4 }, c: 1, col: [0.96, 0.9, 0.7, 0.01], tags: ['fat', 'weird'] },
  { id: 'chips', ja: 'ポテトチップス', en: 'Potato chips', g: 10, max: 100, opt: 10, per: { sa: 0.8, oi: 0.8, odd: 1, fi: 0.3 }, over: { sa: 0.6, oi: 1, odd: 0.4 }, c: 2, tags: ['salty', 'weird'] },
  { id: 'icecream', ja: 'アイスクリーム', en: 'Ice cream', g: 30, max: 200, opt: 25, per: { sw: 0.5, ko: 0.4, odd: 0.4 }, over: { sw: 0.7, odd: 0.3, cur: -0.3 }, c: 1, col: [0.98, 0.95, 0.88, 0.01], tags: ['sweet', 'dairy', 'weird'] },
]

// 調理
export const ONION_FRY = [
  { id: 'none', ja: '炒めない', en: 'Raw', sw: 0.6, ko: -4, bi: 0, cost: 0 },
  { id: 'light', ja: '軽く', en: 'Light', sw: 0.9, ko: 0, bi: 0, cost: 1 },
  { id: 'well', ja: 'しっかり', en: 'Well', sw: 1.1, ko: 4, bi: 0, cost: 2 },
  { id: 'amber', ja: '飴色', en: 'Caramelized', sw: 1.5, ko: 10, bi: 0, cost: 6 },
  { id: 'burnt', ja: '焦がす', en: 'Burnt', sw: 0.8, ko: 4, bi: 18, cost: 6 },
]
export const MEAT_COOK = [
  { id: 'simmer', ja: 'そのまま', en: 'Just simmer', ar: 0, ko: 0, oi: 0, tender: 1, cost: 0 },
  { id: 'sear', ja: '表面を焼く', en: 'Seared', ar: 5, ko: 4, oi: 1, tender: 1, cost: 2 },
  { id: 'well', ja: 'しっかり焼く', en: 'Well browned', ar: 7, ko: 5, oi: 2, tender: 0.85, cost: 3 },
  { id: 'sousvide', ja: '低温調理風', en: 'Sous-vide', ar: -1, ko: 1, oi: 0, tender: 1.4, cost: 12 },
  { id: 'fry', ja: '揚げる', en: 'Deep-fried', ar: 6, ko: 4, oi: 9, tender: 0.9, cost: 10 },
]
export const SPICE_METHOD = [
  { id: 'raw', ja: 'そのまま入れる', en: 'Stir in', seed: 0.72, powder: 0.85, oi: 0, raw: 1 },
  { id: 'toast', ja: '軽く炒める', en: 'Toasted', seed: 1.0, powder: 1.0, oi: 0, raw: 0 },
  { id: 'temper', ja: '油で香りを出す', en: 'Tempered in oil', seed: 1.28, powder: 1.05, oi: 5, raw: 0 },
  { id: 'finish', ja: '仕上げに加える', en: 'Finish', seed: 0.85, powder: 1.12, oi: 0, raw: 0.5, keep: 1 },
]
export const TIMING = [
  { id: 'start', ja: '最初から', en: 'From start', f: 1 },
  { id: 'mid', ja: '途中で', en: 'Halfway', f: 0.5 },
  { id: 'end', ja: '最後に', en: 'At the end', f: 0 },
]
export const HEAT = [
  { id: 'low', ja: '弱火', en: 'Low', f: 0.7 },
  { id: 'mid', ja: '中火', en: 'Medium', f: 1 },
  { id: 'high', ja: '強火', en: 'High', f: 1.35 },
]
export const SIMMER_STEPS = [10, 30, 60, 120, 240, 480, 720, 1440, 2880]

// 主食
export const STAPLES = [
  { id: 'white', ja: '白米', en: 'White rice', d: {}, c: 25, vis: 'rice', col: [0.97, 0.96, 0.92], tags: ['rice'] },
  { id: 'brown', ja: '玄米', en: 'Brown rice', d: { ar: 1, ko: 1 }, c: 35, vis: 'rice', col: [0.74, 0.6, 0.42], tags: ['rice'] },
  { id: 'grain', ja: '雑穀米', en: 'Multigrain', d: { ar: 1, ko: 1, odd: 1 }, c: 38, vis: 'rice', col: [0.86, 0.76, 0.72], speck: 1, tags: ['rice'] },
  { id: 'butter', ja: 'バターライス', en: 'Butter rice', d: { ko: 4, oi: 4 }, c: 40, vis: 'rice', col: [0.98, 0.88, 0.62], tags: ['rice', 'european'] },
  { id: 'saffron', ja: 'サフランライス', en: 'Saffron rice', d: { ar: 3, lux: 6 }, c: 70, vis: 'rice', col: [0.99, 0.8, 0.26], tags: ['rice', 'indian'] },
  { id: 'garlicrice', ja: 'ガーリックライス', en: 'Garlic rice', d: { ar: 5, ko: 3, oi: 4 }, c: 45, vis: 'rice', col: [0.9, 0.8, 0.56], speck: 2, tags: ['rice', 'garlic'] },
  { id: 'basmati', ja: 'バスマティライス', en: 'Basmati', d: { ar: 4 }, c: 55, vis: 'rice', long: 1, col: [0.98, 0.96, 0.9], tags: ['rice', 'indian'] },
  { id: 'naan', ja: 'ナン', en: 'Naan', d: { ko: 2, oi: 3 }, c: 40, vis: 'naan', tags: ['naan', 'indian'] },
  { id: 'cheesenaan', ja: 'チーズナン', en: 'Cheese naan', d: { ko: 8, oi: 8, sa: 2 }, c: 90, vis: 'naan', cheese: 1, tags: ['naan', 'indian', 'cheese'] },
  { id: 'bread', ja: 'パン', en: 'Bread', d: { ko: 1 }, c: 30, vis: 'bread', tags: ['bread', 'european'] },
  { id: 'udon', ja: 'うどん', en: 'Udon', d: {}, c: 35, vis: 'udon', tags: ['udon', 'wafu'] },
  { id: 'none', ja: '主食なし', en: 'No base', d: {}, c: 0, vis: 'none', tags: [] },
]
// 主食の量（g）。ナン・パンは量で枚数を変える
export const STAPLE_SIZES = [
  { id: 's', ja: '少なめ', en: 'Small', g: 150 },
  { id: 'm', ja: '普通', en: 'Regular', g: 220 },
  { id: 'l', ja: '大盛り', en: 'Large', g: 320 },
  { id: 'xl', ja: '特盛り', en: 'XL', g: 450 },
  { id: 'xxl', ja: '超特盛り', en: 'Mountain', g: 700 },
]
export const ROUX_AMOUNTS = [
  { id: 'tiny', ja: 'スプーン1杯', en: 'A spoonful', ml: 40 },
  { id: 's', ja: '少なめ', en: 'Light', ml: 150 },
  { id: 'm', ja: '普通', en: 'Regular', ml: 250 },
  { id: 'l', ja: 'たっぷり', en: 'Lots', ml: 360 },
  { id: 'xl', ja: '大量', en: 'Flood', ml: 520 },
]

// トッピング（個数で足す。同じ物を上限まで）。c は1個の円
export const TOPPINGS = [
  { id: 'katsu', ja: 'とんかつ', en: 'Tonkatsu', c: 160, max: 4, d: { ko: 6, oi: 10, fi: 16, pr: 16 }, tags: ['fried', 'meat', 'katsu'], vis: 'katsu' },
  { id: 'ckatsu', ja: 'チキンカツ', en: 'Chicken katsu', c: 120, max: 4, d: { ko: 5, oi: 9, fi: 14, pr: 16 }, tags: ['fried', 'meat', 'katsu'], vis: 'ckatsu' },
  { id: 'menchi', ja: 'メンチカツ', en: 'Menchi katsu', c: 110, max: 4, d: { ko: 6, oi: 10, fi: 12, pr: 10 }, tags: ['fried', 'meat', 'katsu'], vis: 'menchi' },
  { id: 'karaage', ja: '唐揚げ', en: 'Karaage', c: 40, max: 15, d: { ko: 2, oi: 3, fi: 4, pr: 5, um: 1 }, tags: ['fried', 'meat'], vis: 'karaage' },
  { id: 'ebifry', ja: 'エビフライ', en: 'Fried shrimp', c: 110, max: 6, d: { ko: 2, oi: 5, fi: 5, pr: 6, lux: 3 }, tags: ['fried', 'seafood'], vis: 'ebifry' },
  { id: 'hamburg', ja: 'ハンバーグ', en: 'Hamburg steak', c: 140, max: 3, d: { um: 6, ko: 6, oi: 7, fi: 14, pr: 14 }, tags: ['meat'], vis: 'hamburg' },
  { id: 'steak', ja: 'ステーキ', en: 'Steak', c: 380, max: 3, d: { um: 8, ko: 6, oi: 6, fi: 14, pr: 22, lux: 10 }, tags: ['meat', 'beef'], vis: 'steak' },
  { id: 'wsausage', ja: 'ソーセージ', en: 'Sausage', c: 45, max: 8, d: { sa: 1, oi: 3, fi: 4, pr: 3 }, tags: ['meat', 'processed'], vis: 'wsausage' },
  { id: 'friedegg', ja: '目玉焼き', en: 'Fried egg', c: 30, max: 10, d: { ko: 4, oi: 2, fi: 4, pr: 6, spcut: 2 }, tags: ['egg'], vis: 'friedegg' },
  { id: 'onsen', ja: '温泉卵', en: 'Soft egg', c: 35, max: 6, d: { ko: 5, fi: 3, pr: 6, spcut: 3 }, tags: ['egg'], vis: 'onsen' },
  { id: 'boiledegg', ja: 'ゆで卵', en: 'Boiled egg', c: 30, max: 6, d: { ko: 3, fi: 4, pr: 6 }, tags: ['egg'], vis: 'boiledegg' },
  { id: 'cheese', ja: 'とろけるチーズ', en: 'Melty cheese', c: 60, max: 8, d: { ko: 6, oi: 5, sa: 2, fi: 3, spcut: 3 }, tags: ['cheese', 'dairy', 'fat'], vis: 'cheese' },
  { id: 'parmesan', ja: '粉チーズ', en: 'Parmesan', c: 20, max: 6, d: { um: 3, sa: 1.5, ko: 2 }, tags: ['cheese', 'dairy'], vis: 'parmesan' },
  { id: 'natto_t', ja: '納豆', en: 'Natto', c: 40, max: 6, d: { um: 3, ko: 2, fi: 3, pr: 4, odd: 6 }, tags: ['soy', 'ferment', 'weird', 'natto'], vis: 'natto_t' },
  { id: 'fukujin', ja: '福神漬け', en: 'Fukujinzuke', c: 15, max: 8, d: { sw: 1.5, sa: 1, fresh: 3 }, tags: ['pickle'], vis: 'fukujin' },
  { id: 'rakkyo', ja: 'らっきょう', en: 'Rakkyo', c: 20, max: 8, d: { so: 1.5, sw: 1, fresh: 3 }, tags: ['pickle'], vis: 'rakkyo' },
  { id: 'fonion', ja: 'フライドオニオン', en: 'Crispy onion', c: 15, max: 6, d: { ar: 3, ko: 2, oi: 1 }, tags: ['fried'], vis: 'fonion' },
  { id: 'parsley', ja: 'パセリ', en: 'Parsley', c: 8, max: 4, d: { fresh: 3, look: 4 }, tags: ['herb'], vis: 'parsley' },
  { id: 'cilantro', ja: 'パクチー', en: 'Cilantro', c: 30, max: 6, d: { ar: 4, fresh: 4, odd: 2 }, tags: ['herb', 'thai'], vis: 'cilantro' },
  { id: 'negi', ja: 'ねぎ', en: 'Scallion', c: 10, max: 6, d: { ar: 2, fresh: 3 }, tags: ['herb', 'wafu'], vis: 'negi' },
  { id: 'butter_t', ja: 'バター', en: 'Butter pat', c: 20, max: 6, d: { ko: 4, oi: 4 }, tags: ['dairy', 'fat'], vis: 'butter_t' },
  { id: 'mayo_t', ja: 'マヨネーズ', en: 'Mayo drizzle', c: 10, max: 6, d: { ko: 2, oi: 4, so: 1, odd: 2 }, tags: ['fat', 'weird'], vis: 'mayo_t' },
  { id: 'fries', ja: 'ポテト', en: 'Fries', c: 40, max: 6, d: { oi: 4, sa: 1, fi: 6 }, tags: ['fried'], vis: 'fries' },
  { id: 'avocado', ja: 'アボカド', en: 'Avocado', c: 80, max: 4, d: { ko: 4, oi: 3, fi: 3 }, tags: ['veg'], vis: 'avocado' },
  { id: 'wagyu_t', ja: '高級和牛', en: 'Wagyu slices', c: 900, max: 4, d: { um: 10, ko: 8, oi: 8, fi: 8, pr: 12, lux: 35 }, tags: ['meat', 'beef', 'luxury'], vis: 'wagyu_t' },
  { id: 'truffle', ja: 'トリュフ風きのこ', en: 'Truffle-ish shavings', c: 700, max: 4, d: { ar: 6, lux: 26, odd: 2 }, tags: ['luxury', 'mushroom'], vis: 'truffle' },
  { id: 'gold', ja: '金箔', en: 'Gold leaf', c: 500, max: 5, d: { lux: 22, look: 6, odd: 4 }, tags: ['luxury'], vis: 'gold' },
]

// 盛り付け
export const PLATES = [
  { id: 'white', ja: '白い丸皿', en: 'White plate', lux: 0, look: 2, col: 0xf4f1ea },
  { id: 'black', ja: '黒い丸皿', en: 'Black plate', lux: 6, look: 4, col: 0x1e1b1a },
  { id: 'oval', ja: '楕円のカレー皿', en: 'Oval curry plate', lux: 0, look: 3, col: 0xf6f2e9, sx: 1.32 },
  { id: 'metal', ja: '金属の皿', en: 'Steel plate', lux: 2, look: 3, col: 0xc9cdd2, metal: 1, sx: 1.3 },
  { id: 'wood', ja: '木のプレート', en: 'Wood board', lux: 4, look: 5, col: 0x8a5a33, wood: 1 },
  { id: 'deep', ja: '深皿', en: 'Deep bowl', lux: 1, look: 2, col: 0xefe9de, deep: 1 },
  { id: 'fine', ja: 'レストランの皿', en: 'Fine-dining plate', lux: 16, look: 8, col: 0xfbfaf7, wide: 1 },
  { id: 'diner', ja: '食堂の皿', en: 'Diner plate', lux: -4, look: 1, col: 0xf4f0e6, sx: 1.32, line: 1 },
  { id: 'giant', ja: '巨大な皿', en: 'Giant plate', lux: 0, look: 4, col: 0xf4f1ea, scale: 1.55 },
  { id: 'small', ja: '小さな皿', en: 'Tiny plate', lux: 2, look: 1, col: 0xf4f1ea, scale: 0.72 },
]
export const RICE_POS = [
  { id: 'left', ja: '左', en: 'Left' }, { id: 'right', ja: '右', en: 'Right' }, { id: 'center', ja: '中央', en: 'Center' },
  { id: 'dome', ja: '丸く', en: 'Dome' }, { id: 'mound', ja: '山盛り', en: 'Mountain' }, { id: 'flat', ja: '平ら', en: 'Flat' },
]
export const ROUX_POS = [
  { id: 'side', ja: 'ご飯の横', en: 'Beside' }, { id: 'over', ja: '上からかける', en: 'Poured over' }, { id: 'full', ja: '皿いっぱい', en: 'Flooded' },
  { id: 'ring', ja: 'ご飯を囲む', en: 'Moat' }, { id: 'neat', ja: '上品に少し', en: 'Elegant' },
]
export const TOP_POS = [
  { id: 'center', ja: '中央', en: 'Center' }, { id: 'left', ja: '左', en: 'Left' }, { id: 'right', ja: '右', en: 'Right' },
  { id: 'around', ja: '周りに並べる', en: 'Around' }, { id: 'pile', ja: '山積み', en: 'Stacked' }, { id: 'random', ja: 'ランダム', en: 'Random' },
]

// 客層。sp: 好きな辛さ、tol: 辛さに耐える強さ（1で平気）、bud: 予算の幅、fill: 欲しい満腹、sweet: 甘さの好み
// w の鍵: taste 味 / value 値段 / fill 量 / look 見た目 / odd 意外さ / pr たんぱく / lux 高級感 / tender 柔らかさ / sweet 甘さ / aroma 香り / easy 食べやすさ / heat 辛さそのもの
// mix は時間帯ごとの来やすさ [11時, 12時, 13時, 14-17時, 17-18時, 18-20時, 20時-]。pat は待てる分数
export const CUSTOMERS = [
  { id: 'student', ja: '大学生', en: 'Student', sp: 50, tol: 0.6, bud: [650, 1100], fill: 80, sweet: 0, w: { taste: 1, value: 1.4, fill: 1.2, look: 0.3, odd: 0.5, pr: 0.5 }, mix: [3, 2, 4, 6, 4, 3, 3], pat: 25, chars: ['male-b', 'female-c', 'male-f'] },
  { id: 'salary', ja: 'サラリーマン', en: 'Office worker', sp: 50, tol: 0.5, bud: [850, 1400], fill: 62, sweet: 0, w: { taste: 1.2, value: 1, fill: 0.6, look: 0.2, odd: 0.1, easy: 0.6 }, mix: [6, 9, 6, 2, 5, 5, 3], pat: 12, chars: ['male-d', 'female-d'] },
  { id: 'kid', ja: '子供連れ', en: 'Family', sp: 8, tol: 0.1, bud: [700, 1200], fill: 50, sweet: 40, w: { taste: 1, value: 1, fill: 0.4, look: 0.4, sweet: 0.8, easy: 0.6 }, mix: [2, 2, 3, 5, 3, 3, 1], pat: 18, chars: ['female-e', 'male-a'] },
  { id: 'hot', ja: '激辛マニア', en: 'Chili fiend', sp: 92, tol: 1, bud: [900, 1800], fill: 60, sweet: -20, w: { taste: 1.3, value: 0.6, fill: 0.3, look: 0.2, odd: 0.3, heat: 1.2 }, mix: [1, 1, 1, 1, 1, 2, 2], pat: 30, chars: ['male-c'] },
  { id: 'critic', ja: 'グルメ評論家', en: 'Food critic', sp: 50, tol: 0.6, bud: [1500, 4000], fill: 50, sweet: 0, w: { taste: 2, value: 0.8, fill: 0.2, look: 0.5, odd: 0.6, aroma: 0.6 }, mix: [0.3, 0.6, 0.4, 0.4, 0.5, 0.7, 0.5], pat: 20, chars: ['male-a', 'female-a'] },
  { id: 'influencer', ja: 'インフルエンサー', en: 'Influencer', sp: 45, tol: 0.5, bud: [1000, 3500], fill: 45, sweet: 10, w: { taste: 0.6, value: 0.4, fill: 0.2, look: 1.6, odd: 1.4 }, mix: [0.6, 0.8, 1, 1.4, 1.2, 1, 0.8], pat: 35, chars: ['female-b', 'female-f'] },
  { id: 'gym', ja: '筋トレ好き', en: 'Gym regular', sp: 55, tol: 0.7, bud: [900, 1700], fill: 85, sweet: -10, w: { taste: 0.8, value: 0.8, fill: 1, look: 0.1, pr: 1.6 }, mix: [1, 1.6, 1, 1, 1.4, 1.6, 1], pat: 18, chars: ['male-e'] },
  { id: 'rich', ja: '富裕層', en: 'Wealthy diner', sp: 45, tol: 0.5, bud: [3000, 30000], fill: 45, sweet: 0, w: { taste: 1.5, value: 0.3, fill: 0.1, look: 0.9, lux: 1.4 }, mix: [0.5, 0.6, 0.6, 0.5, 0.7, 1.2, 1.2], pat: 15, chars: ['male-d', 'female-a'] },
  { id: 'elder', ja: '高齢のお客さん', en: 'Senior', sp: 25, tol: 0.25, bud: [800, 1500], fill: 48, sweet: 10, w: { taste: 1.2, value: 1, fill: 0.5, look: 0.2, tender: 1, easy: 0.6 }, mix: [3, 2, 3, 3, 2, 1, 0.5], pat: 20, chars: ['male-a', 'female-a'] },
  { id: 'spicelover', ja: 'スパイス好き', en: 'Spice nerd', sp: 60, tol: 0.75, bud: [1000, 2000], fill: 55, sweet: -10, w: { taste: 1.3, value: 0.6, fill: 0.3, look: 0.3, odd: 0.4, aroma: 1.4 }, mix: [1, 1.5, 1.4, 1, 1, 1.4, 1.2], pat: 25, chars: ['female-c', 'male-c'] },
  { id: 'bigeater', ja: '大食い', en: 'Big eater', sp: 50, tol: 0.6, bud: [900, 2000], fill: 100, sweet: 0, w: { taste: 0.8, value: 0.9, fill: 1.8, look: 0.4 }, mix: [0.8, 1.2, 0.8, 0.8, 1.2, 1.4, 0.8], pat: 30, chars: ['male-e', 'male-f'] },
  { id: 'weird', ja: '変わった物好き', en: 'Oddity hunter', sp: 55, tol: 0.7, bud: [800, 2500], fill: 50, sweet: 0, w: { taste: 0.5, value: 0.4, fill: 0.2, look: 0.6, odd: 2 }, mix: [0.4, 0.5, 0.6, 0.8, 0.7, 0.7, 0.8], pat: 40, chars: ['female-f', 'male-b'] },
]

// 1日の営業経費（家賃・人件費・光熱費の合計。ゲーム内の固定値）
export const FIXED_COST = 20000
export const OPEN = 11 * 60, CLOSE = 21 * 60, LAST_ORDER = 20 * 60 + 30
export const SEATS = 12

export const byId = list => Object.fromEntries(list.map(x => [x.id, x]))
export const ING = byId(INGREDIENTS), SEC = byId(SECRETS), SPI = byId(SPICES), BAS = byId(BASES), BRO = byId(BROTHS), TOP = byId(TOPPINGS), STA = byId(STAPLES), PLA = byId(PLATES), CUS = byId(CUSTOMERS)
export const ONI = byId(ONION_FRY), MEA = byId(MEAT_COOK), SPM = byId(SPICE_METHOD), TIM = byId(TIMING), HEA = byId(HEAT)
export const SSZ = byId(STAPLE_SIZES), RXA = byId(ROUX_AMOUNTS)
