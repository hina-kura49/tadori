import blank from "@/templates/blank.md?raw";
import hardwarePentest from "@/templates/hardware-pentest.md?raw";

export interface Template {
  id: string;
  label: string;
  text: (title: string) => string;
}

/** 新しいマップを作るときのひな形 */
export const TEMPLATES: Template[] = [
  { id: "blank", label: "空のマップ", text: (title) => blank.replace("{{title}}", title.replace(/\r?\n/g, " ")) },
  { id: "hardware-pentest", label: "ハードウェアのペンテストへの道", text: () => hardwarePentest },
];

/** 画面に出すマップの名前から、ファイル名を作る（使えない文字は - にする） */
export function fileNameFor(title: string) {
  const base = title
    .trim()
    .replace(/[\\/:*?"<>|\0]/g, "-")
    .replace(/^\.+/, "")
    .slice(0, 80)
    .trim();
  return `${base || "新しいマップ"}.md`;
}

/** Claude などに頼むときに貼る、書式の説明 */
export const FORMAT_PROMPT = `次の書式の Markdown で、勉強マップを 1 ファイル作ってください。

- 先頭の前置きに title（マップの名前）と description（目指すこと）を書く
- 「## 」の見出し 1 つが 1 ステップ。易しい順に並べる
- 見出しの下に、次の項目を「項目: 値」の形で書く
  - 種類: 本・講座・問題・実機・道具・その他 のどれか
  - リンク: 教材の URL（確かめたものだけ。無ければ書かない）
  - 目安: かかる期間
  - なぜ: このステップをやる理由
  - できるようになること: 終えたときにできるようになること
- その下に「- [ ] やること」のチェックを並べる。全部に印が付くと次のステップに進む

例:
---
title: マップの名前
description: 目指すこと
---

## 最初のステップ
種類: 講座
リンク: https://example.com/
目安: 2週間
なぜ: 理由
できるようになること: できるようになること

- [ ] やること
`;
