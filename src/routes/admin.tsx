import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AdminAccessDenied, AdminSignInGate } from "@/components/admin/AdminAccessDenied";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminThemeProvider } from "@/components/admin/AdminThemeContext";
import { useAdminGate } from "@/hooks/useAdminGate";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
  head: () => ({
    meta: [
      { title: "Admin · Eso Pay" },
      {
        name: "description",
        content: "Role-gated Eso Pay finance, reconciliation, and operations console.",
      },
    ],
  }),
});

function AdminLayout() {
  const gate = useAdminGate();

  if (gate.status === "loading") {
    return (
      <div className="grid min-h-screen place-items-center bg-[#080A0F] text-sm text-zinc-400">
        Verifying administrator access…
      </div>
    );
  }

  if (gate.status === "unauthenticated") return <AdminSignInGate />;
  if (gate.status === "denied") return <AdminAccessDenied email={gate.email} />;

  return (
    <AdminThemeProvider>
      <AdminShell session={gate.session}>
        <Outlet />
      </AdminShell>
    </AdminThemeProvider>
  );
}
