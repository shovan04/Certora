import { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";

interface Health {
  status: "ok" | "degraded";
  version: string;
  environment: string;
  checks: { database: string; redis: string };
}

type State = "loading" | "ready" | "error";

export default function HealthBadge() {
  const [health, setHealth] = useState<Health | null>(null);
  const [state, setState] = useState<State>("loading");

  useEffect(() => {
    let active = true;

    apiFetch<Health>("/api/health")
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });

    return () => {
      active = false;
    };
  }, []);

  if (state === "loading") {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
        <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400" />
        Checking API…
      </span>
    );
  }

  if (state === "error" || !health) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1 text-xs text-red-700 ring-1 ring-red-200">
        <span className="h-2 w-2 rounded-full bg-red-500" />
        API offline — start the Worker on :8787
      </span>
    );
  }

  const healthy = health.status === "ok";
  return (
    <span
      className={
        "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs ring-1 " +
        (healthy
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-amber-50 text-amber-700 ring-amber-200")
      }
      title={`database: ${health.checks.database}, redis: ${health.checks.redis}`}
    >
      <span className={`h-2 w-2 rounded-full ${healthy ? "bg-emerald-500" : "bg-amber-500"}`} />
      API {health.status} · v{health.version} · {health.environment}
    </span>
  );
}
