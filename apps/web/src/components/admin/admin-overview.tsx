"use client";

import { AdminPageFrame } from "./admin-page-frame";
import { useAdminQuery } from "./use-admin-query";

type OverviewData = {
  totalOperators: number;
  activePlayers: number;
  totalBets: number;
  totalPayouts: number;
  ggrEstimate: number;
  failedCallbacks: number;
  activeRoundStatus: string | null;
};

export function AdminOverview() {
  const { data, loading, error } = useAdminQuery<OverviewData>("/overview");

  return (
    <AdminPageFrame
      title="Dashboard Overview"
      description="Platform summary across operators, players, bets, payouts, callback health, and current round state."
    >
      {loading ? <LoadingCard /> : null}
      {error ? <ErrorCard message={error} /> : null}
      {data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total Operators" value={String(data.totalOperators)} />
          <StatCard label="Active Players" value={String(data.activePlayers)} />
          <StatCard label="Total Bets" value={String(data.totalBets)} />
          <StatCard label="Total Payouts" value={String(data.totalPayouts)} />
          <StatCard label="GGR Estimate" value={String(data.ggrEstimate)} />
          <StatCard label="Failed Callbacks" value={String(data.failedCallbacks)} />
          <StatCard
            label="Active Round Status"
            value={data.activeRoundStatus ?? "No active round"}
          />
        </div>
      ) : null}
    </AdminPageFrame>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[2rem] bg-white p-6 shadow-sm">
      <p className="text-xs uppercase tracking-[0.2em] text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-semibold">{value}</p>
    </div>
  );
}

function LoadingCard() {
  return (
    <div className="rounded-[2rem] bg-white p-8 text-sm text-slate-500 shadow-sm">
      Loading dashboard data...
    </div>
  );
}

function ErrorCard({ message }: { message: string }) {
  return (
    <div className="rounded-[2rem] border border-red-200 bg-red-50 p-8 text-sm text-red-700 shadow-sm">
      {message}
    </div>
  );
}

