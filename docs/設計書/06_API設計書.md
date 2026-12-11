# API設計書

| 項目 | 内容 |
|---|---|
| システム名 | Artリーブ |
| 文書番号 | C101-06 |
| 版 | ver1.0 |
| 関連文書 | 04_テーブル設計書、01_基本設計書 |

---

## 1. 概要

Next.jsのRoute Handlersで提供するREST APIを定義する。画面からの更新はServer Actionsも使うが、Server Actionsは本書のAPIと同じドメイン層サービスを呼ぶため、入力・出力・エラーの仕様は本書に従う。

---

## 2. 共通仕様

### 2.1 基本事項

| 項目 | 内容 |
|---|---|
| ベースURL | `https://<ドメイン>/api/v1` |
| 形式 | JSON（UTF-8）。画像アップロードのみ`multipart/form-data` |
| 認証 | Auth.jsのセッションCookie。「認証」欄が○のAPIは未ログイン時に401 |
| 認可 | 他ユーザーのデータを指定した場合は存在しないものとして404を返す |
| 日時 | ISO 8601（UTC）例：`2026-10-07T03:05:00Z` |
| ID | UUID文字列 |
| 命名 | JSONのキーはキャメルケース（例：`storyOrder`） |

### 2.2 ページング

一覧APIは`?page=1&perPage=30`（perPage上限100）を受け付け、次の形式で返す。

```json
{
  "items": [],
  "page": 1,
  "perPage": 30,
  "total": 128
}
```

### 2.3 ステータスコード

| コード | 意味 |
|---|---|
| 200 | 成功（取得・更新） |
| 201 | 作成成功 |
| 204 | 成功（削除。本文なし） |
| 400 | 入力検証エラー |
| 401 | 未ログイン |
| 404 | 対象が存在しない（他ユーザーのデータを含む） |
| 409 | 一意制約違反、子を持つ用語の削除など競合 |
| 413 | ファイルサイズ超過 |
| 415 | 対応していないファイル形式 |
| 429 | リクエスト回数制限超過（ログイン・再設定） |
| 500 | サーバー内部エラー |

