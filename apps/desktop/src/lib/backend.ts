/**
 * ファイルの出し入れ。Tauri の中ではアプリの殻（src-tauri）を呼ぶ。
 * ブラウザで開いたとき（pnpm dev で画面だけを確かめるとき）は、メモリの中の見本で動く。
 */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { openPath, openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import hardwarePentest from "@/templates/hardware-pentest.md?raw";

export interface MapFile {
  name: string;
  path: string;
  text: string;
  modifiedMs: number;
}

export interface Backend {
  folderGet(): Promise<string | null>;
  /** ダイアログでフォルダを選ぶ。やめたら null */
  folderChoose(): Promise<string | null>;
  list(): Promise<MapFile[]>;
  /** expected が null なら新しく作る。文字列なら、今の中身がそれと同じときだけ書き換える */
  write(name: string, expected: string | null, content: string): Promise<void>;
  onChange(cb: () => void): Promise<() => void>;
  openUrl(url: string): Promise<void>;
  openFile(path: string): Promise<void>;
  reveal(path: string): Promise<void>;
}

const tauri: Backend = {
  folderGet: () => invoke<string | null>("folder_get"),
  async folderChoose() {
    const picked = await open({ directory: true, multiple: false, title: "勉強マップを置くフォルダを選ぶ" });
    if (typeof picked !== "string") return null;
    return invoke<string>("folder_set", { path: picked });
  },
  list: () => invoke<MapFile[]>("maps_list"),
  write: async (name, expected, content) => {
    await invoke("map_write", { name, expected, content });
  },
  onChange: (cb) => listen("maps-changed", cb),
  openUrl: (url) => openUrl(url),
  openFile: (path) => openPath(path),
  reveal: (path) => revealItemInDir(path),
};

function memory(): Backend {
  let folder: string | null = null;
  const files = new Map<string, string>([["ハードウェアのペンテストへの道.md", hardwarePentest]]);
  const listeners = new Set<() => void>();
  return {
    folderGet: async () => folder,
    folderChoose: async () => (folder = "/見本/学習マップ"),
    list: async () =>
      [...files].sort(([a], [b]) => a.localeCompare(b)).map(([name, text]) => ({ name, path: `${folder}/${name}`, text, modifiedMs: 0 })),
    write: async (name, expected, content) => {
      const current = files.get(name);
      if (expected === null ? current !== undefined : current !== expected) throw new Error("ファイルが変わりました");
      files.set(name, content);
      listeners.forEach((cb) => cb());
    },
    onChange: async (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    openUrl: async (url) => void window.open(url, "_blank", "noopener"),
    openFile: async (path) => console.info("開く", path),
    reveal: async (path) => console.info("Finder で見る", path),
  };
}

export const backend: Backend = "__TAURI_INTERNALS__" in window ? tauri : memory();
