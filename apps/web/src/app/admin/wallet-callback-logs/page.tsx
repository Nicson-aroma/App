import { AdminResourcePage } from "../../../components/admin/admin-resource-page";

export default function WalletCallbackLogsRoutePage() {
  return (
    <AdminResourcePage
      title="Wallet Callback Logs"
      description="Outbound callback request and response logs for production callback operators."
      endpoint="/wallet-callback-logs"
    />
  );
}

