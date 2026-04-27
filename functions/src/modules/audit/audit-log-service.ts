import { adminFirestore } from "../../core/firebase";
import { nowIso } from "../../core/time";

type AuditActorType = "admin" | "system" | "operator";

type WriteAuditLogInput = {
  actorType: AuditActorType;
  actorId: string;
  action: string;
  targetCollection: string;
  targetId: string;
  operatorId?: string | null;
  metadata?: Record<string, unknown>;
};

class AuditLogService {
  async write(input: WriteAuditLogInput) {
    const createdAt = nowIso();
    await adminFirestore.collection("auditLogs").add({
      ...input,
      createdAt,
      updatedAt: createdAt,
    });
  }
}

export const auditLogService = new AuditLogService();
