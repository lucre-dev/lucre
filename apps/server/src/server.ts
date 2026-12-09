import { serve } from "@hono/node-server";
import { app, ledger } from "./index.js";
import { startPeriodicSync } from "./sync.js";

const port = Number(process.env.PORT) || 3030;

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`lucre server listening on http://0.0.0.0:${info.port}`);
});

startPeriodicSync(ledger);
