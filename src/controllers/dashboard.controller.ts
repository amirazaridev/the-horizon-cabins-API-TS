import type { Request, Response } from "express";
import * as dashboardService from "../services/dashboard.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { getQuery } from "../utils/request.util.js";
import type { DashboardSnapshotQuery } from "../types/dashboard.types.js";

export async function getSnapshot(req: Request, res: Response): Promise<void> {
  const query = getQuery<DashboardSnapshotQuery>(req);
  const snapshot = await dashboardService.getDashboardSnapshot(query);
  sendSuccess(res, { data: { snapshot } });
}
