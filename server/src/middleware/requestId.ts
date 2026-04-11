import { randomBytes } from "node:crypto";
import type { Request, Response, NextFunction } from "express";

/**
 * Gera `reqId` curto (8 hex) e define `X-Request-Id`.
 * (Duração total do request não vai no header: após `finish` os headers já foram enviados.)
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const reqId = randomBytes(4).toString("hex");
  req.reqId = reqId;
  res.setHeader("X-Request-Id", reqId);
  next();
}
