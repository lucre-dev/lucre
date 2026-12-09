import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rm, writeFile } from "node:fs/promises";
import {
  LucreEventSchema,
  SCHEMA_VERSION,
  type LucreEvent,
  type LucreEventEnvelope,
} from "@lucre/types";
import { hashEvent, verifyHashChain } from "@lucre/core";
import { ledgerPath, lockPath, lucreHome } from "./paths.js";

async function withLock<T>(
  home: string,
  fn: () => Promise<T>,
  timeoutMs = 15_000,
): Promise<T> {
  const dir = lockPath(home);
  const start = Date.now();
  await mkdir(home, { recursive: true });

  while (true) {
    try {
      await mkdir(dir);
      await writeFile(`${dir}/pid`, `${process.pid} ${new Date().toISOString()}\n`, "utf8");
      break;
    } catch (err) {
      const e = err as NodeJS.ErrnoException;
      if (e.code !== "EEXIST") throw err;
      if (Date.now() - start > timeoutMs) {
        throw new Error(`Timed out acquiring lucre ledger lock at ${dir}`);
      }
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  try {
    return await fn();
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export class JsonlLedger {
  readonly home: string;
  readonly filePath: string;

  constructor(home = lucreHome()) {
    this.home = home;
    this.filePath = ledgerPath(home);
  }

  async readAll(): Promise<LucreEvent[]> {
    let raw: string;
    try {
      raw = await readFile(this.filePath, "utf8");
    } catch (err) {
      const e = err as NodeJS.ErrnoException;
      if (e.code === "ENOENT") return [];
      throw err;
    }
    const events: LucreEvent[] = [];
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      events.push(LucreEventSchema.parse(JSON.parse(trimmed)));
    }
    return events;
  }

  async verify() {
    const events = await this.readAll();
    return verifyHashChain(events);
  }

  async append<K extends LucreEvent["kind"]>(
    kind: K,
    payload: Extract<LucreEvent, { kind: K }>["payload"],
    opts?: { createdAt?: string; owner?: string },
  ): Promise<LucreEvent> {
    return withLock(this.home, async () => {
      const existing = await this.readAll();
      const check = verifyHashChain(existing);
      if (!check.ok) {
        throw new Error(`Refusing to append to corrupted ledger: ${check.error}`);
      }

      const toWrite: LucreEvent[] = [];
      let prevHash = check.head;
      let seq = existing.length;

      if (existing.length === 0 && kind !== "GENESIS") {
        const genesisEnv = {
          id: randomUUID(),
          seq,
          createdAt: opts?.createdAt ?? new Date().toISOString(),
          schemaVersion: SCHEMA_VERSION,
          kind: "GENESIS" as const,
          payload: { owner: opts?.owner ?? "ali" },
        };
        const gHash = hashEvent(null, genesisEnv);
        const genesis: LucreEvent = {
          ...genesisEnv,
          prevHash: null,
          hash: gHash,
        };
        toWrite.push(genesis);
        prevHash = gHash;
        seq += 1;
      }

      const envelope = {
        id: randomUUID(),
        seq,
        createdAt: opts?.createdAt ?? new Date().toISOString(),
        schemaVersion: SCHEMA_VERSION,
        kind,
        payload,
      } as LucreEventEnvelope;

      const hash = hashEvent(prevHash, envelope);
      const event = LucreEventSchema.parse({
        ...envelope,
        prevHash,
        hash,
      });
      toWrite.push(event);

      const fh = await open(this.filePath, "a");
      try {
        for (const ev of toWrite) {
          await fh.write(`${JSON.stringify(ev)}\n`, undefined, "utf8");
        }
        await fh.sync();
      } finally {
        await fh.close();
      }

      return event;
    });
  }
}
