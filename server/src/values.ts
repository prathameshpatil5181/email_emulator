import { existsSync, readFileSync } from "node:fs";
import { VALUES_PATH } from "./paths.js";

/** Sample values from templates/values.json, used as defaults for every placeholder. */
export function loadSampleValues(): Record<string, string> {
  if (!existsSync(VALUES_PATH)) return {};
  try {
    const raw = JSON.parse(readFileSync(VALUES_PATH, "utf8")) as Record<string, unknown>;
    const values: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (value === null || value === undefined) continue;
      values[key] = typeof value === "string" ? value : String(value);
    }
    return values;
  } catch (err) {
    console.error(`[values] Could not read ${VALUES_PATH}:`, err);
    return {};
  }
}
