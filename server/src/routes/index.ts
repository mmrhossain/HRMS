import { Router } from "express";
import { getHealth } from "../modules/health/health.controller.js";
import { authRoutes } from "../modules/auth/auth.routes.js";

export const routes = Router();

routes.get("/health", getHealth);
routes.use("/auth", authRoutes);
