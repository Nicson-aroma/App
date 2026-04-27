import express from "express";
import { adminRouter } from "./routes/admin-router";
import { gameRouter } from "./routes/game-router";
import { publicRouter } from "./routes/public-router";
import { errorHandler, notFoundHandler } from "../core/http";

export function createApiApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buffer) => {
        (req as typeof req & { rawBodyText?: string }).rawBodyText =
          buffer.toString("utf8");
      },
    }),
  );

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "api" });
  });

  app.use("/api/v1", gameRouter);
  app.use("/api/v1", publicRouter);
  app.use("/api/v1/admin", adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

