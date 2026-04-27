import { beforeEach, describe, expect, it } from "vitest";
import { adminDatabase, adminFirestore } from "../../core/firebase";
import {
  resetEmulators,
  seedActiveRound,
  seedGameRound,
} from "../../test/helpers";
import { roundEngineLockService } from "./round-engine-lock-service";
import { roundEngineService } from "./round-engine-service";

describe("round engine", () => {
  beforeEach(async () => {
    await resetEmulators();
  });

  it("moves countdown rounds to running", async () => {
    await seedActiveRound({
      roundId: "round-1",
      status: "countdown",
      countdownStartedAt: new Date(Date.now() - 10_000).toISOString(),
    });
    await seedGameRound({
      roundId: "round-1",
      status: "countdown",
      plannedCrashMultiplier: 3.25,
    });

    const result = await roundEngineService.tick();
    const activeRound = (await adminDatabase.ref("activeRound").get()).val() as {
      status: string;
      roundStartedAt: string | null;
    };
    const roundDoc = (
      await adminFirestore.collection("gameRounds").doc("round-1").get()
    ).data() as { status: string; plannedCrashAt?: string | null };

    expect(result).toBeDefined();
    expect(result?.action).toBe("started_round");
    expect(activeRound.status).toBe("running");
    expect(activeRound.roundStartedAt).toBeTruthy();
    expect(roundDoc.status).toBe("running");
    expect(roundDoc.plannedCrashAt).toBeTruthy();
  });

  it("moves running rounds to crashed and stores the result", async () => {
    await seedActiveRound({
      roundId: "round-2",
      status: "running",
      roundStartedAt: new Date(Date.now() - 20_000).toISOString(),
    });
    await seedGameRound({
      roundId: "round-2",
      status: "running",
      plannedCrashMultiplier: 2.75,
      plannedCrashAt: new Date(Date.now() - 1_000).toISOString(),
      hiddenServerSeed: "hidden-seed",
    });

    const result = await roundEngineService.tick();
    const activeRound = (await adminDatabase.ref("activeRound").get()).val() as {
      status: string;
      crashAt: string | null;
    };
    const roundDoc = (
      await adminFirestore.collection("gameRounds").doc("round-2").get()
    ).data() as {
      status: string;
      crashMultiplier: number;
      revealedServerSeed: string;
    };
    const publicRound = (
      await adminDatabase.ref("roundPublicHistory/round-2").get()
    ).val() as { crashMultiplier: number };

    expect(result).toBeDefined();
    expect(result?.action).toBe("crashed_round");
    expect(activeRound.status).toBe("crashed");
    expect(activeRound.crashAt).toBeTruthy();
    expect(roundDoc.status).toBe("crashed");
    expect(roundDoc.crashMultiplier).toBe(2.75);
    expect(roundDoc.revealedServerSeed).toBe("hidden-seed");
    expect(publicRound.crashMultiplier).toBe(2.75);
  });

  it("prevents duplicate engine lock acquisition", async () => {
    const first = await roundEngineLockService.acquire("owner-a", 30_000);
    const second = await roundEngineLockService.acquire("owner-b", 30_000);

    expect(first.acquired).toBe(true);
    expect(second.acquired).toBe(false);
    expect(second.lockOwner).toBe("owner-a");
  });
});
