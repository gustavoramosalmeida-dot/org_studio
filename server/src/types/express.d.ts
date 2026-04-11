import "express-serve-static-core";

declare module "express-serve-static-core" {
  interface Request {
    /** Definido por `requestIdMiddleware` */
    reqId?: string;
  }
}

export {};
