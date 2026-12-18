import type { PlaceholderKind } from "./types";

export const SHORT_CLIENT_NAMES: Record<string, string> = {
  outlook: "Outlook (classic)",
  "outlook-com": "Outlook.com",
  "outlook-mac": "Outlook for Mac",
  gmail: "Gmail",
  "gmail-app": "Gmail app",
  "gmail-app-other": "Gmail app (other account)",
  "apple-mail": "Apple Mail",
  yahoo: "Yahoo Mail",
  aol: "AOL Mail",
};

export function shortClientName(id: string, labels?: Record<string, string>): string {
  return SHORT_CLIENT_NAMES[id] ?? labels?.[id] ?? id;
}

export const KIND_LABELS: Record<PlaceholderKind, string> = {
  text: "Text",
  color: "Color",
  url: "URL",
  html: "HTML",
};

export const KIND_HINTS: Record<PlaceholderKind, string> = {
  text: "Plain text, inserted as-is",
  color: "CSS color (hex values work with the picker)",
  url: "URL for an image, link or href attribute",
  html: "Raw HTML inserted into the template without escaping",
};
