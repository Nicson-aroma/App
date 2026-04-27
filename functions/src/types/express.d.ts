import type { AuthenticatedPlayerSession } from "../modules/game/game-launch-service";

declare global {
  namespace Express {
    interface Request {
      rawBodyText?: string;
      adminContext: {
        uid: string;
        email: string | null;
        role: string;
        operatorId: string | null;
      };
      operatorContext?: {
        operatorId: string;
        keyPrefix: string;
        requestNonce: string;
      };
      playerSession: AuthenticatedPlayerSession;
    }
  }
}

export {};

