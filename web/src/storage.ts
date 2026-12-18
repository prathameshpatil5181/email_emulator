import type { Computer, RenderOptions } from "./types";

const VALUES_KEY = "email-emulator:values:v1";
const OPTIONS_KEY = "email-emulator:options:v1";

export function loadStoredValues(): Record<string, string> {
  try {
    const raw = localStorage.getItem(VALUES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const values: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === "string") values[key] = value;
    }
    return values;
  } catch {
    return {};
  }
}

export function saveStoredValues(values: Record<string, string>): void {
  try {
    localStorage.setItem(VALUES_KEY, JSON.stringify(values));
  } catch {
    /* storage might be unavailable */
  }
}

export interface StoredOptions {
  clients?: string[];
  dark?: boolean;
  computers?: Computer[];
}

export function loadStoredOptions(): StoredOptions {
  try {
    const raw = localStorage.getItem(OPTIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredOptions;
    if (!parsed || typeof parsed !== "object") return {};
    const result: StoredOptions = {};
    if (Array.isArray(parsed.clients)) result.clients = parsed.clients.filter((c): c is string => typeof c === "string");
    if (typeof parsed.dark === "boolean") result.dark = parsed.dark;
    if (Array.isArray(parsed.computers)) {
      result.computers = parsed.computers.filter((c): c is Computer => c === "windows" || c === "mac");
    }
    return result;
  } catch {
    return {};
  }
}

export function saveStoredOptions(options: RenderOptions): void {
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
  } catch {
    /* storage might be unavailable */
  }
}
