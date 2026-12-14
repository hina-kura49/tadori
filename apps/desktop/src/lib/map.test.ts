import { describe, expect, it } from "vitest";
import { appendTask, parseMap, stepStates, toggleTask } from "./map";

const sample = `---
title: ハードウェアのペンテストへの道
description: 実機を触れるようになるまで
---

前置きの文。

## Linux と C の基礎
種類: 講座
リンク: https://pwn.college/
目安: 1か月
なぜ: 道具を動かす土台
できるようになること：ターミナルで迷わない

- [x] Linux Luminarium
- [ ] Computing 101

## UART からシェルを取る
種類: 実機
メモの行はそのまま残す。

- [ ] ピンを探す
  - [X] テスターを買う

\`\`\`
- [ ] コードの中は数えない
\`\`\`

## 本を読む
種類: 本
`;

describe("parseMap", () => {
  it("前置きのタイトルと説明を読む", () => {
    const m = parseMap(sample, "fallback");
    expect(m.title).toBe("ハードウェアのペンテストへの道");
    expect(m.description).toBe("実機を触れるようになるまで");
  });

  it("見出しをステップにし、決まった項目を読む", () => {
    const [s] = parseMap(sample, "x").steps;
    expect(s).toMatchObject({
      title: "Linux と C の基礎",
      kind: "講座",
      url: "https://pwn.college/",
      duration: "1か月",
      why: "道具を動かす土台",
      checkpoint: "ターミナルで迷わない",
    });
    expect(s!.tasks.map((t) => [t.text, t.done, t.line])).toEqual([
      ["Linux Luminarium", true, 14],
      ["Computing 101", false, 15],
    ]);
  });

  it("入れ子のチェックも数え、コードの中は数えず、ほかの行はメモにする", () => {
    const s = parseMap(sample, "x").steps[1]!;
    expect(s.tasks.map((t) => [t.text, t.done])).toEqual([
      ["ピンを探す", false],
      ["テスターを買う", true],
    ]);
    expect(s.notes).toContain("メモの行はそのまま残す。");
  });

  it("前置きが無ければ # 見出し、それも無ければファイル名をタイトルにする", () => {
    expect(parseMap("# 見出し\n\n## a\n", "f").title).toBe("見出し");
    expect(parseMap("## a\n", "ファイル名").title).toBe("ファイル名");
  });

  it("知らない種類は「その他」にする", () => {
    expect(parseMap("## a\n種類: 謎\n", "f").steps[0]!.kind).toBe("その他");
    expect(parseMap("## a\n", "f").steps[0]!.kind).toBe("その他");
  });
});

describe("stepStates", () => {
  it("全部済みは済み、最初の未完了が今、残りはこれから", () => {
    const m = parseMap(
      "## a\n- [x] 1\n## b\n- [x] 1\n- [ ] 2\n## c\n- [ ] 1\n## d\n",
      "f",
    );
    expect(stepStates(m)).toEqual(["COMPLETED", "CURRENT", "AVAILABLE", "AVAILABLE"]);
  });

  it("チェックの無いステップは済みにならない", () => {
    expect(stepStates(parseMap("## a\n", "f"))).toEqual(["CURRENT"]);
  });
});

describe("toggleTask", () => {
  it("その行のチェックの 1 文字だけを変える", () => {
    const next = toggleTask(sample, 15, true);
    const before = sample.split("\n");
    const after = next.split("\n");
    expect(after[15]).toBe("- [x] Computing 101");
    after[15] = before[15]!;
    expect(after.join("\n")).toBe(sample);
    expect(toggleTask(next, 15, false)).toBe(sample);
  });

  it("CRLF の改行を保つ", () => {
    const text = "## a\r\n- [ ] 1\r\n";
    expect(toggleTask(text, 1, true)).toBe("## a\r\n- [x] 1\r\n");
  });

  it("チェックの行でなければ失敗する", () => {
    expect(() => toggleTask(sample, 0, true)).toThrow();
  });
});

describe("appendTask", () => {
  it("ステップの最後の中身の行のあとにチェックを足す", () => {
    const next = appendTask(sample, 2, "済み", true);
    expect(next.endsWith("## 本を読む\n種類: 本\n- [x] 済み\n")).toBe(true);
    const m = parseMap(next, "f");
    expect(m.steps[2]!.tasks.map((t) => t.text)).toEqual(["済み"]);
  });

  it("途中のステップにも足せる", () => {
    const next = appendTask("## a\n- [ ] 1\n\n## b\n", 0, "2", false);
    expect(next).toBe("## a\n- [ ] 1\n- [ ] 2\n\n## b\n");
  });
});

describe("最初から入れておくマップ", () => {
  it("ハードウェアのペンテストへの道が読める", async () => {
    const { readFileSync } = await import("node:fs");
    const text = readFileSync(new URL("../templates/hardware-pentest.md", import.meta.url), "utf8");
    const m = parseMap(text, "f");
    expect(m.title).toBe("ハードウェアのペンテストへの道");
    expect(m.steps.length).toBe(12);
    for (const s of m.steps) {
      expect(s.tasks.length, s.title).toBeGreaterThan(0);
      expect(s.checkpoint, s.title).toBeTruthy();
      expect(s.notes, s.title).toBe("");
    }
    expect(m.steps.filter((s) => s.kind === "実機").length).toBe(2);
  });
});
