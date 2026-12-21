import { sprite, build } from './sprite';

/* ───────── スズメ (左向き) ───────── */
export const SPARROW = sprite([
  '....ooooo.......',
  '...oHHHHHo......',
  '..oHHHHHHHo.....',
  'yyoHHeHHHHbo....',
  '.yowwwwHHbbbo...',
  '..owwkkkbbbbbo..',
  '..ocwkkkbddbbbo.',
  '..occkkbbddbbbto',
  '..occcbbbddbbtto',
  '...occcbbbdbttto',
  '....occbbbbtto..',
  '.....ffo.ff.....',
], {
  o: '#3a2a20', H: '#b3673a', b: '#9b6b43', d: '#5d3d28', c: '#e6d6b8', w: '#f4ebd8',
  k: '#2a211c', e: '#0c0c0c', y: '#e2b24a', f: '#d99a7a', t: '#7a5233',
});

/* ───────── ヤモリ (右向き・上から) ───────── */
const GPAL = { o: '#2d3a26', G: '#86a070', g: '#a3bd8a', s: '#566c46', e: '#f2c542', p: '#d9dcb8', k: '#1a2214' };
function geckoFrame(ph: number) {
  return build(34, 17, GPAL, ({ set, ell, line }) => {
    // しっぽ
    for (let i = 0; i < 13; i++) {
      const x = 11 - i, y = 8 + Math.round(Math.sin(i * 0.55 + 0.4) * 2.6);
      const th = i < 4 ? 1 : 0;
      for (let k = -th; k <= th; k++) set(x, y + k, i % 4 === 3 ? 's' : 'G');
    }
    // あし
    const fu: [number, number] = ph ? [23, 3] : [26, 2];
    const fd: [number, number] = ph ? [26, 14] : [23, 13];
    const ru: [number, number] = ph ? [10, 2] : [7, 3];
    const rd: [number, number] = ph ? [7, 13] : [10, 14];
    line(21, 6, fu[0], fu[1], 'G'); line(21, 10, fd[0], fd[1], 'G');
    line(12, 6, ru[0], ru[1], 'G'); line(12, 10, rd[0], rd[1], 'G');
    for (const [x, y, d] of [[fu[0], fu[1], -1], [fd[0], fd[1], 1], [ru[0], ru[1], -1], [rd[0], rd[1], 1]] as [number, number, number][]) {
      set(x - 1, y + d, 'p'); set(x, y + d, 'p'); set(x + 1, y + d, 'p'); set(x, y, 'p');
    }
    // 胴・頭
    ell(17, 8, 7, 3.2, 'G'); ell(16, 7, 5, 1, 'g');
    ell(26, 8, 4, 3, 'G'); ell(30, 8, 2.4, 2, 'G'); ell(26, 7, 2, 1, 'g');
    for (const [x, y] of [[14, 7], [18, 9], [12, 9], [20, 6], [16, 5]]) set(x, y, 's');
    set(27, 5, 'e'); set(27, 11, 'e'); set(28, 5, 'k'); set(28, 11, 'k');
    set(32, 7, 'k');
  });
}
export const GECKO = [geckoFrame(0), geckoFrame(1)];

/* ───────── カタツムリ (右向き) ───────── */
export const SNAIL = build(24, 16, { o: '#5b4030', S: '#c98a4a', H: '#e8b878', s: '#7a4a28', B: '#e0d4ba', b: '#bfae8e', k: '#2a1a10' }, ({ set, ell, line }) => {
  // からだ
  for (let x = 2; x <= 21; x++) for (let y = 11; y <= 13; y++) set(x, y, y === 13 ? 'b' : 'B');
  set(2, 11, '.'); set(2, 13, '.'); set(21, 13, '.');
  ell(18.5, 9, 3, 3.2, 'B'); ell(15, 10.5, 3, 2, 'B');
  line(20, 7, 22, 2, 'B'); line(17, 7, 18, 3, 'B');
  set(22, 1, 'k'); set(22, 2, 'k'); set(18, 2, 'k'); set(18, 3, 'k');
  set(21, 10, 'k');
  // 殻
  ell(9, 6.5, 6.4, 6.4, 'S'); ell(7.5, 4, 3, 2.2, 'H');
  for (let a = 0.5; a < 13; a += 0.2) {
    const r = 0.42 * a;
    const x = 9 + r * Math.cos(a), y = 6.5 + r * Math.sin(a);
    if (r < 5.4) set(x, y, 's');
  }
  for (let a = 0; a < 6.3; a += 0.15) set(9 + 6.2 * Math.cos(a), 6.5 + 6.2 * Math.sin(a) + 0.3, a > 0.2 && a < 2.9 ? 's' : 'S');
});

