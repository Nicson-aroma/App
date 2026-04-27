import { asyncHandler } from "../../core/http";
import { assertObject, readNumber, readString } from "../../core/validation";
import { betService } from "./bet-service";

export const placeBetHandler = asyncHandler(async (req, res) => {
  const body = assertObject(req.body);
  const amount = readNumber(body, "amount", { min: 0.01 }) as number;
  const autoCashoutMultiplier = readNumber(body, "autoCashoutMultiplier", {
    optional: true,
    min: 1.01,
  });
  const idempotencyKey =
    (req.header("x-idempotency-key")?.trim() ||
      (readString(body, "idempotencyKey", {
        minLength: 8,
        maxLength: 128,
      }) as string));

  const bet = await betService.place({
    operatorId: req.playerSession.operatorId,
    playerId: req.playerSession.playerId,
    sessionId: req.playerSession.sessionId,
    currency: req.playerSession.currency,
    amount,
    autoCashoutMultiplier,
    idempotencyKey,
  });

  res.status(201).json({
    data: bet,
  });
});
