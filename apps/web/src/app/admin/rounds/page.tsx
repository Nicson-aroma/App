import { AdminResourcePage } from "../../../components/admin/admin-resource-page";

export default function RoundsRoutePage() {
  return (
    <AdminResourcePage
      title="Rounds"
      description="Historical round records from Firestore. This view is read-only."
      endpoint="/rounds"
    />
  );
}

