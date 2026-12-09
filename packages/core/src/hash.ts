import { createHash } from "node:crypto";
import type { LucreEvent, LucreEventEnvelope } from "@lucre/types";

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .filter((k) => obj[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(",")}}`;
}

export function hashEvent(
  prevHash: string | null,
  envelope: LucreEventEnvelope,
): string {
  const canonical = stableStringify({
    id: envelope.id,
    seq: envelope.seq,
    createdAt: envelope.createdAt,
    schemaVersion: envelope.schemaVersion,
    kind: envelope.kind,
    payload: envelope.payload,
  });
  return createHash("sha256")
    .update(prevHash ?? "")
    .update("\x1f")
    .update(canonical)
    .digest("hex");
}

export interface ChainVerification {
  ok: boolean;
  count: number;
  head: string | null;
  error?: string;
}

export function verifyHashChain(events: LucreEvent[]): ChainVerification {
  let prevHash: string | null = null;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    if (ev.seq !== i) {
      return {
        ok: false,
        count: events.length,
        head: prevHash,
        error: `sequence gap at index ${i}: expected seq ${i}, got ${ev.seq}`,
      };
    }
    if (ev.prevHash !== prevHash) {
      return {
        ok: false,
        count: events.length,
        head: prevHash,
        error: `prevHash mismatch at seq ${ev.seq}`,
      };
    }
    const { prevHash: _p, hash: _h, ...envelope } = ev;
    const expected = hashEvent(prevHash, envelope as LucreEventEnvelope);
    if (ev.hash !== expected) {
      return {
        ok: false,
        count: events.length,
        head: prevHash,
        error: `hash mismatch at seq ${ev.seq} (${ev.id})`,
      };
    }
    prevHash = ev.hash;
  }
  return { ok: true, count: events.length, head: prevHash };
}
