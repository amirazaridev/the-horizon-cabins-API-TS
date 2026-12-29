import type { Request, Response } from "express";
import { AppError } from "../utils/AppError.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { ErrorCode } from "../constants/errorCodes.js";
import * as userService from "../services/user.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { getBody, getIntParam, getQuery } from "../utils/request.util.js";
import type {
  ListUsersQuery,
  UpdateProfileInput,
  UpdateUserRoleInput,
  UpdateUserStatusInput,
} from "../validations/user.validation.js";

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError("Not authenticated", HTTP_STATUS.UNAUTHORIZED, ErrorCode.UNAUTHENTICATED);
  }

  const profile = await userService.getUserProfile(req.user);
  sendSuccess(res, { data: profile });
}

export async function updateMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError("Not authenticated", HTTP_STATUS.UNAUTHORIZED, ErrorCode.UNAUTHENTICATED);
  }

  const input = getBody<UpdateProfileInput>(req);
  const profile = await userService.updateUserProfile(req.user, input);
  sendSuccess(res, { data: profile });
}

export async function getAll(req: Request, res: Response): Promise<void> {
  const { skip, limit, page } = req.pagination!;
  const query = getQuery<ListUsersQuery>(req);

  const { data: users, meta } = await userService.getUsers({
    skip,
    limit,
    page,
    filters: { q: query.q, active: query.active, roles: query.roles },
    actor: req.user!,
  });

  sendSuccess(res, { data: { users, meta } });
}

export async function updateStatus(req: Request, res: Response): Promise<void> {
  const { active } = getBody<UpdateUserStatusInput>(req);
  const user = await userService.setUserStatus(getIntParam(req, "id"), active, req.user!);
  sendSuccess(res, { data: { user } });
}

export async function updateRole(req: Request, res: Response): Promise<void> {
  const { role } = getBody<UpdateUserRoleInput>(req);
  const user = await userService.setUserRole(getIntParam(req, "id"), role, req.user!);
  sendSuccess(res, { data: { user } });
}

export async function remove(req: Request, res: Response): Promise<void> {
  await userService.deleteUser(getIntParam(req, "id"), req.user!);
  sendSuccess(res, { data: { deleted: true } });
}
