import { AdminResourcePage } from "../../../components/admin/admin-resource-page";

export default function BetsRoutePage() {
  return (
    <AdminResourcePage
      title="Bets"
      description="Bet records across sessions and rounds. Sensitive writes stay in backend services."
      endpoint="/bets"
    />
  );
}

