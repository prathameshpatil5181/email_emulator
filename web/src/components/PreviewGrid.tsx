import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { PreviewMeta, RenderStatus } from "../types";
import { IconExternal } from "./Icons";

type ReadyState = "ok" | "incomplete" | "error" | null;

const READY_TITLES: Record<Exclude<ReadyState, null>, string> = {
  ok: "Preview rendered cleanly",
  incomplete: "Rendered, but some fonts or images could not be loaded",
  error: "The preview failed to draw",
};

interface PreviewCardProps {
  preview: PreviewMeta;
  label: string;
}

function PreviewCardImpl({ preview, label }: PreviewCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const roRef = useRef<ResizeObserver | null>(null);
  const pollRef = useRef<number | null>(null);
  const measureRafRef = useRef<number | null>(null);

  const [containerWidth, setContainerWidth] = useState(0);
  const [height, setHeight] = useState(560);
  const [loaded, setLoaded] = useState(false);
  const [ready, setReady] = useState<ReadyState>(null);

  // The preview page pads its frame by 16px on each side; a little extra avoids a horizontal scrollbar.
  const unscaledWidth = Math.max(320, preview.width + 48);
  const scale = containerWidth > 0 ? Math.min(1, containerWidth / unscaledWidth) : 1;
  const canvasWidth = Math.round(unscaledWidth * scale);
  const canvasHeight = Math.round(height * scale);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    setContainerWidth(el.clientWidth);
    let raf = 0;
    const ro = new ResizeObserver(() => {
      // Defer the state update out of the observer callback to avoid
      // "ResizeObserver loop completed with undelivered notifications".
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setContainerWidth(el.clientWidth));
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const detach = useCallback(() => {
    roRef.current?.disconnect();
    roRef.current = null;
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (measureRafRef.current !== null) {
      cancelAnimationFrame(measureRafRef.current);
      measureRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    setLoaded(false);
    setReady(null);
    detach();
  }, [preview.url, detach]);

  useEffect(() => detach, [detach]);

  const attach = useCallback(() => {
    detach();
    const iframe = iframeRef.current;
    if (!iframe) return;
    let doc: Document | null = null;
    try {
      doc = iframe.contentDocument;
    } catch {
      doc = null;
    }
    if (!doc) return;
    const target = doc;

    const measure = () => {
      try {
        const root = target.documentElement;
        const body = target.body;
        const next = Math.max(root?.scrollHeight ?? 0, body?.scrollHeight ?? 0);
        if (next > 0) {
          const clamped = Math.min(Math.max(next, 200), 14000);
          setHeight((prev) => (Math.abs(prev - clamped) > 1 ? clamped : prev));
        }
        const state = root?.getAttribute("data-email-client-ready") ?? null;
        if (state === "ok" || state === "incomplete" || state === "error") setReady(state);
      } catch {
        /* iframe navigated or torn down */
      }
    };

    const scheduleMeasure = () => {
      if (measureRafRef.current !== null) cancelAnimationFrame(measureRafRef.current);
      measureRafRef.current = requestAnimationFrame(() => {
        measureRafRef.current = null;
        measure();
      });
    };

    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(scheduleMeasure);
      ro.observe(target.documentElement);
      if (target.body) ro.observe(target.body);
      roRef.current = ro;
    }

    let ticks = 0;
    pollRef.current = window.setInterval(() => {
      ticks += 1;
      measure();
      const state = target.documentElement?.getAttribute("data-email-client-ready");
      if ((state && ticks >= 3) || ticks >= 40) {
        if (pollRef.current !== null) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
      }
    }, 500);
  }, [detach]);

  const handleLoad = () => {
    setLoaded(true);
    attach();
  };

  return (
    <article className="preview-card">
      <header className="preview-head">
        <div className="preview-title-wrap">
          <div className="preview-title-row">
            <h3 className="preview-title">{label}</h3>
            <code className="preview-id" title="Preview variant id">
              {preview.id}
            </code>
          </div>
          <div className="preview-meta">
            <span>{preview.variant === "phone" ? "Phone" : "Desktop"} · {preview.width}px</span>
            {preview.computer && (
              <span>{preview.computer === "mac" ? "macOS fonts" : "Windows fonts"}</span>
            )}
            {preview.dark && <span className="chip chip-dark">Dark</span>}
            {preview.approximate && (
              <span className="chip chip-approx" title="This client's drawing model is an approximation">
                Approx.
              </span>
            )}
          </div>
        </div>
        <div className="preview-actions">
          <span
            className={`ready-dot ${ready ?? "pending"}`}
            title={ready ? READY_TITLES[ready] : "Preview is loading"}
            aria-label={ready ? READY_TITLES[ready] : "Preview is loading"}
          />
          <a
            className="icon-btn"
            href={preview.url}
            target="_blank"
            rel="noreferrer"
            title="Open this preview in a new tab"
            aria-label={`Open ${label} preview in a new tab`}
          >
            <IconExternal size={15} />
          </a>
        </div>
      </header>

      <div className="preview-viewport" ref={containerRef}>
        <div className="preview-canvas" style={{ width: canvasWidth, height: canvasHeight }}>
          <iframe
            ref={iframeRef}
            className="preview-iframe"
            title={`${label} preview (${preview.id})`}
            src={preview.url}
            onLoad={handleLoad}
            style={{
              width: unscaledWidth,
              height,
              transform: `scale(${scale})`,
            }}
          />
          {!loaded && (
            <div className="preview-loading">
              <span className="spinner" aria-hidden="true" />
              Loading preview…
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function samePreview(a: PreviewCardProps, b: PreviewCardProps): boolean {
  const pa = a.preview;
  const pb = b.preview;
  return (
    a.label === b.label &&
    pa.id === pb.id &&
    pa.url === pb.url &&
    pa.hash === pb.hash &&
    pa.width === pb.width &&
    pa.dark === pb.dark &&
    pa.computer === pb.computer &&
    pa.variant === pb.variant &&
    pa.approximate === pb.approximate &&
    pa.model === pb.model &&
    pa.filename === pb.filename
  );
}

const PreviewCard = memo(PreviewCardImpl, samePreview);

interface PreviewGridProps {
  previews: PreviewMeta[];
  status: RenderStatus;
  error: string | null;
  updating: boolean;
  clientLabels: Record<string, string>;
}

export default function PreviewGrid({ previews, status, error, updating, clientLabels }: PreviewGridProps) {
  if (previews.length === 0) {
    if (status === "idle" || (status === "rendering" && !error)) {
      return (
        <div className="preview-grid" aria-busy="true">
          {[0, 1, 2].map((n) => (
            <div className="preview-skeleton" key={n}>
              <div className="skeleton-line skeleton-title" />
              <div className="skeleton-line skeleton-sub" />
              <div className="skeleton-block" />
            </div>
          ))}
        </div>
      );
    }
    if (status === "error") {
      return (
        <div className="empty-state">
          <div className="empty-icon">!</div>
          <h3>Nothing to preview yet</h3>
          <p>The template couldn't be rendered. Fix the issue shown above and the previews will appear here.</p>
        </div>
      );
    }
    return (
      <div className="empty-state">
        <h3>No clients selected</h3>
        <p>Pick at least one email client from the Clients menu to see previews.</p>
      </div>
    );
  }

  return (
    <div className={`preview-grid${updating ? " is-updating" : ""}`} aria-busy={updating}>
      {previews.map((preview) => (
        <PreviewCard
          key={preview.id}
          preview={preview}
          label={clientLabels[preview.client] ?? preview.client}
        />
      ))}
    </div>
  );
}
