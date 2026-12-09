import { mkdir, readFile, writeFile } from "node:fs/promises";
import { configPath, lucreHome } from "./paths.js";

export interface LucreConfig {
  owner: string;
  exoticWallet?: string;
  syncPaperByDefault?: boolean;
}

const DEFAULT_CONFIG: LucreConfig = {
  owner: "ali",
  syncPaperByDefault: true,
};

export async function readConfig(home = lucreHome()): Promise<LucreConfig> {
  try {
    const raw = await readFile(configPath(home), "utf8");
    const parsed = JSON.parse(raw) as Partial<LucreConfig>;
    return { ...DEFAULT_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export async function writeConfig(
  patch: Partial<LucreConfig>,
  home = lucreHome(),
): Promise<LucreConfig> {
  await mkdir(home, { recursive: true });
  const current = await readConfig(home);
  const next: LucreConfig = { ...current, ...patch };
  await writeFile(configPath(home), `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}
