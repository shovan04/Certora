import { useEffect, useState } from "react";
import { apiFetch } from "../../lib/api";
import { clearEditorDraft } from "../editor/draft";
import RecoveryBar from "./RecoveryBar";

const KEY_RE = /^[0-9a-f]{64}$/;

export default function RestoreApp() {
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const key = window.location.hash.replace(/^#/, "");
    if (KEY_RE.test(key)) setPendingKey(key);
  }, []);

  const confirm = async () => {
    if (!pendingKey) return;
    setState("busy");
    try {
      await clearEditorDraft();
      await apiFetch("/api/restore", {
        method: "POST",
        body: JSON.stringify({ key: pendingKey }),
      });
      // Never leave the secret in the address bar or history.
      window.history.replaceState(null, "", "/restore");
      setPendingKey(null);
      setState("done");
    } catch (cause) {
      setState("error");
      setMessage(cause instanceof Error ? cause.message : "Restore failed");
      window.history.replaceState(null, "", "/restore");
      setPendingKey(null);
    }
  };

  const cancel = () => {
    window.history.replaceState(null, "", "/restore");
    setPendingKey(null);
  };

  return (
    <div className="mx-auto max-w-xl space-y-6 py-12">
      <header>
        <h1 className="font-serif text-3xl font-medium text-[#171f33]">Restore your data</h1>
        <p className="mt-2 text-sm text-[#5b6070]">
          Certora keeps your batches in this browser. A recovery link moves them to
          another browser or device.
        </p>
      </header>

      {pendingKey && (
        <section className="rounded-2xl border border-[#d8c59e] bg-[#fffdf8] p-6">
          <h2 className="text-base font-semibold text-[#171f33]">Restore on this browser?</h2>
          <p className="mt-2 text-sm leading-6 text-[#5b6070]">
            Restoring replaces whatever this browser was showing with the data from
            the recovery link. Anything saved here without its own recovery link
            will no longer be reachable from this browser.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={state === "busy"}
              className="rounded-lg bg-[#171f33] px-4 py-2 text-sm font-medium text-[#fffefb] shadow-[inset_0_0_0_1px_rgba(168,132,67,0.9)] transition-colors hover:bg-[#253150] disabled:opacity-50"
            >
              {state === "busy" ? "Restoring…" : "Restore"}
            </button>
            <button
              type="button"
              onClick={cancel}
              className="rounded-lg border border-[#e8e0cf] bg-[#fffefb] px-4 py-2 text-sm font-medium text-[#171f33] transition-colors hover:bg-[#faf6ed]"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {state === "done" && (
        <p className="rounded-xl border border-[#cfe0bd] bg-[#f1f7ea] px-4 py-3 text-sm text-[#46662c]" role="status">
          Restored. Your batches are now visible in this browser —{" "}
          <a className="underline" href="/jobs">open Jobs</a>.
        </p>
      )}

      {state === "error" && (
        <p className="rounded-xl border border-[#ecd9d2] bg-[#fdf2ef] px-4 py-3 text-sm text-[#8f3a28]" role="alert">
          {message ?? "That recovery link is not valid."}
        </p>
      )}

      <RecoveryBar />
    </div>
  );
}