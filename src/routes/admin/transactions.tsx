import { createFileRoute } from "@tanstack/react-router";
import { AdminTransactionsPanel } from "@/components/admin/AdminTransactionsPanel";
import { useAdminTheme } from "@/hooks/useAdminTheme";

export const Route = createFileRoute("/admin/transactions")({
  component: AdminTransactionsPage,
});

function AdminTransactionsPage() {
  const { theme } = useAdminTheme();
  return <AdminTransactionsPanel theme={theme} />;
}
