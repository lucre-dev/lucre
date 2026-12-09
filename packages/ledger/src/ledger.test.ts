import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JsonlLedger, readConfig, writeConfig } from "./index.js";

describe("@lucre/ledger", () => {
  it("auto-initializes GENESIS, appends hash-chained events, and verifies integrity", async () => {
    const dir = await mkdtemp(join(tmpdir(), "lucre-ledger-"));
    try {
      const ledger = new JsonlLedger(dir);
      const ev = await ledger.append("THESIS_SET", {
        thesis: {
          entityId: "UNITREE",
          summary: "Humanoid robotics leader",
          conviction: "high",
          updatedAt: "2026-12-09T04:00:00.000Z",
        },
      });

      expect(ev.seq).toBe(1);
      const all = await ledger.readAll();
      expect(all).toHaveLength(2);
      expect(all[0]!.kind).toBe("GENESIS");
      expect(all[1]!.kind).toBe("THESIS_SET");

      const check = await ledger.verify();
      expect(check.ok).toBe(true);
      expect(check.count).toBe(2);
      expect(check.head).toBe(ev.hash);

      await writeConfig({ exoticWallet: "0x0C959BA0B71DA4A6C2663105cC87363ab251ec8A" }, dir);
      const cfg = await readConfig(dir);
      expect(cfg.exoticWallet).toBe("0x0C959BA0B71DA4A6C2663105cC87363ab251ec8A");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
