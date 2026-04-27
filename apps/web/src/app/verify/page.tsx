import { FairnessVerifier } from "../../components/fairness-verifier";

export default function VerifyPage() {
  const apiBaseUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    "http://127.0.0.1:5001/your-project-id/us-central1/api";

  return (
    <main className="min-h-screen bg-brand-sand px-6 py-12 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <h1 className="text-4xl font-semibold">Fairness Verification</h1>
        <FairnessVerifier apiBaseUrl={apiBaseUrl} />
      </div>
    </main>
  );
}
