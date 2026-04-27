"use client";

import { useEffect, useState } from "react";
import { fetchAdminJson } from "../../lib/admin-api";
import { useAdminAuth } from "./admin-auth-provider";
import { AdminPageFrame } from "./admin-page-frame";
import { useAdminQuery } from "./use-admin-query";

export function GameConfigPage() {
  const { getToken } = useAdminAuth();
  const { data, loading, error } = useAdminQuery<Record<string, unknown>[]>(
    "/game-config",
  );
  const [form, setForm] = useState({
    configId: "",
    roundCountdownSeconds: "",
    settlementDelayMs: "",
    publicHistoryLimit: "",
    presenceTrackingEnabled: false,
    responsiblePlayMessage: "",
  });
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const first = data?.[0];
    if (!first) {
      return;
    }

    setForm({
      configId: String(first.configId ?? first.id ?? ""),
      roundCountdownSeconds: String(first.roundCountdownSeconds ?? ""),
      settlementDelayMs: String(first.settlementDelayMs ?? ""),
      publicHistoryLimit: String(first.publicHistoryLimit ?? ""),
      presenceTrackingEnabled: Boolean(first.presenceTrackingEnabled),
      responsiblePlayMessage: String(first.responsiblePlayMessage ?? ""),
    });
  }, [data]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = await getToken();
    await fetchAdminJson<{ configId: string; updated: boolean }>("/game-config", {
      method: "PATCH",
      token,
      body: {
        configId: form.configId,
        roundCountdownSeconds: Number(form.roundCountdownSeconds),
        settlementDelayMs: Number(form.settlementDelayMs),
        publicHistoryLimit: Number(form.publicHistoryLimit),
        presenceTrackingEnabled: form.presenceTrackingEnabled,
        responsiblePlayMessage: form.responsiblePlayMessage,
      },
    });
    setMessage("Game configuration updated.");
  }

  return (
    <AdminPageFrame
      title="Game Configuration"
      description="Manage operational game settings. Admin routes do not expose any endpoint to alter crash results or manual outcomes."
    >
      {loading ? (
        <div className="rounded-[2rem] bg-white p-8 text-sm text-slate-500 shadow-sm">
          Loading configuration...
        </div>
      ) : null}
      {error ? (
        <div className="rounded-[2rem] border border-red-200 bg-red-50 p-8 text-sm text-red-700 shadow-sm">
          {error}
        </div>
      ) : null}
      {data ? (
        <form
          className="grid gap-4 rounded-[2rem] bg-white p-8 shadow-sm md:grid-cols-2"
          onSubmit={onSubmit}
        >
          {message ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 md:col-span-2">
              {message}
            </div>
          ) : null}
          <SimpleField
            label="Config ID"
            value={form.configId}
            onChange={(value) => setForm((current) => ({ ...current, configId: value }))}
            disabled
          />
          <SimpleField
            label="Round Countdown Seconds"
            value={form.roundCountdownSeconds}
            onChange={(value) =>
              setForm((current) => ({ ...current, roundCountdownSeconds: value }))
            }
          />
          <SimpleField
            label="Settlement Delay (ms)"
            value={form.settlementDelayMs}
            onChange={(value) =>
              setForm((current) => ({ ...current, settlementDelayMs: value }))
            }
          />
          <SimpleField
            label="Public History Limit"
            value={form.publicHistoryLimit}
            onChange={(value) =>
              setForm((current) => ({ ...current, publicHistoryLimit: value }))
            }
          />
          <label className="flex items-center gap-3 rounded-2xl border border-slate-200 px-4 py-3 text-sm md:col-span-2">
            <input
              checked={form.presenceTrackingEnabled}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  presenceTrackingEnabled: event.target.checked,
                }))
              }
              type="checkbox"
            />
            Presence Tracking Enabled
          </label>
          <label className="space-y-2 md:col-span-2">
            <span className="text-sm font-medium text-slate-700">
              Responsible Play Message
            </span>
            <textarea
              className="min-h-[120px] w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm"
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  responsiblePlayMessage: event.target.value,
                }))
              }
              value={form.responsiblePlayMessage}
            />
          </label>
          <button
            className="rounded-2xl bg-brand-ink px-5 py-3 text-sm font-semibold text-white md:col-span-2"
            type="submit"
          >
            Save Configuration
          </button>
        </form>
      ) : null}
    </AdminPageFrame>
  );
}

function SimpleField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <input
        className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm"
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      />
    </label>
  );
}

