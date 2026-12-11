# 開発ポスト用動画

`gewinnen-play-demo.mp4`：20秒、1280×720、30fps、H.264／yuv420p、音声なし。X投稿への添付用です。

実際のゲーム処理とThree.js描画コードから、画面操作を使わずヘッドレスChromeで生成しています。上昇・回転の後、宝の取得を見せる別の局面へ切り替わります。後半の局面も初期配置から合法な操作で準備していますが、準備中の黒は手番をパスしているため、対局全編の録画ではなく操作デモです。

`recording/verification.json`に移動内容と最終勝利判定を保存しています。描画用ページと字幕は`recording/promo.html`・`recording/promo.mjs`、生成処理は`../scripts/render-promo.cjs`です。公開ゲーム本体には変更を加えていません。

再生成にはWindows版Chrome、Playwright Core 1.56.1、FFmpegが必要です。Playwright Coreは`.video-tools/pw/package`、FFmpegの実行ファイルパスは環境変数`PROMO_FFMPEG`で指定します。ルートで`node scripts/render-promo.cjs`を実行します。
