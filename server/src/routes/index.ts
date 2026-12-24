import { Router } from "express";
import { getHealth } from "../modules/health/health.controller.js";

export const routes = Router();

routes.get("/health", getHealth);
