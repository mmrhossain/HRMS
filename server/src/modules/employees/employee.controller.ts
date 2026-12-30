import type { RequestHandler } from "express";
import { asyncHandler } from "../../common/utils/async-handler.js";
import {
  createEmployee,
  getEmployee,
  updateEmployeeProfile,
} from "./employee.service.js";
import { employeeRequestMetadata } from "./employee-request-metadata.js";
import {
  createEmployeeSchema,
  employeeIdParamsSchema,
  updateEmployeeProfileSchema,
} from "./employee.validation.js";

export const create: RequestHandler = asyncHandler(async (req, res) => {
  const input = createEmployeeSchema.parse(req.body);
  const employee = await createEmployee(input, employeeRequestMetadata(req));
  res.status(201).json({ success: true, data: employee });
});

export const getById: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = employeeIdParamsSchema.parse(req.params);
  const employee = await getEmployee(id, employeeRequestMetadata(req));
  res.status(200).json({ success: true, data: employee });
});

export const updateProfile: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = employeeIdParamsSchema.parse(req.params);
  const input = updateEmployeeProfileSchema.parse(req.body);
  const profile = await updateEmployeeProfile(
    id,
    input,
    employeeRequestMetadata(req),
  );
  res.status(200).json({ success: true, data: profile });
});
