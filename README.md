# IdeaStock 💡

日常のひらめきを **声やテキストで即ストック** し、AIによる自動整形・既存ラベルの優先提案で心地よく見返せる Android 向けアイデア管理アプリ（Expo / React Native + TypeScript）です。

## 主な機能

1. **クイックキャプチャ体験（片手操作最優先）**
   - 画面下部のフローティングドックに大きな **「声でメモ」** ボタンと **「テキスト入力」** ボタンを常時配置。
   - マイクボタンを押すと即座に録音・文字起こしが始まり、話し終えると自動でタイトル要約・フィラー除去・ラベル提案が行われ、**ワンタップで確定保存**できます。
   - テキスト入力は「そのまま即保存」と「AI整形＆ラベル提案」を用途に応じて選択可能。
2. **プロンプトエンジニアリング & モック対応（`src/prompts/ideaParserPrompt.ts`）**
   - 既存ラベル一覧をコンテキストとしてAIに渡し、**可能な限り既存ラベルを再利用**しつつ、必要に応じて新規ラベルを提案。
   - 「えーと」「あー」「あのー」などの音声フィラーや重複表現を自然に整形。
   - APIキー未設定でも高精度なローカル日本語モックパーサー & モック音声ストリーミングで即動作確認可能。
3. **ラベル管理 & 絞り込み**
   - 1つのアイデアに複数ラベルを付与可能。
   - ラベル管理ボトムシートで **作成・名称変更・10色のパステルカラー変更・削除** を完結。
   - ホーム上部の横スクロールフィルタチップでワンタップ絞り込み、タイトル・本文・ラベル横断のリアルタイム検索にも対応。
4. **オフラインファースト + クラウド同期対応設計（`src/storage/ideaRepository.ts`）**
   - `AsyncStorage` によりオフラインでも高速動作。
   - 全レコードに `syncStatus` / `version` / `updatedAt` / `deletedAt` を保持し、将来的なクラウド同期（Supabase / Firebase / 独自API）へそのまま接続可能。
5. **ライト＆ダークモード対応**
   - 白基調＋爽やかなブルー＆ティール、パステルカラーラベルを採用し、ダークモードも端末設定連動＋ワンタップ切替に対応。

---

## ディレクトリ構成

```text
idea_stock/
├── App.tsx                                 # アプリルート（SafeArea・テーマ管理）
├── app.json                                # Expo設定・Android権限（RECORD_AUDIO等）
├── package.json
├── tsconfig.json
├── .env.example                            # 環境変数テンプレート
└── src/
    ├── types/idea.ts                       # ドメイン型定義（同期メタデータ込み）
    ├── theme/colors.ts                     # ライト/ダーク配色 & 10色パステルパレット
    ├── utils/idAndDate.ts                  # ID生成 & 日本語相対日時フォーマット
    ├── storage/
    │   ├── seedData.ts                     # 初回起動用サンプルデータ
    │   └── ideaRepository.ts               # AsyncStorage永続化 & 同期差分ペイロード生成
    ├── prompts/
    │   └── ideaParserPrompt.ts             # システムプロンプト & 構造化JSONスキーマ
    ├── services/
    │   ├── aiParserService.ts              # Gemini API / Proxy / Mock 自動切替クライアント
    │   ├── mockParser.ts                   # ローカル日本語フィラー除去・ラベル提案モック
    │   └── speechService.ts                # Androidネイティブ / Web / モック音声認識アダプタ
    ├── components/
    │   ├── LabelBadge.tsx                  # パステルラベルバッジ
    │   ├── IdeaCard.tsx                    # アイデアカード
    │   ├── IdeaQuickCaptureSheet.tsx       # 音声・テキスト即登録 & 保存候補確認シート
    │   ├── IdeaDetailSheet.tsx             # 詳細編集・AI再整形・アーカイブ・完全削除シート
    │   └── LabelManagerSheet.tsx           # ラベル作成・名前/色変更・削除シート
    └── screens/
        └── HomeScreen.tsx                  # ホーム画面（検索・フィルタ・一覧・下部ドック）
```

---

## セットアップ & 起動手順

### 1. 依存パッケージのインストール（WSL / Node.js 18+）

```bash
cd idea_stock
npm install
```

### 2. 環境変数の設定（任意）

APIキーなしでもモックモードですぐに動作します。実AI（Gemini API）を使う場合のみ `.env` を作成してください：

```bash
cp .env.example .env
# .env の EXPO_PUBLIC_GEMINI_API_KEY にご自身のキーを設定
```

### 3. 起動方法

#### パターン A: Expo Go で手軽に動作確認（モック音声＋AI/モック整形）
```bash
npx expo start
```
表示される QR コードを Android の **Expo Go** アプリでスキャンして起動します。  
（※ Expo Go にはカスタムネイティブ音声モジュールが含まれないため、音声入力は自動で「モック音声デモ」に切り替わります）

#### パターン B: Android 実機 / エミュレータでネイティブ音声認識を動かす（推奨・Development Build）
`expo-speech-recognition` の Android ネイティブ音声認識（`ja-JP`）を有効にするには Development Build を使用します：

```bash
npx expo prebuild --platform android
npx expo run:android
```

#### パターン C: ブラウザで素早く確認する（Chrome の Web Speech API 対応）
```bash
npx expo start --web
```

### 4. 型チェック & 本番Webアプリビルド
```bash
npm run typecheck
npm run build:web
```
ビルドされた静的Webアプリ一式は `dist/` に出力されます。

---

## GitHub 登録 & GitHub Pages で HTTPS Webアプリとして公開する

このリポジトリには自動デプロイ用ワークフロー（`.github/workflows/deploy-pages.yml`）が含まれています。

1. GitHub 上で空のリポジトリ（例: `ideastock`）を作成する
2. WSL の `~/workplace/ideastock` で初回コミット＆プッシュする
   ```bash
   git init -b main
   git add .
   git commit -m "Initial commit: IdeaStock web & mobile app"
   git remote add origin https://github.com/<あなたのユーザー名>/ideastock.git
   git push -u origin main
   ```
3. GitHub リポジトリの **Settings > Pages > Build and deployment > Source** を **`GitHub Actions`** に変更する
4. 数分で **`https://<あなたのユーザー名>.github.io/ideastock/`** に HTTPS の Webアプリが公開され、スマホ（Android Chrome / iPhone Safari）のブラウザからそのまま利用・ホーム画面追加できます。

---

## Supabase クラウド同期のセットアップ（PC・スマホ共通リスト）

Row Level Security（RLS）により、ログインした本人のデータだけが安全に同期されます。

1. [Supabase](https://supabase.com/) で無料プロジェクトを作成
2. 左メニュー **SQL Editor** を開き、`supabase/schema.sql` の内容を貼り付けて実行
3. **Project Settings > API** から **Project URL** と **Anon / Publishable Key** をコピー
4. アプリ画面右上の **クラウドアイコン（☁️）** を開き、URL と Key を保存 → メール＆パスワードで新規登録／ログイン
   - ※ GitHub リポジトリの **Settings > Secrets and variables > Actions > Variables** に `EXPO_PUBLIC_SUPABASE_URL` と `EXPO_PUBLIC_SUPABASE_ANON_KEY` を登録しておくと、各端末でURL入力する手間も省けます。
5. PC とスマホの両方で同じアカウントにログインすると、アイデアの作成・編集・アーカイブ・削除・ラベル変更が自動で双方向同期されます。