### 2.4 エラーレスポンス

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "入力内容に誤りがあります",
    "details": [
      { "field": "name", "message": "100文字以内で入力してください" }
    ]
  }
}
```

| code | 対応ステータス |
|---|---|
| VALIDATION_ERROR | 400 |
| UNAUTHORIZED | 401 |
| NOT_FOUND | 404 |
| CONFLICT | 409 |
| FILE_TOO_LARGE | 413 |
| UNSUPPORTED_MEDIA_TYPE | 415 |
| RATE_LIMITED | 429 |
| INTERNAL_ERROR | 500 |

---

## 3. API一覧

| No | メソッド | パス | 概要 | 機能 | 認証 |
|---|---|---|---|---|---|
| A01 | POST | /auth/signup | 新規登録 | F-01 | |
| A02 | POST | /api/auth/callback/credentials ※ | ログイン（Auth.js標準） | F-01 | |
| A03 | POST | /api/auth/signout ※ | ログアウト（Auth.js標準） | F-01 | ○ |
| A04 | POST | /auth/password-reset/request | 再設定メール送信 | F-01 | |
| A05 | POST | /auth/password-reset/confirm | 新パスワード設定 | F-01 | |
| C01 | GET | /characters | キャラクター一覧・検索 | F-02、F-04 | ○ |
| C02 | POST | /characters | キャラクター作成 | F-02 | ○ |
| C03 | GET | /characters/{id} | キャラクター詳細 | F-02 | ○ |
| C04 | PATCH | /characters/{id} | キャラクター更新 | F-02 | ○ |
| C05 | DELETE | /characters/{id} | キャラクター削除 | F-02 | ○ |
| C06 | GET | /characters/{id}/reference | サイドバー用資料一式 | F-08 | ○ |
| T01 | GET | /tags | タグ一覧 | F-03 | ○ |
| T02 | POST | /tags | タグ作成 | F-03 | ○ |
| T03 | PATCH | /tags/{id} | タグ更新 | F-03 | ○ |
| T04 | DELETE | /tags/{id} | タグ削除 | F-03 | ○ |
| W01 | GET | /terms | 用語ツリー取得 | F-05 | ○ |
| W02 | POST | /terms | 用語作成 | F-05 | ○ |
| W03 | GET | /terms/{id} | 用語詳細 | F-05 | ○ |
| W04 | PATCH | /terms/{id} | 用語更新（親・並び順変更を含む） | F-05 | ○ |
| W05 | DELETE | /terms/{id} | 用語削除 | F-05 | ○ |
| J01 | GET | /journey | 絵の軌跡（描いた日の順のイラスト一覧） | F-06 | ○ |
| R01 | GET | /relationship-map | 相関図データ（ノード＋エッジ） | F-07 | ○ |
| R02 | POST | /relationships | 関係の追加 | F-07 | ○ |
| R03 | PATCH | /relationships/{id} | 関係の更新 | F-07 | ○ |
| R04 | DELETE | /relationships/{id} | 関係の削除 | F-07 | ○ |
| R05 | PUT | /relationship-map/positions | ノード位置の保存 | F-07 | ○ |
| I01 | GET | /characters/{id}/illustrations | イラスト一覧 | F-09 | ○ |
| I02 | POST | /characters/{id}/illustrations | イラストアップロード | F-09 | ○ |
| I03 | PATCH | /illustrations/{id} | ラベル・キャプション・並び順の更新 | F-09 | ○ |
| I04 | PUT | /illustrations/{id}/file | 画像の差し替え | F-09 | ○ |
| I05 | DELETE | /illustrations/{id} | イラスト削除 | F-09 | ○ |
| I06 | GET | /illustrations/{id}/file | 画像ファイル取得 | F-09 | ○ |
| P01 | GET | /characters/{id}/palette-colors | パレット取得 | F-10 | ○ |
| P02 | POST | /characters/{id}/palette-colors | 色の追加 | F-10 | ○ |
| P03 | PATCH | /palette-colors/{id} | 色の更新 | F-10 | ○ |
| P04 | DELETE | /palette-colors/{id} | 色の削除 | F-10 | ○ |
| P05 | PUT | /characters/{id}/palette-colors/order | 並び順の一括更新 | F-10 | ○ |
| B01 | GET | /boards | 資料ボード一覧（?characterId=） | F-11 | ○ |
| B02 | POST | /boards | ボード作成 | F-11 | ○ |
| B03 | GET | /boards/{id} | ボード取得（貼ったものすべて） | F-11 | ○ |
| B04 | PATCH | /boards/{id} | 名前・紐づくキャラの変更 | F-11 | ○ |
| B05 | DELETE | /boards/{id} | ボード削除 | F-11 | ○ |
| B06 | POST | /boards/{id}/items | 付箋・リンクを貼る | F-11 | ○ |
| B07 | POST | /boards/{id}/images | 画像を貼る（multipart） | F-11 | ○ |
| B08 | PUT／DELETE | /boards/{id}/characters/{characterId} | キャラを紐づける／外す | F-11 | ○ |
| B09 | PATCH | /board-items/{id} | 移動・大きさ・回転・重なり順・中身の変更 | F-11 | ○ |
| B10 | DELETE | /board-items/{id} | 貼ったものの削除 | F-11 | ○ |
| B11 | GET | /board-items/{id}/file | 貼った画像の取得（?size=thumb／display） | F-11 | ○ |
| S01 | GET | /settings | ユーザー設定取得 | F-12 | ○ |
| S02 | PATCH | /settings | ユーザー設定更新 | F-12 | ○ |
| H01 | GET | /histories | 変更履歴一覧 | F-13 | ○ |
| H02 | GET | /histories/{id} | 履歴詳細（差分） | F-13 | ○ |
| H03 | POST | /histories/{id}/restore | この時点の内容に戻す | F-13 | ○ |
| X01 | POST | /exports | PDF／画像の書き出し | F-14 | ○ |
| O01 | GET | /public-settings | 公開設定取得（将来） | F-15 | ○ |
| O02 | PUT | /public-settings | 公開設定更新（将来） | F-15 | ○ |
| O03 | GET | /public/{slug} | 公開ページデータ（将来） | F-15 | |
| O04 | POST | /public/{slug}/unlock | 限定公開のパスワード認証（将来） | F-15 | |
| Q01 | POST | /consistency-checks | 矛盾チェック実行（自作のルールで即時）（将来） | F-16 | ○ |
| Q02 | GET | /consistency-checks/{id} | 矛盾チェック結果取得（将来） | F-16 | ○ |
| Z01 | GET | /health | 稼働確認（外部監視用） | — | |

※A02・A03はAuth.jsが提供するエンドポイントのため`/api/v1`の外にある。

---

## 4. API詳細

### 4.1 認証（F-01）

#### A01 POST /auth/signup

リクエスト
```json
{ "email": "user@example.com", "password": "********", "displayName": "あかや" }
```

| 項目 | 必須 | 検証 |
|---|---|---|
| email | ○ | メール形式、255文字以内、未登録であること（登録済みなら409） |
| password | ○ | 8〜72文字、英字と数字を各1文字以上 |
| displayName | ○ | 1〜50文字 |

レスポンス 201
```json
{ "id": "6f1c...", "email": "user@example.com", "displayName": "あかや" }
```
作成と同時に`user_settings`（theme=light）を作成し、ログイン状態にする。

#### A04 POST /auth/password-reset/request

リクエスト：`{ "email": "user@example.com" }`
レスポンス 200：`{ "ok": true }`
- メールアドレスが未登録でも同じレスポンスを返す（登録有無を外部に知らせないため）。
- 同一メールアドレスへの送信は10分に1回まで。超えた場合も200を返し、送信しない。

#### A05 POST /auth/password-reset/confirm

リクエスト：`{ "token": "<メール内のトークン>", "password": "********" }`
レスポンス 200：`{ "ok": true }`
- トークンが無効・期限切れ・使用済みの場合は400。成功時にトークンを使用済みにする。

---

### 4.2 キャラクター（F-02、F-04、F-08）

#### C01 GET /characters

| クエリ | 説明 |
|---|---|
| q | 名前・プロフィール文の部分一致 |
| tagIds | タグIDのカンマ区切り。指定したすべてのタグを持つキャラ（AND） |
| species | 種族の完全一致 |
| faction | 所属陣営の完全一致 |
| sort | `updatedAt`（既定）／`name`／`createdAt` |
| page、perPage | ページング |

レスポンス 200
```json
{
  "items": [
    {
      "id": "c1...",
      "name": "リリア",
      "species": "エルフ",
      "faction": "白銀騎士団",
      "thumbnailUrl": "/api/v1/illustrations/i1.../file?size=thumb",
      "tags": [{ "id": "t1...", "name": "主人公" }],
      "updatedAt": "2026-10-07T03:05:00Z"
    }
  ],
  "page": 1, "perPage": 30, "total": 12
}
```

#### C02 POST /characters

リクエスト
```json
{
  "name": "リリア",
  "nameKana": "りりあ",
  "personality": "負けず嫌いだが面倒見がよい",
  "age": "17",
  "species": "エルフ",
  "faction": "白銀騎士団",
  "profile": "……",
  "tagIds": ["t1..."],
  "termIds": ["w1..."]
}
```
- `name`のみ必須。各項目の桁数はテーブル設計書T04に従う。
- 作成と同時に`change_histories`へ`action=create`を記録する。

レスポンス 201：C03と同じ形式

#### C03 GET /characters/{id}

レスポンス 200
```json
{
  "id": "c1...",
  "name": "リリア",
  "nameKana": "りりあ",
  "personality": "……",
  "age": "17",
  "species": "エルフ",
  "faction": "白銀騎士団",
  "profile": "……",
  "mainIllustrationId": "i1...",
  "tags": [{ "id": "t1...", "name": "主人公" }],
  "terms": [{ "id": "w1...", "name": "白銀騎士団" }],
  "illustrations": [
    { "id": "i1...", "kindLabel": "立ち絵", "caption": null,
      "thumbUrl": "...?size=thumb", "displayUrl": "...?size=display" }
  ],
  "paletteColors": [{ "id": "p1...", "name": "髪", "hex": "#C9D6FF", "usage": "hair" }],
  "hasMannequin": true,
  "createdAt": "...", "updatedAt": "..."
}
```

#### C04 PATCH /characters/{id}

変更する項目だけを送る。`tagIds`・`termIds`を送った場合は紐づけをその内容で置き換える。`mainIllustrationId`には自分のキャラクターのイラストのみ指定可。
変更前後の内容を`change_histories`へ`action=update`で記録する。

#### C05 DELETE /characters/{id}

レスポンス 204。イラスト・パレット・関係・紐づけ（資料ボードとの紐づけを含む。ボード自体は残る）はカスケード削除される。イラストの実ファイルは削除処理の後にストレージから削除する。削除前の内容（関連データ含む）を`action=delete`で記録する。

#### C06 GET /characters/{id}/reference

サイドバー（F-08）表示用に、必要な情報だけをまとめて返す。

```json
{
  "id": "c1...",
  "name": "リリア",
  "costumes": [
    { "illustrationId": "i2...", "kindLabel": "衣装違い", "caption": "騎士団の正装",
      "displayUrl": "...?size=display" }
  ],
  "paletteColors": [{ "name": "髪", "hex": "#C9D6FF", "usage": "hair" }],
  "boards": [{ "id": "b1...", "name": "リリアの資料" }]
}
```
呼び出し時に`user_settings.sidebar_character_id`を更新し、次回サイドバーを開いたときに同じキャラを表示する。

---

### 4.3 タグ（F-03）

| API | リクエスト | 補足 |
|---|---|---|
| T01 GET /tags | `?category=` | 各タグの使用キャラ数（`characterCount`）を含めて返す |
| T02 POST /tags | `{ "name": "主人公", "category": "役割" }` | 同名タグがあれば409 |
| T03 PATCH /tags/{id} | `{ "name": "…", "category": "…" }` | 同名タグがあれば409 |
| T04 DELETE /tags/{id} | — | 204。キャラクターからの紐づけも解除される |

---

### 4.4 世界観・用語集（F-05）

#### W01 GET /terms

ツリー構造で返す。
```json
{
  "items": [
    { "id": "w1...", "name": "アルディア王国", "sortOrder": 0, "children": [
      { "id": "w2...", "name": "王都セレス", "sortOrder": 0, "children": [] }
    ]}
  ]
}
```

#### W02 POST /terms ／ W04 PATCH /terms/{id}

```json
{ "name": "王都セレス", "description": "……", "parentId": "w1...", "sortOrder": 0, "characterIds": ["c1..."] }
```
- `parentId`に自分自身や自分の子孫を指定した場合は400（循環防止）。

#### W03 GET /terms/{id}

用語の内容に加え、`parent`（パンくず表示用の祖先一覧）、`children`、`characters`（関連キャラ）を返す。

#### W05 DELETE /terms/{id}

子用語がある場合は409（`message`：「下の階層に用語があるため削除できません」）。

---

### 4.5 絵の軌跡（F-06）

#### J01 GET /journey

| クエリ | 説明 |
|---|---|
| order | `asc`（古い順、既定）／`desc`（新しい順） |
| characterId | このキャラの絵だけ |

```json
{ "items": [
  { "id": "i1...", "date": "2026-10-20", "dated": true, "drawnOn": "2026-10-20", "note": "……",
    "kindLabel": "立ち絵", "thumbUrl": "...", "displayUrl": "...", "width": 832, "height": 1216,
    "character": { "id": "c1...", "name": "キャラクター01" } }
] }
```
`date` は並べるのに使う日（描いた日、空ならアップロード日〈日本時間〉）。描いた日・意識したことの変更は I03 PATCH `/illustrations/{id}` に `drawnOn`（YYYY-MM-DD または null。未来の日付は不可）、`note`（2000文字まで）を送る。

---

### 4.6 相関図（F-07）

#### R01 GET /relationship-map

| クエリ | 説明 |
|---|---|
| tagId | このタグのキャラだけを表示（省略時は全キャラ） |

```json
{
  "nodes": [
    { "id": "c1...", "name": "キャラクター01", "thumbnailUrl": "...", "position": { "x": 120, "y": 80 } },
    { "id": "c2...", "name": "キャラクター02", "thumbnailUrl": null, "position": null }
  ],
  "edges": [
    { "id": "r1...", "from": "c1...", "to": "c2...", "relationType": "rival",
      "label": "ライバル", "isBidirectional": true, "note": null }
  ]
}
```
`position`がnullのノードは画面側で自動レイアウトする。`edges`は、表示しているキャラどうしの関係だけを返す。`relationType`は family／friend／lover／rival／enemy／other。

#### R02 POST /relationships

```json
{ "fromCharacterId": "c1...", "toCharacterId": "c2...", "relationType": "rival",
  "label": "ライバル", "isBidirectional": true, "note": "" }
