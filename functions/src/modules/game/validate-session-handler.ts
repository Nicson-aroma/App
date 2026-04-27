import { asyncHandler } from "../../core/http";
import { ApiError } from "../../core/errors";
import { assertObject, readString } from "../../core/validation";
import { gameLaunchService } from "./game-launch-service";

export const validateSessionHandler = asyncHandler(async (req, res) => {
  const body = assertObject(req.body);
  const launchToken = readString(body, "launchToken", {
    minLength: 16,
  }) as string;

  const session = await gameLaunchService.validateSessionToken(launchToken);
  if (session.status !== "active") {
    throw new ApiError(401, "session_inactive", "Session is not active.");
  }

  res.json({
    data: {
      sessionId: session.sessionId,
      operatorId: session.operatorId,
      playerId: session.playerId,
      currency: session.currency,
      locale: session.locale ?? null,
      expiresAt: session.expiresAt,
      returnUrl: session.returnUrl ?? null,
    },
  });
});
