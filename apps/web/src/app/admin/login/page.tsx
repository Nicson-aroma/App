"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../../../components/admin/admin-auth-provider";

export default function AdminLoginPage() {
  const router = useRouter();
  const { login } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await login(email, password);
      router.push("/admin");
    } catch (loginError) {
      setError(
        loginError instanceof Error ? loginError.message : "Login failed.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-brand-ink px-6 py-16 text-white">
      <form
        className="w-full max-w-md space-y-4 rounded-[2rem] bg-white/10 p-8 backdrop-blur"
        onSubmit={onSubmit}
      >
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.3em] text-brand-sand/70">
            Admin Access
          </p>
          <h1 className="text-3xl font-semibold">Sign In</h1>
          <p className="text-sm text-white/70">
            Firebase Auth secures admin access. Privileged writes are routed through Cloud Functions.
          </p>
        </div>

        <label className="block space-y-2">
          <span className="text-sm text-white/80">Email</span>
          <input
            className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white"
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            value={email}
          />
        </label>

        <label className="block space-y-2">
          <span className="text-sm text-white/80">Password</span>
          <input
            className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-white"
            onChange={(event) => setPassword(event.target.value)}
            type="password"
            value={password}
          />
        </label>

        {error ? (
          <p className="rounded-2xl border border-red-300/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">
            {error}
          </p>
        ) : null}

        <button
          className="w-full rounded-2xl bg-brand-ember px-5 py-3 text-sm font-semibold text-white"
          disabled={loading}
          type="submit"
        >
          {loading ? "Signing In..." : "Sign In"}
        </button>
      </form>
    </main>
  );
}