```
`label`は1〜50文字、`note`は2000文字まで。起点と終点が同じなら400、自分のキャラでなければ400、同じ組み合わせ・同じラベルの関係があれば409。成功は201で、R01のedgeと同じ形を返す。

#### R03 PATCH /relationships/{id}

R02の`relationType`／`label`／`isBidirectional`／`note`のうち変えるものだけを送る（空のときは400）。起点・終点は変えられない。他人の関係は404、ラベルがぶつかれば409。

#### R04 DELETE /relationships/{id}

関係（糸）を削除する。204。他人の関係は404。

#### R05 PUT /relationship-map/positions

```json
{ "positions": [ { "characterId": "c1...", "x": 120, "y": 80 } ] }
```
ドラッグを離したとき・「きれいに並べる」のときに送る（1〜500件、座標は整数に丸める。変更履歴には記録しない）。204。自分のキャラでなければ400。

---

### 4.7 イラスト（F-09）

#### I02 POST /characters/{id}/illustrations

`multipart/form-data`

| 項目 | 必須 | 説明 |
|---|---|---|
| file | ○ | PNG／JPEG／WebP、20MBまで。複数送信可（最大10枚） |
| kindLabel | ○ | 例：立ち絵／表情差分／衣装違い |
| caption | | 200文字以内 |

処理：形式判定 → 原本保存 → 表示用（長辺1600px）とサムネイル（長辺400px）をWebPで生成 → DB登録。キャラにメインイラストがなければ最初の1枚を自動で設定する。

レスポンス 201：作成したイラストの配列

#### I04 PUT /illustrations/{id}/file

差し替える画像を`file`として送る。3種類のファイルを作り直し、古いファイルは削除する。

#### I06 GET /illustrations/{id}/file

| クエリ | 説明 |
|---|---|
| size | `thumb`／`display`（既定）／`original` |

画像バイナリを返す。`Cache-Control: private, max-age=86400`。ログインユーザー本人のイラストのみ取得可（将来の公開モードでは公開中のものも可）。

---

### 4.8 カラーパレット（F-10）

| API | リクエスト例 | 補足 |
|---|---|---|
| P02 POST | `{ "name": "瞳", "hex": "#4A7BD0", "usage": "eye" }` | hexは`#RRGGBB`形式 |
| P03 PATCH | `{ "hex": "#3F6FC4" }` | |
| P05 PUT order | `{ "ids": ["p3...", "p1...", "p2..."] }` | 配列の順で`sort_order`を振り直す |

