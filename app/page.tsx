"use client";

import { useEffect, useState } from "react";

type ApiResponse = {
  ok: boolean;
  totalSessions?: number;
  processed?: Array<{
    session_id: string;
    ip_address: string;
    user_agent: string;
    country: string;
    device_type: string;
    total_clicks: number;
    form_submitted: boolean;
    last_seen: string;
    risk_score: number;
    verdict: string;
    reasons: string[];
    is_blocked: boolean;
    saved_spend: number;
  }>;
  error?: string;
};

export default function Home() {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [data, setData] = useState<ApiResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"dashboard" | "raw">("dashboard");

  useEffect(() => {
    let active = true;
    const run = async () => {
      // Auto-run the pipeline once for unattended processing.
      setStatus("loading");
      try {
        const response = await fetch("/api/pipeline");
        const payload = (await response.json()) as ApiResponse;
        if (!active) return;
        if (!response.ok || !payload.ok) {
          setStatus("error");
          setData(payload);
          return;
        }
        setStatus("done");
        setData(payload);
      } catch (error) {
        if (!active) return;
        setStatus("error");
        setData({ ok: false, error: error instanceof Error ? error.message : "Unknown error" });
      }
    };

    run();
    return () => {
      active = false;
    };
  }, []);

  // Dashboard metrics for ROI + accuracy visibility.
  const processed = data?.processed ?? [];
  const blockedSessions = processed.filter((session) => session.is_blocked);
  const totalMoneySaved = blockedSessions.reduce(
    (sum, session) => sum + (session.saved_spend ?? 0),
    0
  );
  const blockedIps = new Set(blockedSessions.map((session) => session.ip_address));
  const conversionProtection = blockedSessions.filter((session) => session.form_submitted).length;
  const validCount = processed.filter((session) => session.verdict === "Valid").length;
  const maliciousCount = processed.length - validCount;
  const totalCount = processed.length || 1;
  // Latest mitigated threats for quick validation.
  const recentThreats = [...blockedSessions]
    .sort((a, b) => new Date(b.last_seen).getTime() - new Date(a.last_seen).getTime())
    .slice(0, 8);

  return (
    <div className="min-h-screen bg-slate-50 px-6 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4">
        <header className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500 dark:text-slate-400">
            CHEQ • CSV Debug
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">CSV Fetch Preview</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Status: {status}</p>
        </header>

        <div className="flex gap-2 text-sm">
          <button
            type="button"
            onClick={() => setActiveTab("dashboard")}
            className={`rounded-full px-4 py-2 ${
              activeTab === "dashboard"
                ? "bg-rose-500 text-white"
                : "bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-200"
            }`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("raw")}
            className={`rounded-full px-4 py-2 ${
              activeTab === "raw"
                ? "bg-rose-500 text-white"
                : "bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-200"
            }`}
          >
            Raw processed traffic
          </button>
        </div>

        {activeTab === "dashboard" ? (
          <>
            <section className="grid gap-3 md:grid-cols-2">
              {[
                { label: "Total Traffic Analyzed", value: processed.length },
                { label: "Total Money Saved", value: `$${totalMoneySaved.toFixed(2)}` },
                { label: "Total Blocked IPs", value: blockedIps.size },
                { label: "Conversion Protection", value: conversionProtection },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                    {card.label}
                  </p>
                  <p className="mt-2 text-2xl font-semibold">{card.value}</p>
                </div>
              ))}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Valid vs Malicious
              </p>
              <div className="mt-3 h-4 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="flex h-full">
                  <div
                    className="bg-emerald-500"
                    style={{ width: `${(validCount / totalCount) * 100}%` }}
                  />
                  <div
                    className="bg-rose-500"
                    style={{ width: `${(maliciousCount / totalCount) * 100}%` }}
                  />
                </div>
              </div>
              <div className="mt-2 flex gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span>Valid: {validCount}</span>
                <span>Malicious: {maliciousCount}</span>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Recent Mitigated Threats
              </p>
              <div className="mt-3 grid gap-3">
                {recentThreats.length ? (
                  recentThreats.map((session) => (
                    <div
                      key={session.session_id}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {session.ip_address} • {session.country}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {session.last_seen} • Risk {session.risk_score}
                      </div>
                      <div className="mt-1">{session.reasons.join(", ")}</div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">No threats yet.</p>
                )}
              </div>
            </section>
          </>
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              Raw processed traffic
            </p>
            <div className="mt-3 grid gap-3">
              {processed.length ? (
                processed.map((session) => (
                  <div
                    key={session.session_id}
                    className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
                  >
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        session_id:
                      </span>
                      <span className="break-all">{session.session_id}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        ip_address:
                      </span>
                      <span className="break-all">{session.ip_address}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        user_agent:
                      </span>
                      <span className="break-all">{session.user_agent}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        country:
                      </span>
                      <span className="break-all">{session.country}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        device_type:
                      </span>
                      <span className="break-all">{session.device_type}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        total_clicks:
                      </span>
                      <span className="break-all">{session.total_clicks}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        form_submitted:
                      </span>
                      <span className="break-all">
                        {session.form_submitted ? "true" : "false"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        last_seen:
                      </span>
                      <span className="break-all">{session.last_seen}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        risk_score:
                      </span>
                      <span className="break-all">{session.risk_score}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        verdict:
                      </span>
                      <span className="break-all">{session.verdict}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        reasons:
                      </span>
                      <span className="break-all">{session.reasons.join(", ")}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        is_blocked:
                      </span>
                      <span className="break-all">
                        {session.is_blocked ? "true" : "false"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        saved_spend:
                      </span>
                      <span className="break-all">
                        ${(session.saved_spend ?? 0).toFixed(2)}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">No data yet.</p>
              )}
            </div>
          </section>
        )}

        {data?.error ? (
          <p className="text-sm text-rose-500">Error: {data.error}</p>
        ) : null}
      </main>
    </div>
  );
}
