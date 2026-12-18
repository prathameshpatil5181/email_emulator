import { existsSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { readFile, rename, writeFile } from "node:fs/promises";
import express, { type NextFunction, type Request, type Response } from "express";
import chokidar, { type FSWatcher } from "chokidar";
import { WebSocket, WebSocketServer } from "ws";
import {
  CLIENT_GROUPS,
  CLIENT_LABELS,
  DEFAULT_CLIENTS,
  DEFAULT_COMPUTERS,
} from "./catalog.js";
import { getPreviewHtml, RenderError, renderEmail, scheduleRender } from "./emulator.js";
import { displayPath, TEMPLATE_PATH, WEB_DIST } from "./paths.js";
import { parsePlaceholders } from "./template.js";
import { loadSampleValues } from "./values.js";

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? "127.0.0.1";

interface TemplateState {
  template: string;
  revision: number;
}

let state: TemplateState;

try {
  state = { template: await readFile(TEMPLATE_PATH, "utf8"), revision: 1 };
} catch (err) {
  console.error(`[server] Cannot read template at ${TEMPLATE_PATH}`);
  console.error(`[server] ${err instanceof Error ? err.message : String(err)}`);
  console.error("[server] Put your .ftl template there or set TEMPLATE_PATH=/path/to/template.ftl");
  process.exit(1);
}

const sampleValues = loadSampleValues();

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "12mb" }));

const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

function broadcast(message: unknown): void {
  const payload = JSON.stringify(message);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(payload);
  }
}

wss.on("connection", (socket) => {
  socket.send(JSON.stringify({ type: "hello", revision: state.revision }));
});

// ---------------------------------------------------------------------------
// Template file watcher: IDE saves push the new template to the browser.
// ---------------------------------------------------------------------------

