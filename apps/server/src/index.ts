import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { compress } from "hono/compress";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { extname, resolve, sep } from "node:path";
import { ConvictionSchema, GeographySchema, ThemeSchema } from "@lucre/types";
import { reduceEvents, resolveEntity, selectPortfolioView } from "@lucre/core";
import { fetchExoticMarkets } from "@lucre/venues";
import { getAuth } from "./auth.js";
import { isJsonContentType } from "./guards.js";
import {
  getViewer,
  requireSameOrigin,
  requireSession,
  type Env,
} from "./middleware.js";
import { PgLedger } from "./pg-ledger.js";
import { syncAllVenuesToDb } from "./sync.js";

const here = fileURLToPath(new URL(".", import.meta.url));
const webDistDir = process.env.WEB_DIST_DIR
  ? resolve(process.env.WEB_DIST_DIR)
  : resolve(here, "../../../web/dist");

const ledger = new PgLedger();
const app = new Hono<Env>();

app.use("*", async (c, next) => {
  await next();
  c.header("X-Robots-Tag", "noindex, nofollow");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  if (c.req.path.startsWith("/v1/") || c.req.path.startsWith("/api/")) {
    c.header("Cache-Control", "no-store");
  } else if (c.res.headers.get("content-type")?.startsWith("text/html")) {
    c.header("Cache-Control", "no-cache");
  }
});

app.on(["GET", "POST"], "/api/auth/*", (c) => getAuth().handler(c.req.raw));
app.get("/health", (c) => c.json({ ok: true, service: "lucre" }));

app.use("/v1/*", requireSameOrigin);
app.get("/v1/session", async (c: Context) => {
  const user = await getViewer(c);
  return c.json({ data: user ? { user } : null });
});

app.use("/v1/*", requireSession);
app.use("/v1/*", compress());

app.get("/v1/portfolio", async (c) => {
  const includePaper = c.req.query("paper") === "1";
  const events = await ledger.readAll();
  const state = reduceEvents(events);
  const view = selectPortfolioView(state, { includePaper });
  return c.json(view);
});

app.post("/v1/sync", async (c) => {
  const results = await syncAllVenuesToDb(ledger);
  const includePaper = c.req.query("paper") === "1";
  const events = await ledger.readAll();
  const view = selectPortfolioView(reduceEvents(events), { includePaper });
  return c.json({ results, portfolio: view });
});

app.get("/v1/verify", async (c) => {
  const check = await ledger.verify();
  return c.json(check);
});

app.get("/v1/markets", async (c) => {
  const markets = await fetchExoticMarkets();
  return c.json({ markets });
});

app.post("/v1/thesis", async (c) => {
  if (!isJsonContentType(c.req.header("content-type"))) {
    throw new HTTPException(415, { message: "JSON body required" });
  }
  const body = (await c.req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) throw new HTTPException(400, { message: "Invalid JSON body" });
  const entity = resolveEntity(String(body.entityId ?? ""));
  const summary = String(body.summary ?? "").trim();
  if (!summary) {
    throw new HTTPException(400, { message: "summary is required" });
  }
  const conviction = ConvictionSchema.catch("medium").parse(body.conviction);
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
    { owner: c.get("user").email },
  );
  const view = selectPortfolioView(reduceEvents(await ledger.readAll()));
  return c.json(view);
});

app.delete("/v1/thesis/:entityId", async (c) => {
  const entity = resolveEntity(decodeURIComponent(c.req.param("entityId")));
  await ledger.append(
    "THESIS_REMOVED",
    { entityId: entity.entityId },
    { owner: c.get("user").email },
  );
  const view = selectPortfolioView(reduceEvents(await ledger.readAll()));
  return c.json(view);
});

app.post("/v1/manual", async (c) => {
  if (!isJsonContentType(c.req.header("content-type"))) {
    throw new HTTPException(415, { message: "JSON body required" });
  }
  const body = (await c.req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) throw new HTTPException(400, { message: "Invalid JSON body" });
  const symbol = String(body.symbol ?? "").trim();
  const quantity = Number(body.quantity);
  const markPrice = Number(body.markPrice);
  const entryPrice =
    body.entryPrice !== undefined ? Number(body.entryPrice) : markPrice;
  if (!symbol || !(quantity > 0) || !Number.isFinite(markPrice)) {
    throw new HTTPException(400, {
      message: "valid symbol, quantity, markPrice required",
    });
  }
  const entity = resolveEntity(symbol, {
    name: body.name ? String(body.name) : undefined,
  });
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
    { owner: c.get("user").email },
  );
  const view = selectPortfolioView(reduceEvents(await ledger.readAll()));
  return c.json(view);
});

app.delete("/v1/manual/:entityId", async (c) => {
  const entity = resolveEntity(decodeURIComponent(c.req.param("entityId")));
  await ledger.append(
    "MANUAL_POSITION_REMOVED",
    { entityId: entity.entityId },
    { owner: c.get("user").email },
  );
  const view = selectPortfolioView(reduceEvents(await ledger.readAll()));
  return c.json(view);
});

app.all("/v1/*", (c) => c.json({ error: "Not found" }, 404));

// Same-origin static Vite SPA (no data baked into static bundle)
const STATIC_MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

app.get("*", async (c) => {
  const reqPath = c.req.path === "/" ? "index.html" : c.req.path.replace(/^\/+/, "");
  let filePath = resolve(webDistDir, reqPath);
  if (!filePath.startsWith(webDistDir + sep) && filePath !== resolve(webDistDir, "index.html")) {
    return c.json({ error: "Not found" }, 404);
  }
  try {
    const s = await stat(filePath);
    if (s.isDirectory()) filePath = resolve(filePath, "index.html");
  } catch {
    filePath = resolve(webDistDir, "index.html");
  }
  const buf = await readFile(filePath).catch(() => null);
  if (!buf) {
    return c.json({ error: "Web bundle not built" }, 404);
  }
  const ext = extname(filePath).toLowerCase();
  const mime = STATIC_MIME[ext] ?? "application/octet-stream";
  const cache = reqPath.startsWith("assets/")
    ? "public, max-age=31536000, immutable"
    : "no-cache";
  return c.body(new Uint8Array(buf), 200, {
    "Content-Type": mime,
    "Cache-Control": cache,
  });
});

app.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json({ error: error.message }, error.status);
  }
  console.error(error);
  return c.json({ error: "Internal server error" }, 500);
});

export { app, ledger };
