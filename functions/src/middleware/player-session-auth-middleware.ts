import type { NextFunction, Request, Response } from "express";
import { asyncHandler } from "../core/http";
import { ApiError } from "../core/errors";
import { gameLaunchService } from "../modules/game/game-launch-service";

export const requirePlayerSession = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const sessionToken = req.header("x-session-token");

    if (!sessionToken) {
      throw new ApiError(401, "session_required", "Missing session token.");
    }

    const session = await gameLaunchService.validateSessionToken(sessionToken);
    req.playerSession = session;
    next();
  },
);

