import { asyncHandler } from "../../core/http";
import { assertObject, readString } from "../../core/validation";
import { cashoutService } from "./cashout-service";

export const cashoutBetHandler = asyncHandler(async (req, res) => {
  const body = assertObject(req.body);
  const betId = readString(body, "betId", { minLength: 8 }) as string;
  const idempotencyKey =
    (req.header("x-idempotency-key")?.trim() ||
      (readString(body, "idempotencyKey", {
        minLength: 8,
        maxLength: 128,
      }) as string));

  const result = await cashoutService.cashout({
    operatorId: req.playerSession.operatorId,
    playerId: req.playerSession.playerId,
    sessionId: req.playerSession.sessionId,
    currency: req.playerSession.currency,
    betId,
    idempotencyKey,
  });

  res.json({
    data: result,
  });
});
