import type { Transaction } from "firebase-admin/firestore";
import { ApiError } from "../../core/errors";
import { adminFirestore } from "../../core/firebase";
import { nowIso } from "../../core/time";

type Scope = "bet" | "cashout" | "wallet" | "launch";

type BeginInput = {
  tx: Transaction;
  key: string;
  scope: Scope;
  operatorId: string;
  requestHash: string;
  expiresAt: string;
};

export class IdempotencyService {
  doc(key: string) {
    return adminFirestore.collection("idempotencyKeys").doc(key);
  }

  async begin(input: BeginInput) {
    const existing = await input.tx.get(this.doc(input.key));

    if (existing.exists) {
      const data = existing.data() as {
        requestHash?: string;
        status?: string;
        responseReference?: string | null;
      };

      if (data.requestHash !== input.requestHash) {
        throw new ApiError(
          409,
          "idempotency_conflict",
          "Idempotency key has already been used for a different request.",
        );
      }

      if (data.status === "completed") {
        return {
          state: "completed" as const,
          responseReference: data.responseReference ?? null,
        };
      }

      throw new ApiError(
        409,
        "idempotency_in_progress",
        "A request with this idempotency key is already in progress.",
      );
    }

    input.tx.create(this.doc(input.key), {
      key: input.key,
      scope: input.scope,
      operatorId: input.operatorId,
      requestHash: input.requestHash,
      status: "in_progress",
      expiresAt: input.expiresAt,
      createdAt: nowIso(),
    });

    return {
      state: "new" as const,
    };
  }

  complete(
    tx: Transaction,
    key: string,
    responseReference: string,
  ) {
    tx.update(this.doc(key), {
      status: "completed",
      responseReference,
    });
  }
}

export const idempotencyService = new IdempotencyService();

