import { AdminAuthProvider } from "../../components/admin/admin-auth-provider";
import { AdminLayoutClient } from "../../components/admin/admin-layout-client";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminAuthProvider>
      <AdminLayoutClient>{children}</AdminLayoutClient>
    </AdminAuthProvider>
  );
}

