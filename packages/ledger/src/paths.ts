import { homedir } from "node:os";
import { join } from "node:path";

export function lucreHome(override?: string): string {
  return override ?? process.env.LUCRE_HOME?.trim() ?? join(homedir(), ".lucre");
}

export function ledgerPath(home = lucreHome()): string {
  return join(home, "ledger.jsonl");
}

export function configPath(home = lucreHome()): string {
  return join(home, "config.json");
}

export function lockPath(home = lucreHome()): string {
  return join(home, ".ledger.lock");
}
