import { adminFirestore } from "../../core/firebase";
import { ApiError } from "../../core/errors";

type OperatorRecord = {
  operatorId: string;
  status: string;
  mode: "sandbox" | "live" | "production_callback";
  allowedCurrencies?: string[];
};

type OperatorConfigRecord = {
  operatorId: string;
  betMin: number;
  betMax: number;
  callbackTimeoutMs?: number;
  callbackRetryLimit?: number;
  ipWhitelist?: string[];
  walletBaseUrl?: string;
  walletDebitPath?: string;
  walletCreditPath?: string;
  walletRollbackPath?: string;
  walletBalancePath?: string;
  walletAuthToken?: string;
};

class OperatorService {
  async getOperator(operatorId: string): Promise<OperatorRecord> {
    const snapshot = await adminFirestore.collection("operators").doc(operatorId).get();
    if (!snapshot.exists) {
      throw new ApiError(404, "operator_not_found", "Operator not found.");
    }

    const data = snapshot.data() as Partial<OperatorRecord>;
    if (!data.operatorId || !data.status || !data.mode) {
      throw new ApiError(
        500,
        "operator_misconfigured",
        "Operator record is incomplete.",
      );
    }

    if (data.status !== "active") {
      throw new ApiError(403, "operator_inactive", "Operator is not active.");
    }

    return data as OperatorRecord;
  }

  async getOperatorConfig(operatorId: string): Promise<OperatorConfigRecord> {
    const snapshot = await adminFirestore
      .collection("operatorConfigs")
      .where("operatorId", "==", operatorId)
      .limit(1)
      .get();

    if (snapshot.empty) {
      throw new ApiError(
        404,
        "operator_config_not_found",
        "Operator config not found.",
      );
    }

    const data = snapshot.docs[0].data() as Partial<OperatorConfigRecord>;
    if (
      data.operatorId !== operatorId ||
      typeof data.betMin !== "number" ||
      typeof data.betMax !== "number"
    ) {
      throw new ApiError(
        500,
        "operator_config_invalid",
        "Operator config is incomplete.",
      );
    }

    return data as OperatorConfigRecord;
  }

  async validateOperatorAndConfig(operatorId: string, currency: string) {
    const [operator, config] = await Promise.all([
      this.getOperator(operatorId),
      this.getOperatorConfig(operatorId),
    ]);

    if (
      Array.isArray(operator.allowedCurrencies) &&
      operator.allowedCurrencies.length > 0 &&
      !operator.allowedCurrencies.includes(currency)
    ) {
      throw new ApiError(
        403,
        "currency_not_allowed",
        "Currency is not allowed for this operator.",
      );
    }

    return {
      operator,
      config,
    };
  }
}

export const operatorService = new OperatorService();
