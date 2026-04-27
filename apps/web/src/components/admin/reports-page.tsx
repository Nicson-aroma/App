"use client";

import { useState } from "react";
import { fetchAdminText } from "../../lib/admin-api";
import { useAdminAuth } from "./admin-auth-provider";
import { AdminPageFrame } from "./admin-page-frame";

const scopes = ["rounds", "bets", "transactions", "callbacks", "audits"];

export function ReportsPage() {
  const { getToken } = useAdminAuth();
  const [scope, setScope] = useState("transactions");
  const [csv, setCsv] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function exportCsv() {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      const text = await fetchAdminText(
        `/reports/export?scope=${encodeURIComponent(scope)}&format=csv`,
        {
          token,
        },
      );
      setCsv(text);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Export failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AdminPageFrame
      title="Reports & Export"
      description="Export backend-managed datasets for reporting or reconciliation. Sensitive collections are read through authenticated Cloud Functions only."
    >
      <div className="rounded-[2rem] bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row">
          <select
            className="rounded-2xl border border-slate-300 px-4 py-3 text-sm"
            onChange={(event) => setScope(event.target.value)}
            value={scope}
          >
            {scopes.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <button
            className="rounded-2xl bg-brand-ink px-5 py-3 text-sm font-semibold text-white"
            disabled={loading}
            onClick={exportCsv}
            type="button"
          >
            {loading ? "Exporting..." : "Export CSV"}
          </button>
        </div>
        {error ? (
          <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        {csv ? (
          <pre className="mt-6 overflow-x-auto rounded-2xl bg-slate-950 p-4 text-xs text-emerald-200">
            {csv}
          </pre>
        ) : null}
      </div>
    </AdminPageFrame>
  );
}

