/* =========================================================
 * NEON RIICHI — ai.js
 * CPUの思考。game.view(seat) の公開情報だけで判断する
 * （他家の手牌・山の並びは見ない／配牌やツモの操作もしない）。
 *   attack : 和了の速さ重視。リーチにも押しやすい
 *   defense: 他家リーチに対して安全牌を優先（ベタオリ）
 *   value  : 役・打点（染め手・役牌・ドラ）を重視
 * ========================================================= */
(function (G) {
  'use strict';
  const R = G.MJRules;
  const { kindOf, countsOf, isHonor, isYaochu } = R;

  const PERSONAS = {
    attack: { ukeire: 12, value: 0.25, callValue: 'fast' },
    defense: { ukeire: 10, value: 0.3, callValue: 'yakuhai' },
    value: { ukeire: 7, value: 1.0, callValue: 'big' },
  };

  function visibleCounts(view) {
    const c = countsOf(view.hand);
    for (const p of view.players) {
      for (const d of p.discards) if (!d.called) c[d.kind]++;
      for (const m of p.melds) for (const id of m.tiles) c[kindOf(id)]++;
    }
    for (const k of view.doraIndicators) c[k]++;
    return c;
  }

  class CpuAgent {
    constructor(seat, persona, opts = {}) {
      this.seat = seat;
      this.persona = persona;
      this.p = PERSONAS[persona];
      this.delay = opts.delay != null ? opts.delay : 0;
      this.mood = 'normal';
      // レベル調整（Lv.1ほどランダムに捨て、ロンを見逃す。公開情報しか使わない点は同じ）
      this.randomRate = opts.randomRate || 0;
      this.missRon = opts.missRon || 0;
      this.noCalls = !!opts.noCalls;
      this.rand = opts.rand || Math.random;
      this.onSay = opts.onSay || (() => {});
      this.saidOnce = {};
    }

    wait() { return this.delay ? new Promise((r) => setTimeout(r, this.delay)) : Promise.resolve(); }

    sayOnce(key, tag) {
      if (this.saidOnce[tag]) return;
      this.saidOnce[tag] = true;
      this.onSay(this.seat, key);
    }

    riichiOpponents(view) {
      return view.players.filter((q) => q.seat !== this.seat && q.riichi);
    }

    // その牌の危険度（リーチ者ごとに合計）。現物0、スジ・字牌の見え方で下げる
    danger(view, k, vis) {
      let total = 0;
      for (const opp of this.riichiOpponents(view)) {
        const safe = new Set(opp.discards.map((d) => d.kind));
        for (const q of view.players) {
          for (const d of q.discards) if (d.order > opp.riichiOrder) safe.add(d.kind);
        }
        if (safe.has(k)) continue;
        if (isHonor(k)) { total += vis[k] >= 3 ? 1 : vis[k] === 2 ? 3 : 6; continue; }
        const n = k % 9 + 1;
        const base = k - (k % 9);
        const s = (x) => x >= 1 && x <= 9 && safe.has(base + x - 1);
        let d;
        if (n <= 3) d = s(n + 3) ? (n === 1 ? 2 : 3) : (n === 1 ? 6 : n === 2 ? 8 : 9);
        else if (n >= 7) d = s(n - 3) ? (n === 9 ? 2 : 3) : (n === 9 ? 6 : n === 8 ? 8 : 9);
        else d = s(n - 3) && s(n + 3) ? 4 : (s(n - 3) || s(n + 3) ? 7 : 11);
        total += d;
      }
      return total;
    }

    handValue(counts, view, meldKinds) {
      // 打点・役のねらいやすさ（大きいほど良い）
      let v = 0;
      const suit = [0, 0, 0];
      let honors = 0, yaochu = 0;
      for (let k = 0; k < 34; k++) {
        if (!counts[k]) continue;
        if (k < 27) suit[Math.floor(k / 9)] += counts[k]; else honors += counts[k];
        if (isYaochu(k)) yaochu += counts[k];
      }
      for (const k of meldKinds) { if (k < 27) suit[Math.floor(k / 9)] += 3; else honors += 3; }
      const dom = Math.max(...suit);
      const total = suit[0] + suit[1] + suit[2] + honors;
      if (dom + honors >= 9) v -= (total - dom - honors) * 8; // 染め手：他色を嫌う
      if (yaochu <= 3) v -= yaochu * 4; // タンヤオ寄り
      const doraKinds = view.doraIndicators.map(R.nextDora);
      for (const d of doraKinds) v += counts[d] * 6;
      for (const k of [31, 32, 33, 27 + view.roundWind, 27 + view.seatWind]) if (counts[k] >= 2) v += 5;
      return v;
    }

    ukeire(counts, meldN, sh, vis) {
      let total = 0;
      for (let t = 0; t < 34; t++) {
        const remain = 4 - vis[t];
        if (remain <= 0 || counts[t] >= 4) continue;
        if (t < 27) {
          const n = t % 9;
          let near = counts[t] > 0;
          for (let d = -2; d <= 2 && !near; d++) { const m = n + d; if (m >= 0 && m <= 8 && counts[t + d]) near = true; }
          if (!near && meldN > 0) continue;
        }
        counts[t]++;
        if (R.shanten(counts, meldN) < sh) total += remain;
        counts[t]--;
      }
      return total;
    }

    myMeldKinds(view) {
      return view.players[this.seat].melds.map((m) => kindOf(m.tiles[0]));
    }

    chooseDiscard(view, candidates) {
      const vis = visibleCounts(view);
      const meldN = view.players[this.seat].melds.length;
      const meldKinds = this.myMeldKinds(view);
      const handC = countsOf(view.hand);
      const curSh = R.shanten(handC, meldN);
      const riichiOpp = this.riichiOpponents(view).length > 0;
      let best = null;
      const tried = new Set();
      for (const id of candidates) {
        const k = kindOf(id);
        if (tried.has(k)) continue;
        tried.add(k);
        const c = handC.slice(); c[k]--;
        const sh = R.shanten(c, meldN);
        const uk = this.ukeire(c, meldN, sh, vis);
        const val = this.handValue(c, view, meldKinds);
        const dg = this.danger(view, k, vis);
        let dw = 0;
        if (riichiOpp) {
          if (this.persona === 'attack') dw = sh >= 2 ? 15 : 0;
          else if (this.persona === 'defense') dw = sh >= 1 ? 1000 : 25;
          else dw = sh >= 2 ? 1000 : sh === 1 ? 40 : 10;
        } else if (this.persona === 'defense' && view.wallCount < 20 && sh >= 2) dw = 5;
        let score = -sh * 1000 + uk * this.p.ukeire + val * this.p.value - dg * dw;
        if (isHonor(k) && handC[k] === 1) score += 3;
        if (R.isTerminal(k) && handC[k] === 1) score += 1;
        if (!best || score > best.score) best = { id, k, sh, score, dg, dw };
      }
      // 気分（表情）
      if (riichiOpp && best.dw >= 1000) {
        this.mood = 'worried';
        if (this.persona === 'defense') this.sayOnce('fold', 'fold');
      } else if (riichiOpp && this.persona === 'attack') {
        this.mood = 'focus';
        this.sayOnce('push', 'push');
      } else if (best.sh <= 0) this.mood = 'smile';
      else if (this.persona === 'value' && this.handValue(countsOf(view.hand), view, meldKinds) >= 12) {
        this.mood = 'focus';
        this.sayOnce('aim', 'aim');
      } else this.mood = curSh <= 1 ? 'focus' : 'normal';
      return best;
    }

    async selfAction(view, opts) {
      await this.wait();
      if (opts.canTsumo && !(this.missRon && this.rand() < this.missRon)) { this.mood = 'smile'; return { type: 'tsumo' }; }
      const riichiOpp = this.riichiOpponents(view).length > 0;
      const meldN = view.players[this.seat].melds.length;
      if (opts.ankan.length && !(this.persona === 'defense' && riichiOpp)) {
        const k = opts.ankan[0];
        const c = countsOf(view.hand);
        const before = R.shanten(c, meldN);
        c[k] -= 4;
        // 槓したあとも1枚切る前提で比較（嶺上でツモる分は不明なので形だけ見る）
        if (R.shanten(c, meldN + 1) <= before) return { type: 'ankan', kind: k };
      }
      if (opts.kakan.length && !riichiOpp && this.persona === 'attack') return { type: 'kakan', kind: opts.kakan[0] };
      let best = this.chooseDiscard(view, opts.discardable);
      if (this.randomRate && !view.players[this.seat].riichi && this.rand() < this.randomRate) {
        const id = opts.discardable[Math.floor(this.rand() * opts.discardable.length)];
        best = { id, k: kindOf(id) };
      }
      if (opts.riichiDiscards.includes(best.id)) {
        let doRiichi = true;
        // 守備型は他家リーチ中は無理に追いかけない（ダマで回す）
        if (this.persona === 'defense' && riichiOpp) doRiichi = false;
        if (doRiichi) { this.mood = 'focus'; return { type: 'discard', id: best.id, riichi: true }; }
      }
      return { type: 'discard', id: best.id, riichi: false };
    }

    async reaction(view, opts) {
      await this.wait();
      if (opts.ron && !(this.missRon && this.rand() < this.missRon)) { this.mood = 'smile'; return { type: 'ron' }; }
      if (this.noCalls) return { type: 'pass' };
      const k = kindOf(opts.tile);
      const riichiOpp = this.riichiOpponents(view).length > 0;
      const me = view.players[this.seat];
      const meldN = me.melds.length;
      const handC = countsOf(view.hand);
      const sh0 = R.shanten(handC, meldN);
      const yakuhai = k >= 31 || k === 27 + view.roundWind || k === 27 + view.seatWind;
      const meldKinds = this.myMeldKinds(view);

      const afterCall = (removeKinds, newMeldKind) => {
        const c = handC.slice();
        for (const x of removeKinds) c[x]--;
        let best = 9;
        for (let t = 0; t < 34; t++) {
          if (!c[t] || t === k) continue;
          c[t]--; best = Math.min(best, R.shanten(c, meldN + 1)); c[t]++;
        }
        // 役の見込み
        const allKinds = meldKinds.concat([newMeldKind]);
        const tanyaoOk = !isYaochu(newMeldKind) && meldKinds.every((m) => !isYaochu(m)) &&
          c.reduce((a, v, i) => a + (isYaochu(i) ? v : 0), 0) <= 1;
        const suit = [0, 0, 0]; let honors = 0;
        for (let i = 0; i < 34; i++) { if (i < 27) suit[Math.floor(i / 9)] += c[i]; else honors += c[i]; }
        for (const m of allKinds) { if (m < 27) suit[Math.floor(m / 9)] += 3; else honors += 3; }
        const dom = Math.max(...suit);
        const domSuit = suit.indexOf(dom);
        const honitsuOk = dom + honors >= 12 && allKinds.every((m) => m >= 27 || Math.floor(m / 9) === domSuit);
        const hasYakuhaiMeld = allKinds.some((m) => m >= 31 || m === 27 + view.roundWind || m === 27 + view.seatWind);
        const yakuhaiPair = [31, 32, 33, 27 + view.roundWind, 27 + view.seatWind].some((x) => c[x] >= 2);
        return { sh: best, yakuOk: hasYakuhaiMeld || tanyaoOk || honitsuOk || yakuhaiPair, honitsuOk, tanyaoOk };
      };

      // ポン
      if (opts.pon.length) {
        const r = afterCall([k, k], k);
        let ok = false;
        if (this.persona === 'attack') ok = r.yakuOk && r.sh < sh0 && (!riichiOpp || r.sh <= 1);
        else if (this.persona === 'defense') ok = yakuhai && !riichiOpp && r.sh <= 1 && r.sh < sh0;
        else ok = (yakuhai || r.honitsuOk) && r.sh < sh0 && (!riichiOpp || r.sh === 0);
        if (ok) { this.mood = 'focus'; return { type: 'pon' }; }
      }
      // 大明槓（攻撃型のみ、役牌か既に鳴いている時）
      if (opts.minkan && this.persona === 'attack' && !riichiOpp && (yakuhai || meldN > 0)) return { type: 'minkan' };
      // チー
      if (opts.chi.length && this.persona !== 'defense') {
        let pick = null;
        for (const pair of opts.chi) {
          const ks = pair.map(kindOf);
          const r = afterCall(ks, Math.min(k, ...ks));
          const ok = this.persona === 'attack'
            ? r.yakuOk && r.sh < sh0 && (!riichiOpp || r.sh <= 1)
            : r.honitsuOk && r.sh < sh0 && !riichiOpp;
          if (ok && (!pick || r.sh < pick.sh)) pick = { ids: pair, sh: r.sh };
        }
        if (pick) { this.mood = 'focus'; return { type: 'chi', ids: pick.ids }; }
      }
      return { type: 'pass' };
    }
  }

  G.MJCpuAgent = CpuAgent;
  G.MJVisibleCounts = visibleCounts;
})(typeof window !== 'undefined' ? window : globalThis);
