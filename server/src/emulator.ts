import { createHash } from "node:crypto";
import {
  renderInEmailClients,
  type Computer,
  type EmailClient,
  type EmailHtmlDiagnostic,
  type Skipped,
} from "@hyper-elements/email-clients";
import {
  DEFAULT_CLIENTS,
  DEFAULT_COMPUTERS,
  PREVIEW_CLIENTS,
} from "./catalog.js";
import {
  parsePlaceholders,
  substitute,
  validateHtmlDocument,
  type Placeholder,
} from "./template.js";

export interface RenderRequest {
  template: string;
  values: Record<string, unknown>;
  clients?: string[];
  dark?: boolean;
  computers?: string[];
}

export interface PreviewMeta {
  id: string;
  client: string;
  model: string;
  computer: string | null;
  variant: string;
  dark: boolean;
  width: number;
  filename: string;
  approximate: boolean;
  hash: string;
  url: string;
}

export interface RenderResponse {
  renderId: string;
  previews: PreviewMeta[];
  skipped: Skipped[];
  diagnostics: EmailHtmlDiagnostic[];
  missing: string[];
  placeholders: Placeholder[];
  durationMs: number;
  clients: string[];
  dark: boolean;
  computers: string[];
}

export class RenderError extends Error {
  status: number;
  placeholders: Placeholder[];

  constructor(message: string, status: number, placeholders: Placeholder[] = []) {
    super(message);
    this.name = "RenderError";
    this.status = status;
    this.placeholders = placeholders;
  }
}

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

// ---------------------------------------------------------------------------
// Rendered preview HTML cache (content-addressed, served to iframes)
// ---------------------------------------------------------------------------

const PREVIEW_CACHE_MAX = 160;
const previewCache = new Map<string, string>();

function cachePreview(key: string, html: string): void {
  if (previewCache.has(key)) previewCache.delete(key);
  previewCache.set(key, html);
  while (previewCache.size > PREVIEW_CACHE_MAX) {
    const oldest = previewCache.keys().next().value;
    if (oldest === undefined) break;
    previewCache.delete(oldest);
  }
}

export function getPreviewHtml(hash: string, id: string): string | undefined {
  const key = `${hash}:${id}`;
  const html = previewCache.get(key);
  if (html !== undefined) {
    // Refresh LRU position.
    previewCache.delete(key);
    previewCache.set(key, html);
  }
  return html;
}

// ---------------------------------------------------------------------------
// Latest-wins render queue: at most one render runs and one waits.
// A queued render that gets superseded resolves with null.
// ---------------------------------------------------------------------------

interface RenderJob {
  run: () => Promise<RenderResponse>;
  resolve: (value: RenderResponse | null) => void;
  reject: (err: unknown) => void;
}

let pendingJob: RenderJob | null = null;
let pumping = false;

export function scheduleRender(run: () => Promise<RenderResponse>): Promise<RenderResponse | null> {
  if (pendingJob) pendingJob.resolve(null);
  return new Promise<RenderResponse | null>((resolve, reject) => {
    pendingJob = { run, resolve, reject };
    void pump();
  });
}

async function pump(): Promise<void> {
  if (pumping) return;
  pumping = true;
  try {
    while (pendingJob) {
      const job = pendingJob;
      pendingJob = null;
      try {
        job.resolve(await job.run());
      } catch (err) {
        job.reject(err);
      }
    }
  } finally {
    pumping = false;
  }
}

// ---------------------------------------------------------------------------
// Options normalisation
// ---------------------------------------------------------------------------

const previewClientSet = new Set(PREVIEW_CLIENTS);

function normalizeClients(input: unknown): string[] {
  const list = Array.isArray(input) ? input.filter((c): c is string => typeof c === "string" && previewClientSet.has(c)) : [];
  const unique = [...new Set(list)];
  return unique.length > 0 ? unique : [...DEFAULT_CLIENTS];
}

function normalizeComputers(input: unknown): Computer[] {
  const allowed: Computer[] = ["windows", "mac"];
  const list = Array.isArray(input) ? input.filter((c): c is Computer => c === "windows" || c === "mac") : [];
  const unique = [...new Set(list)];
  return unique.length > 0 ? unique : ([...DEFAULT_COMPUTERS] as Computer[]);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

export async function renderEmail(req: RenderRequest): Promise<RenderResponse> {
  const template = typeof req.template === "string" ? req.template : "";
  const values = req.values && typeof req.values === "object" ? req.values : {};
  const placeholders = parsePlaceholders(template);
  const { html, missing } = substitute(template, values);

  const docError = validateHtmlDocument(html);
  if (docError) throw new RenderError(docError, 422, placeholders);

  const clients = normalizeClients(req.clients);
  const computers = normalizeComputers(req.computers);
  const dark = Boolean(req.dark);

  const startedAt = performance.now();
  let result;
  try {
    result = await renderInEmailClients(html, {
      emailClients: clients as EmailClient[],
      dark,
      computers,
    });
  } catch (err) {
    const code = (err as { code?: string })?.code ?? (err as { name?: string })?.name;
    const detail = err instanceof Error ? err.message : String(err);
    const prefix = code && code !== "Error" ? `[${code}] ` : "";
    throw new RenderError(`Email client emulator failed: ${prefix}${detail}`, 500, placeholders);
  }
  const durationMs = Math.round(performance.now() - startedAt);

  const previews: PreviewMeta[] = result.previews.map((preview) => {
    const hash = sha256(preview.html).slice(0, 24);
    cachePreview(`${hash}:${preview.id}`, preview.html);
    return {
      id: preview.id,
      client: preview.client,
      model: preview.model,
      computer: preview.computer ?? null,
      variant: preview.variant,
      dark: preview.dark,
      width: preview.width,
      filename: preview.filename,
      approximate: preview.approximate,
      hash,
      url: `/api/preview/${hash}/${encodeURIComponent(preview.id)}`,
    };
  });

  const renderId = sha256(`${html}\u0000${clients.join(",")}\u0000${dark}\u0000${computers.join(",")}`).slice(0, 12);

  return {
    renderId,
    previews,
    skipped: result.skipped,
    diagnostics: result.diagnostics,
    missing,
    placeholders,
    durationMs,
    clients,
    dark,
    computers,
  };
}
