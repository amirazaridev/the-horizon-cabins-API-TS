import { Router, type Request, type Response } from "express";
import { checkDatabaseConnection } from "../config/database.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { sendSuccess } from "../utils/apiResponse.js";

const router = Router();

router.get("/", async (_req: Request, res: Response) => {
  const isDBConnected = await checkDatabaseConnection();

  if (!isDBConnected) {
    res.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json({
      status: "error",
      message: "Database connection failed",
    });
    return;
  }

  sendSuccess(res, {
    data: { status: "ok", database: "connected" },
  });
});

export default router;
