import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  Copy,
  Download,
  Inbox,
  Info,
  LoaderCircle,
  RotateCcw,
  Search,
  TriangleAlert,
  X,
} from "lucide-react";
import type { Batch, BatchRow } from "./mock";
import { JOBS_API_MOCK, getBatch, listBatches, retryFailed, zipUrl } from "../../lib/jobs-api";

type Tab = "all" | "processing" | "completed" | "attention";
type Tone = "info" | "success" | "error";

const TAB_LABELS: Record<Tab, string> = {
  all: "All",
  processing: "Processing",
  completed: "Completed",
  attention: "Needs attention",
};

const STATUS_LABEL: Record<Batch["status"], string> = {
  pending: "Pending",
  processing: "Processing",
  completed: "Completed",
  attention: "Completed with errors",
  expired: "Expired",
};

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

function bucketOf(status: Batch["status"]): Exclude<Tab, "all"> {
  if (status === "pending" || status === "processing") return "processing";
  if (status === "completed") return "completed";
  return "attention";
}

function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

function relativeDate(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.round(diff / 60_000));
  if (minutes < 60) return minutes + "m ago";
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + "h ago";
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : days + "d ago";
}

function expiryLabel(batch: Batch): string | null {
  if (batch.status === "expired") return "Files deleted";
  if (batch.status !== "completed" && batch.status !== "attention") return null;
  const days = Math.ceil((new Date(batch.expiresAt).getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "Files deleted";
  return "Files deleted in " + days + (days === 1 ? " day" : " days");
}

function progressCopy(batch: Batch): string {
  if (batch.status === "pending") return formatNumber(batch.total) + " rows waiting to start";
  if (batch.status === "processing") {
    const remaining = Math.max(0, batch.total - batch.done);
    return (
      formatNumber(batch.done) +
      " of " +
      formatNumber(batch.total) +
      " generated · " +
      formatNumber(remaining) +
      " remaining"
    );
  }
  if (batch.failed > 0) {
    return (
      formatNumber(batch.done) +
      " of " +
      formatNumber(batch.total) +
      " generated, " +
      formatNumber(batch.failed) +
      " failed"
    );
  }
  return formatNumber(batch.done) + " of " + formatNumber(batch.total) + " generated";
}

export default function JobsApp() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Batch | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [failedOnly, setFailedOnly] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);

  const toastTimer = useRef<number | null>(null);
  const forcedState = useRef<string | null>(null);

  const notify = useCallback((message: string, tone: Tone = "info") => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ message, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const next = await listBatches();
      setBatches(next);
      setError(null);
    } catch (cause) {
      if (!silent) {
        setError(cause instanceof Error ? cause.message : "Could not load batches.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // Initial load, with a QA escape hatch for the empty/loading/error states.
  useEffect(() => {
    const forced = new URLSearchParams(window.location.search).get("state");
    forcedState.current = forced;

    if (forced === "loading") {
      setLoading(true);
      return;
    }
    if (forced === "error") {
      setLoading(false);
      setError("We could not reach the server. Check your connection and try again.");
      return;
    }
    if (forced === "empty") {
      setBatches([]);
      setLoading(false);
      return;
    }

    void refresh();
  }, [refresh]);

  const hasActive = batches.some(
    (batch) => batch.status === "pending" || batch.status === "processing",
  );

  // Poll every 3s only while work is in flight; pause when the tab is hidden.
  useEffect(() => {
    if (!hasActive || forcedState.current !== null) return;

    const interval = window.setInterval(() => {
      if (!document.hidden) void refresh(true);
    }, 3000);

    const onVisibility = () => {
      if (!document.hidden) void refresh(true);
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hasActive, refresh]);

  // Load drawer detail (mock rows ship with the list; real API may need a fetch).
  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    const local = batches.find((batch) => batch.id === selectedId) ?? null;
    if (local && (JOBS_API_MOCK || local.rows.length > 0)) {
      setDetail(local);
      setDetailLoading(false);
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    void getBatch(selectedId)
      .then((batch) => {
        if (!cancelled) setDetail(batch);
      })
      .catch(() => {
        if (!cancelled) notify("Could not load batch details.", "error");
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId, batches, notify]);

  // Close the drawer on Escape and lock page scroll while it is open.
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [selectedId]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const counts = useMemo(() => {
    const result: Record<Tab, number> = { all: 0, processing: 0, completed: 0, attention: 0 };
    for (const batch of batches) {
      result.all += 1;
      result[bucketOf(batch.status)] += 1;
    }
    return result;
  }, [batches]);

  const summary = useMemo(() => {
    let generated = 0;
    let inProgress = 0;
    let failed = 0;
    for (const batch of batches) {
      generated += batch.done;
      failed += batch.failed;
      if (batch.status === "pending" || batch.status === "processing") inProgress += 1;
    }
    return { total: batches.length, generated, inProgress, failed };
  }, [batches]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return batches.filter((batch) => {
      if (tab !== "all" && bucketOf(batch.status) !== tab) return false;
      if (needle && !batch.name.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [batches, tab, query]);

  const handleRetry = useCallback(
    async (batch: Batch) => {
      setRetryingId(batch.id);
      try {
        const requeued = await retryFailed(batch.id);
        await refresh(true);
        notify(
          requeued === 0 ? "No failed rows to retry." : "Requeued " + requeued + " rows for retry.",
          "success",
        );
      } catch (cause) {
        notify(cause instanceof Error ? cause.message : "Retry failed.", "error");
      } finally {
        setRetryingId(null);
      }
    },
    [notify, refresh],
  );

  const handleZip = useCallback(
    (batch: Batch) => {
      if (JOBS_API_MOCK) {
        notify("ZIP download needs the jobs API (GET /api/jobs).", "info");
        return;
      }
      window.location.assign(zipUrl(batch.id));
    },
    [notify],
  );

  const copyVerifyLink = useCallback(
    async (row: BatchRow) => {
      const url = window.location.origin + "/verify/" + encodeURIComponent(row.certId);
      try {
        await navigator.clipboard.writeText(url);
        notify("Verification link copied.", "success");
      } catch {
        notify("Could not copy the link.", "error");
      }
    },
    [notify],
  );

  return (
    <>
      <section aria-label="Batch summary" className="jobs-summary">
        <div className="jobs-stat">
          <span className="jobs-stat-value">{formatNumber(summary.total)}</span>
          <span className="jobs-stat-label">Total batches</span>
        </div>
        <div className="jobs-stat">
          <span className="jobs-stat-value">{formatNumber(summary.generated)}</span>
          <span className="jobs-stat-label">Certificates generated</span>
        </div>
        <div className="jobs-stat">
          <span className="jobs-stat-value">{formatNumber(summary.inProgress)}</span>
          <span className="jobs-stat-label">In progress</span>
        </div>
        <div className="jobs-stat">
          <span className="jobs-stat-value">{formatNumber(summary.failed)}</span>
          <span className="jobs-stat-label">Failed</span>
        </div>
      </section>

      <div className="jobs-toolbar">
        <div role="tablist" aria-label="Filter batches" className="jobs-tabs">
          {(Object.keys(TAB_LABELS) as Tab[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cx("jobs-tab", tab === key && "is-active")}
            >
              {TAB_LABELS[key]}
              <span className="jobs-tab-count">{counts[key]}</span>
            </button>
          ))}
        </div>

        <div className="jobs-search-wrap">
          <Search aria-hidden="true" className="jobs-search-icon" />
          <label className="sr-only" htmlFor="jobs-search">
            Search batches by name
          </label>
          <input
            id="jobs-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search batches"
            className="jobs-search"
          />
        </div>
      </div>

      {loading ? (
        <SkeletonList />
      ) : error ? (
        <div className="jobs-error" role="alert">
          <TriangleAlert className="h-6 w-6" aria-hidden="true" />
          <p className="jobs-error-title">Could not load batches</p>
          <p className="jobs-error-copy">{error}</p>
          <button
            type="button"
            className="jobs-btn jobs-btn-outline"
            onClick={() => {
              forcedState.current = null;
              void refresh();
            }}
          >
            Try again
          </button>
        </div>
      ) : batches.length === 0 ? (
        <EmptyBatches />
      ) : visible.length === 0 ? (
        <p className="jobs-state jobs-empty-copy">No batches match these filters.</p>
      ) : (
        <ul className="jobs-list">
          {visible.map((batch) => (
            <BatchRowView
              key={batch.id}
              batch={batch}
              retrying={retryingId === batch.id}
              onDetails={() => setSelectedId(batch.id)}
              onRetry={() => void handleRetry(batch)}
              onZip={() => handleZip(batch)}
            />
          ))}
        </ul>
      )}

      {selectedId && (
        <DetailsDrawer
          batch={detail}
          loading={detailLoading}
          failedOnly={failedOnly}
          onToggleFailedOnly={setFailedOnly}
          onClose={() => setSelectedId(null)}
          onCopy={(row) => void copyVerifyLink(row)}
        />
      )}

      <div aria-live="polite" className="jobs-toast-wrap">
        {toast && (
          <div
            className={cx("jobs-toast", toast.tone === "success" && "is-success", toast.tone === "error" && "is-error")}
            role={toast.tone === "error" ? "alert" : "status"}
          >
            {toast.tone === "success" ? (
              <Info className="h-4 w-4" aria-hidden="true" />
            ) : toast.tone === "error" ? (
              <TriangleAlert className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Info className="h-4 w-4" aria-hidden="true" />
            )}
            {toast.message}
          </div>
        )}
      </div>
    </>
  );
}

function BatchRowView({
  batch,
  retrying,
  onDetails,
  onRetry,
  onZip,
}: {
  batch: Batch;
  retrying: boolean;
  onDetails: () => void;
  onRetry: () => void;
  onZip: () => void;
}) {
  const percentDone = batch.total > 0 ? (batch.done / batch.total) * 100 : 0;
  const percentFailed = batch.total > 0 ? (batch.failed / batch.total) * 100 : 0;
  const expiry = expiryLabel(batch);
  const processing = batch.status === "processing";
  const expired = batch.status === "expired";

  return (
    <li className="jobs-row">
      <div className="jobs-thumb" aria-hidden="true">
        <span className="jobs-thumb-line jobs-thumb-line-1" />
        <span className="jobs-thumb-line jobs-thumb-line-2" />
        <span className="jobs-thumb-line jobs-thumb-line-3" />
        <span className="jobs-thumb-seal" />
      </div>

      <div className="jobs-main">
        <h2 className="jobs-name" title={batch.name}>
          {batch.name}
        </h2>
        <p className="jobs-meta">
          {relativeDate(batch.createdAt)} · {formatNumber(batch.total)} rows
        </p>
      </div>

      <div className="jobs-mid">
        <div className="jobs-badge-row">
          <span className={cx("jobs-badge", "jobs-badge-" + batch.status)}>
            {processing && <span className="jobs-dot" aria-hidden="true" />}
            {STATUS_LABEL[batch.status]}
          </span>
        </div>

        <div
          className="jobs-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={batch.total}
          aria-valuenow={batch.done}
          aria-label={batch.name + " progress"}
        >
          <span
            className={cx("jobs-bar-done", processing && "is-gold")}
            style={{
              width: percentDone + "%",
              background: expired ? "#d9d5cd" : undefined,
            }}
          />
          {batch.failed > 0 && (
            <span className="jobs-bar-failed" style={{ width: percentFailed + "%" }} />
          )}
        </div>

        <p className="jobs-progress-text">{progressCopy(batch)}</p>
        {expiry && <span className="jobs-expiry">{expiry}</span>}
      </div>

      <div className="jobs-actions">
        {(batch.status === "completed" || batch.status === "attention") && (
          <button type="button" className="jobs-row-btn is-primary" onClick={onZip}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download ZIP
          </button>
        )}
        {batch.failed > 0 && batch.status === "attention" && (
          <button
            type="button"
            className="jobs-row-btn is-warn"
            onClick={onRetry}
            disabled={retrying}
            aria-busy={retrying}
          >
            {retrying ? (
              <LoaderCircle className="jobs-spin h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {retrying ? "Retrying…" : "Retry failed"}
          </button>
        )}
        <button type="button" className="jobs-row-btn" onClick={onDetails}>
          Details
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

function DetailsDrawer({
  batch,
  loading,
  failedOnly,
  onToggleFailedOnly,
  onClose,
  onCopy,
}: {
  batch: Batch | null;
  loading: boolean;
  failedOnly: boolean;
  onToggleFailedOnly: (value: boolean) => void;
  onClose: () => void;
  onCopy: (row: BatchRow) => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const rows = batch ? batch.rows : [];
  const visibleRows = failedOnly ? rows.filter((row) => row.status === "failed") : rows;

  return (
    <>
      <button type="button" className="jobs-backdrop" aria-label="Close details" onClick={onClose} />
      <aside
        className="jobs-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="jobs-drawer-title"
      >
        <header className="jobs-drawer-head">
          <div className="min-w-0">
            <h2 className="jobs-drawer-title" id="jobs-drawer-title">
              {batch ? batch.name : "Batch details"}
            </h2>
            <p className="jobs-drawer-sub">
              {batch
                ? formatNumber(batch.done) +
                  " of " +
                  formatNumber(batch.total) +
                  " generated · " +
                  formatNumber(batch.failed) +
                  " failed"
                : "Loading…"}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="jobs-icon-btn"
            onClick={onClose}
            aria-label="Close details"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="jobs-drawer-body">
          {loading || !batch ? (
            <div className="jobs-drawer-section">
              <div className="jobs-skeleton-line" style={{ width: "70%", height: 14 }} />
              <div className="jobs-skeleton-line" style={{ width: "100%", height: 10, marginTop: 10 }} />
            </div>
          ) : (
            <>
              <section className="jobs-drawer-section">
                <h3 className="jobs-drawer-label">Summary</h3>
                <div className="jobs-drawer-summary">
                  <div className="jobs-drawer-cell">
                    <span className="jobs-drawer-cell-value">{formatNumber(batch.total)}</span>
                    <span className="jobs-drawer-cell-label">Rows</span>
                  </div>
                  <div className="jobs-drawer-cell">
                    <span className="jobs-drawer-cell-value">{formatNumber(batch.done)}</span>
                    <span className="jobs-drawer-cell-label">Generated</span>
                  </div>
                  <div className="jobs-drawer-cell">
                    <span className="jobs-drawer-cell-value">{formatNumber(batch.failed)}</span>
                    <span className="jobs-drawer-cell-label">Failed</span>
                  </div>
                </div>
                <div className="jobs-bar" style={{ marginTop: 10 }}>
                  <span
                    className="jobs-bar-done"
                    style={{ width: (batch.total ? (batch.done / batch.total) * 100 : 0) + "%" }}
                  />
                  {batch.failed > 0 && (
                    <span
                      className="jobs-bar-failed"
                      style={{ width: (batch.total ? (batch.failed / batch.total) * 100 : 0) + "%" }}
                    />
                  )}
                </div>
              </section>

              <section className="jobs-drawer-section">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="jobs-drawer-label">Rows</h3>
                  <label className="jobs-check">
                    <input
                      type="checkbox"
                      checked={failedOnly}
                      onChange={(event) => onToggleFailedOnly(event.target.checked)}
                    />
                    Failed only
                  </label>
                </div>

                <div className="jobs-table-wrap">
                  <table className="jobs-table">
                    <thead>
                      <tr>
                        <th scope="col">Certificate ID</th>
                        <th scope="col">Name</th>
                        <th scope="col">Status</th>
                        <th scope="col">Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.length === 0 ? (
                        <tr>
                          <td colSpan={4} style={{ color: "#8b8f9a" }}>
                            No failed rows.
                          </td>
                        </tr>
                      ) : (
                        visibleRows.map((row) => (
                          <tr key={row.certId}>
                            <td>
                              <span className="jobs-table-id">{row.certId}</span>
                              <button
                                type="button"
                                className="jobs-copy"
                                onClick={() => onCopy(row)}
                                title="Copy verification link"
                              >
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                Copy
                              </button>
                            </td>
                            <td>{row.name}</td>
                            <td>
                              <span className={cx("jobs-status-pill", "jobs-status-" + row.status)}>
                                {row.status}
                              </span>
                            </td>
                            <td>
                              {row.error ? (
                                <span className="jobs-table-error">{row.error}</span>
                              ) : (
                                <span style={{ color: "#b3b0a7" }}>—</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <p className="jobs-meta" style={{ marginTop: 8 }}>
                  Showing {visibleRows.length} of {formatNumber(batch.total)} rows.
                </p>
              </section>
            </>
          )}
        </div>
      </aside>
    </>
  );
}

function SkeletonList() {
  return (
    <div className="jobs-list" aria-busy="true" aria-label="Loading batches">
      {[0, 1, 2].map((index) => (
        <div key={index} className="jobs-skeleton">
          <div className="jobs-skeleton-line" style={{ width: "32%", height: 14 }} />
          <div className="jobs-skeleton-line" style={{ width: "64%", marginTop: 12 }} />
          <div className="jobs-skeleton-line" style={{ width: "88%", marginTop: 10 }} />
        </div>
      ))}
    </div>
  );
}

function EmptyBatches() {
  return (
    <div className="jobs-state">
      <div className="jobs-empty-frame">
        <div className="jobs-ornament" aria-hidden="true">
          <span className="jobs-ornament-line" />
          <span className="jobs-ornament-diamond" />
          <span className="jobs-ornament-line" />
        </div>
        <Inbox className="h-7 w-7" aria-hidden="true" style={{ color: "#a88443" }} />
        <p className="jobs-empty-title">No batches yet</p>
        <p className="jobs-empty-copy">Create your first batch to see it here.</p>
        <a href="/editor" className="jobs-btn jobs-btn-navy" style={{ marginTop: 8 }}>
          Create your first batch
        </a>
      </div>
    </div>
  );
}