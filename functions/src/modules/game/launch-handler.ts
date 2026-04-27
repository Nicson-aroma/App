import { asyncHandler } from "../../core/http";
import { ApiError } from "../../core/errors";
import { assertObject, readString } from "../../core/validation";
import { gameLaunchService } from "./game-launch-service";
import { operatorService } from "../operators/operator-service";

export const launchHandler = asyncHandler(async (req, res) => {
  const body = assertObject(req.body);
  const operatorId =
    req.operatorContext?.operatorId ??
    (readString(body, "operatorId", { minLength: 2 }) as string);
  const externalPlayerId = readString(body, "player_id", { minLength: 1 }) as string;
  const currency = (
    readString(body, "currency", { minLength: 3, maxLength: 3 }) as string
  ).toUpperCase();
  const locale = readString(body, "language", { optional: true, minLength: 2 });
  const returnUrl = readString(body, "return_url", {
    optional: true,
    minLength: 4,
  });

  if (req.operatorContext?.operatorId !== operatorId) {
    throw new ApiError(403, "operator_scope_invalid", "Operator scope mismatch.");
  }

  await operatorService.validateOperatorAndConfig(operatorId, currency);

  const session = await gameLaunchService.createLaunchSession({
    operatorId,
    externalPlayerId,
    currency,
    locale,
    returnUrl,
    ipAddress: req.ip,
    userAgent: req.get("user-agent") ?? null,
  });

  res.status(201).json({
    data: session,
  });
});
