# Readtree の Mac 版（apps/desktop）

手元のフォルダの Markdown を「勉強マップ」として読む、Mac のアプリです。Tauri 2（Rust と React）で作っています。
サーバーやアカウントは使いません。マップは 1 つが 1 つの `.md` のファイルなので、Jot やほかのエディタ、AI のエージェントからも同じファイルを読み書きできます。

## 動かす

```sh
pnpm install
pnpm desktop          # 開発用に起動する（ルートで）
pnpm build:desktop    # Readtree.app を作る（キーチェーンの Apple Development の証明書で署名する）
pnpm --filter @tadori/desktop test   # 書式の読み取りのテスト
cd apps/desktop/src-tauri && cargo test  # ファイルの読み書きのテスト
```

`pnpm --filter @tadori/desktop dev` でブラウザだけで開くと、ファイルの代わりにメモリの中の見本で動きます（画面の確認用）。

## マップの書式

```markdown
---
title: マップの名前
description: 目指すこと
---

## ステップの名前
種類: 講座
リンク: https://example.com/
目安: 1か月
なぜ: このステップをやる理由
できるようになること: 終えたときにできるようになること

- [ ] やること
- [x] 済んだこと
```

- `## ` の見出し 1 つが 1 ステップです。チェックが全部付くと済みになり、次のステップが「今ここ」になります。
- 種類は 本・講座・問題・実機・道具・その他 のどれかです。
- 決まった項目とチェック以外の行は、メモとしてそのまま出します。
- アプリでチェックを付けると、その行の `[ ]` と `[x]` だけを書き換えます。ほかのアプリで先にファイルが変わっていたら、書かずに読み直します。
- 一覧の「AI に頼む文をコピー」で、この書式の説明と保存先をコピーできます。Claude などに貼ると、マップを作ってもらえます。

## App Store に出すために

- サンドボックス（`src-tauri/Entitlements.plist`）で動きます。触れるのは、利用者がダイアログで選んだフォルダだけです。
- 選んだフォルダの許可は、セキュリティスコープ付きのブックマークとしてアプリの設定のフォルダに保存し、次の起動で使います（`src-tauri/src/bookmark.rs`）。
- 仮の署名（`-`）で作ると、サンドボックスのせいで画面が読み込まれず真っ白になる。`scripts/build-app.sh` は Apple Development の証明書を探して署名する。別の証明書を使うときは `APPLE_SIGNING_IDENTITY` を指定する。
- Bundle ID は `app.readtree.mac` です。提出には、Mac App Store 用の証明書での署名と、プロビジョニングプロファイルが要ります（まだしていません）。
