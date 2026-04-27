import crypto from "node:crypto";
import { adminFirestore } from "../../core/firebase";
import { nowIso } from "../../core/time";
import {
  claimRoundEngineLockState,
  type RoundEngineLockDocument,
} from "./round-engine-lock";

class RoundEngineLockService {
  private lockRef = adminFirestore.collection("systemLocks").doc("roundEngine");

  createOwner() {
    return `round-engine-${crypto.randomUUID()}`;
  }

  async acquire(lockOwner: string, ttlMs: number) {
    const result = await adminFirestore.runTransaction(async (tx) => {
      const snapshot = await tx.get(this.lockRef);
      const currentLock = snapshot.exists
        ? (snapshot.data() as RoundEngineLockDocument)
        : null;
      const claimed = claimRoundEngineLockState(
        currentLock,
        Date.now(),
        lockOwner,
        ttlMs,
      );

      if (!claimed.acquired) {
        return {
          acquired: false as const,
          lockOwner: currentLock?.lockOwner ?? null,
          expiresAt: currentLock?.expiresAt ?? null,
        };
      }

      tx.set(this.lockRef, claimed.lock);
      return {
        acquired: true as const,
        lockOwner,
        expiresAt: claimed.lock.expiresAt,
      };
    });

    return result;
  }

  async release(lockOwner: string) {
    await adminFirestore.runTransaction(async (tx) => {
      const snapshot = await tx.get(this.lockRef);
      if (!snapshot.exists) {
        return;
      }

      const currentLock = snapshot.data() as RoundEngineLockDocument;
      if (currentLock.lockOwner !== lockOwner) {
        return;
      }

      tx.set(
        this.lockRef,
        {
          lockOwner,
          expiresAt: nowIso(),
          updatedAt: nowIso(),
        },
        { merge: true },
      );
    });
  }
}

export const roundEngineLockService = new RoundEngineLockService();
