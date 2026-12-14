import { useState } from "react";
import { apiFetch } from "../../lib/api";
import { clearEditorDraft } from "../editor/draft";

/**
 * "Save my recovery link" and "Forget this device" (plan step 5).
 * Forgetting without a saved link loses access to this browser's data.
 */
export default function RecoveryBar() {
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "forget" | null>(null);
  const [confirmForget, setConfirmForget] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const save = async () => {
    setBusy("save");
    setNote(null);
    try {
      const result = await apiFetch<{ link: string }>("/api/recovery-key", { method: "POST" });
      setLink(result.link);
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : "Could not create a recovery link");
    } finally {
      setBusy(null);
    }
  };

  const forget = async () => {
    setBusy("forget");
    setNote(null);
    try {
      await apiFetch("/api/forget", { method: "POST" });
      await clearEditorDraft();
      setLink(null);
      setConfirmForget(false);
      setNote("This device was forgotten. Its previous cookie no longer works.");
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : "Could not forget this device");
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setNote("Copy failed — select the link manually.");
    }
  };

  return (
    <section className="rounded-2xl border border-[#e8e0cf] bg-[#fffefb] p-5">
      <h2 className="text-sm font-semibold text-[#171f33]">This device</h2>
      <p className="mt-1 text-xs leading-5 text-[#5b6070]">
        Your data lives in this browser. Save a recovery link to keep it reachable
        elsewhere; forgetting without a saved link loses access.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy !== null}
          className="rounded-lg border border-[#d8c59e] bg-[#fffefb] px-3 py-2 text-xs font-medium text-[#171f33] transition-colors hover:bg-[#faf6ed] disabled:opacity-50"
        >
          {busy === "save" ? "Creating…" : "Save my recovery link"}
        </button>
        {!confirmForget ? (
          <button
            type="button"
            onClick={() => setConfirmForget(true)}
            disabled={busy !== null}
            className="rounded-lg border border-[#ecd9d2] bg-[#fffefb] px-3 py-2 text-xs font-medium text-[#8f3a28] transition-colors hover:bg-[#fdf2ef] disabled:opacity-50"
          >
            Forget this device
          </button>
        ) : (
          <span className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void forget()}
              disabled={busy !== null}
              className="rounded-lg bg-[#8f3a28] px-3 py-2 text-xs font-medium text-[#fffefb] transition-colors hover:bg-[#7a3122] disabled:opacity-50"
            >
              {busy === "forget" ? "Forgetting…" : "Yes, forget"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmForget(false)}
              className="rounded-lg border border-[#e8e0cf] px-3 py-2 text-xs font-medium text-[#5b6070] transition-colors hover:bg-[#faf6ed]"
            >
              Keep
            </button>
          </span>
        )}
      </div>

      {link && (
        <div className="mt-3 rounded-lg border border-[#e3d8c2] bg-[#faf6ed] p-3">
          <p className="text-[11px] font-medium text-[#8a6a2f]">
            Keep this link secret — anyone holding it owns your data.
          </p>
          <div className="mt-1 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate text-[11px] text-[#171f33]">{link}</code>
            <button
              type="button"
              onClick={() => void copy()}
              className="shrink-0 rounded border border-[#d8c59e] bg-[#fffefb] px-2 py-1 text-[11px] font-medium text-[#171f33] transition-colors hover:bg-[#faf6ed]"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}

      {note && (
        <p className="mt-3 text-[11px] leading-4 text-[#5b6070]" role="status">{note}</p>
      )}
    </section>
  );
}