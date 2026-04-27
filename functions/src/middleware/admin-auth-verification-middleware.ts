import type { NextFunction, Request, Response } from "express";
import { adminAuth } from "../core/firebase";
import { ApiError } from "../core/errors";
import { asyncHandler } from "../core/http";

export const requireAdminAuth = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const authorization = req.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) {
      throw new ApiError(401, "admin_auth_required", "Missing admin bearer token.");
    }

    const token = authorization.slice("Bearer ".length).trim();
    const decodedToken = await adminAuth.verifyIdToken(token);
    const role = typeof decodedToken.role === "string" ? decodedToken.role : null;

    if (!role) {
      throw new ApiError(403, "admin_role_missing", "Admin role is missing.");
    }

    req.adminContext = {
      uid: decodedToken.uid,
      email: decodedToken.email ?? null,
      role,
      operatorId:
        typeof decodedToken.operatorId === "string"
          ? decodedToken.operatorId
          : null,
    };

    next();
  },
);

