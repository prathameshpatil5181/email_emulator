import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = path.resolve(here, "../..");

export const TEMPLATE_PATH = process.env.TEMPLATE_PATH
  ? path.resolve(process.env.TEMPLATE_PATH)
  : path.join(ROOT_DIR, "templates", "payment-email.ftl");

export const VALUES_PATH = process.env.VALUES_PATH
  ? path.resolve(process.env.VALUES_PATH)
  : path.join(ROOT_DIR, "templates", "values.json");

export const WEB_DIST = path.join(ROOT_DIR, "dist", "web");

export function displayPath(filePath: string): string {
  const rel = path.relative(ROOT_DIR, filePath);
  return rel && !rel.startsWith("..") ? rel : filePath;
}
