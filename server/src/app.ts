import cors from "cors";
import { randomUUID } from "node:crypto";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { corsOptions } from "./config/cors.js";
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
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => {
        const requestId = req.headers["x-request-id"];
        if (typeof requestId === "string") return requestId;
        return randomUUID();
      },
      customProps: (req, res) => ({
        requestId: req.id,
        statusCode: res.statusCode,
      }),
    }),
  );
  app.use(express.json({ limit: "1mb" }));

  app.set("etag", false);
  app.use("/api/v1", routes);
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
};

export const app = createApp();
