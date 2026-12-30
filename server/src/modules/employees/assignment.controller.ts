import type { RequestHandler } from "express";
import { asyncHandler } from "../../common/utils/async-handler.js";
import {
  getEmployeeAssignmentHistory,
  transferEmployeeAssignment,
} from "./assignment.service.js";
import {
  assignmentHistoryQuerySchema,
  assignmentHistoryParamsSchema,
  transferAssignmentSchema,
} from "./assignment.validation.js";
import { employeeRequestMetadata } from "./employee-request-metadata.js";

export const getHistory: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = assignmentHistoryParamsSchema.parse(req.params);
  const { page, limit } = assignmentHistoryQuerySchema.parse(req.query);
  const history = await getEmployeeAssignmentHistory(
    id,
    employeeRequestMetadata(req),
    page,
    limit,
  );
  res.status(200).json({
    success: true,
    data: history.assignments,
    meta: history.meta,
  });
});

export const transfer: RequestHandler = asyncHandler(async (req, res) => {
  const { id } = assignmentHistoryParamsSchema.parse(req.params);
  const input = transferAssignmentSchema.parse(req.body);
  const result = await transferEmployeeAssignment(
    id,
    input,
    employeeRequestMetadata(req),
  );
  res.status(201).json({ success: true, data: result });
});
