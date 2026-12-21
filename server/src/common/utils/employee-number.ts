import { prisma } from "../../database/prisma.js";

const EMPLOYEE_NUMBER_COUNTER_KEY = "EMPLOYEE_NUMBER";
const EMPLOYEE_NUMBER_PREFIX = "EMP";
const EMPLOYEE_NUMBER_PADDING = 4;

export const formatEmployeeNumber = (sequence: number): string =>
  `${EMPLOYEE_NUMBER_PREFIX}-${String(sequence).padStart(EMPLOYEE_NUMBER_PADDING, "0")}`;

export const generateEmployeeNumber = async (): Promise<string> =>
  prisma.$transaction(async (transaction) => {
    const counters = await transaction.$queryRaw<{ nextValue: number }[]>`
      SELECT "nextValue"
      FROM "Counter"
      WHERE "key" = ${EMPLOYEE_NUMBER_COUNTER_KEY}
      FOR UPDATE
    `;

    if (counters.length !== 1) {
      throw new Error(`Counter ${EMPLOYEE_NUMBER_COUNTER_KEY} does not exist`);
    }

    const sequence = counters[0].nextValue;
    await transaction.counter.update({
      where: { key: EMPLOYEE_NUMBER_COUNTER_KEY },
      data: { nextValue: { increment: 1 } },
    });

    return formatEmployeeNumber(sequence);
  });