/* ───────── アマガエル (右向き・しゃがみ) ─────────
 * 1px = 1 ドット。後ろ足を折りたたんで座り、前足で地面に手をつく。
 * 頭の上に飛び出た大きな黒い目 (金の縁・白いハイライト)、お腹は淡いクリーム、背中は 4 階調の緑 */
const FROGPAL = {
  o: '#244a22', G: '#6fc24c', g: '#9be06a', h: '#d2f59a', d: '#4a9a3a', D: '#2f6e2c',
  W: '#f6f3d4', w: '#d9d6a8', e: '#10140c', E: '#ffffff', r: '#e6c84a', s: '#35591f', m: '#3a6a28',
};
function frogFrame(throat: boolean, blink: boolean) {
  return build(25, 17, FROGPAL, ({ set, ell, line }) => {
    // 胴 (背中の丸み) と頭
    ell(11, 9.6, 7.2, 4.4, 'G');
    ell(19, 9.6, 4.6, 3, 'G'); set(23, 10, 'G');
    // 後ろ足: 折りたたんだ太もも (大きなふくらみ) → すね → 足先が前へ。ふくらみの縁を濃い線で分ける
    ell(6.5, 10.6, 5, 3.9, 'G');
    for (let a = -1.0; a <= 1.65; a += 0.07) set(6.5 + 5.3 * Math.cos(a), 10.6 + 4.2 * Math.sin(a), 'D');
    ell(6, 8.6, 3.2, 1.3, 'g'); set(5, 8, 'h'); set(6, 8, 'h');
    ell(8.5, 13.2, 4.6, 1.1, 'd'); line(4, 14, 13, 14, 'd'); line(5, 13, 13, 13, 'd');
    set(12, 12, 'd');
    for (const x of [14, 15, 16, 17]) set(x, 14, 'g');
    set(15, 14, 'D'); set(14, 13, 'g'); set(17, 13, 'g');
    // 背中のつやと斑
    ell(11, 6.2, 5, 1.2, 'g'); line(9, 5, 12, 5, 'h');
    for (const [x, y] of [[9, 8], [13, 8], [15, 7], [11, 10], [4, 11]] as const) set(x, y, 'd');
    // お腹と喉 (淡いクリーム)
    ell(15.5, 12.2, 3.6, 1.6, 'W'); line(13, 13, 18, 13, 'w');
    ell(20.5, 11.4, 2.6, 1.2, 'W');
    if (throat) { ell(20.5, 12.4, 3.4, 2.6, 'W'); ell(20.5, 13.4, 2.8, 1, 'w'); }
    // 前足: 胸から地面へ、指を 3 本ひろげて手をつく
    line(16, 11, 17, 14, 'G'); line(17, 11, 18, 14, 'G'); line(16, 12, 16, 14, 'd');
    for (const x of [17, 18, 19, 20]) set(x, 14, 'g'); set(19, 14, 'D'); set(20, 13, 'g');
    // くち・鼻・目を通る黒褐色のすじ
    line(23, 10, 17, 10.6, 'm'); set(22, 8, 'D');
    line(22, 7, 20, 7, 's'); line(15, 7.4, 9, 8.4, 's');
    // 目: 頭の上に飛び出した大きな 2 つの目 (金の縁・黒いひとみ・白いハイライト)
    const eye = (cx: number, cy: number) => {
      ell(cx, cy, 3.1, 3, 'G');
      if (blink) { line(cx - 2, cy, cx + 2, cy, 'D'); line(cx - 2, cy + 1, cx + 2, cy + 1, 'g'); return; }
      ell(cx, cy, 2.3, 2.3, 'r');                 // 金色のふち
      ell(cx + 0.4, cy + 0.4, 1.8, 1.8, 'e');     // 大きな黒いひとみ
      set(cx - 1, cy - 1, 'E'); set(cx - 1, cy, 'E'); set(cx, cy - 1, 'E');   // まぶたのハイライト
      set(cx - 2, cy - 2, 'h'); set(cx - 1, cy - 2, 'h');
    };
    eye(14.5, 4.5); eye(20, 4.5);
  });
}
export const FROG = [frogFrame(false, false), frogFrame(true, false), frogFrame(false, true)];

