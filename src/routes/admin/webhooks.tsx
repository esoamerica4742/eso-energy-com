import { createFileRoute } from "@tanstack/react-router";
import { AdminWebhooksPanel } from "@/components/admin/AdminWebhooksPanel";
import { useAdminTheme } from "@/hooks/useAdminTheme";

export const Route = createFileRoute("/admin/webhooks")({
  component: AdminWebhooksPage,
});

function AdminWebhooksPage() {
  const { theme } = useAdminTheme();
  return <AdminWebhooksPanel theme={theme} />;
}
