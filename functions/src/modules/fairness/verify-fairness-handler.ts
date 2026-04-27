import { asyncHandler } from "../../core/http";
import { ApiError } from "../../core/errors";
import { adminFirestore } from "../../core/firebase";
import { fairnessService } from "./fairness-service";

export const verifyFairnessHandler = asyncHandler(async (req, res) => {
  const roundId = String(req.params.roundId);
  const roundSnapshot = await adminFirestore.collection("gameRounds").doc(roundId).get();

  if (!roundSnapshot.exists) {
    throw new ApiError(404, "round_not_found", "Round not found.");
  }

  const round = roundSnapshot.data() as Record<string, unknown>;
  const revealedServerSeed =
    typeof round.revealedServerSeed === "string" ? round.revealedServerSeed : null;
  const crashMultiplier =
    typeof round.crashMultiplier === "number" ? round.crashMultiplier : null;
  const nonce = typeof round.nonce === "number" ? round.nonce : null;
  const serverSeedHash =
    typeof round.serverSeedHash === "string" ? round.serverSeedHash : null;

  if (!revealedServerSeed || crashMultiplier == null || nonce == null || !serverSeedHash) {
    throw new ApiError(
      409,
      "fairness_not_revealed",
      "Fairness details are not available until the round has ended and the seed is revealed.",
    );
  }

  const verification = fairnessService.verifyRound({
    serverSeed: revealedServerSeed,
    serverSeedHash,
    nonce,
    expectedCrashMultiplier: crashMultiplier,
  });

  res.json({
    data: {
      roundId,
      serverSeedHash,
      revealedServerSeed,
      nonce,
      crashMultiplier,
      verification,
      publicMultiplierFormula: round.publicMultiplierFormula,
      fairnessVersion: round.fairnessVersion,
    },
  });
});
