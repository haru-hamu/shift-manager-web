# シフト管理 Web版 v2（2026年7月）

飲食店のアルバイト先のシフト管理を、**スマホのブラウザで使うWebアプリ**として作り直した版です（下の表のA-2）。
希望の提出（○出れる／△調整OK／×予定あり）から、締切後の自動作成、店長による調整、急な欠員の募集までを扱い、**費用がかからない構成**で動くように作りました。

> 現在は運用を停止しています。画面の画像は、すべてダミーのデータで撮ったものです。

## ストーリー

- **きっかけ**：A-1のLINE版は、遅さと通知の上限で続けられなかった。
- **困りごと**：スプレッドシートを毎回全部読むので遅く、LINEの通知は無料で送れる数に上限がある。
- **作ったもの**：データベース（Supabase）とブラウザの通知（Web Push）に置き換え、費用をかけずに動くWebアプリとして作り直した。
- **作ってみて**：技術の問題は解けた。最終的には店に導入してもらうことも考えたが、自分が辞めたあとも回せる形にはできないと判断し、見送った。

## シリーズの中での位置づけ

自分の働いているアルバイト先で運用するならどうするかを構想して、3つ作りました。**シフト提出型のシフト管理（作り直しを含めて2つ）と、固定シフトのアルバイト用の代行表（1つ）**です。時期の順ではなく、この2本に分けて読むとつながりが分かります。

```
シフト提出型   A-1 LINE版（3月） ── 遅さ・通知の上限 ──▶ A-2 Web版（7月）で作り直し
固定シフト     B   代行表（4月）    A-1のように作り込まず、要る機能だけに絞った
```

このリポジトリは **A-2** です。

