import type { Placeholder, RenderOptions, RenderResponse, StateResponse } from "./types";

export class ApiError extends Error {
  status: number;
  placeholders?: Placeholder[];

  constructor(message: string, status: number, placeholders?: Placeholder[]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.placeholders = placeholders;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const payload = data as { error?: { message?: string }; placeholders?: Placeholder[] } | null;
    throw new ApiError(payload?.error?.message ?? `Request failed (${res.status})`, res.status, payload?.placeholders);
  }
  return data as T;
}

export interface RenderPayload extends RenderOptions {
  template: string;
  values: Record<string, string>;
}

export const api = {
  getState: () => request<StateResponse>("/api/state"),

  render: (payload: RenderPayload, signal?: AbortSignal) =>
    request<RenderResponse | { superseded: true }>("/api/render", {
      method: "POST",
      body: JSON.stringify(payload),
      signal,
    }),

  updateTemplate: (template: string) =>
    request<{ revision: number }>("/api/template", {
      method: "PUT",
      body: JSON.stringify({ template }),
    }),

  saveTemplate: (template: string) =>
    request<{ saved: boolean; revision: number; templatePath: string }>("/api/template/save", {
      method: "POST",
      body: JSON.stringify({ template }),
    }),

  reloadTemplate: () =>
    request<{ template: string; revision: number }>("/api/template/reload", { method: "POST" }),
};
