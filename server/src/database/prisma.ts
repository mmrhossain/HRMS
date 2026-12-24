import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.js";
import { env } from "../config/env.js";

const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const checkDatabase = async (): Promise<void> => {
  await prisma.$queryRaw`SELECT 1`;
};

export { checkDatabase, prisma };
