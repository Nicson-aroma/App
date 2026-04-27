"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { onValue, ref, type Unsubscribe } from "firebase/database";
import { appConfig } from "../../lib/config/app-config";
import { getClientDatabase } from "../../lib/firebase/client";

type SessionState = {
  sessionId: string;
  operatorId: string;
  playerId: string;
  currency: string;
  locale: string | null;
  expiresAt: string;
  returnUrl: string | null;
};

type ActiveRoundState = {
  roundId: string;
  roundCode: string;
  status: "countdown" | "running" | "crashed" | "settlement";
  countdownStartedAt: string;
  roundStartedAt: string | null;
  crashAt: string | null;
  serverSeedHash: string;
  nonce: number;
  publicMultiplierFormula: string;
  createdAt: string;
  updatedAt: string;
};

type PublicRoundResult = {
  roundId: string;
  roundCode: string;
  crashMultiplier: number;
  crashedAt: string;
  serverSeedHash: string;
  nonce: number;
};

type BetResponse = {
  betId: string;
  roundId: string;
  status: string;
  stakeAmount: number;
  payoutAmount: number;
  authoritativeCashoutMultiplier: number | null;
  playerBalance: number;
};

function parseGrowthRate(formula: string) {
  const match = formula.match(/exp\(([\d.]+)\s*\*\s*elapsedMs\)/);
  return match ? Number(match[1]) : 0.00006;
}

