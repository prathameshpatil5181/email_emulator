import { useState } from "react";
import type { ClientGroup, Computer, RenderStatus } from "../types";
import { IconCheck, IconChevronDown, IconDevices, IconReload, IconShield } from "./Icons";

interface ToolbarProps {
  clientGroups: ClientGroup[];
  selectedClients: string[];
  onToggleClient: (id: string) => void;
  onResetClients: () => void;
  dark: boolean;
  onToggleDark: () => void;
  computers: string[];
  onToggleComputer: (computer: Computer) => void;
  status: RenderStatus;
  durationMs: number | null;
  previewCount: number;
  diagnosticsCount: number;
  warningsCount: number;
  onOpenChecks: () => void;
  live: boolean;
  stale: boolean;
  onToggleLive: () => void;
  onRequestRender: () => void;
}

export default function Toolbar({
  clientGroups,
  selectedClients,
  onToggleClient,
  onResetClients,
  dark,
  onToggleDark,
  computers,
  onToggleComputer,
  status,
  durationMs,
  previewCount,
  diagnosticsCount,
  warningsCount,
  onOpenChecks,
  live,
  stale,
  onToggleLive,
  onRequestRender,
}: ToolbarProps) {
  const [clientsOpen, setClientsOpen] = useState(false);

  return (
    <div className="toolbar">
      <div className="toolbar-left">
        <div className="clients-picker">
          <button
            type="button"
            className={`btn btn-control${clientsOpen ? " is-open" : ""}`}
            onClick={() => setClientsOpen((v) => !v)}
            aria-haspopup="dialog"
            aria-expanded={clientsOpen}
          >
            <IconDevices size={16} />
            <span>Clients</span>
            <span className="count-badge">{selectedClients.length}</span>
            <IconChevronDown size={14} />
          </button>

          {clientsOpen && (
            <>
              <div className="popover-backdrop" onClick={() => setClientsOpen(false)} />
              <div className="clients-popover" role="dialog" aria-label="Select email clients">
                <div className="popover-head">
                  <span>Email clients</span>
                  <button type="button" className="link-btn" onClick={onResetClients}>
                    Reset to defaults
                  </button>
                </div>
                <div className="popover-scroll">
                  {clientGroups.map((group) => (
                    <div className="client-group" key={group.label}>
                      <div className="client-group-label">{group.label}</div>
                      {group.clients.map((client) => {
                        const checked = selectedClients.includes(client.id);
                        const isLast = checked && selectedClients.length === 1;
                        return (
                          <label
                            key={client.id}
                            className={`client-row${checked ? " is-checked" : ""}${isLast ? " is-locked" : ""}`}
                            title={isLast ? "Keep at least one client selected" : client.description}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isLast}
                              onChange={() => onToggleClient(client.id)}
                            />
                            <span className="client-check" aria-hidden="true">
                              {checked && <IconCheck size={12} />}
                            </span>
                            <span className="client-text">
                              <span className="client-label">{client.label}</span>
                              <span className="client-desc">{client.description}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div className="popover-foot">
                  Apple Mail and Gmail app previews include Mac/Android and iPhone widths automatically.
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          className={`btn btn-control toggle-btn${dark ? " is-on" : ""}`}
          onClick={onToggleDark}
          aria-pressed={dark}
          title="Also render dark-mode previews for clients whose dark mode has been measured (Apple Mail, Outlook for Mac, Yahoo, AOL)"
        >
          <span className={`switch${dark ? " on" : ""}`} aria-hidden="true">
            <span className="switch-knob" />
          </span>
          Dark mode
        </button>

        <div className="segmented" role="group" aria-label="Webmail fonts">
          <span className="segmented-label">Webmail fonts</span>
          {(["windows", "mac"] as Computer[]).map((computer) => {
            const active = computers.includes(computer);
            const locked = active && computers.length === 1;
            return (
              <button
                key={computer}
                type="button"
                className={`seg-btn${active ? " is-on" : ""}`}
                onClick={() => onToggleComputer(computer)}
                disabled={locked}
                aria-pressed={active}
                title={
                  computer === "windows"
                    ? "Resolve webmail font stacks against Windows fonts"
                    : "Resolve webmail font stacks against macOS fonts"
                }
              >
                {computer === "windows" ? "Windows" : "macOS"}
              </button>
            );
          })}
        </div>

        <button type="button" className="btn btn-control checks-btn" onClick={onOpenChecks}>
          <IconShield size={16} />
          <span>Checks</span>
          {diagnosticsCount > 0 && (
            <span className={`count-badge${warningsCount > 0 ? " is-warn" : ""}`}>{diagnosticsCount}</span>
          )}
        </button>
      </div>

      <div className="toolbar-right">
        <button
          type="button"
          className={`btn btn-control toggle-btn${live ? " is-on" : ""}`}
          onClick={onToggleLive}
          aria-pressed={live}
          title={
            live
              ? "Previews update automatically as you edit — click to switch to manual updates"
              : "Live updates are paused — previews update only when you click Update preview"
          }
        >
          <span className={`switch${live ? " on" : ""}`} aria-hidden="true">
            <span className="switch-knob" />
          </span>
          Live
        </button>

        <button
          type="button"
          className={`btn btn-control update-btn${stale ? " is-stale" : ""}${status === "rendering" ? " is-busy" : ""}`}
          onClick={onRequestRender}
          title="Render the current template and values now"
          aria-label="Update preview"
        >
          <IconReload size={15} />
          <span>Update preview</span>
        </button>

        <div className="toolbar-status" aria-live="polite">
          {status === "rendering" && (
            <>
              <span className="spinner" aria-hidden="true" />
              <span>Rendering…</span>
            </>
          )}
          {status !== "rendering" && status === "error" && (
            <>
              <span className="status-dot error" aria-hidden="true" />
              <span>Render failed</span>
            </>
          )}
          {status !== "rendering" && status !== "error" && stale && (
            <>
              <span className="status-dot warn" aria-hidden="true" />
              <span>Preview out of date</span>
            </>
          )}
          {status === "ready" && !stale && (
            <>
              <span className="status-dot ok" aria-hidden="true" />
              <span>
                {previewCount} preview{previewCount === 1 ? "" : "s"}
                {durationMs !== null ? ` · ${durationMs} ms` : ""}
              </span>
            </>
          )}
          {status === "idle" && <span>Starting…</span>}
        </div>
      </div>
    </div>
  );
}
