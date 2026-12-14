#!/usr/bin/env bash
# Readtree.app を作る。サンドボックスを付けたアプリは、仮の署名（-）だと画面（WebKit）が読み込まれず真っ白になる。
# そのため、キーチェーンにある「Apple Development」の証明書で署名する。
# 別の証明書を使うときは APPLE_SIGNING_IDENTITY を指定して呼ぶ。
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -z "${APPLE_SIGNING_IDENTITY:-}" ]]; then
  APPLE_SIGNING_IDENTITY=$(security find-identity -v -p codesigning | sed -nE 's/.*"(Apple Development: [^"]+)".*/\1/p' | tail -1)
fi
if [[ -z "$APPLE_SIGNING_IDENTITY" ]]; then
  echo "Apple Development の証明書が見つかりません。Xcode でサインインして証明書を作ってください" >&2
  exit 1
fi
export APPLE_SIGNING_IDENTITY
exec pnpm tauri build --bundles app "$@"
