# AIカメラ（物）

<img src="src/gui/lib/libraries/extensions/entry/entry-icon.svg" width="300" alt="AIカメラ（物） のアイコン">

カメラにうつった犬・猫・コップなどの **物** を見つけられる [Xcratch](https://xcratch.github.io/) の拡張機能です。
Google の [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/guide) を使って、80 種類の物がうつったことに気づいたり、その場所や大きさをステージの座標で調べたりできます。

顔・体・手の動きを調べたいときは、別の拡張機能「[AIカメラ（顔）](https://asondemita.github.io/xcx-ai-face/)」「[AIカメラ（体）](https://asondemita.github.io/xcx-ai-body/)」「[AIカメラ（手）](https://asondemita.github.io/xcx-ai-hand/)」を使ってください。

## 使い方（Xcratch への入れ方）

1. [Xcratch エディタ](https://xcratch.github.io/editor) を開く
2. 「新しいプロジェクト」をクリックする
3. 左下の「拡張機能を追加」ボタンを押す
4. 「拡張機能を読み込む」を選ぶ
5. 入力欄に、次の URL を貼り付ける

   ```
   https://asondemita.github.io/xcx-ai-object/dist/aiObject.mjs
   ```

   <input type="button" value="URL をコピー" onclick="navigator.clipboard.writeText('https://asondemita.github.io/xcx-ai-object/dist/aiObject.mjs');this.value='コピーしました'">

6. 「OK」を押すと、「AIカメラ（物）」のブロックが使えるようになります

カメラを使うので、ブラウザが「カメラの使用を許可しますか？」と聞いてきたら「許可」を選んでください。

> ℹ️ **カメラの映像のあつかいについて**
> - カメラの映像は、使っているパソコンやタブレットのブラウザの中だけで調べます。映像や検出した結果がサーバに送信されることはありません。
> - 検出を始めるときに、検出用のプログラム（約 15MB）とモデル（約 7MB）を取りよせます。そのためインターネットにつながっている必要があります。
> - 取りよせる先は、この拡張機能を置いているのと同じサイト（`asondemita.github.io`）だけです。ほかのサイト（CDN など）は使いません。
> - MediaPipe には、使われ方の統計（機能の種類・処理時間など。映像は含みません）を Google に送るしくみがありますが、この拡張機能では取りのぞいてあります。

## できること（ブロック一覧）

**ビデオ**

| ブロック | 説明 |
|---|---|
| <img src="images/blocks/videoToggle.png" width="180" style="max-width:none" alt="ビデオを [入] にする"> | 「入」／「切」／「左右反転」。「入」は鏡のようにうつります |
| <img src="images/blocks/setVideoTransparency.png" width="211" style="max-width:none" alt="ビデオの透明度を [50] にする"> | 0 でくっきり、100 でとうめい |

**みつける**

| ブロック | 説明 |
|---|---|
| <img src="images/blocks/startDetection.png" width="152" style="max-width:none" alt="物をみつけはじめる"> | はじめて使うときはモデルを取りよせるので、少し時間がかかります。ビデオが「切」のときは自動で「入」になります |
| <img src="images/blocks/stopDetection.png" width="173" style="max-width:none" alt="物をみつけるのをやめる"> | 物をみつけるのをやめて、わくを消します。ビデオはそのままです |
| <img src="images/blocks/setLandmarksVisible.png" width="185" style="max-width:none" alt="みつけたわくを [隠す]"> | 「隠す」／「表示する」。「物をみつけはじめる」を実行すると、見つけた物を囲む四角いわくと名前が、何もしなくてもステージに重なります。じゃまなときは「隠す」で消せます |

**物**（人・犬・猫など 80 種類）

| ブロック | 説明 |
|---|---|
| <img src="images/blocks/whenObjectFound.png" width="186" style="max-width:none" alt="[人] がみつかったとき"> | 選んだ物がカメラにうつったときに動きます。物はメニューから選びます（最初は「人」になっています） |
| <img src="images/blocks/isObjectFound.png" width="183" style="max-width:none" alt="[人] がみつかった"> | 選んだ物が今うつっているかどうか。「もし」や「〜まで待つ」に入れて使います。「ではない」と組み合わせると「猫がいない」も調べられます |
| <img src="images/blocks/objectValue.png" width="179" style="max-width:none" alt="[人] の [x座標]"> | 選んだ物の x座標・y座標・幅・高さ。座標は、物を囲む四角のまん中の場所です。幅と高さはステージ上の大きさで、ステージいっぱいなら幅 480・高さ 360 になります |

### 見分けられる 80 種類

全部の種類を合わせて、同時に 10 個まで見つけられます。
見分けられるのは次の 80 種類です。犬の種類（柴犬など）までは見分けられません。

> 人・犬・猫・鳥・馬・羊・牛・ゾウ・クマ・シマウマ・キリン・ぬいぐるみのクマ・コップ・ボトル・ワイングラス・おわん・フォーク・ナイフ・スプーン・バナナ・りんご・オレンジ・ブロッコリー・にんじん・サンドイッチ・ホットドッグ・ピザ・ドーナツ・ケーキ・本・はさみ・時計・花びん・歯ブラシ・ドライヤー・スマートフォン・ノートパソコン・キーボード・マウス・リモコン・テレビ・リュックサック・ハンドバッグ・スーツケース・かさ・ネクタイ・いす・ソファ・ベッド・テーブル・鉢植え・トイレ・流し台・冷蔵庫・電子レンジ・オーブン・トースター・ボール・フリスビー・たこ（空にあげる）・野球のバット・野球のグローブ・テニスラケット・スケートボード・サーフボード・スキー板・スノーボード・自転車・オートバイ・車・バス・トラック・電車・飛行機・船・信号機・止まれの標識・消火栓・パーキングメーター・ベンチ

### おぼえておくこと

- 同じ物がいくつもうつっているとき、ブロックはいつも **1 番目（ステージのいちばん左）** の物を調べます。
- 見つかっていないとき、座標や大きさのブロックは空になります。空のまま「x座標を ( ) にする」に入れると 0 になるので、「( ) がみつかった」で確かめてから使います。
- あまり確かでない物（確からしさが半分より低いもの）は、見つからなかったことにします。小さくうつった物や、暗いところの物は見つけにくくなります。
- みつけたわくは、スプライトより後ろ、ビデオより手前に描かれます。
- 赤い停止ボタンを押すと、みつけるのも止まります（ビデオはそのままです）。もう一度使うときは「物をみつけはじめる」を実行します。

### サンプルプログラム（人についてくる星）

物をみつけはじめて、スプライト（星）を「人」のまん中に動かしつづけます。人が見つからない間は、スプライトを隠します。
カメラの前にはかならず人がいるので、道具がなくてもためせます。みつけたわくは最初から表示されるので、表示するブロックは入れていません。

<img src="images/sample.png" width="527" alt="🏁 が押されたとき / 物をみつけはじめる / ずっと { もし ＜[人] がみつかった＞ なら { 表示する / x座標を ([人] の [x座標])、y座標を ([人] の [y座標]) にする } でなければ { 隠す } }">

- [このサンプルを Xcratch で開く](https://xcratch.github.io/editor/#https://asondemita.github.io/xcx-ai-object/projects/object-tracking.sb3)（拡張機能も一緒に読みこまれます。🏁 を押して、カメラを許可してください）
- ファイルは [projects/object-tracking.sb3](projects/object-tracking.sb3) です。

<iframe src="https://xcratch.github.io/editor/player#https://asondemita.github.io/xcx-ai-object/projects/object-tracking.sb3" width="540px" height="460px" allow="camera"></iframe>

「人」を「コップ」や「本」に変えて、カメラの前でコップや本を動かしてみましょう。「みつけたわくを [隠す]」を足すと、星だけが動いて見えます。

## うまく動かないとき

- **「みつかった」がずっと false のまま**
  - 「物をみつけはじめる」を実行しましたか。このブロックを実行するまで、何もみつけません。
  - 最初の 1 回は、プログラムとモデル（合わせて約 22MB）を読みこむので、数十秒かかることがあります。教室でいっせいに始めると、もっと時間がかかります。
  - 赤い停止ボタンを押したあとは、もう一度「物をみつけはじめる」を実行します。
  - メニューで選んだ物が、カメラにはっきりうつっていますか。小さくうつった物や、暗いところの物は見つけにくくなります。
- **カメラの映像が出ない**
  - ブラウザのアドレスバーにあるカメラのマークから、カメラを「許可」にして、ページを読みこみ直します。
  - ほかのタブやアプリ（ビデオ通話など）がカメラを使っていたら、そちらを閉じます。
- **しばらく待っても動かない**
  - ページを読みこみ直して、もう一度ためします。
  - 学校のネットワークでは、フィルタリングでプログラムやモデルが止められていることがあります。この拡張機能のプログラムとモデルは、すべて `asondemita.github.io` から読みこみます。このサイトが開けるか、先生に確かめてもらってください。

## 開発者向け

### 必要なものをインストール

```sh
npm install
```

### 開発環境の準備

`scratch-vm` のフォルダを指定して実行します（`src/vm/extension-support` と `src/vm/util` へのリンクを作ります）。

```sh
npm run setup-dev -- ../scratch/scratch-vm
```

### ビルド（モジュールにまとめる）

```sh
npm run build      # 1回だけビルド
npm run watch      # 変更を見張って自動でビルド
```

### テスト

```sh
npm run test
```

### WASM とモデル（同梱しているもの）

学校のフィルタリングで CDN が止められても動くように、検出に使うファイルはすべて `dist/` に入れてあり、拡張機能のモジュールと同じ場所から読みこみます。

| 場所 | 中身 |
|---|---|
| `dist/tasks-vision-{バージョン}/wasm/` | `@mediapipe/tasks-vision` の WASM（`node_modules` からのコピー、約 29MB） |
| `dist/models/efficientdet_lite0.tflite` | 物の検出モデル（EfficientDet-Lite0、約 7MB。リポジトリに入れてあります） |

```sh
npm run bundle-assets   # WASM をコピーし、モデルがあることを確かめる
```

モジュールを `https://…/dist/aiObject.mjs` や `https://…/dist/1.2.3/aiObject.mjs` から読みこむと、その `dist/` の中を見に行きます。`dist/` のない場所から読みこんだときは、公開先（`asondemita.github.io`）のものを使います。

### MediaPipe の利用統計の送信を取りのぞいている

`@mediapipe/tasks-vision` は、検出を始めると使われ方の統計（タスクの種類・動作モード・OS の種類・処理時間。映像はふくみません）をためて、1 分ごとに Google のサーバへ送ろうとします。
この拡張機能は同じサイトのほかには何も送らない約束なので、`scripts/rollup.config.mjs` の `noUsageLogging` で、ビルドのときに統計をためる部分と送る部分を止めています。ライブラリの中身が変わって取りのぞけなくなったときは、ビルドが失敗します。ビルド結果にほかのサイトの URL が残っていないことは、テストでも確かめています。

### MediaPipe のバージョンを上げるとき

`@mediapipe/tasks-vision` の JavaScript は `dist/aiObject.mjs` にまとめてあり、WASM は同じバージョンのものを `dist/tasks-vision-{バージョン}/wasm/` から読みこみます。
`package.json` のバージョンと、`src/vm/extensions/block/index.js` の `TASKS_VISION_VERSION` を同じ値にそろえ、`npm run bundle-assets` を実行してください（そろっていないとき、WASM が足りないときはテストが失敗します）。
古いバージョンの WASM のフォルダは、前の版のモジュール（`dist/{バージョン}/`）が使うので消さないでください。

### サンプルプログラムを作り直すとき

`projects/object-tracking.sb3` は `python3 scripts/make-sample-project.py` で作っています。ブロックの名前を変えたときは作り直してください（サンプルが今のブロックだけを使っているかは、テストで確かめています）。

### ブロックの画像を作り直すとき

`images/` にあるブロックの画像は `npm run capture-blocks` で作っています（Google Chrome が必要です）。ヘッドレスの Chrome で Xcratch のエディタを開き、手元の `dist/` と `projects/` を読みこませて、ブロックを 1 つずつ切り出します。ブロックの名前やサンプルプログラムを変えたときは、`npm run build` のあとに作り直して、README の `<img>` も出力された行に合わせて直してください。

`images/ogp.png` は、ページを共有したときに出る画像（og:image）です。拡張機能のアイコン（`entry-icon.svg`）を 1200×744 の PNG にしたもので、`_config.yml` で指定しています。アイコンを変えたときは、この PNG も作り直してください。

### バージョンアップと公開

`npm version patch`（または `minor` / `major`）でバージョンを上げると、ビルド・`dist/{バージョン}/` の作成・`dist/versions.json` の更新・コミット・タグ付けが自動で行われます。
そのあとタグ（`vX.Y.Z`）を push すると、GitHub Actions が `dist/`・`projects/`・`images/`・`README.md`・拡張機能のアイコン（`entry-icon.svg`）を GitHub Pages に公開します。

```sh
git push origin main
git push origin vX.Y.Z
```

## ライセンスと出典

- [MediaPipe](https://github.com/google-ai-edge/mediapipe)（Apache License 2.0）の `@mediapipe/tasks-vision` と、Google が公開している物の検出モデル（EfficientDet-Lite0）を使っています。WASM とモデルは `dist/` に同梱して再配布しています。
- MediaPipe は Google LLC の商標です。この拡張機能は Google が作ったものではありません。

## ホームページ

[https://asondemita.github.io/xcx-ai-object/](https://asondemita.github.io/xcx-ai-object/)
