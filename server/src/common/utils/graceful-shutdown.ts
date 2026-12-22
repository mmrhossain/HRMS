import type { Server } from "node:http";
import type { Logger } from "pino";

const SHUTDOWN_TIMEOUT_MS = 10_000;

type ShutdownServer = Pick<Server, "close" | "closeAllConnections">;
type ShutdownLogger = Pick<Logger, "info" | "warn" | "error">;

export const createGracefulShutdown = (
  server: ShutdownServer,
  disconnectDatabase: () => Promise<unknown>,
  logger: ShutdownLogger,
  timeoutMs = SHUTDOWN_TIMEOUT_MS,
) => {
  let shutdownStarted = false;

  return (signal: NodeJS.Signals) => {
    if (shutdownStarted) {
      logger.warn(
        { signal },
        "Shutdown already in progress; closing connections",
      );
      server.closeAllConnections();
      return;
    }

    shutdownStarted = true;
    logger.info({ signal }, "Shutting down HRMS server");

    const timeout = setTimeout(() => {
      logger.error(
        { signal, timeoutMs },
        "Graceful shutdown timed out; closing open connections",
      );
      server.closeAllConnections();
    }, timeoutMs);
    timeout.unref();

    server.close((error) => {
      clearTimeout(timeout);
      if (error) {
        logger.error({ err: error }, "Error during server shutdown");
        process.exitCode = 1;
      }

      void disconnectDatabase()
        .then(() => logger.info("HRMS server shutdown complete"))
        .catch((disconnectError: unknown) => {
          logger.error(
            { err: disconnectError },
            "Error closing database client",
          );
          process.exitCode = 1;
        });
    });
  };
};
