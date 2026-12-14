import { ClipboardCopy, FolderOpen, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Label, ProgressBar } from "@/components/ui";
import type { MapFile } from "@/lib/backend";
import { mapProgress, parseMap, stepStates } from "@/lib/map";
import { FORMAT_PROMPT, TEMPLATES, fileNameFor } from "@/lib/templates";

type Write = (name: string, expected: string | null, content: string) => Promise<boolean>;

export function Home({ folder, maps, onOpen, onChooseFolder, write }: {
  folder: string;
  maps: MapFile[];
  onOpen: (name: string) => void;
  onChooseFolder: () => void;
  write: Write;
}) {
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);
  const parsed = useMemo(() => maps.map((f) => ({ file: f, map: parseMap(f.text, f.name.replace(/\.md$/, "")) })), [maps]);

  const copyPrompt = async () => {
    await navigator.clipboard.writeText(`${FORMAT_PROMPT}\n保存先: ${folder}/`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <Label>READTREE</Label>
        <h1 className="font-serif text-3xl">勉強マップ</h1>
        <p className="flex items-center gap-2 text-xs text-muted">
          <span className="truncate">{folder}</span>
          <button type="button" className="shrink-0 underline hover:text-ink" onClick={onChooseFolder}>
            変える
          </button>
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> 新しいマップ
        </Button>
        <Button onClick={copyPrompt} title="Claude などに貼ると、この書式でマップを作ってもらえる">
          <ClipboardCopy size={15} /> {copied ? "コピーしました" : "AI に頼む文をコピー"}
        </Button>
      </div>

      {creating && <NewMap existing={maps.map((m) => m.name)} write={write} onDone={(name) => { setCreating(false); if (name) onOpen(name); }} />}

      {parsed.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-6 text-sm leading-7 text-muted">
          <p className="flex items-center gap-2 text-ink"><FolderOpen size={16} /> まだマップがありません。</p>
          <p>「新しいマップ」でひな形から作るか、AI に頼む文をコピーして作ってもらってください。</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {parsed.map(({ file, map }) => {
            const p = mapProgress(map);
            const states = stepStates(map);
            const now = map.steps[states.indexOf("CURRENT")];
            const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
            return (
              <li key={file.name}>
                <button
                  type="button"
                  onClick={() => onOpen(file.name)}
                  className="block w-full space-y-3 rounded-xl border border-line bg-white p-5 text-left transition hover:border-accent/40"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-serif text-xl leading-snug">{map.title}</p>
                    <p className="shrink-0 text-xs text-muted">
                      {p.steps} / {p.totalSteps} ステップ
                    </p>
                  </div>
                  {map.description && <p className="line-clamp-2 text-sm text-muted">{map.description}</p>}
                  <ProgressBar value={pct} />
                  <p className="text-xs text-accent">
                    {now ? `● 今: ${now.title}` : map.steps.length ? "完走しました" : "ステップがまだありません"}
                  </p>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function NewMap({ existing, write, onDone }: {
  existing: string[];
  write: Write;
  onDone: (name: string | null) => void;
}) {
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState(TEMPLATES[0]!.id);
  const [busy, setBusy] = useState(false);
  const chosen = TEMPLATES.find((t) => t.id === template)!;
  const effectiveTitle = template === "blank" ? title.trim() : title.trim() || chosen.label;
  const name = fileNameFor(effectiveTitle);
  const taken = existing.includes(name);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTitle || taken) return;
    setBusy(true);
    const ok = await write(name, null, chosen.text(effectiveTitle));
    setBusy(false);
    if (ok) onDone(name);
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-line bg-white p-5">
      <label className="block space-y-1.5">
        <span className="text-xs text-muted">ひな形</span>
        <select value={template} onChange={(e) => setTemplate(e.target.value)} className="block w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm">
          {TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs text-muted">マップの名前{template !== "blank" && "（空ならひな形の名前）"}</span>
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={template === "blank" ? "例: Rust を仕事で使えるようになる" : chosen.label}
          className="block w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm"
        />
      </label>
      <p className="text-xs text-muted">
        {effectiveTitle ? (taken ? `${name} はもうあります。別の名前にしてください。` : `${name} を作ります。`) : "名前を入れてください。"}
      </p>
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !effectiveTitle || taken} className="rounded-lg bg-accent px-3 py-1.5 text-sm text-white disabled:opacity-50">
          作る
        </button>
        <Button onClick={() => onDone(null)}>やめる</Button>
      </div>
    </form>
  );
}
