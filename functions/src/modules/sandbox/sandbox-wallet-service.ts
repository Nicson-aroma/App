import type { Transaction } from "firebase-admin/firestore";
import { ApiError } from "../../core/errors";
import { adminFirestore } from "../../core/firebase";
import { env } from "../../config/env";
import { nowIso } from "../../core/time";

type EnsureWalletInput = {
  tx: Transaction;
  walletId: string;
  operatorId: string;
  playerId: string;
  currency: string;
};

type DebitWalletInput = EnsureWalletInput & {
  amount: number;
  transactionId: string;
};

type CreditWalletInput = EnsureWalletInput & {
  amount: number;
  transactionId: string;
};

class SandboxWalletService {
  doc(walletId: string) {
    return adminFirestore.collection("sandboxWallets").doc(walletId);
  }

  async getBalanceByWalletId(walletId: string) {
    const snapshot = await this.doc(walletId).get();
    if (!snapshot.exists) {
      return env.sandboxDefaultBalance;
    }

    const data = snapshot.data() as { balance?: number };
    return data.balance ?? env.sandboxDefaultBalance;
  }

  ensureWallet(input: EnsureWalletInput) {
    const createdAt = nowIso();
    input.tx.set(
      this.doc(input.walletId),
      {
        walletId: input.walletId,
        operatorId: input.operatorId,
        playerId: input.playerId,
        currency: input.currency,
        balance: env.sandboxDefaultBalance,
        lastTransactionId: null,
        createdAt,
        updatedAt: createdAt,
      },
      { merge: true },
    );
  }

  async debit(input: DebitWalletInput) {
    const walletRef = this.doc(input.walletId);
    const walletSnapshot = await input.tx.get(walletRef);

    if (!walletSnapshot.exists) {
      this.ensureWallet(input);
    }

    const currentBalance = walletSnapshot.exists
      ? (walletSnapshot.data() as { balance?: number }).balance ??
        env.sandboxDefaultBalance
      : env.sandboxDefaultBalance;

    if (currentBalance < input.amount) {
      throw new ApiError(409, "insufficient_balance", "Insufficient wallet balance.");
    }

    input.tx.set(
      walletRef,
      {
        walletId: input.walletId,
        operatorId: input.operatorId,
        playerId: input.playerId,
        currency: input.currency,
        balance: Number((currentBalance - input.amount).toFixed(2)),
        lastTransactionId: input.transactionId,
        updatedAt: nowIso(),
      },
      { merge: true },
    );
  }

  async credit(input: CreditWalletInput) {
    const walletRef = this.doc(input.walletId);
    const walletSnapshot = await input.tx.get(walletRef);

    if (!walletSnapshot.exists) {
      this.ensureWallet(input);
    }

    const currentBalance = walletSnapshot.exists
      ? (walletSnapshot.data() as { balance?: number }).balance ??
        env.sandboxDefaultBalance
      : env.sandboxDefaultBalance;

    input.tx.set(
      walletRef,
      {
        walletId: input.walletId,
        operatorId: input.operatorId,
        playerId: input.playerId,
        currency: input.currency,
        balance: Number((currentBalance + input.amount).toFixed(2)),
        lastTransactionId: input.transactionId,
        updatedAt: nowIso(),
      },
      { merge: true },
    );
  }
}

export const sandboxWalletService = new SandboxWalletService();

