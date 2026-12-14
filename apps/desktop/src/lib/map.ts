/**
 * 勉強マップの Markdown を読む・書き換える。
 *
 * 書式（1 ファイル = 1 マップ）:
 *   ---                       前置き（任意）。title と description だけを読む
 *   title: マップの名前
 *   ---
 *   ## ステップの名前          `## ` の見出し 1 つが 1 ステップ
 *   種類: 講座                 決まった項目（種類・リンク・目安・なぜ・できるようになること）
 *   - [ ] やること             チェック。全部に印が付くとステップが済みになる
 *
 * 書き換えるときは、変える行だけを差し替える（Jot やほかのエディタで書いた内容を崩さない）。
 */

export const KINDS = ["本", "講座", "問題", "実機", "道具", "その他"] as const;
export type Kind = (typeof KINDS)[number];

export interface Task {
  text: string;
  done: boolean;
  /** ファイルの中の行番号（0 から） */
  line: number;
}

export interface Step {
  title: string;
  kind: Kind;
  url?: string;
  duration?: string;
  why?: string;
  checkpoint?: string;
  /** 決まった項目とチェック以外の行 */
  notes: string;
  tasks: Task[];
  /** 見出しの行番号 */
  line: number;
  /** ステップの中で、最後の空でない行の行番号 */
  lastLine: number;
}

export interface MapDoc {
  title: string;
  description: string;
  steps: Step[];
}

export type StepState = "COMPLETED" | "CURRENT" | "AVAILABLE";

const TASK = /^(\s*[-*+] \[)( |x|X)(\] )(.*)$/;
const FIELD = /^(種類|リンク|目安|なぜ|できるようになること)\s*[:：]\s*(.*)$/;
const FIELD_KEY = {
  種類: "kind",
  リンク: "url",
  目安: "duration",
  なぜ: "why",
  できるようになること: "checkpoint",
} as const;

function splitLines(text: string) {
  return text.split(/\r?\n/);
}

function frontMatter(lines: string[]) {
  const meta: Record<string, string> = {};
  if (lines[0]?.trim() !== "---") return { meta, end: 0 };
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trim() === "---") return { meta, end: i + 1 };
    const m = /^([A-Za-z_]+)\s*:\s*(.*)$/.exec(line);
    if (m) meta[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
  return { meta: {}, end: 0 };
}

export function parseMap(text: string, fallbackTitle: string): MapDoc {
  const lines = splitLines(text);
  const { meta, end } = frontMatter(lines);
  let heading: string | undefined;
  const steps: Step[] = [];
  let step: Step | undefined;
  let inCode = false;
  const notes: string[][] = [];

  for (let i = end; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^\s*(```|~~~)/.test(line)) {
      inCode = !inCode;
      if (step) {
        notes[steps.length - 1]!.push(line);
        step.lastLine = i;
      }
      continue;
    }
    if (!inCode) {
      const h1 = /^# (.+)$/.exec(line);
      if (h1 && !step) {
        heading ??= h1[1]!.trim();
        continue;
      }
      const h2 = /^## (.+)$/.exec(line);
      if (h2) {
        step = { title: h2[1]!.trim(), kind: "その他", notes: "", tasks: [], line: i, lastLine: i };
        steps.push(step);
        notes.push([]);
        continue;
      }
    }
    if (!step) continue;
    if (line.trim() !== "") step.lastLine = i;
    const task = inCode ? null : TASK.exec(line);
    if (task) {
      step.tasks.push({ text: task[4]!.trim(), done: task[2] !== " ", line: i });
      continue;
    }
    const field = inCode ? null : FIELD.exec(line.trim());
    if (field) {
      const key = FIELD_KEY[field[1] as keyof typeof FIELD_KEY];
      const value = field[2]!.trim();
      if (key === "kind") step.kind = (KINDS as readonly string[]).includes(value) ? (value as Kind) : "その他";
      else if (value) step[key] = value;
      continue;
    }
    notes[steps.length - 1]!.push(line);
  }

  steps.forEach((s, i) => {
    s.notes = notes[i]!.join("\n").trim();
  });

  return {
    title: meta.title || heading || fallbackTitle,
    description: meta.description ?? "",
    steps,
  };
}

export function isStepDone(step: Step) {
  return step.tasks.length > 0 && step.tasks.every((t) => t.done);
}

/** 済んだステップは済み、最初の済んでいないステップが「今」、残りは「これから」 */
export function stepStates(map: MapDoc): StepState[] {
  const current = map.steps.findIndex((s) => !isStepDone(s));
  return map.steps.map((s, i) => (isStepDone(s) ? "COMPLETED" : i === current ? "CURRENT" : "AVAILABLE"));
}

/** マップ全体の進み具合（チェックの数で数える） */
export function mapProgress(map: MapDoc) {
  const tasks = map.steps.flatMap((s) => s.tasks);
  const done = tasks.filter((t) => t.done).length;
  const steps = map.steps.filter(isStepDone).length;
  return { done, total: tasks.length, steps, totalSteps: map.steps.length };
}

function eol(text: string) {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

/** line 行目のチェックの印だけを変える */
export function toggleTask(text: string, line: number, done: boolean): string {
  const lines = splitLines(text);
  const m = TASK.exec(lines[line] ?? "");
  if (!m) throw new Error(`${line + 1} 行目はチェックの行ではありません`);
  lines[line] = `${m[1]}${done ? "x" : " "}${m[3]}${m[4]}`;
  return lines.join(eol(text));
}

/** ステップの最後の中身の行のあとにチェックを 1 つ足す */
export function appendTask(text: string, stepIndex: number, label: string, done: boolean): string {
  const map = parseMap(text, "");
  const step = map.steps[stepIndex];
  if (!step) throw new Error(`${stepIndex + 1} 番目のステップがありません`);
  const lines = splitLines(text);
  lines.splice(step.lastLine + 1, 0, `- [${done ? "x" : " "}] ${label.replace(/\r?\n/g, " ")}`);
  return lines.join(eol(text));
}
