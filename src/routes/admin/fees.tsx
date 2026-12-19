import { createFileRoute } from "@tanstack/react-router";
import { AdminFeesPanel } from "@/components/admin/AdminFeesPanel";
import { useAdminTheme } from "@/hooks/useAdminTheme";

export const Route = createFileRoute("/admin/fees")({
  component: AdminFeesPage,
});

function AdminFeesPage() {
  const { theme } = useAdminTheme();
  return <AdminFeesPanel theme={theme} />;
}
