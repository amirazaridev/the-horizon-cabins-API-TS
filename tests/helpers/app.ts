import createApp from "../../src/app.js";
import type { Express } from "express";

let app: Express | null = null;

export function getTestApp(): Express {
  if (!app) {
    app = createApp();
  }
  return app;
}

export const API_BASE = "/api/v1";
export const BOOKINGS_PATH = `${API_BASE}/bookings`;
export const USER_ME_PATH = `${API_BASE}/user/me`;
