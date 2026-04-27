"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchAdminJson } from "../../lib/admin-api";
import { useAdminAuth } from "./admin-auth-provider";
import { AdminPageFrame } from "./admin-page-frame";
import { useAdminQuery } from "./use-admin-query";

type OperatorFormPageProps = {
  mode: "create" | "edit";
  operatorId?: string;
};

export function OperatorFormPage({
  mode,
  operatorId,
}: OperatorFormPageProps) {
  const router = useRouter();
  const { getToken } = useAdminAuth();
  const { data: operators } = useAdminQuery<Record<string, unknown>[]>(
    mode === "edit" ? "/operators" : "/operators",
  );
  const initial = mode === "edit"
    ? operators?.find((item) => String(item.operatorId) === operatorId)
    : null;

  const [form, setForm] = useState({
    operatorId: "",
    name: "",
    code: "",
    brandName: "",
    webhookUrl: "",
    allowedIps: "",
    supportedCurrencies: "USD",
    walletMode: "sandbox",
    betMin: "1",
    betMax: "100",
    maxWin: "1000",
    enabled: true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initial || mode !== "edit") {
      return;
    }

    setForm((current) => ({
      ...current,
      operatorId: String(initial.operatorId ?? ""),
      name: String(initial.name ?? ""),
      code: String(initial.code ?? ""),
      brandName: String(initial.brandName ?? ""),
      webhookUrl: String(initial.callbackBaseUrl ?? ""),
      supportedCurrencies: Array.isArray(initial.allowedCurrencies)
        ? initial.allowedCurrencies.join(",")
        : "USD",
      walletMode: String(initial.mode ?? "sandbox"),
      enabled: String(initial.status ?? "active") === "active",
    }));
  }, [initial, mode]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const token = await getToken();
      const body = {
        operatorId: form.operatorId,
        name: form.name,
        code: form.code,
        brandName: form.brandName,
        webhookUrl: form.webhookUrl,
        allowedIps: splitCsv(form.allowedIps),
        supportedCurrencies: splitCsv(form.supportedCurrencies),
        walletMode: form.walletMode,
        betMin: Number(form.betMin),
        betMax: Number(form.betMax),
        maxWin: Number(form.maxWin),
        enabled: form.enabled,
      };

      if (mode === "create") {
        await fetchAdminJson<{ operatorId: string }>("/operators", {
          method: "POST",
          token,
          body,
        });
      } else {
        await fetchAdminJson<{ operatorId: string; updated: boolean }>(
          `/operators/${encodeURIComponent(operatorId ?? "")}`,
          {
            method: "PATCH",
            token,
            body,
          },
        );
      }

      router.push("/admin/operators");
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Save failed.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminPageFrame
      title={mode === "create" ? "Create Operator" : "Edit Operator"}
      description="Operators can be enabled, disabled, and reconfigured here. Crash results and outcomes are intentionally not editable from admin."
    >
      <form
        className="grid gap-4 rounded-[2rem] bg-white p-8 shadow-sm md:grid-cols-2"
        onSubmit={onSubmit}
      >
        <TextField
          label="Operator ID"
          value={form.operatorId}
          onChange={(value) => setForm((current) => ({ ...current, operatorId: value }))}
          disabled={mode === "edit"}
        />
        <TextField
          label="Name"
          value={form.name}
          onChange={(value) => setForm((current) => ({ ...current, name: value }))}
        />
        <TextField
          label="Code"
          value={form.code}
          onChange={(value) => setForm((current) => ({ ...current, code: value }))}
        />
        <TextField
          label="Brand Name"
          value={form.brandName}
          onChange={(value) => setForm((current) => ({ ...current, brandName: value }))}
        />
        <TextField
          label="Webhook URL"
          value={form.webhookUrl}
          onChange={(value) => setForm((current) => ({ ...current, webhookUrl: value }))}
        />
        <TextField
          label="Allowed IPs"
          value={form.allowedIps}
          onChange={(value) => setForm((current) => ({ ...current, allowedIps: value }))}
          placeholder="1.1.1.1, 2.2.2.2"
        />
        <TextField
          label="Supported Currencies"
          value={form.supportedCurrencies}
          onChange={(value) =>
            setForm((current) => ({ ...current, supportedCurrencies: value }))
          }
          placeholder="USD, EUR"
        />
        <SelectField
          label="Wallet Mode"
          value={form.walletMode}
          onChange={(value) => setForm((current) => ({ ...current, walletMode: value }))}
          options={["sandbox", "production_callback"]}
        />
        <TextField
          label="Min Bet"
          value={form.betMin}
          onChange={(value) => setForm((current) => ({ ...current, betMin: value }))}
        />
        <TextField
          label="Max Bet"
          value={form.betMax}
          onChange={(value) => setForm((current) => ({ ...current, betMax: value }))}
        />
        <TextField
          label="Max Win"
          value={form.maxWin}
          onChange={(value) => setForm((current) => ({ ...current, maxWin: value }))}
        />
        <label className="flex items-center gap-3 rounded-2xl border border-slate-200 px-4 py-3 text-sm">
          <input
            checked={form.enabled}
            onChange={(event) =>
              setForm((current) => ({ ...current, enabled: event.target.checked }))
            }
            type="checkbox"
          />
          Enabled
        </label>
        {error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 md:col-span-2">
            {error}
          </div>
        ) : null}
        <button
          className="rounded-2xl bg-brand-ink px-5 py-3 text-sm font-semibold text-white md:col-span-2"
          disabled={saving}
          type="submit"
        >
          {saving ? "Saving..." : mode === "create" ? "Create Operator" : "Save Changes"}
        </button>
      </form>
    </AdminPageFrame>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <input
        className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm"
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        value={value}
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label className="space-y-2">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <select
        className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-sm"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function splitCsv(input: string) {
  return input
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

