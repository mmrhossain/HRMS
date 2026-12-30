import type { RequestHandler } from "express";
import { asyncHandler } from "../../common/utils/async-handler.js";
import { employeeIdParamsSchema } from "./employee.validation.js";
import { employeeRequestMetadata } from "./employee-request-metadata.js";
import {
  getEmployeeLifecycleHistory,
  rehireEmployee,
  separateEmployee,
} from "./lifecycle.service.js";
import {
  lifecycleHistoryQuerySchema,
  rehireEmployeeSchema,
  separateEmployeeSchema,
} from "./lifecycle.validation.js";

export const getHistory: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = employeeIdParamsSchema.parse(req.params);
  const { page, limit } = lifecycleHistoryQuerySchema.parse(req.query);
  const result = await getEmployeeLifecycleHistory(
    id,
    employeeRequestMetadata(req),
    page,
    limit,
  );
  res.status(200).json({
    success: true,
    data: result.events,
    meta: result.meta,
  });
});

export const separate: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = employeeIdParamsSchema.parse(req.params);
  const input = separateEmployeeSchema.parse(req.body);
  const result = await separateEmployee(
    id,
    input,
    employeeRequestMetadata(req),
  );
  res.status(200).json({ success: true, data: result });
});

export const rehire: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = employeeIdParamsSchema.parse(req.params);
  const input = rehireEmployeeSchema.parse(req.body);
  const result = await rehireEmployee(id, input, employeeRequestMetadata(req));
  res.status(201).json({ success: true, data: result });
});
