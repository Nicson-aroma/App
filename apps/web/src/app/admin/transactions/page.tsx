import { AdminResourcePage } from "../../../components/admin/admin-resource-page";

export default function TransactionsRoutePage() {
  return (
    <AdminResourcePage
      title="Transactions"
      description="Debit, credit, refund, and adjustment records."
      endpoint="/transactions"
    />
  );
}

