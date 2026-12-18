import { useEffect } from "react";
import type { Diagnostic, Skipped } from "../types";
import { shortClientName } from "../labels";
import { IconClose, IconInfo, IconWarning } from "./Icons";

interface ChecksDrawerProps {
  open: boolean;
  onClose: () => void;
  diagnostics: Diagnostic[];
  skipped: Skipped[];
  missing: string[];
  clientLabels: Record<string, string>;
}

function DiagnosticItem({ diagnostic, clientLabels }: { diagnostic: Diagnostic; clientLabels: Record<string, string> }) {
  const isWarning = diagnostic.severity === "warning";
  return (
    <li className={`diag${isWarning ? " diag-warning" : " diag-info"}`}>
      <div className="diag-top">
        <span className={`sev sev-${isWarning ? "warning" : "info"}`}>
          {isWarning ? <IconWarning size={12} /> : <IconInfo size={12} />}
          {diagnostic.severity}
        </span>
        <code className="diag-code">{diagnostic.code}</code>
      </div>
      <p className="diag-message">{diagnostic.message}</p>
      {diagnostic.clients && diagnostic.clients.length > 0 && (
        <div className="diag-clients">
          {diagnostic.clients.map((client) => (
            <span className="chip" key={client}>
              {shortClientName(client, clientLabels)}
            </span>
          ))}
        </div>
      )}
      {diagnostic.fix && (
        <p className="diag-fix">
          <strong>Fix:</strong> {diagnostic.fix}
        </p>
      )}
      {(diagnostic.line !== null || diagnostic.excerpt) && (
        <div className="diag-location">
          {diagnostic.line !== null && <span>Line {diagnostic.line}</span>}
          {diagnostic.excerpt && <code>{diagnostic.excerpt}</code>}
        </div>
      )}
      {diagnostic.see && (
        <a className="diag-link" href={diagnostic.see} target="_blank" rel="noreferrer">
          Reference ↗
        </a>
      )}
    </li>
  );
}

export default function ChecksDrawer({ open, onClose, diagnostics, skipped, missing, clientLabels }: ChecksDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const warningCount = diagnostics.filter((d) => d.severity === "warning").length;

  return (
    <div className="drawer-layer">
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Email client checks">
        <header className="drawer-head">
          <div>
            <h2>Client checks</h2>
            <p>
              {diagnostics.length === 0
                ? "Nothing flagged for the selected clients"
                : `${diagnostics.length} finding${diagnostics.length === 1 ? "" : "s"}${
                    warningCount > 0 ? ` · ${warningCount} warning${warningCount === 1 ? "" : "s"}` : ""
                  }`}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close checks">
            <IconClose size={18} />
          </button>
        </header>

        <div className="drawer-body">
          {missing.length > 0 && (
            <div className="drawer-alert">
              <IconWarning size={16} />
              <div>
                <strong>Missing values</strong>
                <p>
                  No value was sent for{" "}
                  {missing.map((name) => (
                    <code key={name}>{`\${${name}}`}</code>
                  ))}
                  . They render as empty text.
                </p>
              </div>
            </div>
          )}

          <section className="drawer-section">
            <h3 className="drawer-section-title">Diagnostics</h3>
            {diagnostics.length === 0 ? (
              <p className="drawer-empty">
                No render-time diagnostics for the selected clients. Each preview card also lists what its
                client removed or rewrote at the top of the preview.
              </p>
            ) : (
              <ul className="diag-list">
                {diagnostics.map((diagnostic, index) => (
                  <DiagnosticItem
                    key={`${diagnostic.code}-${diagnostic.line ?? "x"}-${index}`}
                    diagnostic={diagnostic}
                    clientLabels={clientLabels}
                  />
                ))}
              </ul>
            )}
          </section>

          {skipped.length > 0 && (
            <section className="drawer-section">
              <h3 className="drawer-section-title">Not previewed</h3>
              <ul className="skip-list">
                {skipped.map((item, index) => (
                  <li key={`${item.client}-${item.dark ? "dark" : "light"}-${index}`}>
                    <span className="skip-client">
                      {shortClientName(item.client, clientLabels)}
                      {item.dark ? " · dark" : ""}
                    </span>
                    <span className="skip-reason">{item.reason}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
