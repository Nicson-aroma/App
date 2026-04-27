import { Router } from "express";
import { requireAdminAuth } from "../../middleware/admin-auth-verification-middleware";
import {
  createApiKeyHandler,
  createOperatorHandler,
  exportReportsHandler,
  getActiveRoundHandler,
  getDashboardOverviewHandler,
  getGameConfigurationHandler,
  listAuditLogsHandler,
  listBetsHandler,
  listApiKeysHandler,
  listOperatorsHandler,
  listRoundsHandler,
  listTransactionsHandler,
  listWalletCallbackLogsHandler,
  rotateApiSecretHandler,
  updateGameConfigurationHandler,
  updateOperatorHandler,
} from "../../modules/admin/admin-handlers";
import { roundEngineTickHandler } from "../../modules/rounds/round-engine-handler";

export const adminRouter = Router();

adminRouter.use(requireAdminAuth);
adminRouter.get("/overview", getDashboardOverviewHandler);
adminRouter.get("/operators", listOperatorsHandler);
adminRouter.post("/operators", createOperatorHandler);
adminRouter.patch("/operators/:operatorId", updateOperatorHandler);
adminRouter.get("/api-keys", listApiKeysHandler);
adminRouter.post("/operators/:operatorId/api-keys", createApiKeyHandler);
adminRouter.post("/api-keys/:keyId/rotate", rotateApiSecretHandler);
adminRouter.get("/game-config", getGameConfigurationHandler);
adminRouter.patch("/game-config", updateGameConfigurationHandler);
adminRouter.get("/active-round", getActiveRoundHandler);
adminRouter.get("/rounds", listRoundsHandler);
adminRouter.get("/bets", listBetsHandler);
adminRouter.get("/transactions", listTransactionsHandler);
adminRouter.get("/wallet-callback-logs", listWalletCallbackLogsHandler);
adminRouter.get("/audit-logs", listAuditLogsHandler);
adminRouter.get("/reports/export", exportReportsHandler);
adminRouter.post("/round-engine/tick", roundEngineTickHandler);
