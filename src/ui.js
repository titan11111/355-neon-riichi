/* =========================================================
 * NEON RIICHI — ui.js
 * 描画・操作・音声・演出。ルール判定は rules.js / game.js に任せる。
 * ========================================================= */
(function () {
  'use strict';
  const R = window.MJRules;
  const A = window.NEON_ASSETS || { chars: {}, voices: {} };
  const { kindOf, kindName } = R;
  const $ = (s) => document.querySelector(s);
  const params = new URLSearchParams(location.search);
  const AUTO = params.has('auto');
  const SPEED = Number(params.get('speed') || 1);

  /* ---------------- キャラクター ---------------- */
  // 席: 0=あなた(東・親) 1=下家(右) 2=対面(上) 3=上家(左)
  const NEON_CHARS = [
    { id: 'player', name: 'あなた', type: 'プレイヤー', color: '#22d3ee', voice: 'player' },
    { id: 'hikaru', name: '朝霧 ヒカル', type: '攻撃型（速攻）', persona: 'attack', color: '#fb923c',
      lines: { start: 'いくよ！今日も攻めるからね！', riichi: 'リーチ！いくよ！', pon: 'ポン！', chi: 'チー！', kan: 'カン！',
        ron: 'ロン！もらった！', tsumo: 'ツモ！一気にいくよ！', push: '怖くないよ、押していくよ！', dealin: 'うそっ、それ当たり！？' } },
    { id: 'soichiro', name: '鷹野 宗一郎', type: '守備型（堅実）', persona: 'defense', color: '#2dd4bf',
      lines: { start: '慎重に参ろう。', riichi: 'リーチ。', pon: 'ポン。', chi: 'チー。', kan: 'カン。',
        ron: 'ロン。失礼。', tsumo: 'ツモ。慎重に、だ。', fold: 'ここは慎重に、降りるとしよう。', dealin: 'むう、読み違えたか。' } },
    { id: 'mira', name: '月島 ミラ', type: '高打点型（大物狙い）', persona: 'value', color: '#c084fc',
      lines: { start: '大きく狙おう。安い手には興味ないの。', riichi: 'リーチ。大きく狙うわ。', pon: 'ポン。', chi: 'チー。', kan: 'カン。',
        ron: 'ロン。高いわよ。', tsumo: 'ツモ。いただくわ。', aim: 'ふふ、大きく狙おう。', dealin: 'やるわね。' } },
  ];
  NEON_CHARS[0].lines = { riichi: 'リーチ！', pon: 'ポン！', chi: 'チー！', kan: 'カン！', ron: 'ロン！', tsumo: 'ツモ！' };
  let CHARS = NEON_CHARS.slice();
  // モード：piyoko（ひよこ先生つき・Lv.1魔物・救済あり）／monster（魔物バトル Lv.1〜5）／neon（本格ネオン雀荘）
  let MODE = 'piyoko';
  try { MODE = localStorage.getItem('tg.355.mode') || 'piyoko'; } catch (_) {}
  const M = () => window.NeonModes;
  const SEAT_LABEL = ['自分', '下家', '対面', '上家'];
  const LAYER_ROT = [0, -90, 180, 90];

  function portrait(seat, mood) {
    const c = CHARS[seat];
    if (c.monster) return M().monsterPortrait(c.monster);
    const key = seat === 0 ? 'player_normal' : `${c.id}_${mood || 'normal'}`;
    return A.chars[key] || A.chars[`${c.id}_normal`] || '';
  }

  /* ---------------- 音（効果音は合成・ボイスは差し替え可能） ---------------- */
  // ボイスは NEON_ASSETS.voices["neon_<キャラID>_<セリフキー>"] を使う。
  // 素材がないセリフは、端末の日本語読み上げ（speechSynthesis）で代用する。
  const Sound = {
    ctx: null, buffers: {}, muted: false, current: null, unlocked: false, master: null,
    // タップの中で同期的に呼ぶ（iOSは待たずに進める。音の準備が終わらなくても対局は始まる）
    unlock() {
      if (this.unlocked) return;
      this.unlocked = true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
        if (this.muted) this.master.gain.value = 0;
        // iOS: 無音を1回鳴らして音声を有効化
        const b = this.ctx.createBuffer(1, 1, 22050); const s = this.ctx.createBufferSource();
        s.buffer = b; s.connect(this.master); s.start(0);
        const after = () => {
          try { this.startAmbient(); } catch (e) {}
          for (const [k, url] of Object.entries(A.voices)) {
            try {
              const bin = atob(url.split(',')[1]); const ab = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) ab[i] = bin.charCodeAt(i);
              this.ctx.decodeAudioData(ab.buffer, (buf) => { this.buffers[k] = buf; }, () => {});
            } catch (e) {}
          }
        };
        const r = this.ctx.resume && this.ctx.resume();
        if (r && r.then) r.then(after, after); else after();
      } catch (e) { /* 音が使えない環境でも対局は続ける */ }
      if (window.speechSynthesis) { try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) {} }
    },
    // 環境音BGM：雨音＋低いネオンのうなり（ループ再生。音量は控えめ）
    startAmbient() {
      const c = this.ctx; const len = c.sampleRate * 4;
      const buf = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch); let last = 0;
        for (let i = 0; i < len; i++) {
          last = last * 0.92 + (Math.random() * 2 - 1) * 0.08; // やわらかい雨音
          const fade = Math.min(1, i / 2000, (len - i) / 2000);
          d[i] = last * 2.2 * (0.6 + 0.4 * fade) + 0.05 * Math.sin((2 * Math.PI * 55 * i) / c.sampleRate) + 0.03 * Math.sin((2 * Math.PI * 82.5 * i) / c.sampleRate);
        }
      }
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400;
      const g = c.createGain(); g.gain.value = 0.18;
      src.connect(f); f.connect(g); g.connect(this.master); src.start();
      this.ambient = src;
    },
    setMuted(m) {
      this.muted = m;
      if (m) this.stopVoice();
      if (this.master) this.master.gain.value = m ? 0 : 1;
    },
    stopVoice() {
      if (this.current) { try { this.current.stop(); } catch (e) {} this.current = null; }
      if (window.speechSynthesis) { try { speechSynthesis.cancel(); } catch (e) {} }
    },
    // 実況：キャラの声が鳴っている間は待ってから話す（声は重ねない・対局は待たせない）
    jk(key, text) {
      if (this.muted || !this.unlocked) return;
      const play = () => this.voiceRaw(`neon_jk_${key}`, text, 0.95);
      if (this.current) this.nextVoice = play; else play();
    },
    voice(seat, key, text) {
      this.voiceRaw(`neon_${CHARS[seat].id}_${key}`, text, CHARS[seat].voicePitch || [1, 1.3, 0.8, 1.1][seat]);
    },
    voiceRaw(assetKey, text, pitch) {
      if (this.muted || !this.unlocked) return;
      this.stopVoice(); // 声は重ねない（新しいセリフが前のセリフを止める）
      this.nextVoice = null;
      const buf = this.buffers[assetKey];
      if (buf && this.ctx) {
        const src = this.ctx.createBufferSource(); src.buffer = buf;
        const g = this.ctx.createGain(); g.gain.value = 1.0;
        src.connect(g); g.connect(this.master); src.start();
        this.current = src;
        src.onended = () => {
          if (this.current === src) this.current = null;
          if (this.nextVoice) { const n = this.nextVoice; this.nextVoice = null; setTimeout(n, 120); }
        };
      } else if (window.speechSynthesis && text) {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'ja-JP'; u.rate = 1.15; u.pitch = pitch;
        speechSynthesis.speak(u);
      }
    },
    tone(freq, t0, dur, type = 'sine', vol = 0.2) {
      const c = this.ctx; const o = c.createOscillator(); const g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
    },
    noise(t0, dur, vol, freq) {
      const c = this.ctx; const n = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
      const d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const s = c.createBufferSource(); s.buffer = n;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
      const g = c.createGain(); g.gain.value = vol;
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t0);
    },
    sfx(type) {
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;
      try {
        if (type === 'discard') { this.noise(t, 0.06, 0.6, 2600); this.tone(190, t, 0.09, 'triangle', 0.25); }
        else if (type === 'draw') this.tone(880, t, 0.05, 'sine', 0.06);
        else if (type === 'select') this.tone(1320, t, 0.04, 'sine', 0.06);
        else if (type === 'call') { this.tone(660, t, 0.12, 'square', 0.08); this.tone(990, t + 0.08, 0.16, 'square', 0.08); }
        else if (type === 'riichi') { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.07, 0.35, 'sawtooth', 0.07)); this.noise(t, 0.3, 0.25, 5000); }
        else if (type === 'win') {
          [[523, 659, 784], [587, 740, 880], [659, 831, 988], [784, 988, 1175, 1568]].forEach((ch, i) =>
            ch.forEach((f) => this.tone(f, t + i * 0.13, i === 3 ? 0.9 : 0.2, 'triangle', 0.09)));
        } else if (type === 'draw-end') { this.tone(392, t, 0.3, 'triangle', 0.12); this.tone(330, t + 0.25, 0.5, 'triangle', 0.12); }
      } catch (e) {}
    },
  };

  /* ---------------- 牌の絵（SVG） ---------------- */
  const SVGC = {};
  const KAN = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const COL = { r: '#c3202b', g: '#17804a', b: '#1d58b0', k: '#141c36' };
  const serif = `font-family="Hiragino Mincho ProN, Yu Mincho, Noto Serif JP, serif" font-weight="900"`;
  function pin(x, y, r, c) {
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${c}" stroke-width="${r * 0.28}"/>` +
      `<circle cx="${x}" cy="${y}" r="${r * 0.5}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r * 0.18}" fill="#fff"/>`;
  }
  function stick(x, y, h, c, rot = 0) {
    const w = 6.5;
    return `<g transform="rotate(${rot} ${x} ${y})"><rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="3" fill="${c}"/>` +
      `<rect x="${x - w / 2}" y="${y - 1}" width="${w}" height="2" fill="#fff" opacity=".85"/>` +
      `<rect x="${x - 1}" y="${y - h / 2 + 2}" width="2" height="${h - 4}" fill="#fff" opacity=".35"/></g>`;
  }
  function faceSVG(k) {
    if (SVGC[k]) return SVGC[k];
    let g = '';
    if (k < 9) {
      g = `<text x="30" y="36" text-anchor="middle" font-size="30" fill="${COL.k}" ${serif}>${KAN[k]}</text>` +
        `<text x="30" y="72" text-anchor="middle" font-size="30" fill="${COL.r}" ${serif}>萬</text>`;
    } else if (k < 18) {
      const n = k - 8;
      const L = {
        1: [[30, 42, 19, COL.r]],
        2: [[30, 23, 12, COL.g], [30, 61, 12, COL.b]],
        3: [[16, 18, 10, COL.b], [30, 42, 10, COL.r], [44, 66, 10, COL.g]],
        4: [[17, 23, 11, COL.b], [43, 23, 11, COL.g], [17, 61, 11, COL.g], [43, 61, 11, COL.b]],
        5: [[16, 18, 9.5, COL.b], [44, 18, 9.5, COL.g], [30, 42, 9.5, COL.r], [16, 66, 9.5, COL.g], [44, 66, 9.5, COL.b]],
        6: [[18, 15, 8.5, COL.g], [42, 15, 8.5, COL.g], [18, 44, 8.5, COL.r], [42, 44, 8.5, COL.r], [18, 68, 8.5, COL.r], [42, 68, 8.5, COL.r]],
        7: [[14, 12, 7, COL.g], [30, 21, 7, COL.g], [46, 30, 7, COL.g], [18, 51, 8, COL.r], [42, 51, 8, COL.r], [18, 71, 8, COL.r], [42, 71, 8, COL.r]],
        8: [[18, 12, 8, COL.b], [42, 12, 8, COL.b], [18, 32, 8, COL.b], [42, 32, 8, COL.b], [18, 52, 8, COL.b], [42, 52, 8, COL.b], [18, 72, 8, COL.b], [42, 72, 8, COL.b]],
        9: [[13, 17, 7.6, COL.b], [30, 17, 7.6, COL.b], [47, 17, 7.6, COL.b], [13, 42, 7.6, COL.r], [30, 42, 7.6, COL.r], [47, 42, 7.6, COL.r], [13, 67, 7.6, COL.g], [30, 67, 7.6, COL.g], [47, 67, 7.6, COL.g]],
      }[n];
      g = L.map(([x, y, r, c]) => pin(x, y, r, c)).join('');
      if (n === 1) g += `<circle cx="30" cy="42" r="14" fill="none" stroke="${COL.g}" stroke-width="2"/>`;
    } else if (k < 27) {
      const n = k - 17;
      if (n === 1) {
        g = `<ellipse cx="30" cy="48" rx="13" ry="18" fill="${COL.g}"/><circle cx="30" cy="25" r="9" fill="${COL.r}"/>` +
          `<path d="M38 22 l9 -3 l-7 7z" fill="#e8a325"/><circle cx="33" cy="23" r="2" fill="#fff"/>` +
          `<path d="M18 62 q12 16 24 0" stroke="${COL.b}" stroke-width="4" fill="none"/>`;
      } else {
        const G2 = COL.g, Rr = COL.r;
        const L = {
          2: [[30, 23, 26, G2], [30, 61, 26, G2]],
          3: [[30, 23, 26, G2], [17, 61, 26, G2], [43, 61, 26, G2]],
          4: [[17, 23, 26, G2], [43, 23, 26, G2], [17, 61, 26, G2], [43, 61, 26, G2]],
          5: [[15, 21, 24, G2], [45, 21, 24, G2], [30, 42, 24, Rr], [15, 63, 24, G2], [45, 63, 24, G2]],
          6: [[14, 23, 26, G2], [30, 23, 26, G2], [46, 23, 26, G2], [14, 61, 26, G2], [30, 61, 26, G2], [46, 61, 26, G2]],
          7: [[30, 13, 18, Rr], [14, 42, 20, G2], [30, 42, 20, G2], [46, 42, 20, G2], [14, 70, 20, G2], [30, 70, 20, G2], [46, 70, 20, G2]],
          8: [[11, 24, 26, G2, 0], [23, 24, 26, G2, 20], [37, 24, 26, G2, -20], [49, 24, 26, G2, 0],
            [11, 60, 26, G2, 0], [23, 60, 26, G2, -20], [37, 60, 26, G2, 20], [49, 60, 26, G2, 0]],
          9: [[14, 15, 20, G2], [30, 15, 20, Rr], [46, 15, 20, G2], [14, 42, 20, G2], [30, 42, 20, Rr], [46, 42, 20, G2], [14, 69, 20, G2], [30, 69, 20, Rr], [46, 69, 20, G2]],
        }[n];
        g = L.map(([x, y, h, c, rot]) => stick(x, y, h, c, rot || 0)).join('');
      }
    } else {
      const h = k - 27;
      if (h === 4) g = `<rect x="13" y="15" width="34" height="54" rx="4" fill="none" stroke="${COL.b}" stroke-width="4"/>`;
      else {
        const ch = ['東', '南', '西', '北', '', '發', '中'][h];
        const c = h === 5 ? COL.g : h === 6 ? COL.r : COL.k;
        g = `<text x="30" y="58" text-anchor="middle" font-size="44" fill="${c}" ${serif}>${ch}</text>`;
      }
    }
    SVGC[k] = `<svg viewBox="0 0 60 84" preserveAspectRatio="none">${g}</svg>`;
    return SVGC[k];
  }
  function tileHTML(k, size, extra = '', attrs = '', inner = '') {
    if (k === null) return `<div class="tile back ${size} ${extra}" ${attrs}></div>`;
    if (extra.includes('side')) return `<div class="tile ${size} ${extra}" ${attrs}><div class="rot">${faceSVG(k)}</div></div>`;
    return `<div class="tile ${size} ${extra}" ${attrs}>${faceSVG(k)}${inner}</div>`;
  }
  function meldHTML(m, ownerSeat, size) {
    // 鳴いた牌は、どの家から取ったかが分かるように横向き
    const rel = (m.from - ownerSeat + 4) % 4; // 1=下家 2=対面 3=上家
    const ks = m.tiles.map(kindOf);
    if (m.type === 'ankan') {
      return `<div class="meld">${tileHTML(null, size)}${tileHTML(ks[1], size)}${tileHTML(ks[2], size)}${tileHTML(null, size)}</div>`;
    }
    const calledK = kindOf(m.called);
    const rest = m.tiles.filter((x) => x !== m.called).map(kindOf);
    const pos = rel === 3 ? 0 : rel === 2 ? 1 : rest.length; // 上家=左, 対面=中, 下家=右
    const arr = rest.map((k) => tileHTML(k, size));
    let side = tileHTML(calledK, size, 'side');
    if (m.type === 'kakan') side = `<div style="display:flex;flex-direction:column;gap:1px">${tileHTML(calledK, size, 'side')}${tileHTML(calledK, size, 'side')}</div>`;
    if (m.type === 'kakan') arr.splice(arr.length - 1, 1); // 加槓：横2枚重ね
    arr.splice(pos, 0, side);
    return `<div class="meld">${arr.join('')}</div>`;
  }

  /* ---------------- レイアウト（iPhone横・PC共通） ---------------- */
  const STAGE_H = 700;
  function safeInsets() {
    const p = $('#safeprobe'); const cs = getComputedStyle(p);
    return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  }
  function layout() {
    const ins = safeInsets();
    const vw = window.innerWidth - ins.l - ins.r;
    const vh = window.innerHeight - ins.t - ins.b;
    const W = Math.max(1280, Math.min(1720, Math.round((STAGE_H * vw) / vh)));
    const S = Math.min(vw / W, vh / STAGE_H);
    const st = $('#stage');
    st.style.width = W + 'px';
    st.style.left = ins.l + (vw - W * S) / 2 + 'px';
    st.style.top = ins.t + (vh - STAGE_H * S) / 2 + 'px';
    st.style.transform = `scale(${S})`;
    $('#table').style.left = (W - 600) / 2 + 'px';
    // 手牌（約832px）の右側に操作ボタンを置く
    $('#actions').style.width = Math.max(200, Math.min(360, (W - 832) / 2 - 24)) + 'px';
  }

  /* ---------------- 状態 ---------------- */
  let game = null, agents = [], pending = null, selected = null, riichiMode = false;
  const bubbleTimers = {};
  let resultShown = false;
  let saidLast = false;
  let paused = false;
  const waitUnpaused = async () => { while (paused) await new Promise((r) => setTimeout(r, 120)); };
  function setPaused(v) {
    if (!game || game.over) v = false;
    paused = v;
    $('#pause').classList.toggle('open', v);
    $('#btnPause').textContent = v ? '再開' : '一時停止';
    if (v) Sound.stopVoice();
  }

  /* ---------------- 人間の操作 ---------------- */
  class HumanAgent {
    selfAction(view, opts) {
      return new Promise((resolve) => {
        pending = { kind: 'self', opts, resolve };
        selected = null; riichiMode = false;
        const p = game.players[0];
        // リーチ中：和了もカンもできないときは自動でツモ切り
        if (p.riichi && !opts.canTsumo) {
          renderAll();
          setTimeout(async () => { await waitUnpaused(); if (pending && pending.kind === 'self') finishSelf({ type: 'discard', id: opts.drawnId }); }, 650 / SPEED);
          return;
        }
        renderAll();
      });
    }
    reaction(view, opts) {
      return new Promise((resolve) => { pending = { kind: 'react', opts, resolve }; renderAll(); });
    }
  }
  function finishSelf(act) {
    if (!pending || pending.kind !== 'self') return;
    const r = pending.resolve; pending = null; selected = null; riichiMode = false;
    r(act);
  }
  function finishReact(act) {
    if (!pending || pending.kind !== 'react') return;
    const r = pending.resolve; pending = null;
    r(act);
  }

  function discardableSet() {
    if (!pending || pending.kind !== 'self') return new Set();
    return new Set(riichiMode ? pending.opts.riichiDiscards : pending.opts.discardable);
  }
  function tryDiscard(id) {
    const ok = discardableSet();
    if (!ok.has(id)) return false;
    finishSelf({ type: 'discard', id, riichi: riichiMode });
    return true;
  }
  function onTileTap(id, el) {
    if (!pending || pending.kind !== 'self') return;
    if (!discardableSet().has(id)) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); return; }
    if (selected === id) { tryDiscard(id); return; }
    selected = id; Sound.sfx('select'); renderHand(); renderHint();
  }

  // タッチ：タップで選択→もう一度で打牌／上へスワイプで即打牌
  function bindHand() {
    const hand = $('#hand');
    let start = null;
    hand.addEventListener('pointerdown', (e) => {
      const t = e.target.closest('.tile.h'); if (!t) return;
      start = { id: Number(t.dataset.id), y: e.clientY, x: e.clientX, el: t };
      try { hand.setPointerCapture(e.pointerId); } catch (_) {}
    });
    hand.addEventListener('pointerup', (e) => {
      if (!start) return;
      try { hand.releasePointerCapture(e.pointerId); } catch (_) {}
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      const t = hit && hit.closest ? hit.closest('.tile.h') : null;
      const dy = e.clientY - start.y, dx = Math.abs(e.clientX - start.x);
      const s = start; start = null;
      if (dy < -40 && dx < 60) { if (tryDiscard(s.id)) return; }
      if (t && Number(t.dataset.id) === s.id) onTileTap(s.id, t);
    });
    hand.addEventListener('pointercancel', () => { start = null; });
    hand.addEventListener('lostpointercapture', () => { start = null; });
  }

  /* ---------------- 描画 ---------------- */
  function renderAll() {
    if (!game) return;
    updateTutor();
    renderTable(); renderPanels(); renderHand(); renderActions(); renderInfo(); renderHint();
  }

  function renderTable() {
    const ld = game.lastDiscard;
    for (let s = 0; s < 4; s++) {
      const p = game.players[s];
      const layer = $(`#layer${s}`);
      layer.style.transform = `rotate(${LAYER_ROT[s]}deg)`;
      // 河：6枚ずつの段
      const vis = p.discards.filter((d) => !d.called);
      let rows = '';
      for (let i = 0; i < vis.length; i += 6) {
        rows += '<div class="row">' + vis.slice(i, i + 6).map((d) => {
          let cls = '';
          if (d.riichi) cls += ' side';
          if (ld && ld.seat === s && ld.id === d.id) cls += ' last';
          if (d.tsumogiri) cls += ' tsumogiri';
          return tileHTML(d.kind, 'r', cls);
        }).join('') + '</div>';
      }
      // 鳴いた後リーチ宣言牌が鳴かれた場合も横向きの印は次の牌へ
      layer.querySelector('.river').innerHTML = rows;
      // 卓の縁：CPUの伏せ牌と鳴き牌
      let edge = '';
      if (s === 0) edge = `<div class="melds" style="margin-left:auto">${p.melds.map((m) => meldHTML(m, 0, 's')).join('')}</div>`;
      if (s !== 0) {
        const n = p.hand.length;
        const showDrawGap = p.drawn != null;
        let backs = '';
        for (let i = 0; i < n; i++) {
          if (showDrawGap && i === n - 1) backs += '<div class="gap"></div>';
          backs += tileHTML(null, 'b');
        }
        edge += `<div class="cpuhand">${backs}</div>`;
        edge += `<div class="melds">${p.melds.map((m) => meldHTML(m, s, 's')).join('')}</div>`;
      }
      layer.querySelector('.edge').innerHTML = edge;
      // 中央の点数ラベル
      const lab = layer.querySelector('.seatlabel');
      lab.className = 'seatlabel' + (game.turn === s && !game.over ? ' active' : '') + (s === game.dealer ? ' dealer' : '');
      lab.innerHTML = `<span class="w">${R.WIND_NAMES[p.wind]}</span>${p.score}${p.riichi ? '<span class="rb"></span>' : ''}`;
    }
    $('#core').innerHTML = `<div class="round">東1局</div><div class="sub">0本場・供託 ${game.kyoutaku}</div><div class="wall">残り ${game.wall.length}</div>`;
  }

  function renderPanels() {
    for (let s = 0; s < 4; s++) {
      const p = game.players[s];
      const el = $(`#panel${s}`);
      const mood = s === 0 ? 'normal' : (agents[s] && agents[s].mood) || 'normal';
      const img = el.querySelector('img.av');
      const src = portrait(s, mood);
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
      el.classList.toggle('active', game.turn === s && !game.over);
      el.classList.toggle('riichi', p.riichi);
      el.querySelector('.sc').textContent = p.score.toLocaleString();
      const w = el.querySelector('.wind');
      w.textContent = R.WIND_NAMES[p.wind] + (s === game.dealer ? '・親' : '');
      w.classList.toggle('dealer', s === game.dealer);
    }
    // 自分の待ち表示（テンパイ時のみ）
    const p0 = game.players[0];
    let html = '';
    if (p0.hand.length % 3 === 1) {
      const waits = game.waitsFor(0);
      if (waits.length) {
        html = '待ち ' + waits.map(kindName).join('・');
        if (game.isFuriten(0, waits)) html += '<br><span class="fu">フリテン（ロン不可）</span>';
      }
    }
    $('#waitinfo').innerHTML = html;
  }

  function renderHand() {
    const p = game.players[0];
    const ok = discardableSet();
    const myTurn = pending && pending.kind === 'self';
    const ids = p.hand.slice();
    let drawn = p.drawn;
    if (drawn != null) { ids.splice(ids.indexOf(drawn), 1); ids.sort((a, b) => a - b); ids.push(drawn); }
    $('#hand').innerHTML = ids.map((id) => {
      let cls = '';
      if (id === drawn) cls += ' drawn';
      if (selected === id) cls += ' sel';
      if (myTurn && !ok.has(id)) cls += ' dim';
      if (myTurn && riichiMode && ok.has(id)) cls += ' ok';
      return tileHTML(kindOf(id), 'h', cls, `data-id="${id}"`, id === recommendId ? '<span class="poi">🐣ポイ!</span>' : '');
    }).join('');
  }

  function btn(label, cls, onClick, inner = '') {
    const b = document.createElement('button');
    b.className = 'abtn ' + cls;
    b.innerHTML = inner || label;
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return b;
  }

  function renderActions() {
    const box = $('#actions');
    box.innerHTML = '';
    if (!pending) return;
    const o = pending.opts;
    if (pending.kind === 'self') {
      const p = game.players[0];
      if (o.canTsumo) box.appendChild(btn('ツモ', 'win', () => finishSelf({ type: 'tsumo' })));
      for (const k of o.ankan) box.appendChild(btn('', '', () => finishSelf({ type: 'ankan', kind: k }), `カン${tileHTML(k, 's')}`));
      for (const k of o.kakan) box.appendChild(btn('', '', () => finishSelf({ type: 'kakan', kind: k }), `カン${tileHTML(k, 's')}`));
      if (o.riichiDiscards.length) {
        box.appendChild(btn(riichiMode ? 'やめる' : 'リーチ', 'riichi', () => {
          riichiMode = !riichiMode; selected = null; Sound.sfx('select'); renderHand(); renderActions(); renderHint();
        }));
      }
      if (p.riichi && o.canTsumo) box.appendChild(btn('見送り', 'pass', () => finishSelf({ type: 'discard', id: o.drawnId })));
    } else {
      if (o.ron) box.appendChild(btn('ロン', 'win', () => finishReact({ type: 'ron' })));
      if (o.pon.length) box.appendChild(btn('ポン', '', () => finishReact({ type: 'pon' })));
      if (o.minkan) box.appendChild(btn('カン', '', () => finishReact({ type: 'minkan' })));
      for (const pair of o.chi) {
        const ks = pair.map(kindOf).concat([kindOf(o.tile)]).sort((a, b) => a - b);
        box.appendChild(btn('', '', () => finishReact({ type: 'chi', ids: pair }), `チー${ks.map((k) => tileHTML(k, 's')).join('')}`));
      }
      box.appendChild(btn('パス', 'pass', () => finishReact({ type: 'pass' })));
    }
  }

  // ひよこ先生：本物のシャンテン数・待ち・受け入れ枚数で解説（ピヨピヨモードのみ）
  let recommendId = null;
  let teacher = null;
  function updateTutor() {
    recommendId = null;
    if (MODE !== 'piyoko' || !game || game.over) return;
    if (!teacher) teacher = new MJCpuAgent(0, 'attack');
    const p = game.players[0];
    let text = '', target = '';
    if (pending && pending.kind === 'react') {
      text = M().callAdvice(pending.opts);
      target = 'チャンス！';
    } else {
      const a = M().tutorAdvice(game, teacher);
      text = a.text; target = 'ねらい目：' + a.target;
      if (pending && pending.kind === 'self' && !p.riichi && !riichiMode && a.recommend != null && discardableSet().has(a.recommend)) {
        // 同じ種類の牌が複数あれば、画面で一番右のものに印を付ける
        recommendId = a.recommend;
      }
      if (riichiMode) text = 'リーチするなら、光っている牌から1枚ポイするピヨ！';
      else if (p.riichi && pending && pending.opts && pending.opts.canTsumo) text = 'ツモでアガれるピヨ！『ツモ』を押すピヨ〜！';
    }
    $('#tutorTarget').textContent = target;
    $('#tutorText').textContent = text;
  }

  function renderHint() {
    const h = $('#hint');
    let t = '';
    if (pending && pending.kind === 'self') {
      if (riichiMode) t = 'リーチ：光っている牌から捨てる牌を選んでね';
      else if (game.players[0].riichi) t = pending.opts.canTsumo ? 'ツモで和了／見送りでツモ切り' : '';
      else t = selected != null ? `もう一度タップで「${kindName(kindOf(selected))}」を捨てる（上スワイプでもOK）` : '捨てる牌をタップ';
    } else if (pending && pending.kind === 'react') {
      t = `${SEAT_LABEL[pending.opts.from]}の「${kindName(kindOf(pending.opts.tile))}」に反応できます`;
    }
    h.textContent = t; h.style.display = t ? 'block' : 'none';
  }

  function renderInfo() {
    const n = game.doraCount;
    let html = '';
    for (let i = 0; i < 5; i++) html += i < n ? tileHTML(kindOf(game.doraTiles[i]), 'd') : tileHTML(null, 'd');
    $('#dora').innerHTML = html;
    $('#doraName').textContent = 'ドラ ' + game.doraIndicatorKinds().map((k) => kindName(R.nextDora(k))).join('・');
    $('#wallc').textContent = game.wall.length;
    $('#kyou').textContent = game.kyoutaku;
  }

  /* ---------------- セリフ・演出 ---------------- */
  function jk(key) {
    const t = window.NeonExtras.JK[key];
    if (!t) return;
    const el = $('#jkText'); el.textContent = t;
    const row = $('#jk'); row.classList.remove('pop'); void row.offsetWidth; row.classList.add('pop');
    Sound.jk(key, t);
  }

  function say(seat, key) {
    if (key === 'fold' || key === 'push') jk(key);
    const c = CHARS[seat];
    const text = c.lines && c.lines[key];
    if (!text) return;
    const b = $(`#bubble${seat}`);
    b.textContent = text; b.classList.add('show');
    clearTimeout(bubbleTimers[seat]);
    bubbleTimers[seat] = setTimeout(() => b.classList.remove('show'), 2400);
    Sound.voice(seat, key, text);
  }
  function cutin(text, color) {
    const c = $('#cutin');
    c.style.setProperty('--c', color);
    c.innerHTML = `<span>${text}</span>`;
    c.classList.remove('show'); void c.offsetWidth; c.classList.add('show');
    const f = $('#flash');
    f.style.setProperty('--c', color);
    f.classList.remove('show'); void f.offsetWidth; f.classList.add('show');
  }

  function actFx(seat, action, text) {
    if (MODE === 'neon') cutin(text, CHARS[seat].color);
    else M().actionFx(CHARS[seat], action, portrait(seat, 'focus'));
  }

  function onEvent(type, d) {
    if (type === 'start') {
      resultShown = false;
      renderAll();
      [1, 2, 3].forEach((s, i) => setTimeout(() => say(s, 'start'), 300 + i * 1500 / SPEED));
      setTimeout(() => jk('start'), 300 + 4600 / SPEED);
      saidLast = false;
      return;
    }
    if (type === 'draw') {
      if (d.seat === 0) Sound.sfx('draw');
      if (!saidLast && game.wall.length <= 8) { saidLast = true; jk('last'); }
    }
    if (type === 'discard') {
      if (d.riichi) { say(d.seat, 'riichi'); jk('riichi'); actFx(d.seat, 'riichi', 'リーチ'); Sound.sfx('riichi'); }
      else Sound.sfx('discard');
    }
    if (type === 'call') {
      const key = d.type === 'chi' ? 'chi' : d.type === 'pon' ? 'pon' : 'kan';
      say(d.seat, key);
      jk(key);
      actFx(d.seat, key, { chi: 'チー', pon: 'ポン', kan: 'カン' }[key]);
      Sound.sfx('call');
    }
    if (type === 'end') {
      if (d.type === 'win') {
        say(d.seat, d.isTsumo ? 'tsumo' : 'ron');
        actFx(d.seat, d.isTsumo ? 'tsumo' : 'ron', d.isTsumo ? 'ツモ' : 'ロン');
        Sound.sfx('win');
        jk(window.NeonExtras.winKey(d.res) || (d.isTsumo ? 'tsumo' : 'ron'));
        // 決着演出：役名を大きく、ロンされた側は吹っ飛ぶ
        setTimeout(() => window.NeonExtras.yakuFlash(d.res), (MODE === 'neon' ? 700 : 1300) / SPEED);
        if (!d.isTsumo) setTimeout(() => { window.NeonExtras.flyAway(d.from, portrait(d.from, 'worried'), CHARS[d.from].color); Sound.sfx('call'); }, (MODE === 'neon' ? 500 : 1000) / SPEED);
        if (agents[d.seat] && agents[d.seat].mood !== undefined) agents[d.seat].mood = 'smile';
        if (!d.isTsumo && agents[d.from] && agents[d.from].mood !== undefined) agents[d.from].mood = 'worried';
        for (let s = 1; s < 4; s++) if (s !== d.seat && s !== d.from && agents[s]) agents[s].mood = 'normal';
      } else {
        Sound.sfx('draw-end');
        jk('ryuukyoku');
        cutin('流局', '#94a3b8');
        for (let s = 1; s < 4; s++) if (agents[s]) agents[s].mood = d.tenpai[s] ? 'smile' : 'worried';
      }
      renderAll();
      setTimeout(() => showResult(d), (AUTO ? 300 : (MODE === 'neon' ? 2600 : 3200)) / SPEED);
      return;
    }
    renderAll();
  }

  /* ---------------- 結果 ---------------- */
  function showResult(d) {
    resultShown = true;
    const box = $('#resultBody');
    let h = '';
    const names = CHARS.map((c) => c.name);
    if (d.type === 'win') {
      const r = d.res;
      h += `<h2>${names[d.seat]}　${d.isTsumo ? 'ツモ和了' : 'ロン和了'}</h2>`;
      if (!d.isTsumo) h += `<p>放銃：${names[d.from]}</p>`;
      h += '<div class="tilesrow">' + d.closed.map((id) => tileHTML(kindOf(id), 'm')).join('') +
        '<div class="sp"></div>' + tileHTML(kindOf(d.winTile), 'm', 'win') + '<div class="sp"></div>' +
        d.melds.map((m) => meldHTML(m, d.seat, 'm')).join('<div class="sp"></div>') + '</div>';
      h += '<div class="tilesrow"><span style="font-weight:800;color:#a5b4fc;margin-right:6px">ドラ表示</span>' +
        d.doraIndicators.map((k) => tileHTML(k, 's')).join('');
      if (d.uraIndicators.length) h += '<span style="font-weight:800;color:#fde047;margin:0 6px 0 14px">裏ドラ表示</span>' + d.uraIndicators.map((k) => tileHTML(k, 's', 'ura')).join('');
      h += '</div>';
      h += '<h3>役</h3>' + r.yaku.map((y) => `<div class="yrow"><span>${y.name}</span><span>${y.yakuman ? '役満' : y.han + '翻'}</span></div>`).join('');
      const what = r.yakuman ? r.label : `${r.fu}符 ${r.han}翻${r.label ? '　' + r.label : ''}`;
      const payTxt = d.isTsumo
        ? (d.seat === game.dealer ? `${d.pay.child}点オール` : `親 ${d.pay.dealer}点・子 ${d.pay.child}点`)
        : `${d.pay.ron}点`;
      h += `<div class="total">${what}　${payTxt}</div>`;
      if (d.sticks) h += `<p>供託リーチ棒 +${d.sticks}点</p>`;
    } else {
      h += '<h2>流局（荒牌平局）</h2>';
      h += '<p>' + [0, 1, 2, 3].map((s) => `${names[s]}：${d.tenpai[s] ? 'テンパイ' : 'ノーテン'}`).join('　') + '</p>';
      for (let s = 0; s < 4; s++) {
        if (!d.tenpai[s]) continue;
        h += `<div class="tilesrow"><span style="font-weight:800;margin-right:8px;min-width:120px">${names[s]}</span>` +
          d.hands[s].slice().sort((a, b) => a - b).map((id) => tileHTML(kindOf(id), 's')).join('') +
          `<span style="margin-left:8px;color:#67e8f9;font-weight:800">待ち ${d.waits[s].map(kindName).join('・')}</span></div>`;
      }
      if (d.kyoutaku) h += `<p>供託 ${d.kyoutaku * 1000}点は卓に残ります（東1局のみのため精算なし）</p>`;
    }
    h += '<table class="scoretbl">' + [0, 1, 2, 3].map((s) => {
      const dl = d.deltas[s];
      return `<tr><td>${names[s]}</td><td style="text-align:right">${d.scores[s].toLocaleString()}</td>` +
        `<td style="text-align:right" class="${dl > 0 ? 'plus' : dl < 0 ? 'minus' : ''}">${dl > 0 ? '+' : ''}${dl ? dl.toLocaleString() : '±0'}</td></tr>`;
    }).join('') + '</table>';
    if (d.type === 'win' && d.seat !== 0 && CHARS[d.seat].monster) {
      h += `<div class="piyoko-comment" style="background:#0f172a;color:${CHARS[d.seat].color};box-shadow:0 0 0 2px ${CHARS[d.seat].color}">${CHARS[d.seat].emoji} ${CHARS[d.seat].name}：「${CHARS[d.seat].lines.ron}」</div>`;
    }
    if (MODE !== 'neon') {
      const rec = window.NeonExtras.record(d, CHARS);
      h += window.NeonExtras.resultCards(rec);
      if (rec.bossUnlockedNow) setTimeout(() => jk('bossunlock'), 600);
      else if (rec.caught.some((x) => x.isNew)) setTimeout(() => jk('newcard'), 600);
    }
    if (MODE === 'piyoko') {
      let c;
      if (d.type === 'win' && d.seat === 0) c = d.res.lucky ? '形はバッチリ！今回は役がなかったから「練習ラッキーアガリ」ピヨ。次は役（リーチ・断么九・役牌）も作ってみるピヨ！' : `大成功ピヨ〜！『${d.res.yaku.filter((y) => y.name !== 'ドラ' && y.name !== '裏ドラ').map((y) => y.name).join('・')}』でアガれたね！`;
      else if (d.type === 'win') c = `ドンマイピヨ！相手は『${d.res.yaku.map((y) => y.name).join('・')}』を作ってたピヨ。次はもっと早くテンパイを目指そう！`;
      else c = d.tenpai[0] ? '流局ピヨ。テンパイしてたから点数をもらえたピヨ！' : '流局ピヨ。次は「🐣ポイ!」の牌を捨てて、早めにテンパイしようピヨ！';
      h += `<div class="piyoko-comment">🐣 ひよこ先生：${c}</div>`;
    }
    box.innerHTML = h;
    $('#result').classList.add('open');
  }

  /* ---------------- 開始 ---------------- */
  function newGame() {
    $('#result').classList.remove('open');
    $('#btnShowResult').style.display = 'none';
    setPaused(false);
    pending = null; selected = null; riichiMode = false; teacher = null;
    document.body.classList.toggle('mode-piyoko', MODE === 'piyoko');
    // 席ごとのキャラを決める
    if (MODE === 'neon') CHARS = NEON_CHARS.slice();
    else {
      let lv = MODE === 'piyoko' ? [1, 1, 1] : [1, 2, 3].map((i) => Number($('#lv' + i).value));
      const rl = window.NeonExtras.resolveLevels(lv);
      lv = rl.levels;
      CHARS = [NEON_CHARS[0]].concat(M().pickMonsters(lv));
      if (rl.locked) setTimeout(() => { $('#jkText').textContent = `Lv.5は封印中！Lv.4を${window.NeonExtras.BOSS_NEED}体つかまえると解放`; }, 200);
    }
    buildPanels();
    agents = [AUTO ? new MJCpuAgent(0, 'attack', { delay: 0 }) : new HumanAgent()];
    for (let s = 1; s < 4; s++) {
      const c = CHARS[s];
      const lvOpts = c.lv ? M().LEVELS[c.lv] : {};
      const a = new MJCpuAgent(s, c.persona, { ...lvOpts, delay: (AUTO ? 30 : 560) / SPEED, onSay: (seat, key) => say(seat, key) });
      const base = a.wait.bind(a);
      a.wait = async () => { await base(); await waitUnpaused(); }; // 一時停止中はCPUも止まる
      agents.push(a);
    }
    game = new MJGame({ agents, onEvent, seed: params.has('seed') ? Number(params.get('seed')) : undefined,
      luckySeats: MODE === 'piyoko' ? [0] : [] });
    window.__game = game;
    if (MODE === 'neon' || AUTO) { game.run(); return; }
    showEncounter(() => game.run());
  }

  // 魔物の登場（タップか3秒で開始）
  let encDone = null, encTimer = null;
  function showEncounter(cb) {
    $('#encList').innerHTML = [2, 3, 1].map((s, i) => {
      const c = CHARS[s];
      return `<div style="--pc:${c.color};animation-delay:${i * 0.3}s"><img src="${portrait(s)}" alt=""><div class="n">${c.name}</div>` +
        `<div class="r">${c.region}・${c.type}</div><div class="l">「${c.lines.start}」</div></div>`;
    }).join('');
    $('#encounter').classList.add('open');
    encDone = cb;
    [0, 1, 2].forEach((i) => setTimeout(() => Sound.sfx('call'), i * 300));
    clearTimeout(encTimer); encTimer = setTimeout(endEncounter, 3200 / SPEED);
  }
  function endEncounter() {
    clearTimeout(encTimer);
    $('#encounter').classList.remove('open');
    if (encDone) { const cb = encDone; encDone = null; cb(); }
  }

  function buildPanels() {
    for (let s = 0; s < 4; s++) {
      const c = CHARS[s];
      const el = $(`#panel${s}`);
      el.style.setProperty('--pc', c.color);
      el.innerHTML = `<img class="av" alt="${c.name}"><div class="glow"></div><div class="info"><div class="nm">${c.name}</div>` +
        `<div class="tags"><span class="tag">${c.type}</span><span class="wind"></span><span class="rch">リーチ</span></div>` +
        `<div class="sc">25,000</div></div>` + (s === 0 ? '<div id="waitinfo"></div>' : '');
      $(`#bubble${s}`).style.setProperty('--pc', c.color);
    }
  }

  function selectMode(m) {
    MODE = m;
    try { localStorage.setItem('tg.355.mode', m); } catch (_) {}
    document.querySelectorAll('#mtabs button').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    ['piyoko', 'monster', 'neon'].forEach((k) => $('#mp-' + k).classList.toggle('on', k === m));
  }

  function buildDOM() {
    // 卓のレイヤー（4家ぶん。回転させて各家の向きに）
    let layers = '';
    for (let s = 0; s < 4; s++) {
      layers += `<div class="layer" id="layer${s}"><div class="river"></div><div class="edge"></div><div class="seatlabel"></div></div>`;
    }
    $('#table').innerHTML = `<div id="center"></div>${layers}<div id="core"></div><div id="cutin"></div>`;
    buildPanels();
    // モード選択とレベル
    document.querySelectorAll('#mtabs button').forEach((b) => b.addEventListener('click', () => { selectMode(b.dataset.mode); Sound.sfx('select'); }));
    for (let i = 1; i <= 3; i++) {
      const upd = () => {
        const lv = Number($('#lv' + i).value);
        const lock = lv === 5 && !window.NeonExtras.bossUnlocked();
        $('#lvl' + i).textContent = M().LEVELS[lv].label + ' ' + (lock ? '🔒封印中' : M().MONSTERS.filter((m) => m.lv === lv).map((m) => m.emoji).join(''));
      };
      $('#lv' + i).addEventListener('input', upd); upd();
    }
    selectMode(MODE);
    $('#encounter').addEventListener('click', endEncounter);
    const openZukan = () => { $('#zukanBody').innerHTML = window.NeonExtras.renderZukan(); $('#zukan').classList.add('open'); };
    $('#btnZukan').addEventListener('click', openZukan);
    $('#btnZukanStart').addEventListener('click', openZukan);
    $('#btnZukanClose').addEventListener('click', () => $('#zukan').classList.remove('open'));
    M().initFx();
    // スタート画面のキャラ紹介
    $('#who').innerHTML = [2, 3, 1].map((s) => `<div style="--pc:${CHARS[s].color}"><img src="${portrait(s, 'normal')}" alt="">${CHARS[s].name}<br><span style="color:${CHARS[s].color}">${CHARS[s].type}</span></div>`).join('');
  }

  // 背景：雨なしのネオン夜景（ビル・窓明かり・看板・ボケ光）。
  // 乱数は最初に配列へ作り、静止部分は1回だけ描く。毎フレームは窓のまたたきとボケ光だけ（約15fps）
  function startSkyline() {
    const W = 640, H = 360;
    const cv = $('#skyline'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const base = document.createElement('canvas'); base.width = W; base.height = H;
    const b = base.getContext('2d');
    let seed = 127;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const twinkle = [], bokeh = [], signs = [];
    const neon = ['#22d3ee', '#a855f7', '#f472b6', '#fbbf24', '#34d399'];
    // 遠い順に3層のビル
    [[0.55, '#0d1030', 0.35], [0.42, '#0a0c24', 0.6], [0.3, '#070818', 0.9]].forEach(([top, col, lit], layer) => {
      let x = -10;
      while (x < W) {
        const w = 26 + rnd() * (40 + layer * 18);
        const h = H * (1 - top) * (0.45 + rnd() * 0.55);
        const y = H - h;
        b.fillStyle = col; b.fillRect(x, y, w, h);
        b.fillStyle = layer === 2 ? 'rgba(168,85,247,.35)' : 'rgba(34,211,238,.18)';
        b.fillRect(x, y, w, 1.5); // 屋上のふちの光
        for (let wy = y + 6; wy < H - 4; wy += 7 + layer) {
          for (let wx = x + 4; wx < x + w - 4; wx += 6 + layer) {
            if (rnd() < lit * 0.45) {
              const c = rnd() < 0.8 ? 'rgba(253,230,170,' : 'rgba(165,243,252,';
              const a = 0.25 + rnd() * 0.45;
              b.fillStyle = c + a + ')'; b.fillRect(wx, wy, 2.4, 3);
              if (rnd() < 0.06) twinkle.push({ x: wx, y: wy, c, a, ph: rnd() * 6.28, sp: 0.4 + rnd() * 1.2 });
            }
          }
        }
        if (layer === 2 && rnd() < 0.35) signs.push({ x: x + 4, y: y + 10 + rnd() * 30, w: Math.max(8, w * 0.35), h: 16 + rnd() * 26, c: neon[Math.floor(rnd() * neon.length)], ph: rnd() * 100 });
        x += w + rnd() * 6;
      }
    });
    for (let i = 0; i < 26; i++) bokeh.push({ x: rnd() * W, y: H * 0.35 + rnd() * H * 0.6, r: 6 + rnd() * 18, c: neon[Math.floor(rnd() * neon.length)], ph: rnd() * 6.28, sp: 0.15 + rnd() * 0.35, vx: (rnd() - 0.5) * 0.08 });
    let last = 0;
    const tick = (t) => {
      requestAnimationFrame(tick);
      if (paused || t - last < 66) return; // 一時停止中は止め、約15fpsで十分
      last = t;
      const s = t / 1000;
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(base, 0, 0);
      for (const w of twinkle) { // 窓のまたたき
        const a = w.a * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(s * w.sp + w.ph)));
        ctx.fillStyle = w.c + a + ')'; ctx.fillRect(w.x, w.y, 2.4, 3);
      }
      for (const g of signs) { // 縦長のネオン看板（ときどきチカッ）
        const flick = Math.sin(s * 7 + g.ph) > 0.985 ? 0.25 : 1;
        ctx.globalAlpha = 0.75 * flick; ctx.fillStyle = g.c;
        ctx.shadowColor = g.c; ctx.shadowBlur = 10; ctx.fillRect(g.x, g.y, 3, g.h);
        ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const o of bokeh) { // ボケた街の光
        o.x += o.vx; if (o.x < -30) o.x = W + 30; if (o.x > W + 30) o.x = -30;
        ctx.globalAlpha = 0.08 + 0.07 * Math.sin(s * o.sp + o.ph);
        ctx.fillStyle = o.c; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    };
    requestAnimationFrame(tick);
  }

  // 実機でエラーが出たら画面に表示する（原因を伝えてもらうため）
  function showError(msg) {
    let el = $('#errbox');
    if (!el) { el = document.createElement('div'); el.id = 'errbox'; document.body.appendChild(el); }
    el.textContent = '⚠ エラー：' + msg + '（この画面を送ってね）';
    el.style.display = 'block';
  }
  window.addEventListener('error', (e) => showError(e.message || String(e)));
  window.addEventListener('unhandledrejection', (e) => showError((e.reason && e.reason.message) || String(e.reason)));

  function init() {
    buildDOM();
    startSkyline();
    layout();
    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', () => setTimeout(layout, 250));
    bindHand();
    // iOS：ピンチ拡大とページの揺れを抑止（ダブルタップ拡大は共通部品の TouchGuard が担当）
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('touchmove', (e) => { if (!e.target.closest('.card')) e.preventDefault(); }, { passive: false });
    // 共通部品が読み込めない環境（file:// など）では、同じ操作を自前で用意する
    setTimeout(() => {
      if (fcBound) return;
      let lastTouch = 0;
      document.addEventListener('touchend', (e) => { const now = Date.now(); if (now - lastTouch < 300) e.preventDefault(); lastTouch = now; }, { passive: false });
      $('#btnPause').addEventListener('click', () => setPaused(!paused));
      document.addEventListener('keydown', (e) => keyAction(e.code, true));
    }, 1500);
    document.addEventListener('visibilitychange', () => { if (document.hidden && game && !game.over) setPaused(true); });
    $('#btnResume').addEventListener('click', () => setPaused(false));
    try { if (localStorage.getItem('tg.355.muted') === '1') { Sound.setMuted(true); updateMute(); } } catch (_) {}

    const startGame = (mute) => {
      try { if (mute) { Sound.setMuted(true); updateMute(); } Sound.unlock(); } catch (e) {}
      $('#start').classList.remove('open');
      newGame();
    };
    $('#btnStart').addEventListener('click', () => startGame(false));
    $('#btnStartMute').addEventListener('click', () => startGame(true));
    $('#btnMute').addEventListener('click', () => {
      Sound.unlock(); Sound.setMuted(!Sound.muted); updateMute();
      try { localStorage.setItem('tg.355.muted', Sound.muted ? '1' : '0'); } catch (_) {}
    });
    $('#btnRules').addEventListener('click', () => $('#rules').classList.add('open'));
    $('#btnRulesClose').addEventListener('click', () => $('#rules').classList.remove('open'));
    $('#btnNew').addEventListener('click', () => { if (confirmNew()) newGame(); });
    $('#btnAgain').addEventListener('click', () => newGame());
    $('#btnView').addEventListener('click', () => { $('#result').classList.remove('open'); $('#btnShowResult').style.display = 'block'; });
    $('#btnShowResult').addEventListener('click', () => { $('#result').classList.add('open'); $('#btnShowResult').style.display = 'none'; });

    if (AUTO) { $('#start').classList.remove('open'); newGame(); }
  }
  // キーボード操作（PC）：←→選択／Z・Space決定／X取消／P・Escで一時停止
  let fcBound = false;
  function keyAction(code, down) {
    if (!down) return;
    if (code === 'KeyP' || code === 'Escape') { setPaused(!paused); return; }
    if (paused || !pending || pending.kind !== 'self') return;
    const p = game.players[0];
    const ids = p.hand.slice();
    if (p.drawn != null) { ids.splice(ids.indexOf(p.drawn), 1); ids.sort((a, b) => a - b); ids.push(p.drawn); }
    const ok = discardableSet();
    const cand = ids.filter((id) => ok.has(id));
    if (!cand.length) return;
    let i = cand.indexOf(selected);
    if (code === 'ArrowLeft') { selected = cand[(i <= 0 ? cand.length : i) - 1]; Sound.sfx('select'); renderHand(); renderHint(); }
    else if (code === 'ArrowRight') { selected = cand[(i + 1) % cand.length]; Sound.sfx('select'); renderHand(); renderHint(); }
    else if ((code === 'KeyZ' || code === 'Space') && selected != null) tryDiscard(selected);
    else if (code === 'KeyX') { selected = null; renderHand(); renderHint(); }
  }
  function bindFc(initFcIosController, installFcIosTouchGuard) {
    fcBound = true;
    installFcIosTouchGuard();
    let prev = {};
    initFcIosController({
      buttons: { btnPause: ['KeyP'] }, // 一時停止ボタンは共通部品の Pointer Capture 付きで押下を検出
      onChange: (K) => {
        for (const code of Object.keys(K)) if (K[code] && !prev[code]) keyAction(code, true);
        prev = K;
      },
    });
  }

  function confirmNew() { return !game || game.over || window.confirm('対局をやめて最初からやり直しますか？'); }
  function updateMute() { $('#btnMute').textContent = Sound.muted ? '♪ OFF' : '♪ ON'; }

  window.NeonUI = { renderAll, get game() { return game; }, Sound, CHARS, bindFc, setPaused };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
