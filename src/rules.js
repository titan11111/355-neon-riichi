/* =========================================================
 * NEON RIICHI — rules.js
 * 麻雀の判定エンジン（描画から完全に分離。DOMに一切さわらない）
 *   牌ID: 0..135   牌種(kind): id>>2 で 0..33
 *   0-8:萬子 9-17:筒子 18-26:索子 27-30:東南西北 31-33:白發中
 * ========================================================= */
(function (G) {
  'use strict';

  const SUIT_NAMES = ['萬', '筒', '索'];
  const HONOR_NAMES = ['東', '南', '西', '北', '白', '發', '中'];
  const WIND_NAMES = ['東', '南', '西', '北'];

  const kindOf = (id) => id >> 2;
  const isHonor = (k) => k >= 27;
  const isTerminal = (k) => k < 27 && (k % 9 === 0 || k % 9 === 8);
  const isYaochu = (k) => k >= 27 || k % 9 === 0 || k % 9 === 8;
  const suitOf = (k) => (k < 27 ? Math.floor(k / 9) : 3);
  const numOf = (k) => (k < 27 ? (k % 9) + 1 : 0);
  const GREEN = new Set([19, 20, 21, 23, 25, 32]); // 2,3,4,6,8索 + 發

  function kindName(k) {
    if (k < 27) return `${numOf(k)}${SUIT_NAMES[suitOf(k)]}`;
    return HONOR_NAMES[k - 27];
  }

  function countsOf(ids) {
    const c = new Array(34).fill(0);
    for (const id of ids) c[id >> 2]++;
    return c;
  }

  // ドラ表示牌 → ドラ
  function nextDora(k) {
    if (k < 27) { const base = k - (k % 9); return base + ((k % 9) + 1) % 9; }
    if (k <= 30) return 27 + ((k - 27 + 1) % 4);
    return 31 + ((k - 31 + 1) % 3);
  }

  /* ---------------- シャンテン数 ---------------- */
  function shantenStandard(counts, meldCount) {
    const c = counts.slice();
    let best = 8;
    function dfs(i, m, t, p) {
      while (i < 34 && c[i] === 0) i++;
      if (i >= 34) {
        const mm = m + meldCount;
        let tt = t;
        if (mm + tt > 4) tt = 4 - mm;
        const s = 8 - 2 * mm - tt - p;
        if (s < best) best = s;
        return;
      }
      const n = i < 27 ? i % 9 : -1;
      if (c[i] >= 3) { c[i] -= 3; dfs(i, m + 1, t, p); c[i] += 3; }
      if (n >= 0 && n <= 6 && c[i + 1] && c[i + 2]) {
        c[i]--; c[i + 1]--; c[i + 2]--; dfs(i, m + 1, t, p); c[i]++; c[i + 1]++; c[i + 2]++;
      }
      if (c[i] >= 2) {
        c[i] -= 2;
        if (!p) dfs(i, m, t, 1);
        if (m + meldCount + t < 4) dfs(i, m, t + 1, p);
        c[i] += 2;
      }
      if (m + meldCount + t < 4) {
        if (n >= 0 && n <= 7 && c[i + 1]) { c[i]--; c[i + 1]--; dfs(i, m, t + 1, p); c[i]++; c[i + 1]++; }
        if (n >= 0 && n <= 6 && c[i + 2]) { c[i]--; c[i + 2]--; dfs(i, m, t + 1, p); c[i]++; c[i + 2]++; }
      }
      c[i]--; dfs(i, m, t, p); c[i]++;
    }
    dfs(0, 0, 0, 0);
    return best;
  }

  function shantenChiitoi(c) {
    let pairs = 0, kinds = 0;
    for (let i = 0; i < 34; i++) { if (c[i] > 0) kinds++; if (c[i] >= 2) pairs++; }
    return 6 - pairs + Math.max(0, 7 - kinds);
  }

  const YAOCHU = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];
  function shantenKokushi(c) {
    let kinds = 0, pair = 0;
    for (const k of YAOCHU) { if (c[k] > 0) kinds++; if (c[k] >= 2) pair = 1; }
    return 13 - kinds - pair;
  }

  function shanten(counts, meldCount) {
    let s = shantenStandard(counts, meldCount);
    if (meldCount === 0) {
      s = Math.min(s, shantenChiitoi(counts), shantenKokushi(counts));
    }
    return s;
  }

  /* ---------------- 和了形の分解 ---------------- */
  function decompose(counts) {
    const res = [];
    const c = counts.slice();
    for (let h = 0; h < 34; h++) {
      if (c[h] < 2) continue;
      c[h] -= 2;
      extract(c, 0, [], res, h);
      c[h] += 2;
    }
    return res;
  }
  function extract(c, i, sets, res, head) {
    while (i < 34 && c[i] === 0) i++;
    if (i >= 34) { res.push({ head, sets: sets.slice() }); return; }
    if (c[i] >= 3) {
      c[i] -= 3; sets.push({ type: 'k', t: i }); extract(c, i, sets, res, head); sets.pop(); c[i] += 3;
    }
    if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
      c[i]--; c[i + 1]--; c[i + 2]--; sets.push({ type: 's', t: i });
      extract(c, i, sets, res, head);
      sets.pop(); c[i]++; c[i + 1]++; c[i + 2]++;
    }
  }

  function isChiitoi(c) {
    let pairs = 0;
    for (let i = 0; i < 34; i++) { if (c[i] === 2) pairs++; else if (c[i] !== 0) return false; }
    return pairs === 7;
  }
  function isKokushi(c) {
    let total = 0, pair = false;
    for (const k of YAOCHU) { if (c[k] === 0) return false; if (c[k] === 2) pair = true; total += c[k]; }
    return pair && total === 14;
  }

  function isAgari(counts, meldCount) {
    const total = counts.reduce((a, b) => a + b, 0);
    if (total !== 14 - 3 * meldCount) return false;
    if (meldCount === 0 && (isChiitoi(counts) || isKokushi(counts))) return true;
    return decompose(counts).length > 0;
  }

  // 13枚（鳴きがあればその分少ない）の待ち牌
  // ownCounts を渡すと、自分で4枚使い切っている牌種は待ちから外す
  function waitsOf(counts, meldCount, ownCounts) {
    const res = [];
    const c = counts.slice();
    for (let t = 0; t < 34; t++) {
      const owned = ownCounts ? ownCounts[t] : c[t];
      if (owned >= 4) continue;
      c[t]++;
      if (isAgari(c, meldCount)) res.push(t);
      c[t]--;
    }
    return res;
  }

  /* ---------------- 役・符・翻 ---------------- */
  // ctx: { isTsumo, seatWind, roundWind, riichi, doubleRiichi, ippatsu,
  //        haitei, houtei, rinshan, chankan, tenhou, chiihou,
  //        doraIndicators:[kind], uraIndicators:[kind] }
  // closed: 和了牌を含む門前部分の牌ID、melds:[{type,tiles:[id]}]
  function evaluateHand(closed, melds, winTile, ctx) {
    const c = countsOf(closed);
    const meldN = melds.length;
    const winK = kindOf(winTile);
    if (!isAgari(c, meldN)) return null;
    const menzen = melds.every((m) => m.type === 'ankan');

    const meldSets = melds.map((m) => {
      const ks = m.tiles.map(kindOf).sort((a, b) => a - b);
      if (m.type === 'chi') return { type: 's', t: ks[0], open: true, kan: false };
      return { type: 'k', t: ks[0], open: m.type !== 'ankan', kan: m.type === 'minkan' || m.type === 'kakan' || m.type === 'ankan' };
    });

    // 全牌カウント（ドラ・タンヤオ等の判定用。槓は4枚）
    const all = c.slice();
    for (const m of melds) for (const id of m.tiles) all[kindOf(id)]++;

    const doraKinds = (ctx.doraIndicators || []).map(nextDora);
    const uraKinds = ctx.riichi ? (ctx.uraIndicators || []).map(nextDora) : [];
    let dora = 0, ura = 0;
    for (const d of doraKinds) dora += all[d];
    for (const d of uraKinds) ura += all[d];

    const kinds = [];
    for (let i = 0; i < 34; i++) if (all[i]) kinds.push(i);
    const allHonor = kinds.every(isHonor);
    const allTerminal = kinds.every(isTerminal);
    const allYaochu = kinds.every(isYaochu);
    const noYaochu = kinds.every((k) => !isYaochu(k));
    const allGreen = kinds.every((k) => GREEN.has(k));
    const numSuits = new Set(kinds.filter((k) => k < 27).map(suitOf));
    const hasHonor = kinds.some(isHonor);

    const ctxYakuman = [];
    if (ctx.tenhou) ctxYakuman.push('天和');
    if (ctx.chiihou) ctxYakuman.push('地和');

    const candidates = [];

    // 国士無双
    if (meldN === 0 && isKokushi(c)) {
      candidates.push(makeYakuman(['国士無双', ...ctxYakuman]));
    }

    // 七対子
    if (meldN === 0 && isChiitoi(c)) {
      const ym = [...ctxYakuman];
      if (allHonor) ym.push('字一色');
      if (ym.length) candidates.push(makeYakuman(ym));
      else {
        const yaku = [];
        pushCommon(yaku, ctx, true);
        yaku.push({ name: '七対子', han: 2 });
        if (noYaochu) yaku.push({ name: '断么九', han: 1 });
        if (allYaochu) yaku.push({ name: '混老頭', han: 2 });
        if (numSuits.size === 1) {
          if (hasHonor) yaku.push({ name: '混一色', han: 3 });
          else yaku.push({ name: '清一色', han: 6 });
        }
        candidates.push(finish(yaku, 25, dora, ura));
      }
    }

    // 通常形
    for (const dec of decompose(c)) {
      for (const w of waitInterpretations(dec, winK)) {
        candidates.push(evalStandard(dec, w));
      }
    }

    let best = null;
    for (const r of candidates) {
      if (!r) continue;
      if (!best || r.base > best.base || (r.base === best.base && (r.han > best.han || (r.han === best.han && r.fu > best.fu)))) best = r;
    }
    // ピヨピヨモードの救済：形はできているのに役がない時だけ「練習ラッキーアガリ」1翻30符
    if (!best && ctx.lucky) {
      const yaku = [{ name: '練習ラッキーアガリ', han: 1, lucky: true }];
      if (dora) yaku.push({ name: 'ドラ', han: dora });
      if (ura) yaku.push({ name: '裏ドラ', han: ura });
      const han = 1 + dora + ura;
      best = { yaku, yakuHan: 1, han, fu: 30, yakuman: 0, base: basePoints(han, 30, 0), label: rankLabel(han, 30, 0), lucky: true };
    }
    return best;

    /* ---- 内部関数 ---- */
    function pushCommon(yaku, ctx2, isMenzen) {
      if (ctx2.doubleRiichi) yaku.push({ name: 'ダブル立直', han: 2 });
      else if (ctx2.riichi) yaku.push({ name: '立直', han: 1 });
      if (ctx2.ippatsu) yaku.push({ name: '一発', han: 1 });
      if (isMenzen && ctx2.isTsumo) yaku.push({ name: '門前清自摸和', han: 1 });
      if (ctx2.haitei) yaku.push({ name: '海底摸月', han: 1 });
      if (ctx2.houtei) yaku.push({ name: '河底撈魚', han: 1 });
      if (ctx2.rinshan) yaku.push({ name: '嶺上開花', han: 1 });
      if (ctx2.chankan) yaku.push({ name: '搶槓', han: 1 });
    }

    function evalStandard(dec, wait) {
      const closedSets = dec.sets.map((s, i) => ({
        type: s.type, t: s.t, open: false, kan: false,
        ronDone: wait.kind === 'shanpon' && wait.idx === i && !ctx.isTsumo,
      }));
      const sets = closedSets.concat(meldSets);
      const head = dec.head;
      const shuntsu = sets.filter((s) => s.type === 's');
      const koutsu = sets.filter((s) => s.type === 'k');
      const ankou = koutsu.filter((s) => !s.open && !s.ronDone).length;
      const kanN = sets.filter((s) => s.kan).length;
      const dragonK = koutsu.filter((s) => s.t >= 31).length;
      const windK = koutsu.filter((s) => s.t >= 27 && s.t <= 30).length;

      // 役満
      const ym = [...ctxYakuman];
      if (ankou === 4) ym.push('四暗刻');
      if (dragonK === 3) ym.push('大三元');
      if (windK === 4) ym.push('大四喜');
      else if (windK === 3 && head >= 27 && head <= 30) ym.push('小四喜');
      if (allHonor) ym.push('字一色');
      if (allTerminal) ym.push('清老頭');
      if (allGreen) ym.push('緑一色');
      if (kanN === 4) ym.push('四槓子');
      if (meldN === 0 && numSuits.size === 1 && !hasHonor) {
        const s0 = [...numSuits][0] * 9;
        let ok = c[s0] >= 3 && c[s0 + 8] >= 3;
        for (let n = 1; n <= 7; n++) if (c[s0 + n] < 1) ok = false;
        if (ok) ym.push('九蓮宝燈');
      }
      if (ym.length) return makeYakuman(ym);

      const yaku = [];
      pushCommon(yaku, ctx, menzen);

      const isYakuhaiKind = (k) => k >= 31 || k === 27 + ctx.roundWind || k === 27 + ctx.seatWind;
      const pinfu = menzen && koutsu.length === 0 && !isYakuhaiKind(head) && wait.kind === 'ryanmen';
      if (pinfu) yaku.push({ name: '平和', han: 1 });
      if (noYaochu) yaku.push({ name: '断么九', han: 1 });

      if (menzen) {
        const cnt = {};
        for (const s of closedSets) if (s.type === 's') cnt[s.t] = (cnt[s.t] || 0) + 1;
        let peko = 0;
        for (const k in cnt) peko += Math.floor(cnt[k] / 2);
        if (peko === 2) yaku.push({ name: '二盃口', han: 3 });
        else if (peko === 1) yaku.push({ name: '一盃口', han: 1 });
      }

      for (const s of koutsu) {
        if (s.t === 31) yaku.push({ name: '役牌 白', han: 1 });
        if (s.t === 32) yaku.push({ name: '役牌 發', han: 1 });
        if (s.t === 33) yaku.push({ name: '役牌 中', han: 1 });
        if (s.t === 27 + ctx.roundWind) yaku.push({ name: `場風 ${WIND_NAMES[ctx.roundWind]}`, han: 1 });
        if (s.t === 27 + ctx.seatWind) yaku.push({ name: `自風 ${WIND_NAMES[ctx.seatWind]}`, han: 1 });
      }

      const hasS = (t) => shuntsu.some((s) => s.t === t);
      const hasK = (t) => koutsu.some((s) => s.t === t);
      let sanshoku = false;
      for (let n = 0; n <= 6; n++) if (hasS(n) && hasS(9 + n) && hasS(18 + n)) sanshoku = true;
      if (sanshoku) yaku.push({ name: '三色同順', han: menzen ? 2 : 1 });
      let ittsu = false;
      for (let s = 0; s < 3; s++) if (hasS(s * 9) && hasS(s * 9 + 3) && hasS(s * 9 + 6)) ittsu = true;
      if (ittsu) yaku.push({ name: '一気通貫', han: menzen ? 2 : 1 });

      const setHasYaochu = (s) => (s.type === 's' ? (s.t % 9 === 0 || s.t % 9 === 6) : isYaochu(s.t));
      if (shuntsu.length > 0 && sets.every(setHasYaochu) && isYaochu(head)) {
        if (hasHonor) yaku.push({ name: '混全帯么九', han: menzen ? 2 : 1 });
        else yaku.push({ name: '純全帯么九', han: menzen ? 3 : 2 });
      }

      if (koutsu.length === 4) yaku.push({ name: '対々和', han: 2 });
      if (ankou === 3) yaku.push({ name: '三暗刻', han: 2 });
      let sanshokuK = false;
      for (let n = 0; n <= 8; n++) if (hasK(n) && hasK(9 + n) && hasK(18 + n)) sanshokuK = true;
      if (sanshokuK) yaku.push({ name: '三色同刻', han: 2 });
      if (kanN === 3) yaku.push({ name: '三槓子', han: 2 });
      if (dragonK === 2 && head >= 31) yaku.push({ name: '小三元', han: 2 });
      if (allYaochu) yaku.push({ name: '混老頭', han: 2 });
      if (numSuits.size === 1) {
        if (hasHonor) yaku.push({ name: '混一色', han: menzen ? 3 : 2 });
        else yaku.push({ name: '清一色', han: menzen ? 6 : 5 });
      }

      // 符
      let fu;
      if (pinfu) fu = ctx.isTsumo ? 20 : 30;
      else {
        fu = 20;
        if (menzen && !ctx.isTsumo) fu += 10;
        if (ctx.isTsumo) fu += 2;
        for (const s of koutsu) {
          let f = 2;
          if (!s.open && !s.ronDone) f *= 2;
          if (isYaochu(s.t)) f *= 2;
          if (s.kan) f *= 4;
          fu += f;
        }
        if (head >= 31) fu += 2;
        if (head === 27 + ctx.roundWind) fu += 2;
        if (head === 27 + ctx.seatWind) fu += 2;
        if (wait.kind === 'kanchan' || wait.kind === 'penchan' || wait.kind === 'tanki') fu += 2;
        fu = Math.ceil(fu / 10) * 10;
        if (fu === 20) fu = 30; // 喰い平和形のロン等
      }
      const r = finish(yaku, fu, dora, ura);
      if (r) r.wait = wait.kind;
      return r;
    }
  }

  function waitInterpretations(dec, winK) {
    const res = [];
    if (dec.head === winK) res.push({ kind: 'tanki', idx: -1 });
    dec.sets.forEach((s, i) => {
      if (s.type === 'k' && s.t === winK) res.push({ kind: 'shanpon', idx: i });
      if (s.type === 's' && winK >= s.t && winK <= s.t + 2) {
        const p = winK - s.t;
        let kind;
        if (p === 1) kind = 'kanchan';
        else if (p === 0) kind = s.t % 9 === 6 ? 'penchan' : 'ryanmen';
        else kind = s.t % 9 === 0 ? 'penchan' : 'ryanmen';
        res.push({ kind, idx: i });
      }
    });
    return res;
  }

  // 役が1つもなければ null（ドラだけでは和了できない）
  function finish(yaku, fu, dora, ura) {
    const yakuHan = yaku.reduce((a, y) => a + y.han, 0);
    if (yakuHan === 0) return null;
    const out = yaku.slice();
    if (dora) out.push({ name: 'ドラ', han: dora });
    if (ura) out.push({ name: '裏ドラ', han: ura });
    const han = yakuHan + dora + ura;
    const base = basePoints(han, fu, 0);
    return { yaku: out, yakuHan, han, fu, yakuman: 0, base, label: rankLabel(han, fu, 0) };
  }

  function makeYakuman(names) {
    const n = names.length;
    return {
      yaku: names.map((name) => ({ name, han: 13, yakuman: true })),
      yakuHan: 13 * n, han: 13 * n, fu: 0, yakuman: n,
      base: 8000 * n, label: n > 1 ? `${n}倍役満` : '役満',
    };
  }

  /* ---------------- 点数 ---------------- */
  // 切り上げ満貫なし／数え役満あり
  function basePoints(han, fu, yakuman) {
    if (yakuman) return 8000 * yakuman;
    if (han >= 13) return 8000;
    if (han >= 11) return 6000;
    if (han >= 8) return 4000;
    if (han >= 6) return 3000;
    if (han >= 5) return 2000;
    return Math.min(fu * Math.pow(2, han + 2), 2000);
  }

  function rankLabel(han, fu, yakuman) {
    if (yakuman) return '役満';
    if (han >= 13) return '数え役満';
    if (han >= 11) return '三倍満';
    if (han >= 8) return '倍満';
    if (han >= 6) return '跳満';
    if (han >= 5 || fu * Math.pow(2, han + 2) >= 2000) return '満貫';
    return '';
  }

  const ceil100 = (x) => Math.ceil(x / 100) * 100;
  // 支払い。ron: 放銃者が払う額 / tsumo: 親・子それぞれの支払い
  function payments(base, winnerIsDealer, isTsumo) {
    if (!isTsumo) {
      const total = ceil100(base * (winnerIsDealer ? 6 : 4));
      return { ron: total, total };
    }
    if (winnerIsDealer) {
      const each = ceil100(base * 2);
      return { dealer: 0, child: each, total: each * 3 };
    }
    const d = ceil100(base * 2), ch = ceil100(base);
    return { dealer: d, child: ch, total: d + ch * 2 };
  }

  G.MJRules = {
    kindOf, kindName, isHonor, isTerminal, isYaochu, suitOf, numOf, countsOf, nextDora,
    shanten, shantenStandard, shantenChiitoi, shantenKokushi,
    decompose, isAgari, isChiitoi, isKokushi, waitsOf,
    evaluateHand, basePoints, payments, rankLabel, WIND_NAMES,
  };
})(typeof window !== 'undefined' ? window : globalThis);
