import { ArrowLeft, Check, ExternalLink, FilePenLine, Flag, FolderSearch } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Label, ProgressBar } from "@/components/ui";
import { backend, type MapFile } from "@/lib/backend";
import { appendTask, mapProgress, parseMap, stepStates, toggleTask, type Step, type StepState } from "@/lib/map";

type Write = (name: string, expected: string | null, content: string) => Promise<boolean>;

export function MapView({ file, onBack, write }: { file: MapFile; onBack: () => void; write: Write }) {
  const map = useMemo(() => parseMap(file.text, file.name.replace(/\.md$/, "")), [file]);
  const states = stepStates(map);
  const p = mapProgress(map);
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  const complete = map.steps.length > 0 && p.steps === p.totalSteps;
  const [busy, setBusy] = useState(false);

  /** 書き換えは、読んだときの中身と同じときだけ（ほかのアプリの変更を上書きしない） */
  const change = async (next: (text: string) => string) => {
    if (busy) return;
    setBusy(true);
    await write(file.name, file.text, next(file.text));
    setBusy(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <ArrowLeft size={16} /> マップの一覧
        </button>
        <div className="flex gap-2">
          <Button onClick={() => void backend.openFile(file.path)} title="既定のエディタでこのファイルを開く">
            <FilePenLine size={15} /> エディタで開く
          </Button>
          <Button onClick={() => void backend.reveal(file.path)} title="Finder で見る">
            <FolderSearch size={15} />
          </Button>
        </div>
      </div>

      <header className="space-y-4">
        <h1 className="font-serif text-3xl leading-tight md:text-4xl">{map.title}</h1>
        {map.description && <p className="text-sm leading-7 text-muted">{map.description}</p>}
        <div className="space-y-2">
          <ProgressBar value={pct} />
          <p className="text-xs text-muted">
            {p.steps} / {p.totalSteps} ステップ · チェック {p.done} / {p.total}
          </p>
        </div>
      </header>

      {map.steps.length === 0 ? (
        <p className="text-sm text-muted">ステップがまだありません。「エディタで開く」から「## 」の見出しを足してください。</p>
      ) : (
        <ol>
          <li className="mb-5 flex items-center gap-4">
            <span className="flex w-9 justify-center text-accent"><Flag size={17} /></span>
            <Label>ここから始まる</Label>
          </li>
          {map.steps.map((step, i) => (
            <StepItem
              key={`${i}-${step.title}`}
              index={i}
              step={step}
              state={states[i]!}
              busy={busy}
              onToggle={(line, done) => change((t) => toggleTask(t, line, done))}
              onMarkDone={() => change((t) => appendTask(t, i, "済み", true))}
            />
          ))}
          <li className="flex items-center gap-4">
            <span className={`flex size-9 items-center justify-center rounded-full border ${complete ? "border-accent bg-accent text-white" : "border-line bg-paper text-muted"}`}>
              <Flag size={15} />
            </span>
            <div>
              <Label>{complete ? "完走" : "ゴール"}</Label>
              <p className="mt-1 text-xs text-muted">{complete ? "辿った道が、あなたの力になりました。" : "最後のステップの先に、新しい自分。"}</p>
            </div>
          </li>
        </ol>
      )}
    </div>
  );
}

const KIND_STYLE: Record<Step["kind"], string> = {
  本: "bg-wash text-accent",
  講座: "bg-wash text-accent",
  問題: "bg-[#eef0f7] text-[#3b4a7a]",
  実機: "bg-[#f6eee6] text-[#8a4b16]",
  道具: "bg-[#f6eee6] text-[#8a4b16]",
  その他: "bg-line/60 text-muted",
};

function StepItem({ index, step, state, busy, onToggle, onMarkDone }: {
  index: number;
  step: Step;
  state: StepState;
  busy: boolean;
  onToggle: (line: number, done: boolean) => void;
  onMarkDone: () => void;
}) {
  const done = state === "COMPLETED";
  const current = state === "CURRENT";
  const [openStep, setOpenStep] = useState<boolean | null>(null);
  // 今のステップは開いておき、ほかは畳む（利用者が開け閉めしたらそれに従う）
  const expanded = openStep ?? current;
  const doneCount = step.tasks.filter((t) => t.done).length;

  return (
    <li className="flex gap-4">
      <div className="flex w-9 shrink-0 flex-col items-center">
        <span
          className={`flex size-8 items-center justify-center rounded-full text-[11px] ${
            done ? "bg-accent text-white" : current ? "border-4 border-[#C6D5CB] bg-accent" : "border border-[#CED2CC] bg-paper text-muted"
          }`}
        >
          {done ? <Check size={16} /> : current ? <span className="size-2 rounded-full bg-white" /> : String(index + 1).padStart(2, "0")}
        </span>
        <span className={`min-h-10 w-px flex-1 ${done ? "bg-[#739086]" : "bg-line"}`} />
      </div>
      <div className={`mb-6 flex-1 rounded-xl ${current ? "border border-accent/25 bg-wash p-4" : "py-0.5"} space-y-3`}>
        {current && <Label>● 今ここ</Label>}
        <button type="button" onClick={() => setOpenStep(!expanded)} className="block w-full text-left" aria-expanded={expanded}>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${KIND_STYLE[step.kind]}`}>{step.kind}</span>
            <p className={`font-semibold leading-snug ${done ? "text-muted" : ""}`}>{step.title}</p>
          </div>
          <p className="mt-1 text-xs text-muted">
            {[step.duration && `目安 ${step.duration}`, step.tasks.length > 0 && `${doneCount} / ${step.tasks.length}`, done && "済み"].filter(Boolean).join(" · ")}
          </p>
        </button>

        {expanded && (
          <div className="space-y-3">
            {step.why && <p className="text-sm leading-relaxed text-muted">{step.why}</p>}
            {step.checkpoint && (
              <div>
                <p className={`text-[9px] font-bold tracking-[0.15em] ${current ? "text-accent" : "text-muted"}`}>できるようになること</p>
                <p className="mt-1 text-sm leading-relaxed">{step.checkpoint}</p>
              </div>
            )}
            {step.url && (
              <button type="button" onClick={() => void backend.openUrl(step.url!)} className="inline-flex max-w-full items-center gap-1 text-xs text-accent hover:underline">
                <ExternalLink size={13} className="shrink-0" />
                <span className="truncate">{step.url}</span>
              </button>
            )}
            {step.tasks.length > 0 ? (
              <ul className="space-y-1.5">
                {step.tasks.map((t) => (
                  <li key={t.line}>
                    <label className="flex cursor-pointer items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-[#234e49]"
                        checked={t.done}
                        disabled={busy}
                        onChange={(e) => onToggle(t.line, e.target.checked)}
                      />
                      <span className={t.done ? "text-muted line-through" : ""}>{t.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <Button disabled={busy} onClick={onMarkDone}>
                <Check size={15} /> 済みにする
              </Button>
            )}
            {step.notes && <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted">{step.notes}</p>}
          </div>
        )}
      </div>
    </li>
  );
}
