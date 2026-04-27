import { describe, expect, it } from "vitest";
import {
  claimRoundEngineLockState,
  type RoundEngineLockDocument,
} from "./round-engine-lock";

describe("round engine lock", () => {
  it("denies a second owner while the lock is valid", () => {
    const currentLock: RoundEngineLockDocument = {
      lockOwner: "owner-a",
      expiresAt: "2026-01-01T00:00:30.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const claimed = claimRoundEngineLockState(
      currentLock,
      new Date("2026-01-01T00:00:10.000Z").getTime(),
      "owner-b",
      30_000,
    );

    expect(claimed.acquired).toBe(false);
    expect(claimed.lock.lockOwner).toBe("owner-a");
  });

  it("allows takeover after expiry", () => {
    const currentLock: RoundEngineLockDocument = {
      lockOwner: "owner-a",
      expiresAt: "2026-01-01T00:00:05.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const claimed = claimRoundEngineLockState(
      currentLock,
      new Date("2026-01-01T00:00:10.000Z").getTime(),
      "owner-b",
      30_000,
    );

    expect(claimed.acquired).toBe(true);
    expect(claimed.lock.lockOwner).toBe("owner-b");
  });

  it("allows the same owner to renew an active lock", () => {
    const currentLock: RoundEngineLockDocument = {
      lockOwner: "owner-a",
      expiresAt: "2026-01-01T00:00:20.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    const claimed = claimRoundEngineLockState(
      currentLock,
      new Date("2026-01-01T00:00:10.000Z").getTime(),
      "owner-a",
      30_000,
    );

    expect(claimed.acquired).toBe(true);
    expect(claimed.lock.lockOwner).toBe("owner-a");
    expect(claimed.lock.expiresAt).toBe("2026-01-01T00:00:40.000Z");
  });
});
