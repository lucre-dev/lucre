import { randomUUID } from "node:crypto";
import {
  LucreEventSchema,
  SCHEMA_VERSION,
  type LucreEvent,
  type LucreEventEnvelope,
} from "@lucre/types";
import { hashEvent, verifyHashChain } from "@lucre/core";
import { getPool } from "./db.js";

const LEDGER_LOCK_KEY = 7182931;

interface EventRow {
  seq: number;
  id: string;
  created_at: Date | string;
  schema_version: number;
  kind: string;
  payload: unknown;
  prev_hash: string | null;
  hash: string;
}

function rowToEvent(row: EventRow): LucreEvent {
  const createdAt =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : new Date(row.created_at).toISOString();
  return LucreEventSchema.parse({
    id: row.id,
    seq: row.seq,
    createdAt,
    schemaVersion: row.schema_version,
    kind: row.kind,
    payload: row.payload,
    prevHash: row.prev_hash,
    hash: row.hash,
  });
}

export class PgLedger {
  async readAll(): Promise<LucreEvent[]> {
    const res = await getPool().query<EventRow>(
      `SELECT seq, id, created_at, schema_version, kind, payload, prev_hash, hash
       FROM lucre_events ORDER BY seq ASC`,
    );
    return res.rows.map(rowToEvent);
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
    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock($1)", [LEDGER_LOCK_KEY]);

      const headRes = await client.query<{ seq: number; hash: string }>(
        `SELECT seq, hash FROM lucre_events ORDER BY seq DESC LIMIT 1`,
      );
      let prevHash: string | null = headRes.rows[0]?.hash ?? null;
      let seq = headRes.rows[0] ? headRes.rows[0].seq + 1 : 0;

      const toInsert: LucreEvent[] = [];

      if (seq === 0 && kind !== "GENESIS") {
        const genesisEnv = {
          id: randomUUID(),
          seq: 0,
          createdAt: opts?.createdAt ?? new Date().toISOString(),
          schemaVersion: SCHEMA_VERSION,
          kind: "GENESIS" as const,
          payload: { owner: opts?.owner ?? "ali" },
        };
        const gHash = hashEvent(null, genesisEnv);
        toInsert.push(
          LucreEventSchema.parse({
            ...genesisEnv,
            prevHash: null,
            hash: gHash,
          }),
        );
        prevHash = gHash;
        seq = 1;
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
      toInsert.push(event);

      for (const ev of toInsert) {
        await client.query(
          `INSERT INTO lucre_events (seq, id, created_at, schema_version, kind, payload, prev_hash, hash)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
          [
            ev.seq,
            ev.id,
            ev.createdAt,
            ev.schemaVersion,
            ev.kind,
            JSON.stringify(ev.payload),
            ev.prevHash,
            ev.hash,
          ],
        );
      }

      await client.query("COMMIT");
      return event;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
}
