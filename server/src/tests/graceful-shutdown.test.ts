import type { Server } from "node:http";
import type { Logger } from "pino";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGracefulShutdown } from "../common/utils/graceful-shutdown.js";

const createDependencies = (closeImmediately = true) => {
  const server = {
    close: vi.fn((callback?: (error?: Error) => void) => {
      if (closeImmediately) callback?.();
    }),
    closeAllConnections: vi.fn(),
  } as unknown as Pick<Server, "close" | "closeAllConnections">;
  const logger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  } as unknown as Pick<Logger, "info" | "warn" | "error">;
  const disconnectDatabase = vi.fn(async () => undefined);

  return { server, logger, disconnectDatabase };
};

afterEach(() => {
  vi.useRealTimers();
});

describe("graceful shutdown", () => {
  it("closes the HTTP server before disconnecting Prisma", () => {
    const { server, logger, disconnectDatabase } = createDependencies();
    const shutdown = createGracefulShutdown(server, disconnectDatabase, logger);

    shutdown("SIGTERM");

    expect(server.close).toHaveBeenCalledOnce();
    expect(disconnectDatabase).toHaveBeenCalledOnce();
    expect(server.closeAllConnections).not.toHaveBeenCalled();
  });

  it("forces connections closed when the timeout expires", () => {
    vi.useFakeTimers();
    const { server, logger, disconnectDatabase } = createDependencies(false);
    const shutdown = createGracefulShutdown(
      server,
      disconnectDatabase,
      logger,
      1_000,
    );

    shutdown("SIGTERM");
    vi.advanceTimersByTime(1_000);

    expect(server.closeAllConnections).toHaveBeenCalledOnce();
    expect(disconnectDatabase).not.toHaveBeenCalled();
  });

  it("does not start a second shutdown on repeated signals", () => {
    const { server, logger, disconnectDatabase } = createDependencies(false);
    const shutdown = createGracefulShutdown(server, disconnectDatabase, logger);

    shutdown("SIGTERM");
    shutdown("SIGINT");

    expect(server.close).toHaveBeenCalledOnce();
    expect(server.closeAllConnections).toHaveBeenCalledOnce();
  });
});
