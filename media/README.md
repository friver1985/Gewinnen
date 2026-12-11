# 開発ポスト用動画

開発ポストに添付する縦長動画は `gewinnen-play-demo-portrait.mp4` です。12.2秒、1080×1920、30fpsの無音H.264動画です。

`gewinnen-play-demo.mp4`は旧横長版です。

白黒の駒を初期配置から34回動かして準備した、中盤の局面から始まります。白の剣が0.24秒で上昇し、1.12秒で空中の敵を攻撃します。カメラが回り込み、黒の弓が反撃したあと、白の護衛が黒の宝をE1からE4まで運びます。10秒から同じ盤面上に「WIN」が現れます。手順と手番終了のタイミングは撮影用に指定しています。

ヘッドレスChromeでゲーム本体のルール、Three.jsの盤、攻撃と勝利の描画を使用しています。撮影時は駒名を隠し、カメラが行動する駒を追います。`recording/verification-portrait.json` に各操作の時刻、護衛、最終勝利判定を保存しています。カメラと手順は `recording/promo.mjs` で調整できます。

再生成にはWindows版Chrome、Playwright Core 1.56.1、FFmpegが必要です。Playwright Coreは`.video-tools/pw/package`、FFmpegの実行ファイルパスは環境変数`PROMO_FFMPEG`で指定します。ルートで`node scripts/render-promo.cjs`を実行します。
