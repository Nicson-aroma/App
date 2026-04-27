import { asyncHandler } from "../../core/http";
import { roundEngineService } from "./round-engine-service";

export const roundEngineTickHandler = asyncHandler(async (_req, res) => {
  const result = await roundEngineService.tick();
  res.json({
    data: result,
  });
});

