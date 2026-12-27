import type { Request } from "express";

export function getQuery<T>(req: Request): T {
  return (req.parseQuery ?? {}) as T;
}

export function getBody<T>(req: Request): T {
  return (req.body ?? {}) as T;
}

export function getIntParam(req: Request, name: string): number {
  return Number(req.params[name]);
}