---

### 4.9 資料ボード（F-11）

#### B02 POST /boards

`{ "name": "制服まわり", "characterIds": ["c1..."] }` 名前は1〜100文字。キャラは自分のものだけ（違えば400）。レスポンス 201（B03と同じ形）。

#### B03 GET /boards/{id}

```json
{
  "id": "b1...", "name": "制服まわり", "updatedAt": "2026-12-07T02:00:00Z",
  "counts": { "image": 2, "note": 3, "link": 1 },
  "characters": [{ "id": "c1...", "name": "リリア", "thumbnailUrl": "..." }],
  "items": [
    { "id": "t1...", "kind": "note", "x": 470, "y": 60, "width": 200, "height": 180,
      "rotation": -2.1, "z": 3, "color": "pink", "text": "リボンは赤", "url": null, "title": null,
      "thumbUrl": null, "displayUrl": null }
  ]
}
```
`items` は重なり順（z の小さい順）。B01 は各ボードを `items` の代わりに `preview`（同じ内容）で返す。

#### B06 POST /boards/{id}/items

| kind | 項目 |
|---|---|
| note | x, y, width, height, rotation, color（pink／cyan／orange／lime／lilac）, text（2000文字まで） |
| link | x, y, width, height, rotation, url（http(s)のみ、2000文字まで）, title（200文字まで） |

