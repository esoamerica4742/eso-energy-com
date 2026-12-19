import { createFileRoute } from "@tanstack/react-router";
import { AdminFinancePanel } from "@/components/admin/AdminFinancePanel";
import { useAdminTheme } from "@/hooks/useAdminTheme";

export const Route = createFileRoute("/admin/")({
  component: AdminFinancePage,
});

function AdminFinancePage() {
  const { theme } = useAdminTheme();
  return <AdminFinancePanel theme={theme} />;
}
