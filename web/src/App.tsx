import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "./api";
import type { Computer, Placeholder, RenderOptions, RenderState, StateResponse } from "./types";
import { loadStoredOptions, loadStoredValues, saveStoredOptions, saveStoredValues } from "./storage";
import TemplateEditor from "./components/TemplateEditor";
import VariablesPanel from "./components/VariablesPanel";
import Toolbar from "./components/Toolbar";
import PreviewGrid from "./components/PreviewGrid";
import ChecksDrawer from "./components/ChecksDrawer";
import { IconCheck, IconEnvelope, IconReload, IconSave, IconWarning } from "./components/Icons";

const EMPTY_RENDER: RenderState = {
  status: "idle",
  previews: [],
  diagnostics: [],
  skipped: [],
  missing: [],
  durationMs: null,
  updatedAt: null,
  error: null,
};

interface ToastState {
  kind: "ok" | "error";
  text: string;
  id: number;
}

interface PendingDisk {
  template: string;
  revision: number;
}

function orderByCatalog(ids: Iterable<string>, groups: StateResponse["clientGroups"] | undefined): string[] {
  if (!groups) return [...new Set(ids)];
  const set = new Set(ids);
  return groups.flatMap((g) => g.clients.map((c) => c.id)).filter((id) => set.has(id));
}

