import type { CorsOptions } from "cors";
import { env } from "./env.js";

export const corsOptions: CorsOptions = {
  origin: new URL(env.CLIENT_URL).origin,
  credentials: true,
};
