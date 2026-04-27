import { HomeLinks } from "../components/home-links";
import { appConfig } from "../lib/config/app-config";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-brand-ink text-white">
      <section className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-16">
        <div className="space-y-4">
          <p className="text-sm uppercase tracking-[0.3em] text-brand-sand/80">
            Firebase B2B iGaming MVP
          </p>
          <h1 className="max-w-4xl text-5xl font-semibold leading-tight">
            Single-repo foundation for a crash game frontend, admin dashboard,
            operator API, and fairness verification.
          </h1>
          <p className="max-w-3xl text-lg text-white/70">
            Environment: {appConfig.providerEnv}. Realtime live state belongs in
            Firebase Realtime Database and durable records belong in Cloud
            Firestore.
          </p>
        </div>
        <HomeLinks />
      </section>
    </main>
  );
}

