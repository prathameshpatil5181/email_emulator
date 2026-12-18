import type { Placeholder } from "../types";
import { KIND_HINTS, KIND_LABELS } from "../labels";
import { IconReload } from "./Icons";

interface VariablesPanelProps {
  placeholders: Placeholder[];
  values: Record<string, string>;
  live: boolean;
  onChange: (name: string, value: string) => void;
  onReset: () => void;
}

function toHexColor(value: string): string | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  let hex = match[1]!;
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  return `#${hex.toLowerCase()}`;
}

function fieldId(name: string): string {
  return `field-${name.replace(/[^A-Za-z0-9_-]/g, "_")}`;
}

export default function VariablesPanel({ placeholders, values, live, onChange, onReset }: VariablesPanelProps) {
  return (
    <div className="variables-panel">
      <div className="panel-intro">
        <p>
          Every <code>{"${…}"}</code> placeholder in the template gets a value here.{" "}
          {live
            ? "Edits re-render every selected client automatically."
            : "Live updates are off — edits are applied when you click Update preview."}
        </p>
        <button type="button" className="btn btn-ghost btn-small" onClick={onReset} title="Restore the sample values from templates/values.json">
          <IconReload size={13} />
          Reset to samples
        </button>
      </div>

      {placeholders.length === 0 ? (
        <div className="panel-empty">
          <p>No <code>{"${…}"}</code> placeholders found in the template.</p>
          <p className="muted">Add one in the Template tab, for example <code>{"${FIRSTNAME}"}</code>, and a field will appear here.</p>
        </div>
      ) : (
        <div className="fields">
          {placeholders.map((p) => {
            const value = values[p.name] ?? "";
            const empty = value.trim() === "";
            const id = fieldId(p.name);
            const hex = p.kind === "color" ? toHexColor(value) : null;

            return (
              <div key={p.name} className={`field${empty ? " field-empty" : ""}`}>
                <div className="field-head">
                  <label className="field-name" htmlFor={id}>
                    <span className="field-token">
                      ${"{"}
                      {p.name}
                      {"}"}
                    </span>
                  </label>
                  <div className="field-meta">
                    {empty && <span className="pill pill-empty">empty</span>}
                    <span className="kind-badge" title={KIND_HINTS[p.kind]}>
                      {KIND_LABELS[p.kind]}
                    </span>
                  </div>
                </div>

                {p.kind === "color" && (
                  <div className="color-field">
                    <input
                      type="color"
                      className="color-swatch"
                      value={hex ?? "#000000"}
                      onChange={(e) => onChange(p.name, e.target.value)}
                      aria-label={`${p.name} color picker`}
                      title={hex ? "Pick a color" : "Current value isn't a hex color; picking one replaces it"}
                    />
                    <input
                      id={id}
                      type="text"
                      className="text-input mono"
                      value={value}
                      onChange={(e) => onChange(p.name, e.target.value)}
                      placeholder="#1F2937"
                      spellCheck={false}
                      autoComplete="off"
                    />
                  </div>
                )}

                {p.kind === "url" && (
                  <input
                    id={id}
                    type="text"
                    inputMode="url"
                    className="text-input mono"
                    value={value}
                    onChange={(e) => onChange(p.name, e.target.value)}
                    placeholder="https://…"
                    spellCheck={false}
                    autoComplete="off"
                  />
                )}

                {p.kind === "text" && (
                  <input
                    id={id}
                    type="text"
                    className="text-input"
                    value={value}
                    onChange={(e) => onChange(p.name, e.target.value)}
                    spellCheck={false}
                    autoComplete="off"
                  />
                )}

                {p.kind === "html" && (
                  <textarea
                    id={id}
                    className="textarea-input mono"
                    value={value}
                    rows={Math.min(10, Math.max(4, value.split("\n").length))}
                    onChange={(e) => onChange(p.name, e.target.value)}
                    spellCheck={false}
                  />
                )}

                <div className="field-foot">
                  Used {p.count}× in the template
                  {p.kind === "html" && <span> · inserted as raw HTML</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="panel-note">Values are saved in this browser so they survive a reload.</p>
    </div>
  );
}
