import { adminFirestore } from "../../core/firebase";
import { nowIso } from "../../core/time";

class RoundSettlementService {
  async settleUnresolvedBets(roundId: string) {
    const unresolvedStatuses = ["placed", "cashout_pending"];
    let totalSettled = 0;

    for (const status of unresolvedStatuses) {
      const snapshot = await adminFirestore
        .collection("bets")
        .where("roundId", "==", roundId)
        .where("status", "==", status)
        .get();

      if (snapshot.empty) {
        continue;
      }

      const batch = adminFirestore.batch();
      const settledAt = nowIso();
      snapshot.docs.forEach((doc) => {
        batch.set(
          doc.ref,
          {
            status: "lost",
            settledAt,
            updatedAt: settledAt,
          },
          { merge: true },
        );
      });

      totalSettled += snapshot.docs.length;
      await batch.commit();
    }

    return {
      totalSettled,
    };
  }
}

export const roundSettlementService = new RoundSettlementService();

