import type { RequestHandler } from "express";
import { UnauthorizedError } from "../../common/errors/app-error.js";
import { asyncHandler } from "../../common/utils/async-handler.js";
import { masterRecordParamsSchema } from "./organization-master.validation.js";
import {
  masterDataServices,
  type MasterDataResource,
  type MasterRequestMetadata,
} from "./organization-master.service.js";
import type {
  MasterListQuery,
  MasterRecordInput,
} from "./organization-master.validation.js";

type ParseMasterRecord = (value: unknown) => MasterRecordInput;
type ParseListQuery = (value: unknown) => MasterListQuery;

export const createMasterDataHandlers = (
  resource: MasterDataResource,
  parseList: ParseListQuery,
  parseCreate: ParseMasterRecord,
  parseUpdate: ParseMasterRecord,
) => {
  const service = masterDataServices[resource];
  const requestMetadata = (
    req: Parameters<RequestHandler>[0],
  ): MasterRequestMetadata => {
    if (!req.auth) throw new UnauthorizedError("Authentication required");
    return {
      actorUserId: req.auth.userId,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      requestId: String(req.id),
    };
  };

  const list: RequestHandler = asyncHandler(async (req, res) => {
    const query = parseList(req.query);
    const result = await service.list(query);
    res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  });

  const get: RequestHandler = asyncHandler(async (req, res) => {
    const { id } = masterRecordParamsSchema.parse(req.params);
    const record = await service.get(id);
    res.status(200).json({ success: true, data: record });
  });

  const create: RequestHandler = asyncHandler(async (req, res) => {
    const input = parseCreate(req.body);
    const record = await service.create(input, requestMetadata(req));
    res.status(201).json({ success: true, data: record });
  });

  const update: RequestHandler = asyncHandler(async (req, res) => {
    const { id } = masterRecordParamsSchema.parse(req.params);
    const input = parseUpdate(req.body);
    const record = await service.update(id, input, requestMetadata(req));
    res.status(200).json({ success: true, data: record });
  });

  const deactivate: RequestHandler = asyncHandler(async (req, res) => {
    const { id } = masterRecordParamsSchema.parse(req.params);
    const record = await service.deactivate(id, requestMetadata(req));
    res.status(200).json({ success: true, data: record });
  });

  return { list, get, create, update, deactivate };
};
