"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAdminAuth } from "./admin-auth-provider";

const navItems = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/operators", label: "Operators" },
  { href: "/admin/operators/create", label: "Create Operator" },
  { href: "/admin/api-keys", label: "API Keys" },
  { href: "/admin/game-configuration", label: "Game Config" },
  { href: "/admin/active-round", label: "Active Round" },
  { href: "/admin/rounds", label: "Rounds" },
  { href: "/admin/bets", label: "Bets" },
  { href: "/admin/transactions", label: "Transactions" },
  { href: "/admin/wallet-callback-logs", label: "Callback Logs" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
  { href: "/admin/reports", label: "Reports" },
];

export function AdminLayoutClient({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { loading, user, logout } = useAdminAuth();
  const isLoginPage = pathname === "/admin/login";

  useEffect(() => {
    if (loading) {
      return;
    }

    if (!user && !isLoginPage) {
      router.replace("/admin/login");
      return;
    }

    if (user && isLoginPage) {
      router.replace("/admin");
    }
  }, [isLoginPage, loading, router, user]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-100 text-slate-700">
        Loading admin session...
      </div>
    );
  }

  if (isLoginPage) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-stone-100 text-slate-900">
      <div className="mx-auto grid min-h-screen max-w-[1600px] grid-cols-1 gap-6 px-4 py-4 lg:grid-cols-[280px_1fr]">
        <aside className="rounded-[2rem] bg-brand-ink p-6 text-white">
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.3em] text-brand-sand/70">
              Admin Console
            </p>
            <h1 className="text-2xl font-semibold">Crash Provider</h1>
            <p className="text-sm text-white/60">
              Privileged changes are backend-only and audited.
            </p>
          </div>

          <nav className="mt-8 space-y-2">
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block rounded-2xl px-4 py-3 text-sm transition ${
                    active
                      ? "bg-brand-ember text-white"
                      : "text-white/70 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <button
            className="mt-8 rounded-2xl border border-white/15 px-4 py-3 text-sm text-white/80 transition hover:bg-white/10"
            onClick={() => logout()}
            type="button"
          >
            Sign Out
          </button>
        </aside>

        <main className="space-y-6">{children}</main>
      </div>
    </div>
  );
}

