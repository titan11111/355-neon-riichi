/* =========================================================
 * NEON RIICHI — game.js
 * 対局進行（配牌・ツモ・打牌・鳴き・槓・リーチ・和了・流局）
 * 描画とは分離。画面は onEvent で状態を受け取るだけ。
 * 各プレイヤーは agent.selfAction / agent.reaction で判断する。
 * agent に渡す view には他家の手牌・山の中身を入れない。
 * ========================================================= */
(function (G) {
  'use strict';
  const R = G.MJRules;
  const { kindOf, countsOf } = R;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const sortIds = (a) => a.sort((x, y) => x - y);

  class Game {
    constructor({ agents, seed, onEvent, dealer = 0, luckySeats = [] }) {
      this.agents = agents;
      this.luckySeats = luckySeats; // ピヨピヨモードで救済を受ける席
      this.rng = seed != null ? mulberry32(seed) : Math.random;
      this.onEvent = onEvent || (() => {});
      this.dealer = dealer;
      this.roundWind = 0; // 東場
      this.honba = 0;
    }

    emit(type, data) { this.onEvent(type, data || {}, this); }

    setup() {
      const ids = [];
      for (let i = 0; i < 136; i++) ids.push(i);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      // 王牌14枚：嶺上牌4・ドラ表示牌5・裏ドラ表示牌5
      const dead = ids.splice(ids.length - 14, 14);
      this.rinshan = dead.slice(0, 4);
      this.doraTiles = dead.slice(4, 9);
      this.uraTiles = dead.slice(9, 14);
      this.wall = ids; // 122枚（配牌52 → 残り70）
      this.deadExtra = []; // 槓のたびに王牌へ補充される牌（haiteiがずれる）
      this.doraCount = 1;
      this.kanCount = 0;
      this.kyoutaku = 0;
      this.discardOrder = 0;
      this.noCalls = true;
      this.over = false;
      this.result = null;
      this.lastDiscard = null;
      this.turn = this.dealer;
      this.players = [0, 1, 2, 3].map((s) => ({
        seat: s, wind: (s - this.dealer + 4) % 4,
        hand: [], melds: [], discards: [], score: 25000,
        riichi: false, doubleRiichi: false, ippatsu: false, riichiOrder: -1,
        riichiPending: false, doubleRiichiPending: false,
        furitenTemp: false, furitenRiichi: false, drawn: null, kuikae: [],
      }));
      for (let r = 0; r < 13; r++) {
        for (let k = 0; k < 4; k++) {
          const s = (this.dealer + k) % 4;
          this.players[s].hand.push(this.wall.pop());
        }
      }
      this.players.forEach((p) => sortIds(p.hand));
    }

    doraIndicatorKinds() { return this.doraTiles.slice(0, this.doraCount).map(kindOf); }
    uraIndicatorKinds() { return this.uraTiles.slice(0, this.doraCount).map(kindOf); }

    // 牌数保存の検査（検証用）：136枚すべてがどこか1か所にある
    tileAudit() {
      const seen = new Array(136).fill(0);
      const add = (arr) => arr.forEach((id) => seen[id]++);
      add(this.wall); add(this.rinshan); add(this.doraTiles); add(this.uraTiles); add(this.deadExtra);
      for (const p of this.players) {
        add(p.hand);
        p.melds.forEach((m) => add(m.tiles));
        p.discards.forEach((d) => { if (!d.called) seen[d.id]++; });
      }
      const ok = seen.every((v) => v === 1);
      return { ok, total: seen.reduce((a, b) => a + b, 0) };
    }

    /* ---------- 公開情報だけの view（CPUはこれしか見ない） ---------- */
    view(seat) {
      const p = this.players[seat];
      return {
        seat, dealer: this.dealer, roundWind: this.roundWind, seatWind: p.wind,
        hand: p.hand.slice(), drawn: p.drawn,
        wallCount: this.wall.length, doraIndicators: this.doraIndicatorKinds(),
        kyoutaku: this.kyoutaku,
        players: this.players.map((q) => ({
          seat: q.seat, wind: q.wind, score: q.score,
          riichi: q.riichi, riichiOrder: q.riichiOrder,
          melds: q.melds.map((m) => ({ type: m.type, tiles: m.tiles.slice(), from: m.from, called: m.called })),
          discards: q.discards.map((d) => ({ ...d })),
          handCount: q.hand.length,
        })),
      };
    }

    /* ---------- メインループ ---------- */
    async run() {
      this.setup();
      this.emit('start');
      let turn = this.dealer;
      let draw = 'normal';
      while (!this.over) {
        this.turn = turn;
        const p = this.players[turn];
        let drawnId = null;
        if (draw === 'normal') {
          if (this.wall.length === 0) { this.exhaustiveDraw(); break; }
          drawnId = this.wall.pop();
          p.hand.push(drawnId); p.drawn = drawnId;
          this.emit('draw', { seat: turn, id: drawnId, rinshan: false });
        } else if (draw === 'rinshan') {
          drawnId = this.rinshan.shift();
          this.deadExtra.push(this.wall.shift());
          p.hand.push(drawnId); p.drawn = drawnId;
          this.emit('draw', { seat: turn, id: drawnId, rinshan: true });
        } else {
          p.drawn = null;
        }
        const res = await this.selfPhase(turn, drawnId, draw);
        if (this.over) break;
        if (res.type === 'kan') { draw = 'rinshan'; continue; }
        const react = await this.reactionPhase(turn, res.id, res.riichi);
        if (this.over) break;
        if (react && react.call) {
          turn = react.seat;
          draw = react.type === 'minkan' ? 'rinshan' : 'none';
          continue;
        }
        turn = (turn + 1) % 4;
        draw = 'normal';
      }
      return this.result;
    }

    /* ---------- 和了判定の文脈 ---------- */
    evalWin(seat, winId, isTsumo, drawType) {
      const p = this.players[seat];
      const closed = isTsumo ? p.hand.slice() : p.hand.concat([winId]);
      const firstDraw = this.noCalls && p.discards.length === 0 && drawType === 'normal';
      const ctx = {
        isTsumo, seatWind: p.wind, roundWind: this.roundWind,
        riichi: p.riichi, doubleRiichi: p.doubleRiichi, ippatsu: p.riichi && p.ippatsu,
        haitei: isTsumo && drawType === 'normal' && this.wall.length === 0,
        houtei: !isTsumo && this.wall.length === 0,
        rinshan: isTsumo && drawType === 'rinshan',
        chankan: false,
        tenhou: isTsumo && firstDraw && seat === this.dealer,
        chiihou: isTsumo && firstDraw && seat !== this.dealer,
        doraIndicators: this.doraIndicatorKinds(),
        uraIndicators: this.uraIndicatorKinds(),
        lucky: this.luckySeats.includes(seat),
      };
      return R.evaluateHand(closed, p.melds, winId, ctx);
    }

    ownCounts(p) {
      const c = countsOf(p.hand);
      p.melds.forEach((m) => m.tiles.forEach((id) => c[kindOf(id)]++));
      return c;
    }

    waitsFor(seat) {
      const p = this.players[seat];
      return R.waitsOf(countsOf(p.hand), p.melds.length, this.ownCounts(p));
    }

    isFuriten(seat, waits) {
      const p = this.players[seat];
      if (p.furitenTemp || p.furitenRiichi) return true;
      const own = new Set(p.discards.map((d) => d.kind));
      return waits.some((w) => own.has(w));
    }

    /* ---------- 自分の手番 ---------- */
    selfOptions(seat, drawnId, drawType) {
      const p = this.players[seat];
      const menzen = p.melds.every((m) => m.type === 'ankan');
      const opts = { drawnId, canTsumo: false, tsumoResult: null, discardable: [], riichiDiscards: [], ankan: [], kakan: [] };
      if (drawnId != null) {
        const r = this.evalWin(seat, drawnId, true, drawType);
        if (r) { opts.canTsumo = true; opts.tsumoResult = r; }
      }
      if (p.riichi) {
        opts.discardable = drawnId != null ? [drawnId] : p.hand.slice();
      } else {
        const ban = new Set(p.kuikae);
        opts.discardable = p.hand.filter((id) => !ban.has(kindOf(id)));
        if (opts.discardable.length === 0) opts.discardable = p.hand.slice();
      }
      const canKan = !p.riichi && drawType !== 'none' && this.kanCount < 4 && this.rinshan.length > 0 && this.wall.length > 0;
      if (canKan) {
        const c = countsOf(p.hand);
        for (let k = 0; k < 34; k++) if (c[k] === 4) opts.ankan.push(k);
        for (const m of p.melds) if (m.type === 'pon' && c[kindOf(m.tiles[0])] >= 1) opts.kakan.push(kindOf(m.tiles[0]));
      }
      if (!p.riichi && menzen && p.score >= 1000 && this.wall.length >= 4 && drawType !== 'none') {
        const seenKind = new Set();
        for (const id of p.hand) {
          const k = kindOf(id);
          if (seenKind.has(k)) continue;
          seenKind.add(k);
          const rest = p.hand.slice(); rest.splice(rest.indexOf(id), 1);
          const own = countsOf(rest); p.melds.forEach((m) => m.tiles.forEach((t) => own[kindOf(t)]++));
          if (R.waitsOf(countsOf(rest), p.melds.length, own).length > 0) {
            for (const x of p.hand) if (kindOf(x) === k) opts.riichiDiscards.push(x);
          }
        }
      }
      return opts;
    }

    async selfPhase(seat, drawnId, drawType) {
      const p = this.players[seat];
      const opts = this.selfOptions(seat, drawnId, drawType);
      this.emit('self', { seat, opts });
      let act = await this.agents[seat].selfAction(this.view(seat), opts);
      act = this.validateSelf(act, opts, p);
      if (act.type === 'tsumo') { this.win(seat, drawnId, true, opts.tsumoResult, null); return { type: 'win' }; }
      if (act.type === 'ankan' || act.type === 'kakan') { this.doSelfKan(seat, act.type, act.kind); return { type: 'kan' }; }
      if (opts.canTsumo && p.riichi) p.furitenRiichi = true; // リーチ後のツモ見逃し
      return this.doDiscard(seat, act.id, act.riichi);
    }

    validateSelf(act, opts, p) {
      if (act && act.type === 'tsumo' && opts.canTsumo) return act;
      if (act && act.type === 'ankan' && opts.ankan.includes(act.kind)) return act;
      if (act && act.type === 'kakan' && opts.kakan.includes(act.kind)) return act;
      if (act && act.type === 'discard') {
        if (act.riichi && opts.riichiDiscards.includes(act.id)) return act;
        if (!act.riichi && opts.discardable.includes(act.id)) return act;
      }
      // 不正な指示はツモ切り（なければ先頭）に置き換える
      const id = opts.discardable.includes(opts.drawnId) ? opts.drawnId : opts.discardable[0];
      return { type: 'discard', id, riichi: false };
    }

    doDiscard(seat, id, riichi) {
      const p = this.players[seat];
      const idx = p.hand.indexOf(id);
      p.hand.splice(idx, 1);
      sortIds(p.hand);
      const tsumogiri = id === p.drawn;
      p.drawn = null; p.kuikae = [];
      p.ippatsu = false; // 自分の次の打牌で一発は消える
      p.furitenTemp = false; // 同巡内フリテンは自分の打牌で解除
      const entry = { id, kind: kindOf(id), order: this.discardOrder++, riichi: !!riichi, called: false, tsumogiri };
      if (riichi) {
        p.riichiPending = true;
        p.doubleRiichiPending = this.noCalls && p.discards.length === 0;
      }
      p.discards.push(entry);
      this.lastDiscard = { seat, id };
      this.emit('discard', { seat, id, riichi: !!riichi, tsumogiri });
      return { type: 'discard', id, riichi: !!riichi };
    }

    finalizeRiichi(seat) {
      const p = this.players[seat];
      if (!p.riichiPending) return;
      p.riichiPending = false;
      p.riichi = true;
      p.doubleRiichi = p.doubleRiichiPending;
      p.ippatsu = true;
      p.riichiOrder = p.discards[p.discards.length - 1].order;
      p.score -= 1000;
      this.kyoutaku++;
      this.emit('riichi', { seat });
    }

    /* ---------- 他家の打牌に対する反応 ---------- */
    callOptions(seat, from, id) {
      const p = this.players[seat];
      const k = kindOf(id);
      const opts = { tile: id, from, ron: false, ronResult: null, pon: [], minkan: false, chi: [] };
      const waits = this.waitsFor(seat);
      const inWait = waits.includes(k);
      if (inWait && !this.isFuriten(seat, waits)) {
        const r = this.evalWin(seat, id, false, 'normal');
        if (r) { opts.ron = true; opts.ronResult = r; }
      }
      if (this.wall.length > 0 && !p.riichi) {
        const same = p.hand.filter((x) => kindOf(x) === k);
        if (same.length >= 2 && this.hasLegalDiscardAfter(p, same.slice(0, 2), [k])) opts.pon.push(same.slice(0, 2));
        if (same.length >= 3 && this.kanCount < 4 && this.rinshan.length > 0) opts.minkan = true;
        if ((from + 1) % 4 === seat && k < 27) {
          const n = k % 9;
          for (const start of [n - 2, n - 1, n]) {
            if (start < 0 || start > 6) continue;
            const base = k - n + start;
            const need = [base, base + 1, base + 2].filter((x) => x !== k);
            const a = p.hand.find((x) => kindOf(x) === need[0]);
            const b = p.hand.find((x) => kindOf(x) === need[1]);
            if (a == null || b == null) continue;
            const ban = this.kuikaeKinds('chi', k, [base, base + 1, base + 2]);
            if (this.hasLegalDiscardAfter(p, [a, b], ban)) opts.chi.push([a, b]);
          }
        }
      }
      return { opts, inWait };
    }

    kuikaeKinds(type, k, seq) {
      if (type !== 'chi') return [k];
      const [x] = seq;
      const ban = [k];
      if (k === x && x % 9 <= 5) ban.push(x + 3);
      if (k === x + 2 && x % 9 >= 1) ban.push(x - 1);
      return ban;
    }

    hasLegalDiscardAfter(p, removeIds, banKinds) {
      const rest = p.hand.filter((x) => !removeIds.includes(x));
      const ban = new Set(banKinds);
      return rest.some((x) => !ban.has(kindOf(x)));
    }

    async reactionPhase(from, id, riichiDecl) {
      const cands = [];
      const inWaitSeats = [];
      for (let off = 1; off <= 3; off++) {
        const s = (from + off) % 4;
        const { opts, inWait } = this.callOptions(s, from, id);
        if (inWait) inWaitSeats.push(s);
        if (opts.ron || opts.pon.length || opts.minkan || opts.chi.length) cands.push({ seat: s, opts });
      }
      const decisions = await Promise.all(cands.map((c) => {
        this.emit('ask', { seat: c.seat, opts: c.opts });
        return this.agents[c.seat].reaction(this.view(c.seat), c.opts);
      }));
      const valid = decisions.map((d, i) => this.validateReaction(d, cands[i].opts));

      // ロンを見逃した人はフリテン
      for (const s of inWaitSeats) {
        const i = cands.findIndex((c) => c.seat === s);
        const ronned = i >= 0 && valid[i].type === 'ron';
        if (!ronned) {
          const p = this.players[s];
          if (p.riichi) p.furitenRiichi = true; else p.furitenTemp = true;
        }
      }
      // ロン（頭ハネ：放銃者から近い順）
      const ronIdx = valid.findIndex((d) => d.type === 'ron');
      if (ronIdx >= 0) {
        const c = cands[ronIdx];
        this.win(c.seat, id, false, c.opts.ronResult, from);
        return { win: true };
      }
      if (riichiDecl) this.finalizeRiichi(from);
      // ポン・カン（チーより優先）
      let ci = valid.findIndex((d) => d.type === 'pon' || d.type === 'minkan');
      if (ci < 0) ci = valid.findIndex((d) => d.type === 'chi');
      if (ci >= 0) {
        const c = cands[ci];
        this.doCall(c.seat, from, id, valid[ci], c.opts);
        return { call: true, seat: c.seat, type: valid[ci].type };
      }
      return null;
    }

    validateReaction(d, opts) {
      if (!d) return { type: 'pass' };
      if (d.type === 'ron' && opts.ron) return d;
      if (d.type === 'pon' && opts.pon.length) return { type: 'pon', ids: opts.pon[0] };
      if (d.type === 'minkan' && opts.minkan) return d;
      if (d.type === 'chi' && opts.chi.length) {
        const match = opts.chi.find((pair) => d.ids && pair[0] === d.ids[0] && pair[1] === d.ids[1]);
        return { type: 'chi', ids: match || opts.chi[0] };
      }
      return { type: 'pass' };
    }

    doCall(seat, from, id, d, opts) {
      const p = this.players[seat];
      const k = kindOf(id);
      this.noCalls = false;
      this.players.forEach((q) => { q.ippatsu = false; });
      const src = this.players[from];
      src.discards[src.discards.length - 1].called = true;
      let used;
      if (d.type === 'minkan') used = p.hand.filter((x) => kindOf(x) === k).slice(0, 3);
      else used = d.ids;
      for (const x of used) p.hand.splice(p.hand.indexOf(x), 1);
      const type = d.type === 'minkan' ? 'minkan' : d.type;
      const meld = { type, tiles: sortIds(used.concat([id])), called: id, from };
      p.melds.push(meld);
      if (type === 'chi') {
        const ks = meld.tiles.map(kindOf);
        p.kuikae = this.kuikaeKinds('chi', k, ks);
      } else if (type === 'pon') {
        p.kuikae = [k];
      } else {
        p.kuikae = [];
        this.kanCount++;
        if (this.doraCount < 5) this.doraCount++;
      }
      this.emit('call', { seat, from, type, tiles: meld.tiles.slice(), called: id });
    }

    doSelfKan(seat, type, kind) {
      const p = this.players[seat];
      this.noCalls = false;
      this.players.forEach((q) => { q.ippatsu = false; });
      if (type === 'ankan') {
        const ids = p.hand.filter((x) => kindOf(x) === kind);
        for (const x of ids) p.hand.splice(p.hand.indexOf(x), 1);
        p.melds.push({ type: 'ankan', tiles: sortIds(ids), called: null, from: seat });
      } else {
        const m = p.melds.find((mm) => mm.type === 'pon' && kindOf(mm.tiles[0]) === kind);
        const x = p.hand.find((t) => kindOf(t) === kind);
        p.hand.splice(p.hand.indexOf(x), 1);
        m.type = 'kakan'; m.tiles.push(x); sortIds(m.tiles); m.added = x;
      }
      p.drawn = null;
      this.kanCount++;
      if (this.doraCount < 5) this.doraCount++;
      sortIds(p.hand);
      this.emit('call', { seat, from: seat, type, kind });
    }

    /* ---------- 終局 ---------- */
    win(seat, winId, isTsumo, res, from) {
      const p = this.players[seat];
      const isDealer = seat === this.dealer;
      const pay = R.payments(res.base, isDealer, isTsumo);
      const deltas = [0, 0, 0, 0];
      if (isTsumo) {
        for (let s = 0; s < 4; s++) {
          if (s === seat) continue;
          const amt = isDealer ? pay.child : (s === this.dealer ? pay.dealer : pay.child);
          deltas[s] -= amt; deltas[seat] += amt;
        }
      } else {
        deltas[from] -= pay.ron; deltas[seat] += pay.ron;
      }
      const sticks = this.kyoutaku * 1000;
      deltas[seat] += sticks;
      this.kyoutaku = 0;
      this.players.forEach((q, s) => { q.score += deltas[s]; });
      const closed = isTsumo ? p.hand.slice() : p.hand.concat([winId]);
      this.over = true;
      this.result = {
        type: 'win', seat, from, isTsumo, winTile: winId, res, pay, sticks, deltas,
        closed: sortIds(closed.filter((x) => x !== winId)),
        melds: p.melds.map((m) => ({ ...m, tiles: m.tiles.slice() })),
        doraIndicators: this.doraIndicatorKinds(),
        uraIndicators: p.riichi ? this.uraIndicatorKinds() : [],
        scores: this.players.map((q) => q.score),
      };
      this.emit('end', this.result);
    }

    exhaustiveDraw() {
      const tenpai = this.players.map((p, s) => this.waitsFor(s).length > 0);
      const n = tenpai.filter(Boolean).length;
      const deltas = [0, 0, 0, 0];
      if (n > 0 && n < 4) {
        for (let s = 0; s < 4; s++) deltas[s] = tenpai[s] ? 3000 / n : -3000 / (4 - n);
      }
      this.players.forEach((q, s) => { q.score += deltas[s]; });
      this.over = true;
      this.result = {
        type: 'draw', tenpai, deltas,
        hands: this.players.map((p) => p.hand.slice()),
        waits: this.players.map((p, s) => this.waitsFor(s)),
        scores: this.players.map((q) => q.score), kyoutaku: this.kyoutaku,
      };
      this.emit('end', this.result);
    }
  }

  G.MJGame = Game;
  G.mulberry32 = mulberry32;
})(typeof window !== 'undefined' ? window : globalThis);