export default function App() {
  const [boot, setBoot] = useState<StateResponse | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [template, setTemplate] = useState("");
  const [diskTemplate, setDiskTemplate] = useState("");
  const [revision, setRevision] = useState(0);
  const [pendingDisk, setPendingDisk] = useState<PendingDisk | null>(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"template" | "values">("template");
  const [editorExpanded, setEditorExpanded] = useState(false);

  const [values, setValues] = useState<Record<string, string>>({});
  const [options, setOptions] = useState<RenderOptions>({ clients: [], dark: false, computers: [] });
  const [placeholders, setPlaceholders] = useState<Placeholder[]>([]);
  const [render, setRender] = useState<RenderState>(EMPTY_RENDER);
  const [checksOpen, setChecksOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const templateRef = useRef(template);
  const diskTemplateRef = useRef(diskTemplate);
  const pendingDiskRef = useRef(pendingDisk);
  const lastPutTemplateRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    templateRef.current = template;
  }, [template]);
  useEffect(() => {
    diskTemplateRef.current = diskTemplate;
  }, [diskTemplate]);
  useEffect(() => {
    pendingDiskRef.current = pendingDisk;
  }, [pendingDisk]);

  const showToast = useCallback((kind: "ok" | "error", text: string) => {
    setToast({ kind, text, id: Date.now() });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), kind === "error" ? 6500 : 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Escape leaves the expanded editor (unless it's closing a CodeMirror panel/tooltip).
  useEffect(() => {
    if (!editorExpanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest(".cm-panels, .cm-tooltip")) return;
      setEditorExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editorExpanded]);

  // -------------------------------------------------------------------------
  // Initial load
  // -------------------------------------------------------------------------

  useEffect(() => {
    let cancelled = false;
    setBootError(null);
    api
      .getState()
      .then((state) => {
        if (cancelled) return;
        const storedValues = loadStoredValues();
        const nextValues: Record<string, string> = { ...state.sampleValues, ...storedValues };
        for (const p of state.placeholders) {
          if (nextValues[p.name] === undefined) nextValues[p.name] = "";
        }

        const validIds = new Set(state.clientGroups.flatMap((g) => g.clients.map((c) => c.id)));
        const storedOptions = loadStoredOptions();
        let clients = orderByCatalog(
          (storedOptions.clients ?? []).filter((id) => validIds.has(id)),
          state.clientGroups,
        );
        if (clients.length === 0) {
          clients = orderByCatalog(
            state.defaultClients.filter((id) => validIds.has(id)),
            state.clientGroups,
          );
        }
        let computers = (storedOptions.computers ?? []).filter(
          (c): c is Computer => c === "windows" || c === "mac",
        );
        if (computers.length === 0) {
          computers = state.defaultComputers.filter(
            (c): c is Computer => c === "windows" || c === "mac",
          );
        }
        if (computers.length === 0) computers = ["windows"];
        computers = (["windows", "mac"] as Computer[]).filter((c) => computers.includes(c));

        lastPutTemplateRef.current = state.template;
        setBoot(state);
        setTemplate(state.template);
        setDiskTemplate(state.template);
        setRevision(state.revision);
        setValues(nextValues);
        setPlaceholders(state.placeholders);
        setOptions({ clients, dark: Boolean(storedOptions.dark), computers });
        setRender(EMPTY_RENDER);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setBootError(err instanceof Error ? err.message : "Could not reach the emulator server");
      });
    return () => {
      cancelled = true;
    };
  }, [retryTick]);

  // Persist values and options in this browser.
  useEffect(() => {
    if (boot) saveStoredValues(values);
  }, [boot, values]);

  useEffect(() => {
    if (boot) saveStoredOptions(options);
  }, [boot, options]);

  const applyPlaceholders = useCallback(
    (list: Placeholder[]) => {
      setPlaceholders(list);
      setValues((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const p of list) {
          if (next[p.name] === undefined) {
            // New placeholders pick up a sample value if values.json has one.
            next[p.name] = boot?.sampleValues[p.name] ?? "";
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    },
    [boot],
  );

  // -------------------------------------------------------------------------
  // Live render (debounced, latest request wins, previous previews stay on screen)
  // -------------------------------------------------------------------------

  const renderSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const hasRenderedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!boot) return;
    const seq = ++renderSeqRef.current;
    const delay = hasRenderedRef.current ? 260 : 0;
    hasRenderedRef.current = true;

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (lastPutTemplateRef.current !== template) {
        lastPutTemplateRef.current = template;
        void api.updateTemplate(template).catch(() => {
          /* the render request below reports errors */
        });
      }

      setRender((prev) => ({ ...prev, status: "rendering", error: null }));

      try {
        const response = await api.render(
          {
            template,
            values,
            clients: options.clients,
            dark: options.dark,
            computers: options.computers,
          },
          controller.signal,
        );
        if (!mountedRef.current || seq !== renderSeqRef.current) return;
        if ("superseded" in response) return;
        setRender({
          status: "ready",
          previews: response.previews,
          diagnostics: response.diagnostics,
          skipped: response.skipped,
          missing: response.missing,
          durationMs: response.durationMs,
          updatedAt: Date.now(),
          error: null,
        });
        applyPlaceholders(response.placeholders);
      } catch (err: unknown) {
        if (controller.signal.aborted || seq !== renderSeqRef.current || !mountedRef.current) return;
        if (err instanceof ApiError) {
          if (err.placeholders) applyPlaceholders(err.placeholders);
          setRender((prev) => ({ ...prev, status: "error", error: err.message }));
          return;
        }
        if (err instanceof DOMException && err.name === "AbortError") return;
        setRender((prev) => ({
          ...prev,
          status: "error",
          error: err instanceof Error ? err.message : "Render failed",
        }));
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [boot, template, values, options, applyPlaceholders]);

  // -------------------------------------------------------------------------
  // WebSocket: template file changes from the IDE
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!boot) return;
    let socket: WebSocket | null = null;
    let closed = false;
    let retryTimer: number | undefined;
    let attempts = 0;

    const connect = () => {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${protocol}//${window.location.host}/ws`);

      socket.onopen = () => {
        attempts = 0;
      };

      socket.onmessage = (event) => {
        let message: unknown;
        try {
          message = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (!message || typeof message !== "object") return;
        const data = message as Record<string, unknown>;

        if (data.type === "template-changed" && typeof data.template === "string") {
          const incoming = data.template;
          const nextRevision = typeof data.revision === "number" ? data.revision : 0;
          if (incoming === templateRef.current) {
            setDiskTemplate(incoming);
            setRevision(nextRevision);
            setPendingDisk(null);
            return;
          }
          const hasUnsavedEdits = templateRef.current !== diskTemplateRef.current;
          if (!hasUnsavedEdits) {
            lastPutTemplateRef.current = incoming;
            setTemplate(incoming);
            setDiskTemplate(incoming);
            setRevision(nextRevision);
            setPendingDisk(null);
            showToast("ok", "Template reloaded from disk");
          } else {
            setPendingDisk({ template: incoming, revision: nextRevision });
          }
          return;
        }

        if (data.type === "template-error" && typeof data.message === "string") {
          showToast("error", data.message);
        }
      };

      socket.onclose = () => {
        if (closed) return;
        attempts += 1;
        retryTimer = window.setTimeout(connect, Math.min(5000, 400 * attempts));
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    connect();

    return () => {
      closed = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      socket?.close();
    };
  }, [boot, showToast]);

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  const handleTemplateChange = useCallback((next: string) => {
    setTemplate(next);
  }, []);

  const handleValueChange = useCallback((name: string, value: string) => {
    setValues((prev) => ({ ...prev, [name]: value }));
  }, []);

  const handleResetValues = useCallback(() => {
    if (!boot) return;
    setValues((prev) => {
      const next = { ...prev };
      for (const p of placeholders) next[p.name] = boot.sampleValues[p.name] ?? "";
      return next;
    });
    showToast("ok", "Values reset to sample values");
  }, [boot, placeholders, showToast]);

  const toggleClient = useCallback(
    (id: string) => {
      setOptions((prev) => {
        const has = prev.clients.includes(id);
        if (has && prev.clients.length === 1) return prev;
        const next = has ? prev.clients.filter((c) => c !== id) : [...prev.clients, id];
        return { ...prev, clients: orderByCatalog(next, boot?.clientGroups) };
      });
    },
    [boot],
  );

  const resetClients = useCallback(() => {
    if (!boot) return;
    setOptions((prev) => ({ ...prev, clients: orderByCatalog(boot.defaultClients, boot.clientGroups) }));
  }, [boot]);

  const toggleDark = useCallback(() => {
    setOptions((prev) => ({ ...prev, dark: !prev.dark }));
  }, []);

  const toggleComputer = useCallback((computer: Computer) => {
    setOptions((prev) => {
      const has = prev.computers.includes(computer);
      if (has && prev.computers.length === 1) return prev;
      const next = has ? prev.computers.filter((c) => c !== computer) : [...prev.computers, computer];
      return {
        ...prev,
        computers: (["windows", "mac"] as Computer[]).filter((c) => next.includes(c)),
      };
    });
  }, []);

  const handleSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    const content = templateRef.current;
    try {
      const res = await api.saveTemplate(content);
      lastPutTemplateRef.current = content;
      setDiskTemplate(content);
      setRevision(res.revision);
      setPendingDisk(null);
      showToast("ok", `Saved to ${res.templatePath}`);
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }, [saving, showToast]);

  const handleReload = useCallback(async () => {
    if (templateRef.current !== diskTemplateRef.current) {
      const confirmed = window.confirm(
        "Discard unsaved changes in the editor and reload the template from the .ftl file?",
      );
      if (!confirmed) return;
    }
    try {
      const res = await api.reloadTemplate();
      lastPutTemplateRef.current = res.template;
      setTemplate(res.template);
      setDiskTemplate(res.template);
      setRevision(res.revision);
      setPendingDisk(null);
      showToast("ok", "Reloaded template from disk");
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Reload failed");
    }
  }, [showToast]);

  const acceptPendingDisk = useCallback(() => {
    if (!pendingDiskRef.current) return;
    const { template: incoming, revision: nextRevision } = pendingDiskRef.current;
    lastPutTemplateRef.current = incoming;
    setTemplate(incoming);
    setDiskTemplate(incoming);
    setRevision(nextRevision);
    setPendingDisk(null);
    showToast("ok", "Template reloaded from disk");
  }, [showToast]);

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  if (bootError) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <div className="boot-icon boot-icon-error">
            <IconWarning size={22} />
          </div>
          <h1>Can't reach the emulator server</h1>
          <p>{bootError}</p>
          <p className="muted">
            Make sure the server is running (<code>npm run dev</code>) and try again.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => setRetryTick((n) => n + 1)}>
            <IconReload size={15} /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (!boot) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <div className="boot-icon">
            <IconEnvelope size={22} />
          </div>
          <h1>Email Emulator</h1>
          <p className="boot-loading">
            <span className="spinner" aria-hidden="true" /> Connecting to the local emulator server…
          </p>
        </div>
      </div>
    );
  }

  const dirty = template !== diskTemplate;
  const emptyValueCount = placeholders.filter((p) => (values[p.name] ?? "").trim() === "").length;
  const warningsCount =
    render.diagnostics.filter((d) => d.severity === "warning").length + (render.missing.length > 0 ? 1 : 0);
  const checksCount = render.diagnostics.length + (render.missing.length > 0 ? 1 : 0);
  const updating = render.status === "rendering" && render.previews.length > 0;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <IconEnvelope size={20} />
          </div>
          <div className="brand-text">
            <div className="brand-title">Email Emulator</div>
            <div className="brand-sub">
              <code title={boot.templateFile}>{boot.templatePath}</code>
              <span className="brand-sep">·</span>
              <span>rev {revision}</span>
            </div>
          </div>
        </div>

        <div className="tabs" role="tablist" aria-label="Editor panels">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "template"}
            className={`tab${tab === "template" ? " is-active" : ""}`}
            onClick={() => setTab("template")}
          >
            Template
            {dirty && <span className="tab-dot" title="Unsaved edits in the browser" />}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "values"}
            className={`tab${tab === "values" ? " is-active" : ""}`}
            onClick={() => {
              setEditorExpanded(false);
              setTab("values");
            }}
          >
            Values
            <span className="tab-count">{placeholders.length}</span>
            {emptyValueCount > 0 && (
              <span className="tab-dot amber" title={`${emptyValueCount} empty value${emptyValueCount === 1 ? "" : "s"}`} />
            )}
          </button>
        </div>

        {tab === "template" ? (
          <div className={`panel panel-template${editorExpanded ? " is-expanded" : ""}`} role="tabpanel">
            {pendingDisk && (
              <div className="disk-banner" role="status">
                <IconWarning size={17} />
                <div className="disk-banner-text">
                  <strong>File changed on disk</strong>
                  <span>You have unsaved edits in the editor.</span>
                </div>
                <div className="disk-banner-actions">
                  <button type="button" className="btn btn-primary btn-small" onClick={acceptPendingDisk}>
                    Reload file
                  </button>
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => setPendingDisk(null)}>
                    Dismiss
                  </button>
                </div>
              </div>
            )}
            <div className="editor-wrap">
              <TemplateEditor
                value={template}
                onChange={handleTemplateChange}
                expanded={editorExpanded}
                onToggleExpanded={() => setEditorExpanded((open) => !open)}
              />
            </div>
            <div className="editor-footer">
              <div className="save-state">
                {dirty ? (
                  <>
                    <span className="status-dot warn" aria-hidden="true" />
                    <span>Unsaved edits</span>
                    <span className="muted">· previews update live</span>
                  </>
                ) : (
                  <>
                    <IconCheck size={14} />
                    <span>Saved to disk</span>
                  </>
                )}
              </div>
              <div className="editor-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={handleReload}
                  title="Discard in-browser edits and reload from the .ftl file"
                >
                  <IconReload size={14} /> Reload
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  onClick={handleSave}
                  disabled={saving}
                  title={`Write the editor content to ${boot.templatePath}`}
                >
                  <IconSave size={14} /> {saving ? "Saving…" : "Save .ftl"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="panel panel-values" role="tabpanel">
            <VariablesPanel
              placeholders={placeholders}
              values={values}
              onChange={handleValueChange}
              onReset={handleResetValues}
            />
          </div>
        )}
      </aside>

      <main className="main">
        <Toolbar
          clientGroups={boot.clientGroups}
          selectedClients={options.clients}
          onToggleClient={toggleClient}
          onResetClients={resetClients}
          dark={options.dark}
          onToggleDark={toggleDark}
          computers={options.computers}
          onToggleComputer={toggleComputer}
          status={render.status}
          durationMs={render.durationMs}
          previewCount={render.previews.length}
          diagnosticsCount={checksCount}
          warningsCount={warningsCount}
          onOpenChecks={() => setChecksOpen(true)}
        />

        {render.status === "rendering" && (
          <div className="top-progress" aria-hidden="true">
            <span />
          </div>
        )}

        <div className="main-scroll">
          {render.error && (
            <div className="error-banner" role="alert">
              <IconWarning size={18} />
              <div>
                <strong>Couldn't render the template</strong>
                <p>{render.error}</p>
              </div>
            </div>
          )}
          <PreviewGrid
            previews={render.previews}
            status={render.status}
            error={render.error}
            updating={updating}
            clientLabels={boot.clientLabels}
          />
          {render.updatedAt !== null && render.previews.length > 0 && (
            <div className="main-foot">
              Previews are drawn locally by <code>@hyper-elements/email-clients</code> · last updated{" "}
              {new Date(render.updatedAt).toLocaleTimeString()}
            </div>
          )}
        </div>
      </main>

      <ChecksDrawer
        open={checksOpen}
        onClose={() => setChecksOpen(false)}
        diagnostics={render.diagnostics}
        skipped={render.skipped}
        missing={render.missing}
        clientLabels={boot.clientLabels}
      />

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status" key={toast.id}>
          {toast.kind === "ok" ? <IconCheck size={15} /> : <IconWarning size={15} />}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
