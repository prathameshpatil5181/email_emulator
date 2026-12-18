# Email Emulator

A local web app for previewing FTL/HTML email templates in real time across email clients — Classic Outlook, Outlook.com, Gmail, Apple Mail, Gmail app, Yahoo, AOL and their light/dark and Windows/macOS font variants.

Previews are produced by [`@hyper-elements/email-clients`](https://www.npmjs.com/package/@hyper-elements/email-clients) (`renderInEmailClients`) and rendered in self-contained preview iframes.

## Quick start

Requires Node.js 20.19+ (developed on Node 24).

```bash
npm install
npm run dev
```

Open **http://localhost:5173**.

The repo ships a generic sample template (`templates/payment-email.ftl`) and sample values (`templates/values.json`). To preview your own template locally without committing it, use git-ignored `*.private.*` filenames:

```bash
TEMPLATE_PATH=templates/my-email.private.ftl VALUES_PATH=templates/my-values.private.json npm run dev
```

Files matching `templates/*.private.*` are ignored by git.

To also expose the UI to other devices on your local network:

```bash
npm run dev:lan
```

Then open `http://<your-lan-ip>:5173` (for example `http://192.168.1.11:5173`). The Vite dev server binds to `0.0.0.0`; the API and previews stay on `127.0.0.1` and are reached through Vite's proxy. Use `npm run start:lan` for the production build instead. There is no authentication — anyone who can reach the port can edit the template and save it to disk, so only use this on a trusted network or firewall the port.

`npm run dev` starts two processes with `concurrently`:

- **API server** (Express 5 + `ws` + `chokidar`) on `http://127.0.0.1:8787`
- **Vite dev server** for the React UI on `http://localhost:5173`, proxying `/api` and `/ws` to the API server

### Production build

```bash
npm run build
npm start
```

Then open **http://127.0.0.1:8787** — the API server serves the built UI from `dist/web`.

## What you can do

- **Live template editing** — the left sidebar has a CodeMirror HTML editor with syntax highlighting, matching-bracket highlighting, auto-closing tags/brackets, autocomplete, fold gutter, find/replace, and HTML formatting tools (undo/redo, bold/italic/underline, link, image, heading, lists, blockquote, inline code, indent/outdent, comment toggle). **Expand** (top-right of the editor toolbar, or `Esc` to leave) opens the editor full screen while keeping Save/Reload available. While **Live** is on, edits update every preview automatically (debounced ~260 ms, latest request wins).
- **Resizable layout** — drag the vertical boundary between the sidebar and the preview area to resize either side; preview cards rescale live while you drag. Double-click the boundary to reset it to 400 px, or focus it and use the arrow keys (hold `Shift` for larger steps; `Home` resets). Previews always keep at least 360 px of width, and the sidebar width is saved in `localStorage`. The boundary is hidden in the stacked narrow-screen layout (≤ 860 px).
- **Live or manual updates** — **Live** (on by default) keeps previews in sync automatically. Toggle it off to pause rendering while you edit: a **Preview is out of date** banner appears when the template, values, selected clients, dark mode, or fonts change, and the previews refresh only when you click **Update preview** (in the toolbar or the banner). **Update preview** also works while Live is on to render immediately without waiting for the debounce. The Live setting persists in `localStorage`. Initial page load always renders one set of previews, even with Live off.
- **Save `.ftl`** — writes the editor content atomically to the active template file (`templates/payment-email.ftl` by default, or the file set by `TEMPLATE_PATH`). Nothing is written to disk until you click **Save .ftl**.
- **Sync with your IDE** — a file watcher pushes disk changes over WebSocket. If the editor has no unsaved edits it reloads automatically; if you have unsaved edits, a **File changed on disk** banner lets you reload the file or keep working.
- **Variable values** — every `${NAME}` placeholder in the template gets a field in the **Values** tab, automatically (type inferred: plain text, color picker + hex, URL, raw HTML textarea). HTML placeholders such as `COMPANYLOGO` and `MESSAGEBODY` are inserted verbatim, without escaping. Values persist in `localStorage`, with defaults from `templates/values.json`. New placeholders added to the template appear as soon as you type them (and pick up a sample value if one exists).
- **Clients & variants** — choose any combination of email clients from the **Clients** menu. Toggle **Dark mode** and **Webmail fonts** (Windows / macOS) in the toolbar. A last remaining client or font platform can't be deselected.
- **Checks** — client compatibility diagnostics reported by the library, plus missing values and variants that aren't previewed, in the **Checks** drawer.
- **Preview cards** — each preview iframe auto-measures its height and scales to fit its card. A colored dot shows whether the preview drew cleanly (`ok`), had missing fonts/images (`incomplete`), or failed. Use the external-link button to open a preview full-page in a new tab.

## Configuration

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `TEMPLATE_PATH` | `templates/payment-email.ftl` | Path to the `.ftl` template to load and save |
| `VALUES_PATH` | `templates/values.json` | Path to the JSON sample/default placeholder values |
| `PORT` | `8787` | API server port (also used by the Vite proxy target) |
| `HOST` | `127.0.0.1` | API server bind address (set `0.0.0.0` to expose the production server directly) |
| `WEB_HOST` | `127.0.0.1` | Vite dev server bind address (`0.0.0.0` via `npm run dev:lan`) |
| `WEB_PORT` | `5173` | Vite dev server port |

Example: `TEMPLATE_PATH=/path/to/other-email.ftl VALUES_PATH=/path/to/values.json npm run dev`

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Run API server + Vite dev server together (localhost only) |
| `npm run dev:lan` | Same, but Vite listens on `0.0.0.0` for local-network access |
| `npm run dev:server` | Run only the API server with `tsx watch` |
| `npm run dev:web` | Run only the Vite dev server |
| `npm run build` | Type-check the server and build the UI into `dist/web` |
| `npm start` | Run the production server (expects `dist/web` from `npm run build`) |
| `npm run start:lan` | Production server bound to `0.0.0.0` for local-network access |
| `npm run typecheck` | Type-check server and web code without emitting |

## How it works

1. The server reads the template from disk and keeps the latest template in memory.
2. `POST /api/render` substitutes `${NAME}` placeholders with the supplied values in a single pass, validates that the result is a full HTML document (`<html>…</html>`), and calls `renderInEmailClients(html, { emailClients, dark, computers })`.
3. The returned self-contained preview HTML documents are cached content-addressed (`sha256(html).slice(0, 24)` + preview id, LRU of 160) and served at `GET /api/preview/:hash/:id` with immutable cache headers. The browser puts them in same-origin iframes and measures their height via `ResizeObserver`.
4. A latest-wins render queue (one render running, one waiting) plus client-side debounce/abort/sequence guards keeps rendering responsive while you type.

### API

| Method & path | Purpose |
| --- | --- |
| `GET /api/state` | Current template, revision, placeholder list, sample values, client catalog |
| `PUT /api/template` | Replace the in-memory template (not written to disk) |
| `POST /api/template/save` | Write the template to the `.ftl` file on disk |
| `POST /api/template/reload` | Discard in-memory edits and re-read the file from disk |
| `POST /api/render` | Render previews; returns metadata + preview URLs (422 for invalid HTML, 202 if superseded) |
| `GET /api/preview/:hash/:id` | Serve a cached preview HTML document |
| WS `/ws` | Server pushes `template-changed` when the file changes on disk |

## Project layout

```
templates/
  payment-email.ftl     # generic sample FTL template shipped with the repo
  values.json           # generic sample placeholder values
server/src/
  index.ts              # Express app, REST routes, WebSocket, file watcher
  emulator.ts           # renderEmail(), preview cache, latest-wins queue
  template.ts           # placeholder parsing, substitution, HTML validation
  catalog.ts            # client groups, defaults, labels
  values.ts             # loads templates/values.json
  paths.ts              # TEMPLATE_PATH / VALUES_PATH / WEB_DIST resolution
web/src/
  App.tsx               # app state, debounced rendering, WS sync, save/reload
  components/           # Toolbar, TemplateEditor, VariablesPanel, PreviewGrid, ChecksDrawer
  styles.css            # dark dashboard theme
```

## Limitations & notes

- **Plain `${NAME}` substitution only.** FreeMarker directives such as `<#if>`, `<#list>`, or `${a!b}` are not evaluated; values are inserted verbatim. Placeholder names must match `[A-Za-z_][A-Za-z0-9_.-]*`. A value containing `${OTHER}` is not expanded again.
- **Full HTML documents only.** The rendered HTML must start with `<html>` (optionally after a doctype / comments) and end with `</html>` (whitespace or comments after it are fine).
- **`values.json` is read at server startup.** Restart the dev server after editing `templates/values.json`. Browser values live in `localStorage` and survive reloads; use **Reset to samples** in the Values tab to restore the defaults.
- **Remote assets.** Client fonts for the drawing models load from jsDelivr, and the template's images/background load from their remote URLs. Without network access, previews still draw but are marked `incomplete`.
- **Previews are approximations.** Each preview is the library's model of a client, not the real client. The preview page itself lists what the model removed or changed (e.g. `border-radius`, 3-digit `bgcolor` for Classic Outlook).
- **Classic Outlook and VML cards.** The Classic Outlook drawing model in `@hyper-elements/email-clients@0.5.5` converts every `<v:roundrect>` into a fixed-size button-like box (`overflow: hidden`) and ignores `v:textbox` `mso-fit-shape-to-text`. If your own template wraps a whole card in a `<!--[if mso]>` VML `v:roundrect`, the Classic Outlook preview collapses that card to a thin strip. This is the library's rendering of the VML (it reports "Drawn." and lists only the other changes), not a loading problem in this app; other clients ignore the `mso` conditional block. Use a table-based card or move the VML wrapper if you need Classic Outlook to draw the full card.
- **Health checks / diagnostics.** The library's `email/html-css` finding for Outlook in the sample template (an `@media` in a `<style>`) is reported as informational and expected.
