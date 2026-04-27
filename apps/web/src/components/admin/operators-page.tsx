"use client";

import Link from "next/link";
import { AdminPageFrame } from "./admin-page-frame";
import { AdminTable } from "./admin-table";
import { useAdminQuery } from "./use-admin-query";

export function OperatorsPage() {
  const { data, loading, error } = useAdminQuery<Record<string, unknown>[]>(
    "/operators",
  );

  return (
    <AdminPageFrame
      title="Operators"
      description="Review operators, wallet modes, and commercial configuration. Sensitive edits go through Cloud Functions and generate audit logs."
      actions={
        <Link
          href="/admin/operators/create"
          className="rounded-2xl bg-brand-ink px-4 py-3 text-sm font-semibold text-white"
        >
          Create Operator
        </Link>
      }
    >
      {loading ? (
        <div className="rounded-[2rem] bg-white p-8 text-sm text-slate-500 shadow-sm">
          Loading operators...
        </div>
      ) : null}
      {error ? (
        <div className="rounded-[2rem] border border-red-200 bg-red-50 p-8 text-sm text-red-700 shadow-sm">
          {error}
        </div>
      ) : null}
      {data ? <AdminTable rows={data} /> : null}
    </AdminPageFrame>
  );
}

