import { adminFirestore } from "../../core/firebase";
import { ApiError } from "../../core/errors";

type PlayerRecord = {
  playerId: string;
  operatorId: string;
  currency: string;
  status: string;
};

class PlayerService {
  async getPlayer(playerId: string): Promise<PlayerRecord> {
    const snapshot = await adminFirestore.collection("players").doc(playerId).get();
    if (!snapshot.exists) {
      throw new ApiError(404, "player_not_found", "Player not found.");
    }

    const data = snapshot.data() as Partial<PlayerRecord>;
    if (
      !data.playerId ||
      !data.operatorId ||
      !data.currency ||
      !data.status
    ) {
      throw new ApiError(500, "player_misconfigured", "Player record is incomplete.");
    }

    if (data.status !== "active") {
      throw new ApiError(403, "player_inactive", "Player is not active.");
    }

    return data as PlayerRecord;
  }

  async validatePlayerForSession(params: {
    playerId: string;
    operatorId: string;
    currency: string;
  }) {
    const player = await this.getPlayer(params.playerId);

    if (player.operatorId !== params.operatorId) {
      throw new ApiError(
        403,
        "player_operator_mismatch",
        "Player does not belong to the operator.",
      );
    }

    if (player.currency !== params.currency) {
      throw new ApiError(
        403,
        "player_currency_mismatch",
        "Player currency does not match the launch session.",
      );
    }

    return player;
  }
}

export const playerService = new PlayerService();

