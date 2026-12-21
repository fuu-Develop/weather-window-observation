import { Override, TimeBand, World } from '../types';

export type SpeciesId =
  | 'sparrow' | 'clover' | 'gecko' | 'snail'
  | 'frog' | 'glowing_mushroom' | 'fluff_spirit' | 'frost_fairy' | 'firefly'
  | 'sleepy_owl' | 'rainbow_butterfly' | 'aurora_jelly';

export interface Preset extends Override { time: TimeBand }

export interface Species {
  id: SpeciesId;
  name: string;
  where: string;
  tier: '常連' | '条件付き' | 'レア';
  hint: string;
  desc: string;
  cond: (w: World) => boolean;
  /** デバッグ用: 出現条件を満たす状態 */
  preset: Preset;
}

const dry = (w: World) => w.kind === 'clear' || w.kind === 'cloudy';
const wet = (w: World) => w.kind === 'rain' || w.kind === 'thunder';

export const SPECIES: Species[] = [
  {
    id: 'sparrow', name: 'スズメ', where: '窓枠', tier: '常連',
    hint: '晴れか曇りの朝〜昼、窓枠をのぞいてみよう。',
    desc: 'ちゅん、と短く鳴いて窓枠に降りてくる、いつもの来訪者。首をかしげるのがくせ。',
    cond: (w) => dry(w) && (w.band === 'morning' || w.band === 'day'),
    preset: { kind: 'clear', time: 'morning' },
  },
  {
    id: 'clover', name: 'シロツメクサ', where: '庭先', tier: '常連',
    hint: '晴れか曇りの昼、庭先の足もとに白い花がひらく。',
    desc: '昼のひかりの下でだけ花をひらく、庭の小さな白い花。四つ葉は、今日は見つからない。',
    cond: (w) => dry(w) && w.band === 'day',
    preset: { kind: 'clear', time: 'day' },
  },
  {
    id: 'gecko', name: '庭のヤモリ', where: 'ガラス', tier: '常連',
    hint: '晴れか曇りの夜、ガラスにそっと張りついている。',
    desc: '家を守るといわれる小さな住人。あかりに集まる虫を、じっと待っている。',
    cond: (w) => dry(w) && w.band === 'night',
    preset: { kind: 'clear', time: 'night' },
  },
  {
    id: 'snail', name: 'カタツムリ', where: 'ガラス', tier: '常連',
    hint: '雨の日の昼〜夕方、ガラスをゆっくり這っていく。',
    desc: '雨粒の道をたどって、ガラスの上をのんびり散歩。通ったあとにきらりと跡が残る。',
    cond: (w) => wet(w) && (w.band === 'day' || w.band === 'evening'),
    preset: { kind: 'rain', time: 'day' },
  },
  {
    id: 'frog', name: 'アマガエル', where: '窓辺の葉', tier: '条件付き',
    hint: '雨か霧の日なら、時間を問わず窓辺の葉の上に。',
    desc: 'しっとりした空気が大好き。のどをふくらませて、小さく鳴く準備をしている。',
    cond: (w) => wet(w) || w.kind === 'fog',
    preset: { kind: 'rain', time: 'evening' },
  },
  {
    id: 'glowing_mushroom', name: '光るキノコ', where: '庭の根元', tier: '条件付き',
    hint: '雨の夜、または湿度80%以上の夜。庭の木の根元に。',
    desc: 'しめった夜にだけ、ほのかな青緑に灯る。胞子がふわりと宙にただよう。',
    cond: (w) => w.band === 'night' && (wet(w) || w.humidity >= 80),
    preset: { kind: 'cloudy', time: 'night', humidity: 88 },
  },
  {
    id: 'fluff_spirit', name: '綿毛の精霊', where: '空', tier: '条件付き',
    hint: '風速4m/s以上の、晴れた昼。空を横切っていく。',
    desc: '風に乗って旅する、綿毛のかたちをした精霊。どこから来て、どこへ行くのだろう。',
    cond: (w) => w.kind === 'clear' && w.wind >= 4 && w.band === 'day',
    preset: { kind: 'clear', time: 'day', wind: 6.5 },
  },
  {
    id: 'frost_fairy', name: '霜の妖精', where: 'ガラスの隅', tier: '条件付き',
    hint: '気温3℃以下の朝、霜がおりたガラスの隅に。',
    desc: '冷えこんだ朝に、霜の結晶といっしょに生まれる妖精。日が昇るととけてしまう。',
    cond: (w) => w.temp <= 3 && w.band === 'morning',
    preset: { kind: 'clear', time: 'morning', temp: -1, month: 1 },
  },
  {
    id: 'firefly', name: 'ホタル', where: '庭の奥', tier: '条件付き',
    hint: '6〜8月、風の弱い晴れか曇りの夜。庭の奥でまたたく。',
    desc: 'ふわり、ふわりと、ゆっくり灯って消える。夏の夜のいちばん静かなあかり。',
    cond: (w) => w.month >= 6 && w.month <= 8 && dry(w) && w.band === 'night' && w.wind < 3,
    preset: { kind: 'clear', time: 'night', month: 7, wind: 1 },
  },
  {
    id: 'sleepy_owl', name: '低気圧のミミズク', where: '窓枠', tier: 'レア',
    hint: '気圧1005hPa以下の夜。窓枠でうたた寝している。',
    desc: '気圧が下がると、なぜか眠くなってしまうミミズク。そっとしておいてあげよう。',
    cond: (w) => w.pressure <= 1005 && w.band === 'night',
    preset: { kind: 'cloudy', time: 'night', pressure: 996 },
  },
  {
    id: 'rainbow_butterfly', name: '虹の蝶', where: '窓辺の鉢植え', tier: 'レア',
    hint: '湿度65%以上の、晴れた昼。雨上がりのような日に。',
    desc: '雨上がりの空気に溶けた虹のかけらが、蝶のかたちになった。羽ばたくたび、色が移ろう。',
    cond: (w) => w.kind === 'clear' && w.humidity >= 65 && w.band === 'day',
    preset: { kind: 'clear', time: 'day', humidity: 78 },
  },
  {
    id: 'aurora_jelly', name: '空の精霊クラゲ', where: '空', tier: 'レア',
    hint: '雷雨の日、または気圧1000hPa以下で風速8m/s以上の荒れた空。',
    desc: '荒れた空にだけ現れる、オーロラ色のクラゲ。ゆらめく傘に、遠い稲光がうつる。',
    cond: (w) => w.kind === 'thunder' || (w.pressure <= 1000 && w.wind >= 8),
    preset: { kind: 'thunder', time: 'night' },
  },
];

export const SPECIES_BY_ID: Record<SpeciesId, Species> = Object.fromEntries(
  SPECIES.map((s) => [s.id, s]),
) as Record<SpeciesId, Species>;
