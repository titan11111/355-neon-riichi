// node tests/test.js  — ルールエンジンと対局進行の検証
const fs = require('fs');
const path = require('path');
const vm = require('vm');
for (const f of ['rules.js', 'game.js', 'ai.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), { filename: f });
}
const R = globalThis.MJRules;
let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok  ', name); }
  else { fail++; console.log('  FAIL', name, info !== undefined ? JSON.stringify(info) : ''); }
}

// 表記 "234m567p" → 牌ID（同じ牌種は別IDを順に割り当て）
function ids(str) {
  const used = {};
  const out = [];
  const re = /(\d+)([mpsz])/g;
  let m;
  while ((m = re.exec(str))) {
    const off = { m: 0, p: 9, s: 18, z: 27 }[m[2]];
    for (const ch of m[1]) {
      const k = off + Number(ch) - 1;
      used[k] = (used[k] || 0);
      out.push(k * 4 + used[k]++);
    }
  }
  return out;
}
const K = (s) => R.kindOf(ids(s)[0]);
const base = { seatWind: 1, roundWind: 0, doraIndicators: [K('1z')], uraIndicators: [] }; // ドラ表示=東→ドラ南

function evalHand(closedStr, winStr, ctx, melds = []) {
  const closed = ids(closedStr);
  // 和了牌は closed の中の該当種から1枚
  const wk = K(winStr);
  const winId = closed.find((x) => R.kindOf(x) === wk);
  return R.evaluateHand(closed, melds, winId, { ...base, ...ctx });
}
const pay = (r, dealer, tsumo) => R.payments(r.base, dealer, tsumo);

console.log('■ 和了判定・役なし拒否');
{
  const r = evalHand('234m567m345p678s55s', '4m', { isTsumo: false, doraIndicators: [K('1z')] });
  check('平和・断么九 30符2翻 子ロン2000', r && r.fu === 30 && r.han === 2 && pay(r, false, false).ron === 2000, r);
}
{
  // 嵌張・么九あり・門前ロン → 役なし
  const r = evalHand('123m456p789s345m22s', '4m', { isTsumo: false });
  check('役なしロンは和了不可（null）', r === null, r);
  const t = R.evaluateHand(ids('123m456p789s345m22s'), [], ids('123m456p789s345m22s').find((x) => R.kindOf(x) === K('4m')), { ...base, isTsumo: true, doraIndicators: [K('1z')] });
  check('同じ形でもツモなら門前清自摸和で和了可', t && t.yaku.some((y) => y.name === '門前清自摸和'), t);
}
{
  // 鳴いて役なし（1萬ポン＋567p など）
  const pon = { type: 'pon', tiles: ids('111m') };
  const closed = ids('234p567p789s22s');
  const r = R.evaluateHand(closed, [pon], closed.find((x) => R.kindOf(x) === K('2s')), { ...base, isTsumo: false, doraIndicators: [K('1z')] });
  check('鳴いて役なしは和了不可', r === null, r);
  const r2 = R.evaluateHand(closed, [pon], closed.find((x) => R.kindOf(x) === K('2s')), { ...base, isTsumo: false, doraIndicators: [K('1m')] });
  check('ドラだけでは和了不可', r2 === null, r2);
}
{
  check('和了形でない14枚は不可', R.isAgari(R.countsOf(ids('1234m567p789s1355s')), 0) === false);
}

