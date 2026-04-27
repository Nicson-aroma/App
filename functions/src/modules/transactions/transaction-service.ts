import type { Transaction } from "firebase-admin/firestore";
import { adminFirestore } from "../../core/firebase";
import { nowIso } from "../../core/time";

type TransactionStatus =
  | "pending"
  | "processing"
  | "succeeded"
  | "failed"
  | "reversed";

type WalletAction =
  | "bet_debit"
  | "cashout_credit"
  | "refund"
  | "adjustment";

type CreateTransactionInput = {
  tx: Transaction;
  transactionId: string;
  operatorId: string;
  playerId: string;
  walletAction: WalletAction;
  amount: number;
  currency: string;
  status: TransactionStatus;
  idempotencyKey: string;
  providerReference: string;
  roundId?: string | null;
  betId?: string | null;
  operatorReference?: string | null;
  errorCode?: string | null;
};

class TransactionService {
  doc(transactionId: string) {
    return adminFirestore.collection("transactions").doc(transactionId);
  }

  create(input: CreateTransactionInput) {
    const createdAt = nowIso();
    input.tx.create(this.doc(input.transactionId), {
      transactionId: input.transactionId,
      operatorId: input.operatorId,
      playerId: input.playerId,
      roundId: input.roundId ?? null,
      betId: input.betId ?? null,
      walletAction: input.walletAction,
      amount: input.amount,
      currency: input.currency,
      status: input.status,
      providerReference: input.providerReference,
      operatorReference: input.operatorReference ?? null,
      idempotencyKey: input.idempotencyKey,
      errorCode: input.errorCode ?? null,
      createdAt,
      updatedAt: createdAt,
    });
  }
}

export const transactionService = new TransactionService();
