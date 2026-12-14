# NEON RIICHI（ネオン立直麻雀）— Day127

CPU3人と打つ、東1局一本勝負の日本式リーチ麻雀（ブラウザ版）。

## 遊び方
- `index.html` をブラウザで開く（`fc-ios-controller.js/.css` と同じフォルダに置く）。
  ※ 共通部品はESモジュールのため、`file://` で開くと一部（キーボード操作・共通タッチガード）は代替処理で動きます。完全な動作は GitHub Pages か `python3 -m http.server` で。
- iPhoneは横向き。牌をタップで選択→もう一度タップ（または上スワイプ）で捨てる。
- PC：←→で選択／Z・Spaceで捨てる／Xで取消／Pで一時停止。

## フォルダ構成
| パス | 内容 |
|---|---|
| `index.html` | 完成版（画像・ボイス埋め込み済みの1ページ） |
| `fc-ios-controller.js/.css` | 共通部品（GitHub-game 313-day085 の正本コピー） |
| `src/rules.js` | 判定エンジン：シャンテン・和了形・役・符・点数（DOM非依存） |
| `src/game.js` | 対局進行：配牌・ツモ・鳴き・槓・リーチ・フリテン・流局（DOM非依存） |
| `src/ai.js` | CPU3人の個性AI（公開情報のみで判断） |
| `src/ui.js` `src/style.css` `src/index.template.html` | 画面・操作・音声 |
| `assets/chars/*.webp` | キャラ画像13枚（Codex生成、表情4種×3人＋あなた） |
| `assets/voices/*.mp3` | VOICEVOXボイス33本 |
| `tests/test.js` | 検証（`node tests/test.js`） |
| `build.py` | `python3 build.py` → `dist/index.html` を作り直す |
| `SPEC.md` | 仕様・採用ルール・受入条件 |

## 検証結果（2026-12-14）
- `node tests/test.js`：24 ok / 0 fail（300局全自動で牌数保存・点数合計・和了の正当性、代表点数、フリテン）
- `_tools/controller-audit.mjs`：17/17、`_tools/game-harness.sh`：PASS
- iPhone横 844×390／PC 1366×768 のスクリーンショットで表示確認、タップ操作で4局を通し確認
- 未確認：iPhone実機での音声・操作（ブラウザのエミュレーションのみ）

## ボイス差し替え
`window.NEON_ASSETS.voices["neon_<キャラID>_<セリフ>"]` を差し替える（キャラID：player / hikaru / soichiro / mira）。
素材がないセリフは端末の日本語読み上げで代用します。

クレジット：VOICEVOX:春日部つむぎ／VOICEVOX:麒ヶ島宗麟／VOICEVOX:No.7／VOICEVOX:剣崎雌雄
