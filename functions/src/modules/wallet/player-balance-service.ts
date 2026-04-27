import { adminDatabase } from "../../core/firebase";
import { sandboxWalletService } from "../sandbox/sandbox-wallet-service";

class PlayerBalanceService {
  async publishBalance(params: {
    operatorId: string;
    playerId: string;
    currency: string;
    overrideBalance?: number;
  }) {
    const walletId = `${params.operatorId}_${params.playerId}_${params.currency}`;
    const balance =
      typeof params.overrideBalance === "number"
        ? params.overrideBalance
        : await sandboxWalletService.getBalanceByWalletId(walletId);

    await adminDatabase.ref(`connectedPlayers/${params.playerId}/balance`).set({
      playerId: params.playerId,
      operatorId: params.operatorId,
      currency: params.currency,
      balance,
      updatedAt: new Date().toISOString(),
    });

    return balance;
  }
}

export const playerBalanceService = new PlayerBalanceService();
