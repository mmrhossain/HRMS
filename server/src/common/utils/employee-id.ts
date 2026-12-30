import { EMPLOYEE_COUNTER_KEY } from "../constants/employee.js";
import type { Prisma } from "../../../generated/prisma/client.js";

const EMPLOYEE_ID_PREFIX = "EMP";
const EMPLOYEE_ID_PADDING = 4;

export const formatEmployeeId = (sequence: number): string =>
  `${EMPLOYEE_ID_PREFIX}-${String(sequence).padStart(EMPLOYEE_ID_PADDING, "0")}`;

export const generateEmployeeId = async (
  transaction: Prisma.TransactionClient,
): Promise<string> => {
  const counter = await transaction.counter.upsert({
    where: { key: EMPLOYEE_COUNTER_KEY },
    update: { nextValue: { increment: 1 } },
    // The issued number is the incremented value minus one.
    create: { key: EMPLOYEE_COUNTER_KEY, nextValue: 2 },
    select: { nextValue: true },
  });

  return formatEmployeeId(counter.nextValue - 1);
};