/* ───────── ミミズク (正面・眠っている) ───────── */
const OWL_PAL = { o: '#33231a', B: '#7e5c3c', D: '#5a402a', L: '#a07a50', C: '#dcc79e', S: '#b89868', F: '#d2b07c', e: '#2a1a10', y: '#e0a040', f: '#c89040' };
export const OWL = [
  sprite([
    '..oo..........oo..',
    '.oBBo........oBBo.',
    '.oBDBooooooooBDBo.',
    '.oBBFFFFFFFFFFBBo.',
    'oBBFFFFFFFFFFFFBBo',
    'oBFFeeFFFFFFeeFFBo',
    'oBFeFFeFFFFeFFeFBo',
    'oBBFFFFFyyFFFFFBBo',
    'oBBBFFFFyyFFFFBBBo',
    'oDBBBCCCCCCCCBBBDo',
    'oDBBCCSCCCCSCCBBDo',
    'oDBBCSSCCSCCSSCBDo',
    'oDBBCCCCCCCCCCCBDo',
    'oDDBCSCCSCCSCCSBDo',
    '.oDBBCCCCCCCCCBDo.',
    '.oDDBBCCCCCCBBDDo.',
    '..ooDDBBBBBBDDoo..',
    '...ofooffffoofo...',
  ], OWL_PAL),
  sprite([
    '..oo..........oo..',
    '.oBBo........oBBo.',
    '.oBDBooooooooBDBo.',
    '.oBBFFFFFFFFFFBBo.',
    'oBBFFFFFFFFFFFFBBo',
    'oBFFeeFFFFFFeeFFBo',
    'oBFeFFeFFFFeFFeFBo',
    'oBBFFFFFyyFFFFFBBo',
    'oBBBFFFFyyFFFFBBBo',
    'oDBBBCCCCCCCCBBBDo',
    'oDBBCCSCCCCSCCBBDo',
    'oDBBCSSCCSCCSSCBDo',
    'oDBBCCCCCCCCCCCBDo',
    'oDDBCSCCSCCSCCSBDo',
    'oDDBCCCCCCCCCCCBDo',
    '.oDBBCCCCCCCCCBDo.',
    '.oDDBBCCCCCCBBDDo.',
    '..ooDDBBBBBBDDoo..',
    '...ofooffffoofo...',
  ], OWL_PAL),
];

/* ───────── 霜の妖精 (正面) ───────── */
const FPAL = { o: '#3d5a80', w: '#cfeeff', W: '#ffffff', h: '#e6f4ff', F: '#ffe6dc', e: '#35507a', d: '#79c4ee', D: '#b6e6ff', f: '#bfe9ff', r: '#ffb8c8' };
function fairyFrame(ph: number) {
  return build(17, 19, FPAL, ({ set, ell, line }) => {
    // はね
    const up = ph ? 1 : 0;
    ell(3, 8 - up, 2.5, 4.5, 'w'); ell(13, 8 - up, 2.5, 4.5, 'w');
    ell(4, 13 + up, 1.6, 3, 'w'); ell(12, 13 + up, 1.6, 3, 'w');
    set(3, 6 - up, 'W'); set(13, 6 - up, 'W'); set(3, 7 - up, 'W'); set(13, 7 - up, 'W');
    // 髪・顔
    ell(8, 5, 3.6, 3.6, 'h'); ell(8, 6, 2.4, 2.4, 'F');
    for (let y = 6; y <= 10; y++) { set(4, y, 'h'); set(12, y, 'h'); }
    set(7, 6, 'e'); set(9, 6, 'e'); set(6, 7, 'r'); set(10, 7, 'r');
    set(8, 1, 'W'); set(7, 2, 'W'); set(9, 2, 'W'); set(8, 3, 'W');
    // ドレス
    for (let r = 0; r < 7; r++) {
      const half = 1 + Math.floor(r * 0.75);
      for (let x = 8 - half; x <= 8 + half; x++) set(x, 9 + r, r >= 6 ? 'D' : r < 2 ? 'D' : 'd');
    }
    set(6, 16, 'f'); set(10, 16, 'f'); set(6, 17, 'f'); set(10, 17, 'f');
  });
}
export const FAIRY = [fairyFrame(0), fairyFrame(1)];

