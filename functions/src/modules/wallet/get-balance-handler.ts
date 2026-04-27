import { asyncHandler } from "../../core/http";
import crypto from "node:crypto";
import { operatorService } from "../operators/operator-service";
import { walletAdapterService } from "./wallet-adapter-service";
import { playerBalanceService } from "./player-balance-service";

export const getBalanceHandler = asyncHandler(async (req, res) => {
  const session = req.playerSession;
  const walletId = `${session.operatorId}_${session.playerId}_${session.currency}`;
  const { operator } = await operatorService.validateOperatorAndConfig(
    session.operatorId,
    session.currency,
  );
  const balanceResponse = await walletAdapterService.balance({
    operatorId: session.operatorId,
    playerId: session.playerId,
    currency: session.currency,
    transactionId: crypto.randomUUID(),
    idempotencyKey: crypto.randomUUID(),
    mode: operator.mode,
    walletId,
  });
  const balance =
    typeof balanceResponse.balance === "number" ? balanceResponse.balance : 0;

  await playerBalanceService.publishBalance({
    operatorId: session.operatorId,
    playerId: session.playerId,
    currency: session.currency,
    overrideBalance: balance,
  });

  res.json({
    data: {
      playerId: session.playerId,
      balance,
      currency: session.currency,
    },
  });
});
