import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { prisma } from "./database/prisma.js";
import { createGracefulShutdown } from "./common/utils/graceful-shutdown.js";
import { app } from "./app.js";

const startServer = async () => {
  try {
    await prisma.$connect();

    const server = app.listen(env.PORT, () => {
      const address = server.address();
      const port =
        typeof address === "object" && address ? address.port : env.PORT;
      logger.info({ port }, "HRMS server started");
    });

    const shutdown = createGracefulShutdown(
      server,
      () => prisma.$disconnect(),
      logger,
    );

    server.on("error", (error: Error) => {
      logger.fatal({ errorName: error.name }, "HRMS server failed");
      process.exitCode = 1;
      void prisma.$disconnect().catch((disconnectError: unknown) => {
        logger.error(
          {
            errorName:
              disconnectError instanceof Error
                ? disconnectError.name
                : "UnknownError",
          },
          "Error closing database client",
        );
      });
    });

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
  } catch (error) {
    logger.fatal(
      { errorName: error instanceof Error ? error.name : "UnknownError" },
      "Could not connect to PostgreSQL; server startup aborted",
    );
    try {
      await prisma.$disconnect();
    } catch (disconnectError: unknown) {
      logger.error(
        {
          errorName:
            disconnectError instanceof Error
              ? disconnectError.name
              : "UnknownError",
        },
        "Error closing database client after startup failure",
      );
    }
    process.exitCode = 1;
  }
};

void startServer();
