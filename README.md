# Gewinnen（ゲヴィネン）

ブラウザで遊べる立体ボードゲームです。相手陣営の宝を奪うと勝利します。

## 遊ぶ

`index.html` をブラウザで開くだけで遊べます。インストールやビルドは不要です。

- CPU対戦、同じ端末での2人対戦
- 地上＋空中3段の立体盤、平面表示への切り替え
- 移動・攻撃・罠・回復、初期配置と魔力配分の設定
- ブラウザへの対局の自動保存
- 画面内の「遊び方」でルールと操作を確認

資料で数値が定義されていない部分は、ゲーム内「このHTML版の対局設定」に記載した取り決めを使用します。

## GitHub Pages

GitHubの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** に設定します。
`main` へのpush、またはActionsの「Deploy GitHub Pages」を手動実行すると公開されます。

公開先：<https://friver1985.github.io/Gewinnen/>

## 検証

Node.js 20以降で `node --test tests/game.test.cjs` を実行します。
GitHub Actionsでもゲームの基本動作を検証してから公開します。
