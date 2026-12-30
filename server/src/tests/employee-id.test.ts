import { describe, expect, it, vi } from "vitest";
import type { Prisma } from "../../generated/prisma/client.js";
import { formatEmployeeId } from "../common/utils/employee-id.js";
import { generateEmployeeId } from "../common/utils/employee-id.js";

describe("formatEmployeeId", () => {
  it("formats the first employee identifier", () => {
    expect(formatEmployeeId(1)).toBe("EMP-0001");
  });

  it("keeps numbers above four digits intact", () => {
    expect(formatEmployeeId(10000)).toBe("EMP-10000");
  });
});

describe("generateEmployeeId", () => {
  it("atomically increments the caller transaction counter and issues its prior value", async () => {
    const upsert = vi.fn().mockResolvedValue({ nextValue: 2 });
    const transaction = {
      counter: { upsert },
    } as unknown as Prisma.TransactionClient;

    await expect(generateEmployeeId(transaction)).resolves.toBe("EMP-0001");
    expect(upsert).toHaveBeenCalledWith({
      where: { key: "employee" },
      update: { nextValue: { increment: 1 } },
      create: { key: "employee", nextValue: 2 },
      select: { nextValue: true },
    });
  });

  it("derives the issued value as nextValue minus one", async () => {
    const upsert = vi.fn().mockResolvedValue({ nextValue: 42 });
    const transaction = {
      counter: { upsert },
    } as unknown as Prisma.TransactionClient;

    await expect(generateEmployeeId(transaction)).resolves.toBe("EMP-0041");
  });
});