座標は−20000〜20000、幅・高さは40〜4000。いちばん手前（z＝最大＋1）に置く。リンク先のページはサーバーから取りに行かない（SSRF対策）。

#### B07 POST /boards/{id}/images

multipart/form-data。`file`（複数可、10枚・各20MBまで、PNG／JPEG／WebP）、`x`・`y`（置く位置）。表示用（長辺1600px）とサムネイル（長辺400px）をWebPで保存し、写真の縁つきで幅280pxに並べる。

#### B09 PATCH /board-items/{id}

`x`、`y`、`width`、`height`、`rotation`、`order`（front＝いちばん手前／back＝いちばん奥）、`color`・`text`（付箋）、`title`・`url`（リンク）、`text`（画像のメモ）のうち変えるものだけ送る。種類に合わない項目は無視する。画面では、ドラッグを終えたときに1回だけ送る。

---

### 4.10 設定（F-12）

S02 PATCH /settings：`{ "theme": "light" }` 値は light（黄色ポップ、標準）／dark（深緑のフィルム）。

---

### 4.11 変更履歴（F-13）

#### H01 GET /histories

| クエリ | 説明 |
|---|---|
| targetType、targetId | 特定のデータの履歴だけを表示 |
| page、perPage | ページング |

```json
{
  "items": [
    { "id": "h1...", "targetType": "character", "targetId": "c1...", "targetLabel": "リリア",
      "action": "update", "changedFields": ["personality", "age"], "changedAt": "..." }
  ],
  "page": 1, "perPage": 30, "total": 54
}
```