async function handleDiskChange(): Promise<void> {
  try {
    const text = await readFile(TEMPLATE_PATH, "utf8");
    if (text === state.template) return;
    state = { template: text, revision: state.revision + 1 };
    broadcast({ type: "template-changed", template: text, revision: state.revision });
    console.log(`[server] ${displayPath(TEMPLATE_PATH)} changed on disk -> revision ${state.revision}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    broadcast({ type: "template-error", message: `Could not read ${displayPath(TEMPLATE_PATH)}: ${message}` });
  }
}

const watcher: FSWatcher = chokidar.watch(TEMPLATE_PATH, {
  ignoreInitial: true,
  awaitWriteFinish: { stabilityThreshold: 80, pollInterval: 20 },
});
watcher.on("change", () => void handleDiskChange());
watcher.on("add", () => void handleDiskChange());
watcher.on("error", (err) => console.error("[server] Watcher error:", err));

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

app.get("/api/state", (_req, res) => {
  res.json({
    template: state.template,
    revision: state.revision,
    templatePath: displayPath(TEMPLATE_PATH),
    templateFile: TEMPLATE_PATH,
    placeholders: parsePlaceholders(state.template),
    sampleValues,
    clientGroups: CLIENT_GROUPS,
    clientLabels: CLIENT_LABELS,
    defaultClients: DEFAULT_CLIENTS,
    defaultComputers: DEFAULT_COMPUTERS,
  });
});

/** In-memory template update from the browser editor (does not touch the file). */
app.put("/api/template", (req, res) => {
  const template = req.body?.template;
  if (typeof template !== "string") {
    res.status(400).json({ error: { message: "Body must include a template string." } });
    return;
  }
  if (template !== state.template) {
    state = { template, revision: state.revision + 1 };
  }
  res.json({ revision: state.revision });
});

/** Explicit save: writes the editor content to the .ftl file on disk. */
app.post("/api/template/save", async (req, res) => {
  const template = typeof req.body?.template === "string" ? (req.body.template as string) : state.template;
  const previous = state;
  if (template !== state.template) {
    state = { template, revision: state.revision + 1 };
  }
  const tmpPath = path.join(
    path.dirname(TEMPLATE_PATH),
    `.${path.basename(TEMPLATE_PATH)}.tmp-${process.pid}-${Date.now()}`,
  );
  try {
    await writeFile(tmpPath, template, "utf8");
    await rename(tmpPath, TEMPLATE_PATH);
  } catch (err) {
    state = previous;
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: { message: `Could not save ${displayPath(TEMPLATE_PATH)}: ${message}` } });
    return;
  }
  console.log(`[server] Saved ${displayPath(TEMPLATE_PATH)} -> revision ${state.revision}`);
  res.json({ saved: true, revision: state.revision, templatePath: displayPath(TEMPLATE_PATH) });
});

/** Discard in-memory edits and read the file from disk again. */
app.post("/api/template/reload", async (_req, res) => {
  try {
    const text = await readFile(TEMPLATE_PATH, "utf8");
    state = { template: text, revision: state.revision + 1 };
    res.json({ template: text, revision: state.revision });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: { message: `Could not read ${displayPath(TEMPLATE_PATH)}: ${message}` } });
  }
});

app.post("/api/render", async (req, res) => {
  const body = req.body ?? {};
  const template = typeof body.template === "string" ? (body.template as string) : "";
  const fallbackPlaceholders = parsePlaceholders(template);
  try {
    const result = await scheduleRender(() =>
      renderEmail({
        template,
        values: body.values && typeof body.values === "object" ? body.values : {},
        clients: body.clients,
        dark: body.dark,
        computers: body.computers,
      }),
    );
    if (result === null) {
      res.status(202).json({ superseded: true });
      return;
    }
    res.json(result);
  } catch (err) {
    if (err instanceof RenderError) {
      res.status(err.status).json({ error: { message: err.message }, placeholders: err.placeholders });
      return;
    }
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: { message }, placeholders: fallbackPlaceholders });
  }
});

app.get("/api/preview/:hash/:id", (req, res) => {
  const hash = String(req.params.hash ?? "");
  const id = String(req.params.id ?? "");
  const html = getPreviewHtml(hash, id);
  if (html === undefined) {
    res
      .status(404)
      .setHeader("Cache-Control", "no-store")
      .type("html")
      .send(
        '<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;display:grid;place-items:center;height:100vh;font:14px system-ui,sans-serif;color:#475569;background:#f8fafc}</style></head><body><p>This preview is no longer cached. It will reappear after the next render.</p></body></html>',
      );
    return;
  }
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.type("html").send(html);
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: { message: "Not found" } });
});

// ---------------------------------------------------------------------------
// Static frontend (production build) — in dev, Vite serves the UI on :5173
// ---------------------------------------------------------------------------

const indexHtmlPath = path.join(WEB_DIST, "index.html");
if (existsSync(indexHtmlPath)) {
  app.use(express.static(WEB_DIST, { index: false, maxAge: "1h" }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method === "GET" && !req.path.startsWith("/api/") && req.path !== "/ws") {
      res.sendFile(indexHtmlPath);
      return;
    }
    next();
  });
} else if (process.env.NODE_ENV === "production") {
  console.error("[server] dist/web/index.html not found — run `npm run build` first.");
}

// JSON / body parser errors -> JSON responses instead of Express HTML pages.
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const message = err instanceof Error ? err.message : "Request failed";
  res.status(400).json({ error: { message } });
});

server.listen(PORT, HOST, () => {
  console.log(`[server] Email emulator API on http://${HOST}:${PORT}`);
  console.log(`[server] Template: ${displayPath(TEMPLATE_PATH)} (${state.template.length} chars)`);
});

let closing = false;
async function shutdown(): Promise<void> {
  if (closing) return;
  closing = true;
  try {
    await watcher.close();
  } catch {
    /* ignore */
  }
  for (const client of wss.clients) client.terminate();
  wss.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 600).unref();
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
