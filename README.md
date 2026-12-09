# Sweepdle — Daily Minesweeper

ビルド不要（HTML / CSS / JS のみ）で **GitHub Pages** にそのまま公開できる、モダンな Web 版マインスイーパーです。

## 主な特徴
- **No-Guess（運ゲー排除）モード**: 論理ソルバー（基本制約＋集合包含推論）により、推測なしで解ける盤面を生成します。
- **デイリーチャレンジ（Wordle 式）**: 日付シードから毎日世界共通の盤面（12×12 / No-Guess 保証）を生成。連続クリア日数（Streak）を記録します。
- **Chording（コード操作）**: 開いた数字マスをクリックすると、周囲の旗数が揃っていれば残りのマスを一括オープンできます。
- **コンボ＆サウンド演出**: テンポよく連続オープンするとコンボが繋がり、Web Audio API によるペンタトニック音階とエフェクトが盛り上がります。
- **1回限定スキャナー ＆ ✨Pure Clear バッジ**: 指定した 3×3 エリアの地雷を自動検知できるお助けツール。使わずにクリアすると `Pure Clear` バッジを獲得できます。
- **3BV ＆ 効率（IOE）ランク評価**: 盤面の最小必要手数（3BV）と効率（IOE）から S / A / B / C ランクを自動評価します。
- **Wordle 風シェア機能**: 絵文字グリッド・タイム・ランク・コンボ数を含む結果テキストをワンクリックでコピーできます。

## GitHub Pages での公開方法
1. このリポジトリを GitHub に push します。
2. リポジトリの **Settings → Pages** を開きます。
3. **Build and deployment** の Source を `Deploy from a branch` にし、ブランチを `main`（フォルダは `/ (root)`）に設定して保存します。
4. 数分後に `https://<ユーザー名>.github.io/sweepdle/` で公開されます。

## ファイル構成
- `index.html` — アプリ本体・モーダル UI
- `css/style.css` — ダーク / ライトテーマ、レスポンシブ盤面、アニメーション
- `js/prng.js` — デイリー用の決定論的 PRNG・日付ユーティリティ
- `js/solver.js` — 盤面生成・No-Guess 論理ソルバー・3BV 計算エンジン
- `js/sound.js` — Web Audio API シンセ効果音
- `js/storage.js` — `localStorage` での統計・ベストタイム・設定保存
- `js/share.js` — 3BV / IOE ランク評価・Wordle 風シェアテキスト生成
- `js/game.js` — ゲーム進行・Chording・コンボ・スキャナー制御
