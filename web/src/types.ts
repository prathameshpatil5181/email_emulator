export type PlaceholderKind = "text" | "color" | "url" | "html";

export interface Placeholder {
  name: string;
  count: number;
  kind: PlaceholderKind;
  firstLine: number;
}

export interface ClientOption {
  id: string;
  label: string;
  description: string;
}

export interface ClientGroup {
  label: string;
  clients: ClientOption[];
}

export interface StateResponse {
  template: string;
  revision: number;
  templatePath: string;
  templateFile: string;
  placeholders: Placeholder[];
  sampleValues: Record<string, string>;
  clientGroups: ClientGroup[];
  clientLabels: Record<string, string>;
  defaultClients: string[];
  defaultComputers: string[];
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

export interface Skipped {
  client: string;
  dark: boolean;
  reason: string;
}

export interface Diagnostic {
  code: string;
  severity: "info" | "warning" | string;
  message: string;
  clients?: string[];
  fix?: string;
  see?: string;
  path?: string;
  line: number | null;
  excerpt?: string;
}

export interface RenderResponse {
  renderId: string;
  previews: PreviewMeta[];
  skipped: Skipped[];
  diagnostics: Diagnostic[];
  missing: string[];
  placeholders: Placeholder[];
  durationMs: number;
  clients: string[];
  dark: boolean;
  computers: string[];
}

export interface RenderOptions {
  clients: string[];
  dark: boolean;
  computers: string[];
}

export type RenderStatus = "idle" | "rendering" | "ready" | "error";

export interface RenderState {
  status: RenderStatus;
  previews: PreviewMeta[];
  diagnostics: Diagnostic[];
  skipped: Skipped[];
  missing: string[];
  durationMs: number | null;
  updatedAt: number | null;
  error: string | null;
}

export type Computer = "windows" | "mac";
