import type { Computer, RenderOptions } from "./types";

const VALUES_KEY = "email-emulator:values:v1";
const OPTIONS_KEY = "email-emulator:options:v1";
const SIDEBAR_WIDTH_KEY = "email-emulator:sidebar-width:v1";
const LIVE_KEY = "email-emulator:live:v1";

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

export function loadStoredSidebarWidth(): number | null {
  try {
    const raw = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveStoredSidebarWidth(width: number): void {
  try {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(Math.round(width)));
  } catch {
    /* storage might be unavailable */
  }
}

export function loadStoredLive(): boolean {
  try {
    return localStorage.getItem(LIVE_KEY) !== "false";
  } catch {
    return true;
  }
}

export function saveStoredLive(live: boolean): void {
  try {
    localStorage.setItem(LIVE_KEY, live ? "true" : "false");
  } catch {
    /* storage might be unavailable */
  }
}
