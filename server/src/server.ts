import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { app } from "./app.js";

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, "HRMS server started");
});

const shutdown = (signal: string) => {
  logger.info({ signal }, "Shutting down HRMS server");
  server.close((error) => {
    if (error) {
      logger.error({ err: error }, "Error during server shutdown");
      process.exitCode = 1;
    }
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
