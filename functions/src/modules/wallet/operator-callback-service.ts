import crypto from "node:crypto";
import { ApiError } from "../../core/errors";
import { env } from "../../config/env";
import { adminFirestore } from "../../core/firebase";
import { nowIso } from "../../core/time";

type OperatorCallbackType = "debit" | "credit" | "rollback" | "balance";

type OperatorCallbackRequest = {
  operatorId: string;
  callbackType: OperatorCallbackType;
  idempotencyKey: string;
  transactionId: string;
  playerId: string;
  currency: string;
  amount?: number;
  betId?: string;
  roundId?: string;
  relatedTransactionId?: string;
};

type OperatorCallbackResponse = {
  ok: boolean;
  balance?: number;
  operatorReference?: string | null;
  raw: Record<string, unknown> | null;
};

type OperatorConfigRecord = {
  callbackTimeoutMs?: number;
  callbackRetryLimit?: number;
  walletBaseUrl?: string;
  walletDebitPath?: string;
  walletCreditPath?: string;
  walletRollbackPath?: string;
  walletBalancePath?: string;
  walletAuthToken?: string;
};

class OperatorCallbackService {
  private async getOperatorConfig(operatorId: string) {
    const snapshot = await adminFirestore
      .collection("operatorConfigs")
      .where("operatorId", "==", operatorId)
      .limit(1)
      .get();

    if (snapshot.empty) {
      throw new ApiError(
        404,
        "operator_config_not_found",
        "Operator callback configuration not found.",
      );
    }

    return snapshot.docs[0].data() as OperatorConfigRecord;
  }

  private resolveCallbackUrl(
    config: OperatorConfigRecord,
    type: OperatorCallbackType,
  ) {
    const baseUrl = config.walletBaseUrl;
    if (!baseUrl) {
      throw new ApiError(
        500,
        "wallet_callback_missing",
        "Operator wallet callback base URL is not configured.",
      );
    }

    const pathMap: Record<OperatorCallbackType, string | undefined> = {
      debit: config.walletDebitPath,
      credit: config.walletCreditPath,
      rollback: config.walletRollbackPath,
      balance: config.walletBalancePath,
    };

    const path = pathMap[type];
    if (!path) {
      throw new ApiError(
        500,
        "wallet_callback_missing",
        `Operator wallet ${type} callback path is not configured.`,
      );
    }

    return new URL(path, baseUrl).toString();
  }

  private async writeCallbackLog(params: {
    operatorId: string;
    transactionId: string;
    callbackType: OperatorCallbackType;
    requestBody: Record<string, unknown>;
    responseBody?: Record<string, unknown> | null;
    httpStatus?: number | null;
    latencyMs?: number | null;
    success: boolean;
  }) {
    const createdAt = nowIso();
    await adminFirestore.collection("walletCallbackLogs").add({
      logId: crypto.randomUUID(),
      operatorId: params.operatorId,
      transactionId: params.transactionId,
      callbackType: params.callbackType,
      direction: "outbound",
      requestBody: params.requestBody,
      responseBody: params.responseBody ?? null,
      httpStatus: params.httpStatus ?? null,
      latencyMs: params.latencyMs ?? null,
      success: params.success,
      createdAt,
      updatedAt: createdAt,
    });
  }

  async call(request: OperatorCallbackRequest): Promise<OperatorCallbackResponse> {
    const config = await this.getOperatorConfig(request.operatorId);
    const timeoutMs = config.callbackTimeoutMs ?? env.operatorCallbackTimeoutMs;
    const retryLimit = config.callbackRetryLimit ?? env.operatorCallbackRetryLimit;
    const url = this.resolveCallbackUrl(config, request.callbackType);

    const body: Record<string, unknown> = {
      operator_id: request.operatorId,
      player_id: request.playerId,
      currency: request.currency,
      transaction_id: request.transactionId,
      idempotency_key: request.idempotencyKey,
      amount: request.amount ?? null,
      bet_id: request.betId ?? null,
      round_id: request.roundId ?? null,
      related_transaction_id: request.relatedTransactionId ?? null,
    };

    let lastError: unknown = null;

    for (let attempt = 0; attempt <= retryLimit; attempt += 1) {
      const startedAt = Date.now();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(config.walletAuthToken
              ? { Authorization: `Bearer ${config.walletAuthToken}` }
              : {}),
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        const payload = (await response.json().catch(() => null)) as
          | Record<string, unknown>
          | null;

        await this.writeCallbackLog({
          operatorId: request.operatorId,
          transactionId: request.transactionId,
          callbackType: request.callbackType,
          requestBody: body,
          responseBody: payload,
          httpStatus: response.status,
          latencyMs: Date.now() - startedAt,
          success: response.ok,
        });

        if (!response.ok) {
          lastError = new ApiError(
            502,
            "wallet_callback_failed",
            `Operator wallet ${request.callbackType} callback failed.`,
            {
              httpStatus: response.status,
            },
          );
          continue;
        }

        return {
          ok: true,
          balance:
            typeof payload?.balance === "number" ? payload.balance : undefined,
          operatorReference:
            typeof payload?.operator_reference === "string"
              ? payload.operator_reference
              : null,
          raw: payload,
        };
      } catch (error) {
        lastError = error;
        await this.writeCallbackLog({
          operatorId: request.operatorId,
          transactionId: request.transactionId,
          callbackType: request.callbackType,
          requestBody: body,
          responseBody: null,
          httpStatus: null,
          latencyMs: Date.now() - startedAt,
          success: false,
        });
      } finally {
        clearTimeout(timeout);
      }
    }

    throw new ApiError(
      504,
      "wallet_callback_timeout",
      `Operator wallet ${request.callbackType} callback failed after retries.`,
      {
        cause:
          lastError instanceof Error ? lastError.message : "unknown_callback_error",
      },
    );
  }
}

export const operatorCallbackService = new OperatorCallbackService();
