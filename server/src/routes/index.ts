import { Router } from "express";
import { getHealth } from "../modules/health/health.controller.js";
import { authRoutes } from "../modules/auth/auth.routes.js";
import { organizationRoutes } from "../modules/organization/organization.routes.js";
import { employeeRoutes } from "../modules/employees/employee.routes.js";

export const routes = Router();

routes.get("/health", getHealth);
routes.use("/auth", authRoutes);
routes.use("/organization", organizationRoutes);
routes.use("/employees", employeeRoutes);
