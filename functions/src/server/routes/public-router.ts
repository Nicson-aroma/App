import { Router } from "express";
import { getRoundsHistoryHandler } from "../../modules/rounds/get-rounds-history-handler";
import { verifyFairnessHandler } from "../../modules/fairness/verify-fairness-handler";

export const publicRouter = Router();

publicRouter.get("/rounds/history", getRoundsHistoryHandler);
publicRouter.get("/fairness/verify/:roundId", verifyFairnessHandler);

