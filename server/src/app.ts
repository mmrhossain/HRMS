import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { corsOptions } from "./config/cors.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import {
  errorMiddleware,
  notFoundMiddleware,
} from "./common/middleware/error.middleware.js";
import { routes } from "./routes/index.js";

export const createApp = () => {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(express.json({ limit: "1mb" }));
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => {
        const requestId = req.headers["x-request-id"];
        if (typeof requestId === "string") return requestId;
        return crypto.randomUUID();
      },
      customProps: (req, res) => ({
        requestId: req.id,
        statusCode: res.statusCode,
      }),
    }),
  );

  app.set("etag", false);
  app.use("/api/v1", routes);
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
};

export const app = createApp();
void env;
