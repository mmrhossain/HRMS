import { describe, expect, it } from "vitest";
import { formatEmployeeId } from "../common/utils/employee-id.js";

describe("formatEmployeeId", () => {
  it("formats the first employee identifier", () => {
    expect(formatEmployeeId(1)).toBe("EMP-0001");
  });

  it("keeps numbers above four digits intact", () => {
    expect(formatEmployeeId(10000)).toBe("EMP-10000");
  });
});
