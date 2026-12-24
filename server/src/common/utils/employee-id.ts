import { prisma } from "../../database/prisma.js";
import { EMPLOYEE_COUNTER_KEY } from "../constants/employee.js";

const EMPLOYEE_ID_PREFIX = "EMP";
const EMPLOYEE_ID_PADDING = 4;

export const formatEmployeeId = (sequence: number): string =>
  `${EMPLOYEE_ID_PREFIX}-${String(sequence).padStart(EMPLOYEE_ID_PADDING, "0")}`;

export const generateEmployeeId = async (): Promise<string> =>
  prisma.$transaction(async (transaction) => {
    const counters = await transaction.$queryRaw<{ nextValue: number }[]>`
      SELECT "nextValue"
      FROM "Counter"
      WHERE "key" = ${EMPLOYEE_COUNTER_KEY}
      FOR UPDATE
    `;

    if (counters.length !== 1) {
      throw new Error(`Counter ${EMPLOYEE_COUNTER_KEY} does not exist`);
    }

    const sequence = counters[0].nextValue;
    await transaction.counter.update({
      where: { key: EMPLOYEE_COUNTER_KEY },
      data: { nextValue: { increment: 1 } },
    });

    return formatEmployeeId(sequence);
  });
