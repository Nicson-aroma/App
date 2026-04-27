import { AdminResourcePage } from "../../../components/admin/admin-resource-page";

export default function AuditLogsRoutePage() {
  return (
    <AdminResourcePage
      title="Audit Logs"
      description="Every privileged admin action should be auditable from this view."
      endpoint="/audit-logs"
    />
  );
}

