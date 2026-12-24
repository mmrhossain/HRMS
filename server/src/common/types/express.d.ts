import type { AuthContext, AuthorizationContext } from "./auth-context.js";

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      authorization?: AuthorizationContext;
    }
  }
}

export {};
