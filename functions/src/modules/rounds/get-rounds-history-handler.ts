import { asyncHandler } from "../../core/http";
import { adminDatabase } from "../../core/firebase";

export const getRoundsHistoryHandler = asyncHandler(async (_req, res) => {
  const snapshot = await adminDatabase
    .ref("roundPublicHistory")
    .limitToLast(20)
    .get();

  const historyObject = snapshot.exists()
    ? (snapshot.val() as Record<string, unknown>)
    : {};

  const history = Object.values(historyObject).reverse();

  res.json({
    data: history,
  });
});

