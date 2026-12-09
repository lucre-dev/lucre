import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export async function loadTokenStore(
  path = join(homedir(), ".tokens"),
): Promise<void> {
  try {
    const text = await readFile(path, "utf8");
    for (const line of text.split("\n")) {
      const m = line.match(/^export\s+([A-Z0-9_]+)=(['"]?)(.*)\2\s*$/);
      if (!m) continue;
      const [, key, , val] = m;
      if (key && val !== undefined && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // optional
  }
}
