import crypto from "node:crypto";
import { adminFirestore } from "../../core/firebase";
import { ApiError } from "../../core/errors";
import { env } from "../../config/env";
import { nowIso } from "../../core/time";
import { auditLogService } from "../audit/audit-log-service";

type LaunchSessionDocument = {
  sessionId: string;
  operatorId: string;
  playerId: string;
  externalPlayerId: string;
  status: "created" | "active" | "expired" | "closed";
  currency: string;
  locale?: string | null;
  returnUrl?: string | null;
  launchTokenHash: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  expiresAt: string;
  lastActivityAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

type CreateLaunchSessionInput = {
  operatorId: string;
  externalPlayerId: string;
  currency: string;
  locale?: string;
  returnUrl?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
};

export type AuthenticatedPlayerSession = LaunchSessionDocument & {
  launchToken: string;
};

class GameLaunchService {
  private createPlayerId(operatorId: string, externalPlayerId: string) {
    return crypto
      .createHash("sha256")
      .update(`${operatorId}:${externalPlayerId}`)
      .digest("hex");
  }

  private hashToken(token: string) {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  async createLaunchSession(input: CreateLaunchSessionInput) {
    const sessionId = crypto.randomUUID();
    const playerId = this.createPlayerId(input.operatorId, input.externalPlayerId);
    const launchToken = crypto.randomBytes(32).toString("hex");
    const launchTokenHash = this.hashToken(launchToken);
    const createdAt = nowIso();
    const expiresAt = new Date(
      Date.now() + env.launchSessionTtlMs,
    ).toISOString();

    const sessionDoc: LaunchSessionDocument = {
      sessionId,
      operatorId: input.operatorId,
      playerId,
      externalPlayerId: input.externalPlayerId,
      status: "active",
      currency: input.currency,
      locale: input.locale ?? null,
      returnUrl: input.returnUrl ?? null,
      launchTokenHash,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      expiresAt,
      lastActivityAt: createdAt,
      createdAt,
      updatedAt: createdAt,
    };

    await adminFirestore.runTransaction(async (tx) => {
      tx.set(adminFirestore.collection("players").doc(playerId), {
        playerId,
        operatorId: input.operatorId,
        externalPlayerId: input.externalPlayerId,
        currency: input.currency,
        status: "active",
        lastSeenAt: createdAt,
        createdAt,
        updatedAt: createdAt,
      }, { merge: true });

      tx.set(adminFirestore.collection("launchSessions").doc(sessionId), sessionDoc);
    });

    await auditLogService.write({
      actorType: "operator",
      actorId: input.operatorId,
      action: "game.launch_session_created",
      targetCollection: "launchSessions",
      targetId: sessionId,
      operatorId: input.operatorId,
      metadata: {
        playerId,
      },
    });

    return {
      sessionId,
      playerId,
      launchToken,
      expiresAt,
      gameUrl: `${env.publicGameBaseUrl}?launch_token=${encodeURIComponent(
        launchToken,
      )}`,
    };
  }

  async validateSessionToken(launchToken: string): Promise<AuthenticatedPlayerSession> {
    const launchTokenHash = this.hashToken(launchToken);
    const sessionSnapshot = await adminFirestore
      .collection("launchSessions")
      .where("launchTokenHash", "==", launchTokenHash)
      .where("status", "==", "active")
      .limit(1)
      .get();

    if (sessionSnapshot.empty) {
      throw new ApiError(401, "session_invalid", "Session token is invalid.");
    }

    const session = sessionSnapshot.docs[0].data() as LaunchSessionDocument;
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      throw new ApiError(401, "session_expired", "Session token has expired.");
    }

    await sessionSnapshot.docs[0].ref.set(
      {
        lastActivityAt: nowIso(),
        updatedAt: nowIso(),
      },
      { merge: true },
    );

    return {
      ...session,
      launchToken,
    };
  }
}

export const gameLaunchService = new GameLaunchService();
