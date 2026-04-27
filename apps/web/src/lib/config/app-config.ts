export const appConfig = {
  providerEnv: process.env.NEXT_PUBLIC_PROVIDER_ENV ?? "local",
  apiBaseUrl:
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    "http://127.0.0.1:5001/your-project-id/us-central1/api",
};