#### H02 GET /histories/{id}

```json
{
  "id": "h1...",
  "targetType": "character",
  "targetLabel": "リリア",
  "action": "update",
  "changedAt": "...",
  "diff": [
    { "field": "age", "label": "年齢", "before": "16", "after": "17" },
    { "field": "personality", "label": "性格",
      "before": "負けず嫌い", "after": "負けず嫌いだが面倒見がよい",
      "segments": [
        { "type": "equal", "text": "負けず嫌い" },
        { "type": "added", "text": "だが面倒見がよい" }
      ] }
  ]
}
```
長文の項目は`segments`で文字単位の差分を返し、画面でハイライト表示する。

#### H03 POST /histories/{id}/restore

指定した履歴の「変更前」の状態に戻す（削除の履歴なら削除前の状態で再作成する）。復元自体も`action=restore`として新しい履歴に記録する。
- 復元先のキャラクターが既に削除されている等、関連データが欠けている場合は409を返す。

---

### 4.12 書き出し（F-14）

#### X01 POST /exports

```json
{ "characterIds": ["c1...", "c2..."], "format": "pdf", "include": ["profile", "illustrations", "palette"] }
```

| 項目 | 説明 |
|---|---|
| format | `pdf`（全員を1ファイルにまとめる）／`png`（1キャラ1枚、複数ならZIP） |
| include | 書き出す項目。省略時は全項目 |

レスポンス 200：ファイル本体（`Content-Disposition: attachment`）。1回の上限は20キャラ。

---

### 4.13 公開共有（F-15、将来）

| API | 内容 |
|---|---|
| O02 PUT /public-settings | `{ "slug": "my-world", "visibility": "limited", "password": "****" }`。slugが他ユーザーと重複すれば409 |
| O03 GET /public/{slug} | private→404、limited→未認証なら401、public→公開用データを返す（編集用の情報は含めない） |
| O04 POST /public/{slug}/unlock | `{ "password": "****" }` 正しければ閲覧用Cookieを発行。5回失敗で15分ロック |

### 4.14 矛盾検知（F-16、将来）

自作のルールチェックだけで行い、その場で結果を返す。外部のサービスには何も送らず、AIも使わない。

#### Q01 POST /consistency-checks

リクエスト：`{ "targetType": "character", "targetId": "c1..." }`（targetTypeは character／term）

レスポンス：201。`status: "completed"`と指摘の一覧を返す

```json
{
  "id": "q1...",
  "status": "completed",
  "findings": [
    {
      "ruleId": "R-02",
      "severity": "warning",
      "message": "プロフィールでは「青い瞳」ですが、カラーパレットの瞳の色（#C03A3A）は赤系です",
      "target": { "type": "character", "id": "c1...", "field": "profile" },
      "evidence": { "type": "palette_color", "id": "p2...", "label": "瞳" }
    }
  ]
}
```

#### Q02 GET /consistency-checks/{id}

過去に実行したチェックの`status`（completed／failed）と`findings`を返す。

---

### 4.15 稼働確認

Z01 GET /health：DB接続を確認し、正常なら200 `{ "status": "ok" }`、異常なら503。外部監視サービス（UptimeRobot）から5分ごとに呼ばれる。
