import { OperatorFormPage } from "../../../../components/admin/operator-form-page";

export default async function EditOperatorPage({
  params,
}: {
  params: Promise<{ operatorId: string }>;
}) {
  const { operatorId } = await params;
  return <OperatorFormPage mode="edit" operatorId={operatorId} />;
}

