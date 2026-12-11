# Gewinnen（ゲヴィネン）

ブラウザで遊べる立体ボードゲームです。相手陣営の宝を奪うか、相手の駒を宝だけにすると勝利します。

## 遊ぶ

`index.html` をブラウザで開くだけで遊べます。インストールやビルドは不要です。

- CPU対戦、同じ端末での2人対戦
- Three.jsによる地上＋空中3段の立体盤、平面表示への切り替え
- 右ドラッグで視点回転、ホイールでズーム（タッチ操作にも対応）
- 空中の駒を全段表示し、駒名と地上への補助線で位置を確認
- 駒を選んで移動候補をクリックして移動。輪の内側や周囲を含むマス全体で判定し、別の段の候補も直接選べます。
- 移動・攻撃・罠・回復、初期配置と魔力配分の設定
- ブラウザへの対局の自動保存
- 画面内の「遊び方」でルールと操作を確認

資料で数値が定義されていない部分は、ゲーム内「このHTML版の対局設定」に記載した取り決めを使用します。

距離は`横の差 + 縦の差 + 段差`です。同じ段の斜め隣は縦1＋横1で距離2、上下は1段につき距離1を使います。移動・射程・護衛・回復に共通の数え方を使用します。

宝は通常攻撃や罠では破壊されません。宝を直接取得する操作は未実装です。現在は、相手の宝以外の駒をすべて取ることで勝利できます。

## GitHub Pages

GitHubの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** に設定します。
`main` へのpush、またはActionsの「Deploy GitHub Pages」を手動実行すると公開されます。

公開先：<https://friver1985.github.io/Gewinnen/>

## 検証

UIはAppleの[Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)の情報階層・タイポグラフィ・操作の一貫性を参考にしています。紺・金・羊皮紙色と明朝体の見出しでファンタジーの雰囲気を維持し、操作部は読みやすいシステムフォントと44px以上の押下領域を基本としています。画面幅・文字の拡大・コントラストと動きの設定に対応するスタイルは`ui.css`にまとめています。

ローカルで3D表示を使う場合は `python -m http.server 8765` などでHTTPサーバーを起動し、`http://localhost:8765` を開きます。HTMLを直接開いた場合やWebGL非対応環境ではSVG表示を使用します。

Node.js 20以降で `node --test tests/game.test.cjs` を実行します。
GitHub Actionsでもゲームの基本動作を検証してから公開します。

Three.js 0.160.1とOrbitControlsを`vendor/`に同梱しています。ライセンスは`vendor/THREE-LICENSE.txt`に記載しています。
