import type { NextFunction, Request, Response } from "express";
import crypto from "node:crypto";
import { ApiError } from "../core/errors";
import { asyncHandler } from "../core/http";
import { adminFirestore } from "../core/firebase";
import { env } from "../config/env";
import { auditLogService } from "../modules/audit/audit-log-service";

type ApiKeyRecord = {
  operatorId?: string;
  status?: string;
  apiSecretValue?: string;
  apiSecretDigest?: string;
  apiSecretHash?: string;
  secretHash?: string;
};

type OperatorConfigRecord = {
  ipWhitelist?: string[];
};

function timingSafeEqualHex(left: string, right: string) {
  const leftBuffer = Buffer.from(left, "hex");
  const rightBuffer = Buffer.from(right, "hex");

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function getCanonicalPayload(req: Request) {
  const rawBody = req.rawBodyText ?? "";
  return [
    req.header("x-operator-id") ?? "",
    req.header("x-timestamp") ?? "",
    req.header("x-idempotency-key") ?? "",
    req.method.toUpperCase(),
    req.originalUrl,
    rawBody,
  ].join(".");
}

function getRequestIp(req: Request) {
  const forwardedFor = req.header("x-forwarded-for");
  if (forwardedFor) {
    return forwardedFor.split(",")[0]?.trim() ?? req.ip;
  }

  return req.ip;
}

async function logFailedAuthenticationAttempt(params: {
  operatorId?: string | null;
  ipAddress?: string | null;
  reason: string;
  path: string;
}) {
  await auditLogService.write({
    actorType: "operator",
    actorId: params.operatorId ?? "unknown_operator",
    action: "operator.authentication_failed",
    targetCollection: "apiKeys",
    targetId: params.operatorId ?? "unknown_operator",
    operatorId: params.operatorId ?? null,
    metadata: {
      ipAddress: params.ipAddress ?? null,
      reason: params.reason,
      path: params.path,
    },
  });
}

export const requireOperatorHmac = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const operatorId = req.header("x-operator-id");
    const signature = req.header("x-signature");
    const timestamp = req.header("x-timestamp");
    const requestIp = getRequestIp(req) ?? "";

    if (!operatorId || !signature || !timestamp) {
      await logFailedAuthenticationAttempt({
        operatorId: operatorId ?? null,
        ipAddress: requestIp,
        reason: "missing_headers",
        path: req.originalUrl,
      });
      throw new ApiError(401, "operator_auth_required", "Missing operator HMAC headers.");
    }

    const requestTime = Number(timestamp);
    if (!Number.isFinite(requestTime)) {
      await logFailedAuthenticationAttempt({
        operatorId,
        ipAddress: requestIp,
        reason: "invalid_timestamp",
        path: req.originalUrl,
      });
      throw new ApiError(400, "invalid_timestamp", "Invalid HMAC timestamp.");
    }

    const ageMs = Math.abs(Date.now() - requestTime);
    if (ageMs > env.operatorHmacMaxAgeMs) {
      await logFailedAuthenticationAttempt({
        operatorId,
        ipAddress: requestIp,
        reason: "stale_signature",
        path: req.originalUrl,
      });
      throw new ApiError(401, "stale_signature", "Operator signature has expired.");
    }

    const [apiKeySnapshot, operatorConfigSnapshot] = await Promise.all([
      adminFirestore
        .collection("apiKeys")
        .where("operatorId", "==", operatorId)
        .where("status", "==", "active")
        .limit(1)
        .get(),
      adminFirestore
        .collection("operatorConfigs")
        .where("operatorId", "==", operatorId)
        .limit(1)
        .get(),
    ]);

    if (apiKeySnapshot.empty) {
      await logFailedAuthenticationAttempt({
        operatorId,
        ipAddress: requestIp,
        reason: "api_key_not_found",
        path: req.originalUrl,
      });
      throw new ApiError(401, "operator_key_invalid", "Operator API key is invalid.");
    }

    const apiKey = apiKeySnapshot.docs[0].data() as ApiKeyRecord;
    const operatorConfig = operatorConfigSnapshot.empty
      ? null
      : (operatorConfigSnapshot.docs[0].data() as OperatorConfigRecord);

    if (operatorConfig?.ipWhitelist?.length) {
      const ipAllowed = operatorConfig.ipWhitelist.includes(requestIp);
      if (!ipAllowed) {
        await logFailedAuthenticationAttempt({
          operatorId,
          ipAddress: requestIp,
          reason: "ip_not_whitelisted",
          path: req.originalUrl,
        });
        throw new ApiError(403, "ip_not_allowed", "Request IP is not allowed.");
      }
    }

    const secret =
      apiKey.apiSecretValue ??
      apiKey.apiSecretHash ??
      apiKey.secretHash ??
      env.defaultOperatorHmacSecret;
    if (!secret) {
      await logFailedAuthenticationAttempt({
        operatorId,
        ipAddress: requestIp,
        reason: "missing_api_secret_hash",
        path: req.originalUrl,
      });
      throw new ApiError(500, "operator_secret_missing", "Operator HMAC secret is not configured.");
    }

    const computedSignature = crypto
      .createHmac("sha256", secret)
      .update(getCanonicalPayload(req))
      .digest("hex");

    if (!timingSafeEqualHex(signature, computedSignature)) {
      await logFailedAuthenticationAttempt({
        operatorId,
        ipAddress: requestIp,
        reason: "signature_mismatch",
        path: req.originalUrl,
      });
      throw new ApiError(401, "operator_signature_invalid", "Operator signature is invalid.");
    }

    req.operatorContext = {
      operatorId,
      keyPrefix: operatorId,
      requestNonce: req.header("x-idempotency-key") ?? "",
    };

    next();
  },
);
