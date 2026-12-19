import { createFileRoute } from "@tanstack/react-router";
import { AdminWalletsPanel } from "@/components/admin/AdminWalletsPanel";
import { useAdminTheme } from "@/hooks/useAdminTheme";

export const Route = createFileRoute("/admin/wallets")({
  component: AdminWalletsPage,
});

function AdminWalletsPage() {
  const { theme } = useAdminTheme();
  return <AdminWalletsPanel theme={theme} />;
}
