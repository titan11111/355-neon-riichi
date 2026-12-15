/* =========================================================
 * NEON RIICHI — extras.js
 *  1. 魔物カードずかん（集める・ボス封印解除）
 *  2. 決着演出（ロンされた側が吹っ飛ぶ・役名を大きく表示）と実況
 * 判定には関わらない（結果を受け取って記録・演出するだけ）
 * ========================================================= */
(function () {
  'use strict';
  const KEY = 'tg.355.zukan';
  const BOSS_NEED = 3; // Lv.4 を何体捕まえたら Lv.5 の封印が解けるか

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (_) { return {}; }
  }
  function save(z) { try { localStorage.setItem(KEY, JSON.stringify(z)); } catch (_) {} }

  function caughtCount(z, lv) {
    const M = window.NeonModes.MONSTERS;
    return M.filter((m) => (lv == null || m.lv === lv) && z[m.id] && z[m.id].caught > 0).length;
  }
  function bossUnlocked(z) { return caughtCount(z || load(), 4) >= BOSS_NEED; }

  // Lv.5 が封印中なら Lv.4 に置きかえる
  function resolveLevels(levels) {
    const unlocked = bossUnlocked();
    let locked = false;
    const out = levels.map((lv) => { if (lv === 5 && !unlocked) { locked = true; return 4; } return lv; });
    return { levels: out, locked };
  }

  // 対局の結果を記録。あなたがロン → 放銃した魔物を捕獲／ツモ → 卓の魔物3体を捕獲
  function record(result, chars) {
    const z = load();
    const wasUnlocked = bossUnlocked(z);
    const today = new Date().toISOString().slice(0, 10);
    for (let s = 1; s < 4; s++) {
      const c = chars[s];
      if (!c.monster) continue;
      const e = z[c.monster.id] || (z[c.monster.id] = { seen: 0, caught: 0, lost: 0 });
      e.seen++;
      if (result.type === 'win' && result.seat === s) e.lost++;
    }
    const caught = [];
    if (result.type === 'win' && result.seat === 0) {
      const targets = result.isTsumo ? [1, 2, 3] : [result.from];
      for (const s of targets) {
        const c = chars[s];
        if (!c || !c.monster) continue;
        const e = z[c.monster.id];
        const isNew = e.caught === 0;
        e.caught++;
        if (isNew) e.first = today;
        caught.push({ c, isNew });
      }
    }
    save(z);
    return { caught, bossUnlockedNow: !wasUnlocked && bossUnlocked(z), total: caughtCount(z) };
  }

  /* ---------- ずかん画面 ---------- */
  function renderZukan() {
    const z = load();
    const N = window.NeonModes;
    const total = N.MONSTERS.length;
    let h = `<div class="zk-head"><b>${caughtCount(z)} / ${total}</b> 体つかまえた` +
      `<span class="zk-boss">${bossUnlocked(z) ? '🔓 Lv.5 ボス解放ずみ' : `🔒 Lv.5 は封印中（Lv.4 を${BOSS_NEED}体つかまえると解放：いま${caughtCount(z, 4)}体）`}</span></div>`;
    for (let lv = 1; lv <= 5; lv++) {
      h += `<h3>${N.LEVELS[lv].label}</h3><div class="zk-grid">`;
      for (const m of N.MONSTERS.filter((x) => x.lv === lv)) {
        const e = z[m.id];
        if (e && e.caught > 0) {
          h += `<div class="zk-card got" style="--pc:${m.color}"><img src="${N.monsterPortrait(m)}" alt="">` +
            `<div class="zk-n">${m.name}</div><div class="zk-r">${m.region}</div>` +
            `<div class="zk-l">「${m.intro}」</div><div class="zk-c">捕獲 ${e.caught}回${e.lost ? `・負け ${e.lost}回` : ''}</div></div>`;
        } else if (e && e.seen > 0) {
          h += `<div class="zk-card seen" style="--pc:${m.color}"><img src="${N.monsterPortrait(m)}" alt="">` +
            `<div class="zk-n">？？？</div><div class="zk-r">${m.region}</div><div class="zk-c">出会った ${e.seen}回</div></div>`;
        } else {
          h += `<div class="zk-card none"><div class="zk-q">？</div><div class="zk-n">まだ出会っていない</div></div>`;
        }
      }
      h += '</div>';
    }
    h += '<p class="credit">あなたがロンすると放銃した魔物を、ツモると卓の魔物3体をつかまえます（ピヨピヨ・魔物バトル）。記録はこの端末に保存されます。</p>';
    return h;
  }

  function resultCards(rec) {
    if (!rec.caught.length && !rec.bossUnlockedNow) return '';
    let h = '<div class="zk-get">';
    for (const { c, isNew } of rec.caught) {
      h += `<div class="zk-card got flip" style="--pc:${c.color}"><img src="${window.NeonModes.monsterPortrait(c.monster)}" alt="">` +
        `<div class="zk-n">${isNew ? '<span class="zk-new">NEW!</span>' : ''}${c.name}</div><div class="zk-r">${c.region}</div></div>`;
    }
    h += '</div>';
    if (rec.bossUnlockedNow) h += '<div class="zk-unlock">🔓 封印が解けた！ 魔物バトルで Lv.5 のボスが出るようになったよ</div>';
    return `<h3>🃏 魔物カード（${rec.total}/${window.NeonModes.MONSTERS.length}）</h3>` + h;
  }

  /* ---------- 実況 ---------- */
  const JK = {
    start: 'さあ始まりました、東一局！', riichi: 'リーチだ！場が一気に緊張する！', pon: 'ポン！仕掛けてきた！',
    chi: 'チー！スピード勝負に出た！', kan: 'カン！ドラが増えるぞ！', fold: 'ここでオリるか、渋い判断！',
    push: '押した！強気だ！', ron: 'ロン！決まったー！', tsumo: 'ツモ！自力で引き寄せた！', mangan: '出たー！満貫！',
    haneman: '跳満だー！', baiman: '倍満！とんでもない手だ！', yakuman: 'や、役満！伝説の一撃だー！',
    ippatsu: '一発！神がかっている！', ryuukyoku: '流局！誰もアガれず！', last: '残りわずか！ラストスパートだ！',
    newcard: '新しい魔物カードをゲット！', bossunlock: '封印が解けた！ボスが現れるぞ！', fly: '吹っ飛んだー！',
  };
  function winKey(res) {
    if (res.yakuman || res.label === '数え役満') return 'yakuman';
    if (res.label === '倍満' || res.label === '三倍満') return 'baiman';
    if (res.label === '跳満') return 'haneman';
    if (res.label === '満貫') return 'mangan';
    if (res.yaku.some((y) => y.name === '一発')) return 'ippatsu';
    return null;
  }

  /* ---------- 吹っ飛び ---------- */
  // ロンされた人のパネルが卓の外へ吹っ飛び、魔物の絵が回転しながら画面を横切る
  function flyAway(seat, avatarSrc, color) {
    const panel = document.getElementById('panel' + seat);
    if (panel) { panel.classList.remove('flyoff'); void panel.offsetWidth; panel.classList.add('flyoff'); setTimeout(() => panel.classList.remove('flyoff'), 2600); }
    const el = document.getElementById('flyer');
    el.style.backgroundImage = `url("${avatarSrc}")`;
    el.style.setProperty('--fc', color || '#fff');
    el.className = 'fly-from-' + seat;
    void el.offsetWidth;
    el.classList.add('go');
    setTimeout(() => { el.className = ''; }, 1800);
  }

  // 役の名前を大きく出す（ドラは除く）
  function yakuFlash(res) {
    const el = document.getElementById('yakuflash');
    const names = res.yaku.filter((y) => !/ドラ/.test(y.name)).map((y) => y.name);
    el.innerHTML = names.map((n, i) => `<span style="animation-delay:${i * 0.12}s">${n}</span>`).join('') +
      (res.label ? `<b style="animation-delay:${names.length * 0.12}s">${res.label}</b>` : '');
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 1900);
  }

  window.NeonExtras = { load, record, resolveLevels, bossUnlocked, renderZukan, resultCards, JK, winKey, flyAway, yakuFlash, BOSS_NEED };
})();
