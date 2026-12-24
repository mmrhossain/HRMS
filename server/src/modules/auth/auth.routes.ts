import { Router } from "express";
import { authRateLimit } from "../../common/middleware/auth-rate-limit.middleware.js";
import { requireSameOrigin } from "../../common/middleware/require-same-origin.middleware.js";
import { requireAuth } from "../../common/middleware/require-auth.middleware.js";
import { login, logout, me, refresh } from "./auth.controller.js";

export const authRoutes = Router();

authRoutes.post("/login", requireSameOrigin, authRateLimit, login);
authRoutes.post("/logout", requireSameOrigin, authRateLimit, logout);
authRoutes.post("/refresh", requireSameOrigin, authRateLimit, refresh);
authRoutes.get("/me", requireAuth(), me);
