"use client";

import { useState } from "react";
import type { FairnessVerificationResponse } from "@shared/api";

type FairnessVerifierProps = {
  apiBaseUrl: string;
};

export function FairnessVerifier({ apiBaseUrl }: FairnessVerifierProps) {
  const [roundId, setRoundId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<FairnessVerificationResponse | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${apiBaseUrl}/v1/fairness/verify/${encodeURIComponent(roundId)}`,
      );
      const payload = (await response.json()) as {
        data?: FairnessVerificationResponse;
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to verify round.");
      }

      setData(payload.data);
    } catch (submissionError) {
      setData(null);
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Failed to verify round.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold">Past Round Verification</h2>
        <p className="max-w-3xl text-sm leading-6 text-slate-600">
          Enter a completed round ID to verify the revealed seed, recomputed hash,
          and deterministic crash multiplier. In production gambling software, the
          RNG and fairness implementation must be independently reviewed by an
          approved testing lab.
        </p>
      </div>

      <form className="mt-6 flex flex-col gap-4 md:flex-row" onSubmit={onSubmit}>
        <input
          className="flex-1 rounded-2xl border border-slate-300 px-4 py-3 text-base outline-none transition focus:border-brand-teal"
          value={roundId}
          onChange={(event) => setRoundId(event.target.value)}
          placeholder="Enter completed round ID"
          required
        />
        <button
          className="rounded-2xl bg-brand-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
          type="submit"
          disabled={loading}
        >
          {loading ? "Verifying..." : "Verify Round"}
        </button>
      </form>

      {error ? (
        <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {data ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <VerifierField label="Round ID" value={data.roundId} />
          <VerifierField label="Nonce" value={String(data.nonce)} />
          <VerifierField label="Crash Multiplier" value={`${data.crashMultiplier}x`} />
          <VerifierField
            label="Recomputed Multiplier"
            value={`${data.verification.recomputedCrashMultiplier}x`}
          />
          <VerifierField label="Server Seed Hash" value={data.serverSeedHash} mono />
          <VerifierField
            label="Recomputed Hash"
            value={data.verification.recomputedHash}
            mono
          />
          <VerifierField
            label="Revealed Server Seed"
            value={data.revealedServerSeed}
            mono
          />
          <VerifierField
            label="Verification Status"
            value={
              data.verification.hashMatches && data.verification.multiplierMatches
                ? "Verified"
                : "Mismatch"
            }
          />
          <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5 md:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Public Formula
            </p>
            <p className="mt-2 font-mono text-sm text-slate-800">
              {data.publicMultiplierFormula}
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function VerifierField({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
        {label}
      </p>
      <p className={`mt-2 break-all text-sm text-slate-900 ${mono ? "font-mono" : ""}`}>
        {value}
      </p>
    </div>
  );
}

