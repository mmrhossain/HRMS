import { prisma } from "../../database/prisma.js";

const EMPLOYEE_ID_COUNTER_KEY = "EMPLOYEE_ID";
const EMPLOYEE_ID_PREFIX = "EMP";
const EMPLOYEE_ID_PADDING = 4;

export const formatEmployeeId = (sequence: number): string =>
  `${EMPLOYEE_ID_PREFIX}-${String(sequence).padStart(EMPLOYEE_ID_PADDING, "0")}`;

export const generateEmployeeId = async (): Promise<string> =>
  prisma.$transaction(async (transaction) => {
    const counters = await transaction.$queryRaw<{ nextValue: number }[]>`
      SELECT "nextValue"
      FROM "Counter"
      WHERE "key" = ${EMPLOYEE_ID_COUNTER_KEY}
      FOR UPDATE
    `;

    if (counters.length !== 1) {
      throw new Error(`Counter ${EMPLOYEE_ID_COUNTER_KEY} does not exist`);
    }

    const sequence = counters[0].nextValue;
    await transaction.counter.update({
      where: { key: EMPLOYEE_ID_COUNTER_KEY },
      data: { nextValue: { increment: 1 } },
    });

    return formatEmployeeId(sequence);
  });