/* ───────── マッシュルーム (大・中・小) ───────── */
const MP = { c: '#3fd9b4', C: '#9bffe6', d: '#1d8f86', s: '#e8fff8', t: '#d8ebe3', T: '#a9c9c0' };
export const MUSH = [
  sprite([
    '..dccccd..',
    '.dcCCCCcd.',
    'dcCsCCCscd',
    'dcCCCCCCcd',
    'dddddddddd',
    '...tttt...',
    '...ttTt...',
    '...ttTt...',
    '..tttTtt..',
  ], MP),
  sprite([
    '.dcccd.',
    'dcCCsCd',
    'dcCCCCd',
    'ddddddd',
    '..ttt..',
    '..tTt..',
    '.tttTt.',
  ], MP),
  sprite([
    '.dccd.',
    'dcCsCd',
    'dddddd',
    '..tt..',
    '.ttTt.',
  ], MP),
];

/* ───────── HUD アイコン (12x12) ───────── */
const WP = { Y: '#ffd35a', y: '#ff9a3c', w: '#f4f6fa', g: '#aab4c4', G: '#7d889c', b: '#6ab4ff', W: '#ffffff', z: '#ffe14a', f: '#c8ced6' };
export const ICON = {
  clear: sprite([
    '.....yy.....', '.y...yy...y.', '..y......y..', '....YYYY....', '...YYYYYY...', 'yy.YYYYYY.yy',
    'yy.YYYYYY.yy', '...YYYYYY...', '....YYYY....', '..y......y..', '.y...yy...y.', '.....yy.....',
  ], WP),
  cloudy: sprite([
    '............', '............', '....wwww....', '...wwwwww...', '..wwwwwwwww.', '.wwwwwwwwwww',
    'wwwwwwwwwwww', 'wwwwwwwwwwww', '.gggggggggg.', '............', '............', '............',
  ], WP),
  rain: sprite([
    '............', '....wwww....', '...wwwwww...', '..wwwwwwwww.', '.wwwwwwwwwww', 'wwwwwwwwwwww',
    '.gggggggggg.', '............', '..b...b..b..', '.b...b..b...', '..b...b..b..', '.b...b..b...',
  ], WP),
  snow: sprite([
    '............', '....wwww....', '...wwwwww...', '..wwwwwwwww.', '.wwwwwwwwwww', 'wwwwwwwwwwww',
    '.gggggggggg.', '............', '..W...W..W..', '....W...W...', '..W...W..W..', '....W...W...',
  ], WP),
  thunder: sprite([
    '............', '....gggg....', '...gggggg...', '..GGGGGGGGG.', '.GGGGGGGGGGG', 'GGGGGGzzGGGG',
    '.GGGGzzGGGG.', '.....zz.....', '....zzzz....', '.....zz.....', '....zz......', '....z.......',
  ], WP),
  fog: sprite([
    '............', '............', '..ffffffff..', '............', '.ffffffffff.', '............',
    '..ffffffff..', '............', '.ffffffffff.', '............', '..ffffff....', '............',
  ], WP),
};

const UP = { s: '#f3e6d0', S: '#c9b79a' };
export const UI_ICON = {
  soundOn: sprite([
    '............', '............', '.....s..s...', '....ss...s..', '.ssss..s.s..', '.ssss..s.s..',
    '.ssss..s.s..', '.ssss..s.s..', '....ss...s..', '.....s..s...', '............', '............',
  ], UP),
  soundOff: sprite([
    '............', '............', '.....s......', '....ss......', '.ssss..s..s.', '.ssss...ss..',
    '.ssss...ss..', '.ssss..s..s.', '....ss......', '.....s......', '............', '............',
  ], UP),
  book: sprite([
    '............', '.ssssssssss.', '.sSSSSSSSSs.', '.sS.....SSs.'.slice(0, 12), '.sSsssssSSs.', '.sSSSSSSSSs.',
    '.sSsssssSSs.', '.sSSSSSSSSs.', '.sSsssSSSSs.', '.sSSSSSSSSs.', '.ssssssssss.', '............',
  ], UP),
  camera: sprite([
    '............', '............', '...ssss.....', '.ssssssssss.', '.sSSSSSSSSs.', '.sSS.ss.SSs.',
    '.sS.sSSs.Ss.', '.sS.sSSs.Ss.', '.sSS.ss.SSs.', '.sSSSSSSSSs.', '.ssssssssss.', '............',
  ], UP),
  gear: sprite([
    '.....ss.....', '..s..ss..s..', '..ssssssss..', '...ss..ss...', '.sss....sss.', 'sss......sss',
    'sss......sss', '.sss....sss.', '...ss..ss...', '..ssssssss..', '..s..ss..s..', '.....ss.....',
  ], UP),
};
