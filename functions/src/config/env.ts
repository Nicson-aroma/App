export const env = {
  functionsRegion: process.env.FUNCTIONS_REGION ?? "us-central1",
  providerEnv: process.env.PROVIDER_ENV ?? "local",
  sandboxDefaultBalance: Number(process.env.SANDBOX_DEFAULT_BALANCE ?? "10000"),
  launchSessionTtlMs: Number(process.env.LAUNCH_SESSION_TTL_MS ?? "300000"),
  operatorHmacMaxAgeMs: Number(process.env.OPERATOR_HMAC_MAX_AGE_MS ?? "300000"),
  defaultOperatorHmacSecret: process.env.DEFAULT_OPERATOR_HMAC_SECRET ?? "",
  publicGameBaseUrl:
    process.env.PUBLIC_GAME_BASE_URL ?? "http://localhost:3000/game",
  operatorCallbackTimeoutMs: Number(
    process.env.OPERATOR_CALLBACK_TIMEOUT_MS ?? "5000",
  ),
  operatorCallbackRetryLimit: Number(
    process.env.OPERATOR_CALLBACK_RETRY_LIMIT ?? "2",
  ),
  roundCountdownMs: Number(process.env.ROUND_COUNTDOWN_MS ?? "15000"),
  roundSettlementDelayMs: Number(
    process.env.ROUND_SETTLEMENT_DELAY_MS ?? "5000",
  ),
  nextRoundDelayMs: Number(process.env.NEXT_ROUND_DELAY_MS ?? "3000"),
  roundEngineLockTtlMs: Number(process.env.ROUND_ENGINE_LOCK_TTL_MS ?? "30000"),
  multiplierGrowthRate: Number(process.env.MULTIPLIER_GROWTH_RATE ?? "0.00006"),
  maxCrashMultiplier: Number(process.env.MAX_CRASH_MULTIPLIER ?? "20"),
  roundEngineSchedule: process.env.ROUND_ENGINE_SCHEDULE ?? "* * * * *",
};
