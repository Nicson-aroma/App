"use client";

import { AdminPageFrame } from "./admin-page-frame";
import { AdminTable } from "./admin-table";
import { useAdminQuery } from "./use-admin-query";

export function ActiveRoundPage() {
  const { data, loading, error } = useAdminQuery<Record<string, unknown> | null>(
    "/active-round",
  );

  return (
    <AdminPageFrame
      title="Active Round Monitor"
      description="Monitor the shared Realtime Database round state. This view is read-only by design."
    >
      {loading ? (
        <div className="rounded-[2rem] bg-white p-8 text-sm text-slate-500 shadow-sm">
          Loading active round...
        </div>
      ) : null}
      {error ? (
        <div className="rounded-[2rem] border border-red-200 bg-red-50 p-8 text-sm text-red-700 shadow-sm">
          {error}
        </div>
      ) : null}
      {data ? <AdminTable rows={[data]} /> : null}
      {!loading && !error && !data ? (
        <div className="rounded-[2rem] bg-white p-8 text-sm text-slate-500 shadow-sm">
          No active round.
        </div>
      ) : null}
    </AdminPageFrame>
  );
}

