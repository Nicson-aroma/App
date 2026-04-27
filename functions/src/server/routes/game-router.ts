import { Router } from "express";
import { launchHandler } from "../../modules/game/launch-handler";
import { validateSessionHandler } from "../../modules/game/validate-session-handler";
import { getBalanceHandler } from "../../modules/wallet/get-balance-handler";
import { placeBetHandler } from "../../modules/bets/place-bet-handler";
import { cashoutBetHandler } from "../../modules/cashout/cashout-handler";
import { requireOperatorHmac } from "../../middleware/operator-hmac-auth-middleware";
import { requirePlayerSession } from "../../middleware/player-session-auth-middleware";

export const gameRouter = Router();

gameRouter.post("/game/launch", requireOperatorHmac, launchHandler);
gameRouter.post("/game/session/validate", validateSessionHandler);
gameRouter.get("/player/balance", requirePlayerSession, getBalanceHandler);
gameRouter.post("/bets/place", requirePlayerSession, placeBetHandler);
gameRouter.post("/bets/cashout", requirePlayerSession, cashoutBetHandler);
