"use client";

import { AdminPageFrame } from "./admin-page-frame";
import { AdminTable } from "./admin-table";
import { useAdminQuery } from "./use-admin-query";

export function AdminResourcePage({
  title,
  description,
  endpoint,
}: {
  title: string;
  description: string;
  endpoint: string;
}) {
  const { data, loading, error } = useAdminQuery<Record<string, unknown>[]>(endpoint);

  return (
    <AdminPageFrame title={title} description={description}>
      {loading ? (
        <div className="rounded-[2rem] bg-white p-8 text-sm text-slate-500 shadow-sm">
          Loading...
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

