import cors from "cors";
import cookieParser from "cookie-parser";
import { randomUUID } from "node:crypto";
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

  app.set("trust proxy", env.TRUST_PROXY);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => {
        const requestId = req.headers["x-request-id"];
        if (
          typeof requestId === "string" &&
          /^[A-Za-z0-9._:-]{1,128}$/.test(requestId)
        ) {
          return requestId;
        }
        return randomUUID();
      },
      customProps: (req) => ({ requestId: req.id }),
      serializers: {
        req: (req) => ({
          id: req.id,
          method: req.method,
          path: typeof req.url === "string" ? req.url.split("?", 1)[0] : "",
        }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use((req, res, next) => {
    res.setHeader("X-Request-Id", String(req.id));
    next();
  });
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.set("etag", false);
  app.use("/api/v1", routes);
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
};

export const app = createApp();
