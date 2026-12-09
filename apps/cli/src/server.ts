import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ConvictionSchema, GeographySchema, ThemeSchema } from "@lucre/types";
import { reduceEvents, resolveEntity, selectPortfolioView } from "@lucre/core";
import { JsonlLedger, readConfig } from "@lucre/ledger";
import { fetchExoticMarkets } from "@lucre/venues";
import { syncAllVenues } from "./sync.js";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type",
  });
  res.end(text);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

export async function startCockpitServer(opts?: {
  port?: number;
  host?: string;
  home?: string;
  webDistDir?: string;
}): Promise<void> {
  const port = opts?.port ?? 4321;
  const host = opts?.host ?? "127.0.0.1";
  const here = fileURLToPath(new URL(".", import.meta.url));
  const webDistDir =
    opts?.webDistDir ?? resolve(here, "../../web/dist");

  const ledger = new JsonlLedger(opts?.home);

  const server = createServer(async (req, res) => {
    try {
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
          "access-control-allow-headers": "content-type",
        });
        res.end();
        return;
      }

      const url = new URL(req.url ?? "/", `http://${host}:${port}`);

      if (url.pathname === "/api/portfolio" && req.method === "GET") {
        const includePaper = url.searchParams.get("paper") === "1";
        const events = await ledger.readAll();
        const state = reduceEvents(events);
        const view = selectPortfolioView(state, { includePaper });
        sendJson(res, 200, view);
        return;
      }

      if (url.pathname === "/api/sync" && req.method === "POST") {
        const results = await syncAllVenues({ home: opts?.home });
        const events = await ledger.readAll();
        const view = selectPortfolioView(reduceEvents(events));
        sendJson(res, 200, { results, portfolio: view });
        return;
      }

      if (url.pathname === "/api/verify" && req.method === "GET") {
        const check = await ledger.verify();
        sendJson(res, 200, check);
        return;
      }

      if (url.pathname === "/api/markets" && req.method === "GET") {
        const markets = await fetchExoticMarkets();
        sendJson(res, 200, { markets });
        return;
      }

      if (url.pathname === "/api/thesis" && req.method === "POST") {
        const body = await readJsonBody(req);
        const entity = resolveEntity(String(body.entityId ?? ""));
        const summary = String(body.summary ?? "").trim();
        if (!summary) {
          sendJson(res, 400, { error: "summary is required" });
          return;
        }
        const conviction = ConvictionSchema.catch("medium").parse(
          body.conviction,
        );
        const cfg = await readConfig(opts?.home);
        await ledger.append(
          "THESIS_SET",
          {
            thesis: {
              entityId: entity.entityId,
              summary,
              exitCondition: body.exitCondition
                ? String(body.exitCondition).trim()
                : undefined,
              horizon: body.horizon ? String(body.horizon).trim() : undefined,
              conviction,
              updatedAt: new Date().toISOString(),
            },
          },
          { owner: cfg.owner },
        );
        const view = selectPortfolioView(reduceEvents(await ledger.readAll()));
        sendJson(res, 200, view);
        return;
      }

      if (url.pathname.startsWith("/api/thesis/") && req.method === "DELETE") {
        const rawId = decodeURIComponent(url.pathname.slice("/api/thesis/".length));
        const entity = resolveEntity(rawId);
        const cfg = await readConfig(opts?.home);
        await ledger.append(
          "THESIS_REMOVED",
          { entityId: entity.entityId },
          { owner: cfg.owner },
        );
        const view = selectPortfolioView(reduceEvents(await ledger.readAll()));
        sendJson(res, 200, view);
        return;
      }

      if (url.pathname === "/api/manual" && req.method === "POST") {
        const body = await readJsonBody(req);
        const symbol = String(body.symbol ?? "").trim();
        const quantity = Number(body.quantity);
        const markPrice = Number(body.markPrice);
        const entryPrice =
          body.entryPrice !== undefined ? Number(body.entryPrice) : markPrice;
        if (!symbol || !(quantity > 0) || !Number.isFinite(markPrice)) {
          sendJson(res, 400, { error: "valid symbol, quantity, markPrice required" });
          return;
        }
        const entity = resolveEntity(symbol, {
          name: body.name ? String(body.name) : undefined,
        });
        const cfg = await readConfig(opts?.home);
        await ledger.append(
          "MANUAL_POSITION_SET",
          {
            position: {
              entityId: entity.entityId,
              symbol: symbol.toUpperCase(),
              name: body.name ? String(body.name) : entity.name,
              quantity,
              entryPrice,
              markPrice,
              theme: body.theme ? ThemeSchema.parse(body.theme) : entity.theme,
              geo: body.geo ? GeographySchema.parse(body.geo) : entity.geo,
              notes: body.notes ? String(body.notes) : undefined,
              updatedAt: new Date().toISOString(),
            },
          },
          { owner: cfg.owner },
        );
        const view = selectPortfolioView(reduceEvents(await ledger.readAll()));
        sendJson(res, 200, view);
        return;
      }

      if (url.pathname.startsWith("/api/manual/") && req.method === "DELETE") {
        const rawId = decodeURIComponent(url.pathname.slice("/api/manual/".length));
        const entity = resolveEntity(rawId);
        const cfg = await readConfig(opts?.home);
        await ledger.append(
          "MANUAL_POSITION_REMOVED",
          { entityId: entity.entityId },
          { owner: cfg.owner },
        );
        const view = selectPortfolioView(reduceEvents(await ledger.readAll()));
        sendJson(res, 200, view);
        return;
      }

      // Static web cockpit files
      let filePath = join(
        webDistDir,
        url.pathname === "/" ? "index.html" : url.pathname,
      );
      try {
        const s = await stat(filePath);
        if (s.isDirectory()) filePath = join(filePath, "index.html");
      } catch {
        filePath = join(webDistDir, "index.html");
      }

      try {
        const data = await readFile(filePath);
        const mime = MIME[extname(filePath)] ?? "application/octet-stream";
        res.writeHead(200, { "content-type": mime });
        res.end(data);
      } catch {
        sendJson(res, 404, {
          error:
            "Web bundle not found. Run `pnpm build` first or query /api/portfolio.",
        });
      }
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  await new Promise<void>((resolveReady) => {
    server.listen(port, host, () => {
      console.log(`lucre cockpit listening at http://${host}:${port}`);
      resolveReady();
    });
  });
}
