import type { Transaction } from "firebase-admin/firestore";
import { ApiError } from "../../core/errors";
import { sandboxWalletService } from "../sandbox/sandbox-wallet-service";
import { auditLogService } from "../audit/audit-log-service";
import { operatorCallbackService } from "./operator-callback-service";

type WalletMode = "sandbox" | "live" | "production_callback";

type WalletContext = {
  tx: Transaction;
  walletId: string;
  operatorId: string;
  playerId: string;
  currency: string;
  betId?: string;
  roundId?: string;
};

class WalletAdapterService {
  async debitSandbox(
    context: WalletContext,
    amount: number,
    transactionId: string,
  ) {
    await sandboxWalletService.debit({
      ...context,
      amount,
      transactionId,
    });
  }

  async creditSandbox(
    context: WalletContext,
    amount: number,
    transactionId: string,
  ) {
    await sandboxWalletService.credit({
      ...context,
      amount,
      transactionId,
    });
  }

  async debit(
    context: WalletContext,
    amount: number,
    transactionId: string,
    mode: WalletMode,
    idempotencyKey: string,
  ) {
    if (mode === "sandbox") {
      await this.debitSandbox(context, amount, transactionId);
      return {
        balance: await sandboxWalletService.getBalanceByWalletId(context.walletId),
        operatorReference: null,
      };
    }

    if (mode !== "live" && mode !== "production_callback") {
      throw new ApiError(400, "wallet_mode_invalid", "Invalid wallet mode.");
    }

    return operatorCallbackService.call({
      operatorId: context.operatorId,
      callbackType: "debit",
      idempotencyKey,
      transactionId,
      playerId: context.playerId,
      currency: context.currency,
      amount,
      betId: context.betId,
      roundId: context.roundId,
    });
  }

  async credit(
    context: WalletContext,
    amount: number,
    transactionId: string,
    mode: WalletMode,
    idempotencyKey: string,
  ) {
    if (mode === "sandbox") {
      await this.creditSandbox(context, amount, transactionId);
      return {
        balance: await sandboxWalletService.getBalanceByWalletId(context.walletId),
        operatorReference: null,
      };
    }

    if (mode !== "live" && mode !== "production_callback") {
      throw new ApiError(400, "wallet_mode_invalid", "Invalid wallet mode.");
    }

    return operatorCallbackService.call({
      operatorId: context.operatorId,
      callbackType: "credit",
      idempotencyKey,
      transactionId,
      playerId: context.playerId,
      currency: context.currency,
      amount,
      betId: context.betId,
      roundId: context.roundId,
    });
  }

  async rollback(params: {
    operatorId: string;
    playerId: string;
    currency: string;
    transactionId: string;
    relatedTransactionId: string;
    idempotencyKey: string;
    mode: WalletMode;
    roundId?: string;
    betId?: string;
  }) {
    if (params.mode === "sandbox") {
      await auditLogService.write({
        actorType: "system",
        actorId: params.operatorId,
        action: "wallet.sandbox_rollback_not_required",
        targetCollection: "transactions",
        targetId: params.transactionId,
        operatorId: params.operatorId,
        metadata: {
          relatedTransactionId: params.relatedTransactionId,
          playerId: params.playerId,
        },
      });
      return;
    }

    await operatorCallbackService.call({
      operatorId: params.operatorId,
      callbackType: "rollback",
      idempotencyKey: params.idempotencyKey,
      transactionId: params.transactionId,
      playerId: params.playerId,
      currency: params.currency,
      betId: params.betId,
      roundId: params.roundId,
      relatedTransactionId: params.relatedTransactionId,
    });
  }

  async balance(params: {
    operatorId: string;
    playerId: string;
    currency: string;
    transactionId: string;
    idempotencyKey: string;
    mode: WalletMode;
    walletId: string;
  }) {
    if (params.mode === "sandbox") {
      return {
        balance: await sandboxWalletService.getBalanceByWalletId(params.walletId),
      };
    }

    return operatorCallbackService.call({
      operatorId: params.operatorId,
      callbackType: "balance",
      idempotencyKey: params.idempotencyKey,
      transactionId: params.transactionId,
      playerId: params.playerId,
      currency: params.currency,
    });
  }
}

export const walletAdapterService = new WalletAdapterService();

