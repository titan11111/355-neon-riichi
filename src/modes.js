/* NEON RIICHI — modes.js : 魔物31体・派手な演出・ひよこ先生（わくわく3D麻雀から移植） */
(function () {
  'use strict';
  const MONSTERS = [
      // ---- Lv.1 ----
      { id:'bakeneko', lv:1, name:'化け猫ミケ', emoji:'🐱', region:'日本の妖怪', color:'#f472b6', fx:'sakura', intro:'ニャフフ、遊んであげるニャ', riichi:'ニャッ！リーチだニャ！', pon:'その牌、いただきニャ！', win:'ニャーン！アガリだニャ〜！' },
      { id:'karakasa', lv:1, name:'からかさ小僧', emoji:'☂️', region:'日本の妖怪', color:'#a855f7', fx:'water', intro:'ぴょんぴょん、雨の日はおまかせ！', riichi:'からかさ開いてリーチ！', pon:'パッと開いてポン！', win:'雨あがりのアガリ〜！' },
      { id:'tanuki', lv:1, name:'化け狸ポン吉', emoji:'🦝', region:'日本の妖怪', color:'#ca8a04', fx:'leaf', intro:'ドロン！化けて出たポン！', riichi:'腹つづみリーチだポン！', pon:'ポンはオイラの名前だポン！', win:'ドロロン！アガリだポン！' },
      { id:'kappa', lv:1, name:'河童カワタロ', emoji:'🥒', region:'日本の妖怪', color:'#22c55e', fx:'water', intro:'きゅうり、持ってきた？', riichi:'お皿がかわく前にリーチ！', pon:'スイ〜っとポン！', win:'ザブーン！アガリだ〜！' },
      { id:'kobold', lv:1, name:'コボルト', emoji:'⛏️', region:'ヨーロッパの鉱山の精', color:'#f59e0b', fx:'gold', intro:'鉱山のおくから来たぞ！', riichi:'カンカン、リーチ！', pon:'ほりだしものポン！', win:'金ぴかアガリ！' },
      { id:'scarab', lv:1, name:'スカラベ坊や', emoji:'🪲', region:'エジプトの聖なる虫', color:'#0ea5e9', fx:'sand', intro:'ころころ、ふんころがし参上！', riichi:'砂をころがしてリーチ！', pon:'ころっとポン！', win:'太陽をころがしてアガリ！' },
      // ---- Lv.2 ----
      { id:'nekomata', lv:2, name:'猫又ギン', emoji:'🐈‍⬛', region:'日本の妖怪・化け猫', color:'#6366f1', fx:'dark', intro:'しっぽ二本はダテじゃないニャ', riichi:'妖火ゆらめくリーチ…ニャ', pon:'その牌、ひっかいてポン！', win:'ギニャー！化け猫の勝ちだ！' },
      { id:'yukionna', lv:2, name:'雪女シラユキ', emoji:'❄️', region:'日本の妖怪', color:'#38bdf8', fx:'ice', intro:'…こごえてしまいなさい', riichi:'吹雪のリーチ…', pon:'氷づけにしてポン', win:'ふふ…白銀のアガリ' },
      { id:'troll', lv:2, name:'トロール', emoji:'🪨', region:'北欧の岩の巨人', color:'#78716c', fx:'rock', intro:'グオォ、橋をわたるなら勝負だ', riichi:'ドスン！リーチ！', pon:'ゴロッとポン！', win:'グオオオ！アガリだァ！' },
      { id:'nix', lv:2, name:'ニクス', emoji:'🌊', region:'北欧の水の精', color:'#06b6d4', fx:'water', intro:'湖のしらべを聴いて…', riichi:'さざなみのリーチ', pon:'水しぶきポン！', win:'湖の底へ…アガリよ' },
      { id:'mummy', lv:2, name:'マミー', emoji:'🧟', region:'エジプトのミイラ', color:'#d6b370', fx:'sand', intro:'ミイラ…ミイラ…', riichi:'包帯ほどけてリーチ！', pon:'ぐるぐるポン！', win:'千年の眠りからアガリ！' },
      { id:'rakshasa', lv:2, name:'ラクシャーサ', emoji:'👹', region:'インドの羅刹', color:'#dc2626', fx:'fire', intro:'夜の森から来たぞ', riichi:'羅刹の炎、リーチ！', pon:'ガブッとポン！', win:'ガハハ！羅刹のアガリ！' },
      // ---- Lv.3 ----
      { id:'tengu', lv:3, name:'大天狗', emoji:'👺', region:'日本の妖怪', color:'#ef4444', fx:'wind', intro:'修行が足りんな', riichi:'天狗風、リーチ！', pon:'うちわでひとあおぎ、ポン！', win:'喝ッ！天狗のアガリ！' },
      { id:'draugr', lv:3, name:'ドラウグル', emoji:'💀', region:'北欧の墓守', color:'#84cc16', fx:'dark', intro:'墓の宝を…かえせ…', riichi:'冥い墓からリーチ…', pon:'骨の手でポン…', win:'死者の宝、アガリだ…' },
      { id:'fenrir', lv:3, name:'フェンリル', emoji:'🐺', region:'北欧の大狼', color:'#60a5fa', fx:'thunder', intro:'鎖はもう切れたぞ', riichi:'月にほえる！リーチ！', pon:'かみくだいてポン！', win:'ウオオーン！アガリ！' },
      { id:'sphinx', lv:3, name:'スフィンクス', emoji:'🦁', region:'エジプトの番人', color:'#eab308', fx:'sand', intro:'なぞを解けねば通さぬ', riichi:'なぞかけリーチ', pon:'答えはポン！', win:'正解は…アガリだ！' },
      { id:'naga', lv:3, name:'ナーガ王', emoji:'🐍', region:'インドの蛇神', color:'#10b981', fx:'water', intro:'七つ首の王が相手だ', riichi:'とぐろを巻いてリーチ', pon:'シャーッ！ポン！', win:'大蛇の一撃、アガリ！' },
      { id:'wyvern', lv:3, name:'ワイバーン', emoji:'🐉', region:'ヨーロッパの飛竜', color:'#f97316', fx:'fire', intro:'空から失礼するぜ', riichi:'急降下リーチ！', pon:'わしづかみポン！', win:'火を吹くアガリだ！' },
      // ---- Lv.4 ----
      { id:'kyubi', lv:4, name:'九尾の狐タマモ', emoji:'🦊', region:'日本の大妖怪', color:'#fb923c', fx:'fire', intro:'九つの尾…数えきれるかしら？', riichi:'狐火のリーチ', pon:'化かしてポン♪', win:'コンコン…化かされたわね、アガリ' },
      { id:'timethief', lv:4, name:'時間泥棒クロック', emoji:'⏳', region:'時のはざまの盗人', color:'#a78bfa', fx:'time', intro:'キミの時間、少しもらうよ', riichi:'チクタク…リーチ', pon:'時間ごといただきポン', win:'時は止まった…アガリ' },
      { id:'ammit', lv:4, name:'アメミット', emoji:'🐊', region:'エジプトの心臓喰らい', color:'#14b8a6', fx:'sand', intro:'心臓の重さをはかってやろう', riichi:'審判のリーチ！', pon:'パクッとポン！', win:'ガブリ！天秤はかたむいた！' },
      { id:'mahisha', lv:4, name:'マヒシャースラ', emoji:'🐃', region:'インドの水牛魔王', color:'#b45309', fx:'fire', intro:'水牛の魔王、ここにあり', riichi:'大地をゆらしてリーチ！', pon:'角でつきあげポン！', win:'ブモォォ！アガリだ！' },
      { id:'jormungand', lv:4, name:'ヨルムンガンド', emoji:'🌀', region:'北欧の世界蛇', color:'#0d9488', fx:'water', intro:'世界をひとまきしてきた', riichi:'海がさけるリーチ！', pon:'大海のうねりでポン！', win:'世界蛇のアガリだ！' },
      { id:'gracia', lv:4, name:'ガラシャ', emoji:'🌸', region:'戦国の姫', color:'#e879f9', fx:'sakura', intro:'いざ、お手合わせを', riichi:'花の散るまえにリーチ', pon:'失礼、ポンいたします', win:'見事…わたくしのアガリです' },
      // ---- Lv.5 ----
      { id:'odin', lv:5, name:'オーディン', emoji:'👁️', region:'北欧の主神', color:'#fbbf24', fx:'thunder', intro:'知恵の泉の水は、苦いぞ', riichi:'グングニル、リーチ！', pon:'大鴉が見ていたぞ、ポン', win:'ヴァルハラへようこそ。アガリだ' },
      { id:'loki', lv:5, name:'ロキ', emoji:'🃏', region:'北欧のいたずら神', color:'#22c55e', fx:'trick', intro:'やあ、だまされる準備はいい？', riichi:'うそかホントか、リーチ！', pon:'ひっかかったね、ポン！', win:'アハハ！ぜーんぶ計算どおり、アガリ！' },
      { id:'enma', lv:5, name:'エンマ大王', emoji:'📜', region:'地獄の裁判官', color:'#b91c1c', fx:'fire', intro:'その打牌、すべて記録しておるぞ', riichi:'判決！リーチ！', pon:'没収！ポン！', win:'判決を言いわたす！アガリじゃ！' },
      { id:'ashura', lv:5, name:'アシュラ', emoji:'⚔️', region:'三面六臂の戦神', color:'#f43f5e', fx:'fire', intro:'六本の腕で、相手をしよう', riichi:'三面六臂、リーチ！', pon:'腕一本でポン！', win:'戦いの神のアガリ！' },
      { id:'ravana', lv:5, name:'ラーヴァナ', emoji:'👑', region:'インドの十の頭の魔王', color:'#9333ea', fx:'cosmic', intro:'十の頭がおまえを見ている', riichi:'十倍のリーチ！', pon:'十本の手でポン！', win:'魔王ランカーの勝利だ！' },
      { id:'apep', lv:5, name:'アペプ', emoji:'🌑', region:'エジプトの闇の大蛇', color:'#7c3aed', fx:'dark', intro:'太陽を飲みこみに来た', riichi:'闇がせまる…リーチ', pon:'ひと飲みポン', win:'世界は闇に…アガリ' },
      { id:'nidhogg', lv:5, name:'ニーズヘッグ', emoji:'🐲', region:'北欧の黒竜', color:'#15803d', fx:'dark', intro:'世界樹の根を、かじり終えたところだ', riichi:'黒竜のリーチ！', pon:'根こそぎポン！', win:'黒き竜のアガリだァ！' }
  ];
  // 魔物のレベル → CPUの思考（公開情報だけで判断する点はどのレベルも同じ）
  const LEVELS = {
    1: { label: 'Lv.1 やさしい', randomRate: 0.6, missRon: 0.35, noCalls: true },
    2: { label: 'Lv.2 ふつう', randomRate: 0.3, missRon: 0.1, noCalls: false },
    3: { label: 'Lv.3 ちょい強', randomRate: 0.1, missRon: 0, noCalls: false },
    4: { label: 'Lv.4 つよい', randomRate: 0, missRon: 0, noCalls: false },
    5: { label: 'Lv.5 最強王', randomRate: 0, missRon: 0, noCalls: false },
  };
  const PERSONA_NAME = { attack: '攻撃型', defense: '守備型', value: '高打点型' };
  // 魔物ごとの性格（攻撃・守備・高打点）。ボス級ほど性格がはっきり出る
  const MONSTER_PERSONA = {
    bakeneko: 'attack', karakasa: 'attack', tanuki: 'value', kappa: 'attack', kobold: 'value', scarab: 'defense',
    nekomata: 'attack', yukionna: 'defense', troll: 'attack', nix: 'defense', mummy: 'defense', rakshasa: 'attack',
    tengu: 'value', draugr: 'defense', fenrir: 'attack', sphinx: 'defense', naga: 'value', wyvern: 'attack',
    kyubi: 'value', timethief: 'defense', ammit: 'defense', mahisha: 'attack', jormungand: 'value', gracia: 'defense',
    odin: 'defense', loki: 'attack', enma: 'defense', ashura: 'attack', ravana: 'value', apep: 'value', nidhogg: 'attack',
  };

  // 魔物の肖像（絵文字＋ネオンのオーラをCanvasで描いた画像。差し替えは assets の画像を優先）
  const portraitCache = {};
  function monsterPortrait(m) {
    if (portraitCache[m.id]) return portraitCache[m.id];
    const c = document.createElement('canvas'); c.width = 300; c.height = 300;
    const x = c.getContext('2d');
    const bg = x.createLinearGradient(0, 0, 0, 300);
    bg.addColorStop(0, '#0b0a24'); bg.addColorStop(1, '#05060f');
    x.fillStyle = bg; x.fillRect(0, 0, 300, 300);
    const g = x.createRadialGradient(150, 160, 10, 150, 160, 150);
    g.addColorStop(0, m.color + 'dd'); g.addColorStop(0.5, m.color + '44'); g.addColorStop(1, m.color + '00');
    x.fillStyle = g; x.fillRect(0, 0, 300, 300);
    x.strokeStyle = m.color + '88'; x.lineWidth = 2;
    for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(0, 40 + i * 30); x.lineTo(300, 10 + i * 30); x.stroke(); }
    x.font = '170px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = m.color; x.shadowBlur = 30;
    x.fillText(m.emoji, 150, 165);
    return (portraitCache[m.id] = c.toDataURL('image/png'));
  }

  function monsterChar(m, lv) {
    const persona = MONSTER_PERSONA[m.id] || 'attack';
    return {
      id: 'm_' + m.id, monster: m, name: m.name, emoji: m.emoji, color: m.color, fx: m.fx, lv, persona,
      type: `Lv.${lv} ${PERSONA_NAME[persona]}`, region: m.region,
      portrait: null, // 描画時に monsterPortrait で作る
      lines: { start: m.intro, riichi: m.riichi, pon: m.pon, chi: m.pon, kan: m.pon, ron: m.win, tsumo: m.win, dealin: 'ぐぬぬ…やられた！' },
      voicePitch: [1.3, 1.25, 1.05, 0.95, 0.8, 0.7][lv] || 1,
    };
  }

  function pickMonsters(levels, rand = Math.random) {
    const used = new Set();
    return levels.map((lv) => {
      let pool = MONSTERS.filter((m) => m.lv === lv && !used.has(m.id));
      if (!pool.length) pool = MONSTERS.filter((m) => !used.has(m.id));
      const m = pool[Math.floor(rand() * pool.length)];
      used.add(m.id);
      return monsterChar(m, lv);
    });
  }

  /* ---------- 派手な演出（わくわく3D麻雀の演出エンジンを移植） ---------- */
  const FX_THEMES = {
    sakura: { colors: ['#fbcfe8', '#f472b6', '#fff1f2'], shape: 'petal', g: 0.05 },
    water: { colors: ['#7dd3fc', '#38bdf8', '#e0f2fe'], shape: 'circle', g: 0.14 },
    leaf: { colors: ['#84cc16', '#ca8a04', '#facc15'], shape: 'petal', g: 0.06 },
    gold: { colors: ['#fde047', '#facc15', '#fff7ed'], shape: 'star', g: 0.08 },
    sand: { colors: ['#fcd34d', '#d6b370', '#fef3c7'], shape: 'circle', g: 0.04, small: true },
    dark: { colors: ['#7c3aed', '#4c1d95', '#c4b5fd', '#22d3ee'], shape: 'circle', g: -0.05 },
    ice: { colors: ['#e0f2fe', '#bae6fd', '#ffffff'], shape: 'glyph', glyphs: ['❄', '✦', '❅'], g: 0.03 },
    rock: { colors: ['#a8a29e', '#78716c', '#e7e5e4'], shape: 'shard', g: 0.3 },
    fire: { colors: ['#f97316', '#ef4444', '#fde047'], shape: 'circle', g: -0.12 },
    wind: { colors: ['#e2e8f0', '#a7f3d0', '#ffffff'], shape: 'shard', g: 0 },
    thunder: { colors: ['#fde047', '#ffffff', '#93c5fd'], shape: 'shard', g: 0 },
    time: { colors: ['#c4b5fd', '#a78bfa', '#fef3c7'], shape: 'glyph', glyphs: ['⏳', '⌛', '✧', 'Ⅻ', 'Ⅲ'], g: 0 },
    cosmic: { colors: ['#e879f9', '#a855f7', '#fde047', '#ffffff'], shape: 'star', g: 0 },
    trick: { colors: ['#22c55e', '#facc15', '#a855f7'], shape: 'glyph', glyphs: ['?', '!', '♣', '♠'], g: 0.02 },
    neon: { colors: ['#22d3ee', '#a855f7', '#f472b6', '#ffffff'], shape: 'star', g: 0 },
  };
  const fx = { canvas: null, ctx: null, parts: [], bolts: [], rings: [], running: false, w: 0, h: 0 };
  // パーティクルはプール方式（毎フレームDOMやオブジェクトを増やさない）
  const POOL = [];
  function getPart() { return POOL.pop() || {}; }

  function initFx() {
    fx.canvas = document.getElementById('fx-canvas');
    fx.ctx = fx.canvas.getContext('2d');
    resizeFx();
    window.addEventListener('resize', resizeFx);
  }
  function resizeFx() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fx.w = window.innerWidth; fx.h = window.innerHeight;
    fx.canvas.width = fx.w * dpr; fx.canvas.height = fx.h * dpr;
    fx.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function burst(theme, n, cx, cy, power) {
    for (let i = 0; i < n; i++) {
      const p = getPart(); const a = Math.random() * 6.283; const sp = (0.3 + Math.random()) * power;
      p.x = cx; p.y = cy; p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.life = 0; p.max = 45 + Math.random() * 50;
      p.size = (theme.small ? 2 : 4) + Math.random() * (theme.small ? 3 : 8); p.rot = Math.random() * 6.28; p.vr = (Math.random() - 0.5) * 0.3;
      p.color = pick(theme.colors); p.shape = theme.shape; p.glyph = theme.glyphs ? pick(theme.glyphs) : null; p.g = theme.g;
      fx.parts.push(p);
    }
    start();
  }
  function bolts(color, n) {
    for (let b = 0; b < n; b++) {
      const pts = []; const x0 = Math.random() * fx.w; const tx = fx.w * (0.3 + Math.random() * 0.4), ty = fx.h * (0.35 + Math.random() * 0.2);
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push({ x: x0 + (tx - x0) * t + (Math.random() - 0.5) * 60, y: -10 + (ty + 10) * t }); }
      fx.bolts.push({ pts, life: 0, max: 14 + b * 3, color });
    }
    start();
  }
  function ring(color, cx, cy, maxR, delay) { fx.rings.push({ x: cx, y: cy, r: 10, maxR, life: -delay, max: 40, color }); start(); }
  function start() { if (!fx.running) { fx.running = true; requestAnimationFrame(loop); } }
  function loop() {
    const ctx = fx.ctx; ctx.clearRect(0, 0, fx.w, fx.h); ctx.globalCompositeOperation = 'lighter';
    fx.rings = fx.rings.filter((r) => {
      r.life++; if (r.life < 0) return true;
      const t = r.life / r.max; const rad = r.r + (r.maxR - r.r) * (1 - Math.pow(1 - t, 3));
      ctx.globalAlpha = Math.max(0, 1 - t); ctx.strokeStyle = r.color; ctx.lineWidth = 14 * (1 - t) + 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, 6.283); ctx.stroke();
      return r.life < r.max;
    });
    fx.bolts = fx.bolts.filter((b) => {
      b.life++;
      ctx.globalAlpha = (b.life % 4 < 2 ? 1 : 0.5) * Math.max(0, 1 - b.life / b.max);
      ctx.strokeStyle = '#fff'; ctx.shadowColor = b.color; ctx.shadowBlur = 22; ctx.lineWidth = 4;
      ctx.beginPath(); b.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
      ctx.shadowBlur = 0;
      return b.life < b.max;
    });
    const keep = [];
    for (const p of fx.parts) {
      p.life++; p.vx *= 0.97; p.vy = p.vy * 0.97 + p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      const a = Math.max(0, 1 - p.life / p.max);
      ctx.globalAlpha = a; ctx.fillStyle = p.color; ctx.strokeStyle = p.color;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      if (p.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, p.size * (0.6 + a * 0.6), 0, 6.283); ctx.fill(); }
      else if (p.shape === 'petal') { ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, 6.283); ctx.fill(); }
      else if (p.shape === 'shard') { ctx.rotate(-p.rot + Math.atan2(p.vy, p.vx)); ctx.lineWidth = Math.max(1.5, p.size / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-p.size * 3, 0); ctx.stroke(); }
      else if (p.shape === 'star') { const s = p.size; ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * .25, -s * .25); ctx.lineTo(s, 0); ctx.lineTo(s * .25, s * .25); ctx.lineTo(0, s); ctx.lineTo(-s * .25, s * .25); ctx.lineTo(-s, 0); ctx.lineTo(-s * .25, -s * .25); ctx.closePath(); ctx.fill(); }
      else if (p.shape === 'glyph') { ctx.font = `900 ${Math.round(p.size * 2.4)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.glyph, 0, 0); }
      ctx.restore();
      if (p.life < p.max && p.y < fx.h + 60 && p.y > -80) keep.push(p); else POOL.push(p);
    }
    fx.parts = keep;
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (fx.parts.length || fx.bolts.length || fx.rings.length) requestAnimationFrame(loop);
    else { fx.running = false; ctx.clearRect(0, 0, fx.w, fx.h); }
  }

  const ACTION_TEXT = { pon: 'ポン！', chi: 'チー！', kan: 'カン！', riichi: 'リーチ！', ron: 'ロン！', tsumo: 'ツモ！' };
  let hideTimer = null;
  // ポン/チー/カン＜リーチ＜ロン・ツモ の順に激しく
  function actionFx(ch, action, avatarSrc) {
    const power = action === 'riichi' ? 2 : (action === 'ron' || action === 'tsumo') ? 3 : 1;
    const dur = [0, 1.1, 1.5, 2.0][power];
    const theme = FX_THEMES[ch.fx] || FX_THEMES.neon;
    const ov = document.getElementById('mcut');
    ov.style.setProperty('--fx', ch.color); ov.style.setProperty('--dur', dur + 's');
    ov.classList.toggle('big', power === 3);
    const av = document.getElementById('mcut-av');
    av.style.backgroundImage = `url("${avatarSrc}")`;
    document.getElementById('mcut-name').textContent = ch.region ? `${ch.name}（${ch.region}）` : ch.name;
    document.getElementById('mcut-act').textContent = ACTION_TEXT[action];
    document.getElementById('mcut-line').textContent = ch.lines && ch.lines[action] ? `「${ch.lines[action]}」` : '';
    ov.classList.remove('hide');
    for (const id of ['mcut-band', 'mcut-av', 'mcut-act']) { const el = document.getElementById(id); el.classList.remove('play'); void el.offsetWidth; el.classList.add('play'); }
    const fl = document.getElementById('mcut-flash');
    fl.style.background = power === 3 ? '#fff' : ch.color;
    fl.classList.remove('play'); if (power >= 2) { void fl.offsetWidth; fl.classList.add('play'); }
    clearTimeout(hideTimer); hideTimer = setTimeout(() => ov.classList.add('hide'), dur * 1000);
    const cx = fx.w / 2, cy = fx.h * 0.4;
    burst(theme, [0, 60, 130, 220][power], cx, cy, [0, 7, 10, 14][power]);
    if (power >= 2) bolts(ch.color, power === 3 ? 5 : 3);
    if (power === 3) {
      for (let i = 0; i < 3; i++) ring(i === 1 ? '#fff' : ch.color, cx, cy, Math.max(fx.w, fx.h) * 0.8, i * 8);
      setTimeout(() => burst(theme, 100, fx.w * 0.2, fx.h * 0.3, 11), 260);
      setTimeout(() => burst(theme, 100, fx.w * 0.8, fx.h * 0.3, 11), 480);
    } else if (power === 2) ring(ch.color, cx, cy, Math.max(fx.w, fx.h) * 0.6, 0);
    const st = document.getElementById('viewport');
    st.classList.remove('shake-s', 'shake-m', 'shake-l'); void st.offsetWidth; st.classList.add(['', 'shake-s', 'shake-m', 'shake-l'][power]);
    if (navigator.vibrate) { try { navigator.vibrate([[0], [30], [50, 30, 70], [110, 50, 180]][power]); } catch (e) {} }
    return dur;
  }

  /* ---------- ひよこ先生（本物のシャンテン数・待ち・受け入れで解説） ---------- */
  function tutorAdvice(game, teacher) {
    const R = window.MJRules;
    const p = game.players[0];
    const view = game.view(0);
    const meldN = p.melds.length;
    const c = R.countsOf(p.hand);
    const out = { text: '', target: '', recommend: null };
    const yakuTarget = () => {
      const all = c.slice(); p.melds.forEach((m) => m.tiles.forEach((id) => all[R.kindOf(id)]++));
      const yh = [31, 32, 33, 27 + game.roundWind, 27 + p.wind].find((k) => all[k] >= 2);
      if (yh != null) return `役牌（${R.kindName(yh)}）`;
      const suit = [0, 0, 0]; let honors = 0, yao = 0;
      for (let k = 0; k < 34; k++) { if (k < 27) suit[Math.floor(k / 9)] += all[k]; else honors += all[k]; if (R.isYaochu(k)) yao += all[k]; }
      const dom = Math.max(...suit);
      if (dom + honors >= 10) return `混一色（${['萬子', '筒子', '索子'][suit.indexOf(dom)]}）`;
      if (yao <= 3) return '断么九（2〜8だけ）';
      return meldN === 0 ? '立直（門前でテンパイ）' : '役牌・断么九';
    };
    out.target = yakuTarget();
    if (p.hand.length % 3 === 2) {
      // 自分の手番：おすすめ打牌
      const opts = game.selfOptions ? null : null;
      const best = teacher.chooseDiscard(view, p.hand.slice().filter((id) => !(p.kuikae || []).includes(R.kindOf(id))));
      out.recommend = best.id;
      const rest = c.slice(); rest[best.k]--;
      const sh = R.shanten(rest, meldN);
      const vis = window.MJVisibleCounts(view);
      const uk = teacher.ukeire(rest, meldN, sh, vis);
      const name = R.kindName(best.k);
      if (sh <= 0) {
        const own = rest.slice(); p.melds.forEach((m) => m.tiles.forEach((id) => own[R.kindOf(id)]++));
        const waits = R.waitsOf(rest, meldN, own);
        out.text = `「${name}」をポイすればテンパイピヨ！待ちは ${waits.map(R.kindName).join('・')}。` + (meldN === 0 && !p.riichi ? '『リーチ』ボタンも押せるピヨ！' : '');
      } else {
        out.text = `「${name}」をポイすると、テンパイまであと${sh}手（${sh}シャンテン）。手が進む牌は残り${uk}枚ピヨ！`;
      }
    } else {
      const sh = R.shanten(c, meldN);
      if (sh <= 0) {
        const waits = game.waitsFor(0);
        out.text = game.isFuriten(0, waits) ? 'フリテン中ピヨ…ロンはできないから、自分でツモるのを待つピヨ！' : `テンパイ中！ ${waits.map(R.kindName).join('・')} が出たらロン、引いたらツモピヨ！`;
      } else out.text = `相手の番ピヨ。いまテンパイまであと${sh}手。ねらい目は${out.target}ピヨ！`;
    }
    return out;
  }

  function callAdvice(opts) {
    const R = window.MJRules;
    const k = R.kindOf(opts.tile);
    if (opts.ron) return `ピヨッ！「${R.kindName(k)}」でアガれるピヨ！今すぐ『ロン』を押すピヨ！`;
    if (opts.pon.length && k >= 31) return `「${R.kindName(k)}」は3枚そろうと役になるピヨ！『ポン』がおすすめ！`;
    if (opts.pon.length || opts.chi.length) return `鳴けるけど、鳴くと『リーチ』ができなくなるピヨ。迷ったら『パス』でもOK！`;
    return '';
  }

  window.NeonModes = { MONSTERS, LEVELS, PERSONA_NAME, monsterPortrait, monsterChar, pickMonsters, initFx, actionFx, tutorAdvice, callAdvice };
})();
