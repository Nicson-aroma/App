import { onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { createApiApp } from "./server/app";
import { env } from "./config/env";
import { roundEngineService } from "./modules/rounds/round-engine-service";

const app = createApiApp();

export const api = onRequest(
  {
    region: env.functionsRegion,
    timeoutSeconds: 60,
  },
  app,
);

export const roundEngineTick = onSchedule(
  {
    region: env.functionsRegion,
    schedule: env.roundEngineSchedule,
    timeZone: "UTC",
  },
  async () => {
    await roundEngineService.tick();
  },
);

