"use client";

import { useState } from "react";
import { fetchAdminJson } from "../../lib/admin-api";
import { useAdminAuth } from "./admin-auth-provider";
import { AdminPageFrame } from "./admin-page-frame";
import { AdminTable } from "./admin-table";
import { useAdminQuery } from "./use-admin-query";

export function ApiKeysPage() {
  const { getToken } = useAdminAuth();
  const { data, loading, error, setData } = useAdminQuery<Record<string, unknown>[]>(
    "/api-keys",
  );
  const [message, setMessage] = useState<string | null>(null);

  async function rotateSecret(keyId: string) {
    const token = await getToken();
    const result = await fetchAdminJson<{ keyId: string; apiSecret: string }>(
      `/api-keys/${encodeURIComponent(keyId)}/rotate`,
      {
        method: "POST",
        token,
        body: {},
      },
    );

    setMessage(`Rotated secret for ${result.keyId}. New secret: ${result.apiSecret}`);
  }

  return (
    <AdminPageFrame
      title="API Keys"
      description="Operator HMAC secrets are created and rotated here. The frontend only receives returned secrets once from backend-generated responses."
    >
      {message ? (
        <div className="rounded-[2rem] border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 shadow-sm">
          {message}
        </div>
      ) : null}
      {loading ? (
        <div className="rounded-[2rem] bg-white p-8 text-sm text-slate-500 shadow-sm">
          Loading API keys...
        </div>
      ) : null}
      {error ? (
        <div className="rounded-[2rem] border border-red-200 bg-red-50 p-8 text-sm text-red-700 shadow-sm">
          {error}
        </div>
      ) : null}
      {data ? (
        <>
          <AdminTable rows={data} />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.map((item) => (
              <button
                key={String(item.id)}
                className="rounded-2xl bg-white px-4 py-3 text-left text-sm shadow-sm transition hover:bg-slate-50"
                onClick={() => rotateSecret(String(item.id))}
                type="button"
              >
                Rotate secret for {String(item.operatorId)}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </AdminPageFrame>
  );
}