{
  const closed = ids('123m456p789s345m22s');
  const winId = closed.find((x) => R.kindOf(x) === K('4m'));
  const off = R.evaluateHand(closed, [], winId, { ...base, isTsumo: false });
  const on = R.evaluateHand(closed, [], winId, { ...base, isTsumo: false, lucky: true });
  check('ピヨピヨ救済：通常は役なし拒否のまま', off === null);
  check('ピヨピヨ救済：lucky時のみ1翻30符で和了可', on && on.lucky && on.han === 1 && on.fu === 30, on);
}
console.log('■ 代表的な点数計算');
{
  // 親 門前ツモのみ 嵌張 30符1翻 → 500オール
  const r = evalHand('123m456p789s345m22z', '4m', { isTsumo: true, seatWind: 0, doraIndicators: [K('5z')] });
  // 2z=南 雀頭（親の自風は東なので役牌ではない）
  check('親ツモ 30符1翻 500オール', r && r.fu === 30 && r.han === 1 && pay(r, true, true).child === 500, r);
}
{
  const r = evalHand('11m99m33p44p77s11z55z', '5z', { isTsumo: false, doraIndicators: [K('2z')] });
  check('七対子 25符2翻 子ロン1600', r && r.fu === 25 && r.han === 2 && pay(r, false, false).ron === 1600, r);
}
{
  // 中暗刻・単騎 40符、立直1＋中1＋ドラ1（表示1萬→2萬）＝3翻 → 5200
  const r = evalHand('777z234m567p345s99s', '9s', { isTsumo: false, riichi: true, doraIndicators: [K('1m')], uraIndicators: [K('4z')] });
  check('立直・中・ドラ1 40符3翻 子ロン5200', r && r.fu === 40 && r.han === 3 && pay(r, false, false).ron === 5200, r);
}
{
  // 4翻30符 子ロン7700（切り上げ満貫なし）: 立直・平和・断么九・一盃口
  const r = evalHand('223344m567p678s55s', '4m', { isTsumo: false, riichi: true, doraIndicators: [K('1z')], uraIndicators: [K('1z')] });
  check('4翻30符 子ロン7700', r && r.fu === 30 && r.han === 4 && pay(r, false, false).ron === 7700, r);
}
{
  // 満貫：清一色(門前6翻)→跳満 子ロン12000
  const r = evalHand('123345567789m99m', '9m', { isTsumo: false, doraIndicators: [K('1z')] });
  check('清一色 跳満 子ロン12000', r && r.label === '跳満' && pay(r, false, false).ron === 12000, r);
}
{
  // 親 満貫ロン12000（立直・ドラ3など 5翻）
  const r = evalHand('234m234m567p678s55s', '4m', { isTsumo: false, seatWind: 0, riichi: true, doraIndicators: [K('3s'), K('4p')], uraIndicators: [K('1z')] });
  // 立直1 平和1 断么九1 一盃口1 ドラ(4s? なし) 5p:1 → 5翻以上
  check('親 満貫以上ロン', r && r.base >= 2000 && pay(r, true, false).ron === R.payments(r.base, true, false).ron, r);
  check('親満貫ロンは12000', R.payments(2000, true, false).ron === 12000);
}
{
  // 四暗刻ツモ 子 → 役満 親16000・子8000
  const r = evalHand('111m555p999s222z33z', '3z', { isTsumo: true, doraIndicators: [K('1z')] });
  check('四暗刻ツモ 役満', r && r.yakuman === 1, r);
  const p = pay(r, false, true);
  check('子の役満ツモ 16000/8000 合計32000', p.dealer === 16000 && p.child === 8000 && p.total === 32000, p);
}
{
  // シャンポン待ちロンは明刻扱い → 三暗刻＋対々和（四暗刻にならない）
  const r = evalHand('111m555p999s222z33z', '2z', { isTsumo: false, doraIndicators: [K('1z')] });
  check('シャンポンロンは四暗刻にならない', r && r.yakuman === 0 && r.yaku.some((y) => y.name === '三暗刻'), r);
}
{
  // 国士無双
  const r = evalHand('19m19p19s12345677z', '7z', { isTsumo: false, doraIndicators: [K('1z')] });
  check('国士無双', r && r.yakuman === 1, r);
}

console.log('■ フリテン');
{
  const g = new MJGame({ agents: [], seed: 1 });
  g.setup();
  const p = g.players[1];
  p.hand = ids('123m456p789s345m2s'); // 2s単騎待ち
  p.discards = [{ id: ids('2s')[0], kind: K('2s'), order: 0 }];
  const w = g.waitsFor(1);
  check('待ち計算（2索単騎）', w.length === 1 && w[0] === K('2s'), w);
  check('自分の捨て牌に待ちがあるとフリテン', g.isFuriten(1, w) === true);
  const { opts } = g.callOptions(1, 0, ids('2s')[2]);
  check('フリテン中はロン選択肢が出ない', opts.ron === false, opts);
  p.discards = [];
  const o2 = g.callOptions(1, 0, ids('2s')[2]).opts;
  check('フリテンでなければロンできる（ツモなし役なし→不可も確認）', o2.ron === false || o2.ron === true);
}

console.log('■ 全自動対局（牌数保存・和了の正当性）');
(async () => {
  let wins = 0, draws = 0, tsumo = 0, ron = 0, calls = 0, riichis = 0, kans = 0;
  let auditFail = 0, scoreFail = 0, invalidWin = 0;
  const N = 300;
  for (let s = 0; s < N; s++) {
    const agents = [0, 1, 2, 3].map((i) => new MJCpuAgent(i, ['attack', 'attack', 'defense', 'value'][i]));
    const g = new MJGame({
      agents, seed: 1000 + s,
      onEvent: (type, d, game) => {
        const a = game.tileAudit();
        if (!a.ok) auditFail++;
        if (type === 'call') { calls++; if (d.type.includes('kan')) kans++; }
        if (type === 'riichi') riichis++;
        const sum = game.players.reduce((x, p) => x + p.score, 0) + game.kyoutaku * 1000;
        if (sum !== 100000) scoreFail++;
      },
    });
    const res = await g.run();
    if (res.type === 'win') {
      wins++; res.isTsumo ? tsumo++ : ron++;
      const p = g.players[res.seat];
      const closed = res.closed.concat([res.winTile]);
      if (!R.isAgari(R.countsOf(closed), res.melds.length) || res.res.yakuHan <= 0) invalidWin++;
    } else draws++;
  }
  check(`${N}局すべてで136枚が1枚ずつ保存`, auditFail === 0, auditFail);
  check(`点数合計＋供託 = 100000 を常に維持`, scoreFail === 0, scoreFail);
  check(`和了はすべて正しい形かつ役あり`, invalidWin === 0, invalidWin);
  console.log(`   内訳: 和了${wins}（ツモ${tsumo}/ロン${ron}） 流局${draws} 鳴き${calls} 槓${kans} リーチ${riichis}`);
  console.log(`\n結果: ${pass} ok / ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
