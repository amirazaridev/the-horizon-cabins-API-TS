import express, { type Express } from "express";
import helmet from "helmet";
import cors from "cors";
import logger from "./config/logger.js";
import routes from "./routes/index.js";
import healthRouter from "./routes/health.route.js";
import { errorHandler } from "./middlewares/errorHandler.middleware.js";
import { notFoundHandler } from "./middlewares/notFound.middleware.js";
import cookieParser from "cookie-parser";
import env from "./config/env.js";

function createApp(): Express {
  const app = express();

  if (env.TRUST_PROXY > 0) {
    app.set("trust proxy", env.TRUST_PROXY);
  }

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS.split(",").map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.use("/health", healthRouter);
  app.use("/api/v1", routes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  logger.info("Express app initialized");
  return app;
}

export default createApp;