| | リポジトリ | シフトの形 | 時期 | ひとことで |
|---|---|---|---|---|
| A-1 | [line-shift-manager](https://github.com/haru-hamu/line-shift-manager) | シフト提出型 | 2026年3月 | LINEで全部やる。機能を作り込んだ |
| **A-2** | **shift-manager-web（ここ）** | シフト提出型（A-1と同じ店） | 2026年7月 | A-1でつまずいた「遅さ」と「通知の上限」を解消して作り直した |
| B | [shift-cover-board](https://github.com/haru-hamu/shift-cover-board) | 固定シフト | 2026年4月 | 代行の募集と応募だけを1枚で見せる |

## A-1から何を変えたか

| A-1でつまずいたこと | 原因 | A-2での解決 |
|---|---|---|
| 画面を開くたびに遅くなる | スプレッドシートを毎回全行読んでいた | 本物のデータベース（Supabase / Postgres）に置き換え、必要な行だけ読む |
| 通知を無料で送り切れない | LINEのプッシュ通知には、無料で送れる数に月ごとの上限がある | ブラウザのWeb Push（無料で、月ごとの上限がない）に置き換え |
| LINEの外では使えない | LIFFに依存していた | 店舗コード・スタッフコード・4桁のPINでログインする普通のWebアプリにした |

あわせて、A-1では「出られる日時」を出すだけだった希望を、**○出れる／△出れるけど調整OK／×予定あり**の3つにしました。△の人は自動では割り当てず、人が足りない日にだけ店長が声をかける、という使い分けができます。

## 画面

スタッフ側

| ログイン | 希望の提出 | 日付を選んで入力 | 自分のシフト | 急募への応募 | 通知の設定 |
|---|---|---|---|---|---|
| <img src="docs/images/web_01_login.png" width="130"> | <img src="docs/images/web_11_availability_collect.png" width="130"> | <img src="docs/images/web_12_availability_pick.png" width="130"> | <img src="docs/images/web_03_shifts.png" width="130"> | <img src="docs/images/web_04_urgent.png" width="130"> | <img src="docs/images/web_05_settings.png" width="130"> |

店長側

| 自動作成の結果（時間バー） | 同じ結果をリストで調整 | 提出期間 | 必要な人数 | スタッフ管理 | 急募と催促 |
|---|---|---|---|---|---|
| <img src="docs/images/web_06_generate.png" width="130"> | <img src="docs/images/web_13_generate_list.png" width="130"> | <img src="docs/images/web_07_periods.png" width="130"> | <img src="docs/images/web_08_requirements.png" width="130"> | <img src="docs/images/web_09_staff.png" width="130"> | <img src="docs/images/web_10_admin_urgent.png" width="130"> |

- 「自動作成の結果」は、`src/lib/shifts/generate.ts` の自動作成をダミーの希望で実際に動かした結果です。人が足りない枠には「あと2人 — △の人に連絡」と出て、そこからPush通知を送れます。
- 公開後の期間（変更可能期間）は、スタッフ側の希望の画面にも「店長に伝わり、調整されることがある」と表示されます（<img src="docs/images/web_02_availability.png" width="60" align="top">）。

## 仕組み

```mermaid
flowchart LR
  S["スタッフ<br>（スマホのブラウザ）"] --> N["Next.js<br>画面とAPI（Vercel）"]
  A["店長<br>（スマホ・PC）"] --> N
  N <-->|"サーバー側だけで接続"| DB[("Supabase<br>Postgres")]
  N -->|"Web Push<br>公開・催促・急募"| S
  C["Vercel Cron<br>毎日9:00"] -->|"締切・期限の処理"| N
```

- ログイン：PINはbcryptで保存し、ログイン状態は署名つきのCookie（jose）で持つ。`/staff` と `/admin` は `src/proxy.ts` で保護する。
- データベースのキーはサーバー側だけで使い、ブラウザには渡さない（`src/lib/supabase/server.ts`）。
- 締切の処理は、毎日のCronに加えて、誰かがページを開いたときにも走る（`syncPeriods`）。Cronが動かなかった日も取りこぼさない。

---

## セットアップ手順（初回）

### 1. アカウント作成（ブラウザで手動）
- [Supabase](https://supabase.com/) にGitHubログインで登録し、新規プロジェクトを作成
- [Vercel](https://vercel.com/) にGitHubログインで登録

### 2. DBスキーマ適用
Supabaseダッシュボード > SQL Editor で以下を**番号順に**貼り付けて実行。

1. [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) — 初期スキーマ
2. [`supabase/migrations/0002_periods_and_kinds.sql`](supabase/migrations/0002_periods_and_kinds.sql) — 提出期間ワークフロー＋希望3状態（○△×）

> 0001 適用済みの既存環境は 0002 だけ実行すればよい。

### 3. 環境変数
`.env.example` をコピーして `.env.local` を作り、値を埋める:

```bash
cp .env.example .env.local
```

- `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`:
  Supabase > Project Settings > API から取得
- VAPID鍵を生成して設定:
  ```bash
  npm run gen-vapid
  ```
  出力された Public Key を `NEXT_PUBLIC_VAPID_PUBLIC_KEY`、Private Key を `VAPID_PRIVATE_KEY` に設定
- `VAPID_SUBJECT`: `mailto:あなたのメール`
- `SESSION_SECRET`: ランダムな長い文字列（例: `openssl rand -base64 48`）

### 4. デモデータ投入
```bash
npm run seed
```
ログイン情報:
- 店舗コード: `DEMO01`
- 管理者: スタッフコード `001` / PIN `1234`
- スタッフ: `002`（緊急通知ON） / `003`（緊急OFF・希望未提出） / PIN `1234`

### 5. ローカル起動
```bash
npm run dev
```
http://localhost:3000 を開く。

### 6. Vercelへデプロイ
- このリポジトリをGitHubにpush
- VercelでGitHubリポジトリをImport
- Vercelのプロジェクト設定 > Environment Variables に、`.env.local` と同じ変数をすべて登録
- デプロイ

> **Push通知の注意**: iOSのSafariは iOS 16.4+ かつ「ホーム画面に追加」しないと通知を受け取れない。
> Android/デスクトップChromeは通常のタブで通知許可すれば動く。ローカルの `localhost` は
> Chromeなら通知テスト可、ただし本番相当の確認はHTTPSのVercel URLで行うこと。

## 運用フロー（提出期間ワークフロー）

1. **店長**: 「提出期間」で範囲（来月1か月／前半1〜15／後半16〜末／カスタム）と締切・変更可能期限を決めて作成
2. **スタッフ**: カレンダーで日付をタップし、○出れる／△出れるけど調整OK／×予定あり ＋時間帯を提出（締切3日前・1日前に未提出者へ自動リマインド）
3. **自動**: 締切が過ぎると自動でシフトが組まれて公開され、全員にPush通知が届く（△の人は自動では割り当てない）
4. **変更可能期間**: スタッフは希望を修正でき、店長はタイムライン（時間バー）を見ながら調整。人が足りない日は「△の人に連絡」でPush送信
5. **自動確定**: 変更可能期限を過ぎると自動で確定。店長は印刷ビューからシフト表を印刷して掲示。以降の急な欠員は「急募」機能で対応

締切処理はアクセス時の遅延実行に加え、Vercel Cron（`vercel.json` → `/api/cron/daily`、毎日9:00 JST）でも走る。
Vercel の環境変数に `CRON_SECRET` を登録すること。

## 動作確認（デモ）
1. `001`(管理者)でログイン → 「必要人数」で毎週のテンプレを設定
2. `002`で希望シフトを提出＋「設定」で通知を許可
3. 管理者で「シフト生成」→ 割当結果を確認（必要人数どおりに充足/不足が分かれる）
4. 管理者「緊急枠」で募集作成 → `002`だけに通知（`003`には届かない）
5. `002`が応募 → 管理者が承認 → `002`の「自分のシフト」に反映
6. 管理者「緊急枠」でリマインド送信 → 希望未提出の `003` だけに届く

## 主要ディレクトリ
```
src/
├── app/            画面 + APIルート
│   ├── login/      ログイン
│   ├── staff/      スタッフ用（希望提出・自分のシフト・緊急枠・設定）
│   ├── admin/      管理者用（生成・必要人数・緊急枠・スタッフ）
│   └── api/        APIルート
├── lib/
│   ├── auth/       PIN(bcrypt) + セッション(jose署名Cookie)
│   ├── supabase/   service roleクライアント（サーバー専用）
│   ├── push/       Web Push送信
│   └── shifts/     自動生成アルゴリズム（純粋関数）
└── proxy.ts        /staff・/admin の保護（旧middleware）
supabase/migrations/0001_init.sql   DBスキーマ
scripts/seed.ts                     デモデータ投入
```

## npm スクリプト
| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発サーバー |
| `npm run build` | 本番ビルド |
| `npm run seed` | デモデータ投入 |
| `npm run gen-vapid` | VAPID鍵の生成 |