export function SandboxGameClient({
  initialLaunchToken,
}: {
  initialLaunchToken: string;
}) {
  const [launchToken, setLaunchToken] = useState(initialLaunchToken);
  const [launchTokenInput, setLaunchTokenInput] = useState(initialLaunchToken);
  const [session, setSession] = useState<SessionState | null>(null);
  const [activeRound, setActiveRound] = useState<ActiveRoundState | null>(null);
  const [history, setHistory] = useState<PublicRoundResult[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [betAmount, setBetAmount] = useState("10");
  const [currentBet, setCurrentBet] = useState<BetResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [visualMultiplier, setVisualMultiplier] = useState(1);
  const [clock, setClock] = useState(() => Date.now());
  const unsubscribers = useRef<Unsubscribe[]>([]);

  const canPlaceBet =
    session &&
    activeRound?.status === "countdown" &&
    !currentBet &&
    Number(betAmount) > 0;
  const canCashout =
    session && currentBet?.status === "placed" && activeRound?.status === "running";

  const apiBaseUrl = appConfig.apiBaseUrl;

  async function validateLaunchToken(token: string) {
    const response = await fetch(`${apiBaseUrl}/v1/game/session/validate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ launchToken: token }),
    });

    const payload = (await response.json()) as {
      data?: SessionState;
      error?: { message?: string };
    };

    if (!response.ok || !payload.data) {
      throw new Error(payload.error?.message ?? "Launch token validation failed.");
    }

    return payload.data;
  }

  async function refreshBalance(token: string) {
    const response = await fetch(`${apiBaseUrl}/v1/player/balance`, {
      headers: {
        "X-Session-Token": token,
      },
    });

    const payload = (await response.json()) as {
      data?: { balance?: number };
      error?: { message?: string };
    };

    if (!response.ok || typeof payload.data?.balance !== "number") {
      throw new Error(payload.error?.message ?? "Failed to fetch player balance.");
    }

    setBalance(payload.data.balance);
  }

  useEffect(() => {
    const interval = window.setInterval(() => {
      setClock(Date.now());
    }, 250);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    unsubscribers.current.forEach((unsubscribe) => unsubscribe());
    unsubscribers.current = [];

    if (!session) {
      return;
    }

    const database = getClientDatabase();
    const activeRoundRef = ref(database, "activeRound");
    const roundHistoryRef = ref(database, "roundPublicHistory");

    unsubscribers.current.push(
      onValue(activeRoundRef, (snapshot) => {
        setActiveRound(
          snapshot.exists() ? (snapshot.val() as ActiveRoundState) : null,
        );
      }),
    );
    unsubscribers.current.push(
      onValue(roundHistoryRef, (snapshot) => {
        const value = snapshot.exists()
          ? (snapshot.val() as Record<string, PublicRoundResult>)
          : {};
        setHistory(Object.values(value).reverse().slice(0, 10));
      }),
    );

    return () => {
      unsubscribers.current.forEach((unsubscribe) => unsubscribe());
      unsubscribers.current = [];
    };
  }, [session]);

  useEffect(() => {
    if (!activeRound?.roundStartedAt || activeRound.status !== "running") {
      setVisualMultiplier(1);
      return;
    }

    const growthRate = parseGrowthRate(activeRound.publicMultiplierFormula);
    const interval = window.setInterval(() => {
      const elapsedMs =
        Date.now() - new Date(activeRound.roundStartedAt as string).getTime();
      const nextMultiplier = Number(
        Math.max(1, Math.exp(growthRate * elapsedMs)).toFixed(2),
      );
      setVisualMultiplier(nextMultiplier);
    }, 100);

    return () => {
      window.clearInterval(interval);
    };
  }, [activeRound]);

  useEffect(() => {
    if (!launchToken) {
      return;
    }

    let cancelled = false;

    async function bootstrap() {
      try {
        setLoading(true);
        setError(null);
        const nextSession = await validateLaunchToken(launchToken);
        if (cancelled) {
          return;
        }

        setSession(nextSession);
        await refreshBalance(launchToken);
        setMessage("Sandbox session validated.");
      } catch (bootstrapError) {
        if (!cancelled) {
          setSession(null);
          setBalance(null);
          setError(
            bootstrapError instanceof Error
              ? bootstrapError.message
              : "Unable to bootstrap the game session.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [launchToken]);

  const countdownRemaining = useMemo(() => {
    if (!activeRound || activeRound.status !== "countdown") {
      return 0;
    }

    const endsAt =
      new Date(activeRound.countdownStartedAt).getTime() + 15_000;
    return Math.max(0, Math.ceil((endsAt - clock) / 1000));
  }, [activeRound, clock]);

  async function placeBet() {
    if (!session) {
      return;
    }

    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`${apiBaseUrl}/v1/bets/place`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Session-Token": launchToken,
          "X-Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          amount: Number(betAmount),
        }),
      });

      const payload = (await response.json()) as {
        data?: BetResponse;
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to place bet.");
      }

      setCurrentBet(payload.data);
      setBalance(payload.data.playerBalance);
      setMessage(`Bet placed on ${payload.data.roundId}.`);
    } catch (placeError) {
      setError(
        placeError instanceof Error ? placeError.message : "Failed to place bet.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function cashout() {
    if (!currentBet) {
      return;
    }

    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`${apiBaseUrl}/v1/bets/cashout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Session-Token": launchToken,
          "X-Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          betId: currentBet.betId,
        }),
      });

      const payload = (await response.json()) as {
        data?: BetResponse;
        error?: { message?: string };
      };

      if (!response.ok || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to cash out.");
      }

      setCurrentBet(payload.data);
      setBalance(payload.data.playerBalance);
      setMessage(
        `Cashout succeeded at ${payload.data.authoritativeCashoutMultiplier}x.`,
      );
    } catch (cashoutError) {
      setError(
        cashoutError instanceof Error ? cashoutError.message : "Failed to cash out.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function submitLaunchToken() {
    if (!launchTokenInput.trim()) {
      setError("Enter a launch token first.");
      return;
    }

    setLaunchToken(launchTokenInput.trim());
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#1e293b,transparent_45%),linear-gradient(180deg,#020617,#111827)] px-6 py-10 text-white">
      <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1.4fr_0.9fr]">
        <section className="rounded-[2rem] border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur">
          <p className="text-xs uppercase tracking-[0.3em] text-cyan-200/70">
            Sandbox Crash
          </p>
          <h1 className="mt-3 text-4xl font-semibold">Demo Game Flow</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">
            This client validates a launch token, reads public live round state
            from Realtime Database, and places bets and cashouts through Cloud
            Functions. The frontend multiplier is visual only.
          </p>

          <div className="mt-6 grid gap-3 md:grid-cols-[1fr_auto]">
            <input
              className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-white outline-none"
              value={launchTokenInput}
              onChange={(event) => setLaunchTokenInput(event.target.value)}
              placeholder="Paste launch token from /api/v1/game/launch"
            />
            <button
              className="rounded-2xl border border-cyan-400/30 bg-cyan-500/15 px-5 py-3 text-sm font-semibold text-cyan-100"
              type="button"
              onClick={() => void submitLaunchToken()}
              disabled={loading}
            >
              Validate Token
            </button>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <Metric label="Round" value={activeRound?.roundCode ?? "Waiting"} />
            <Metric label="Status" value={activeRound?.status ?? "Offline"} />
            <Metric
              label="Visual Multiplier"
              value={`${visualMultiplier.toFixed(2)}x`}
            />
          </div>

          <div className="mt-6 rounded-[1.75rem] border border-cyan-400/20 bg-slate-950/50 p-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-cyan-200/60">
                  Live Round
                </p>
                <p className="mt-2 text-5xl font-semibold text-cyan-100">
                  {activeRound?.status === "running"
                    ? `${visualMultiplier.toFixed(2)}x`
                    : activeRound?.status === "countdown"
                      ? `${countdownRemaining}s`
                      : activeRound?.status === "crashed"
                        ? "Crashed"
                        : "Idle"}
                </p>
              </div>
              <div className="text-right text-sm text-slate-300">
                <p>Hash: {activeRound?.serverSeedHash ?? "n/a"}</p>
                <p>Nonce: {activeRound?.nonce ?? "n/a"}</p>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-[1fr_auto_auto]">
            <input
              className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-white outline-none"
              value={betAmount}
              onChange={(event) => setBetAmount(event.target.value)}
              type="number"
              min="1"
              step="0.01"
            />
            <button
              className="rounded-2xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!canPlaceBet || loading}
              onClick={() => void placeBet()}
              type="button"
            >
              Place Bet
            </button>
            <button
              className="rounded-2xl bg-amber-400 px-5 py-3 text-sm font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!canCashout || loading}
              onClick={() => void cashout()}
              type="button"
            >
              Cash Out
            </button>
          </div>

          {message ? (
            <p className="mt-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
              {message}
            </p>
          ) : null}
          {error ? (
            <p className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
              {error}
            </p>
          ) : null}
        </section>

        <aside className="space-y-6">
          <section className="rounded-[2rem] border border-white/10 bg-white/5 p-6 backdrop-blur">
            <h2 className="text-xl font-semibold">Session</h2>
            <div className="mt-4 space-y-3 text-sm text-slate-200">
              <Detail label="Launch Token" value={launchToken || "missing"} mono />
              <Detail label="Session ID" value={session?.sessionId ?? "Not validated"} mono />
              <Detail label="Player" value={session?.playerId ?? "Not validated"} mono />
              <Detail label="Balance" value={balance == null ? "n/a" : `${balance.toFixed(2)} ${session?.currency ?? ""}`} />
            </div>
          </section>

          <section className="rounded-[2rem] border border-white/10 bg-white/5 p-6 backdrop-blur">
            <h2 className="text-xl font-semibold">Current Bet</h2>
            <div className="mt-4 space-y-3 text-sm text-slate-200">
              <Detail label="Bet ID" value={currentBet?.betId ?? "No active bet"} mono />
              <Detail label="Status" value={currentBet?.status ?? "n/a"} />
              <Detail label="Stake" value={currentBet ? `${currentBet.stakeAmount.toFixed(2)}` : "n/a"} />
              <Detail label="Payout" value={currentBet ? `${currentBet.payoutAmount.toFixed(2)}` : "n/a"} />
            </div>
          </section>

          <section className="rounded-[2rem] border border-white/10 bg-white/5 p-6 backdrop-blur">
            <h2 className="text-xl font-semibold">Recent Public Rounds</h2>
            <div className="mt-4 space-y-3">
              {history.length === 0 ? (
                <p className="text-sm text-slate-300">No recent history yet.</p>
              ) : (
                history.map((round) => (
                  <div
                    key={round.roundId}
                    className="rounded-2xl border border-white/10 bg-slate-950/40 px-4 py-3"
                  >
                    <p className="text-sm font-semibold text-white">
                      {round.roundCode}
                    </p>
                    <p className="text-xs text-slate-300">
                      {round.crashMultiplier.toFixed(2)}x
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.5rem] border border-white/10 bg-slate-950/35 p-5">
      <p className="text-xs uppercase tracking-[0.2em] text-cyan-200/60">{label}</p>
      <p className="mt-3 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function Detail({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">{label}</p>
      <p className={`mt-1 break-all text-sm text-white ${mono ? "font-mono" : ""}`}>
        {value}
      </p>
    </div>
  );
}
