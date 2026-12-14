import { FolderOpen } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Home } from "@/components/Home";
import { MapView } from "@/components/MapView";
import { Button } from "@/components/ui";
import { backend, type MapFile } from "@/lib/backend";

type Phase = { kind: "loading" } | { kind: "no-folder"; error?: string } | { kind: "ready"; folder: string };

export function App() {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [maps, setMaps] = useState<MapFile[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setMaps(await backend.list());
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    backend
      .folderGet()
      .then((folder) => setPhase(folder ? { kind: "ready", folder } : { kind: "no-folder" }))
      .catch((e) => setPhase({ kind: "no-folder", error: String(e) }));
  }, []);

  useEffect(() => {
    if (phase.kind !== "ready") return;
    void reload();
    // ほかのアプリ（Jot・エディタ・Claude）がファイルを変えたら読み直す
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = backend.onChange(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), 150);
    });
    return () => {
      clearTimeout(timer);
      void off.then((f) => f());
    };
  }, [phase, reload]);

  const choose = async () => {
    try {
      const folder = await backend.folderChoose();
      if (folder) {
        setOpen(null);
        setPhase({ kind: "ready", folder });
      }
    } catch (e) {
      setPhase({ kind: "no-folder", error: String(e) });
    }
  };

  /** 書き込んで読み直す。失敗したら（ほかのアプリが先に変えたなど）知らせて読み直す */
  const write = async (name: string, expected: string | null, content: string) => {
    try {
      await backend.write(name, expected, content);
      setError(null);
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    } finally {
      await reload();
    }
  };

  if (phase.kind === "loading") return null;

  if (phase.kind === "no-folder") {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 px-6">
        <h1 className="font-serif text-3xl">Readtree</h1>
        <p className="text-sm leading-7 text-muted">
          勉強マップを置くフォルダを選んでください。マップは 1 つが 1 つの Markdown のファイルです。
          kura-note の中に「学習マップ」のフォルダを作って選ぶと、Jot からも同じマップを開けます。
        </p>
        {phase.error && <p className="text-sm text-error">{phase.error}</p>}
        <div>
          <Button variant="primary" onClick={choose}>
            <FolderOpen size={16} /> フォルダを選ぶ
          </Button>
        </div>
      </main>
    );
  }

  const current = open ? maps.find((m) => m.name === open) : undefined;
  return (
    <main className="mx-auto max-w-3xl px-6 py-8">
      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-error/30 bg-white px-3 py-2 text-sm text-error">
          {error}
        </p>
      )}
      {current ? (
        <MapView file={current} onBack={() => setOpen(null)} write={write} />
      ) : (
        <Home folder={phase.folder} maps={maps} onOpen={setOpen} onChooseFolder={choose} write={write} />
      )}
    </main>
  );
}
