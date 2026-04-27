const links = [
  {
    href: "/game",
    title: "Game Frontend",
    copy: "Player-facing crash experience with live round state and cashout controls.",
  },
  {
    href: "/admin",
    title: "Admin Dashboard",
    copy: "Internal tools for operators, rounds, bets, reporting, and wallet oversight.",
  },
  {
    href: "/verify",
    title: "Fairness Verification",
    copy: "Round proof inspection for provably fair commit and reveal data.",
  },
];

export function HomeLinks() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {links.map((link) => (
        <a
          key={link.href}
          href={link.href}
          className="rounded-3xl border border-white/10 bg-white/5 p-6 transition hover:border-brand-ember hover:bg-white/10"
        >
          <h2 className="text-2xl font-semibold">{link.title}</h2>
          <p className="mt-3 text-sm leading-6 text-white/70">{link.copy}</p>
        </a>
      ))}
    </div>
  );
}

