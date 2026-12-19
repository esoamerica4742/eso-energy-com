import { Link, useRouterState } from "@tanstack/react-router";
import {
  Landmark,
  ListRestart,
  Moon,
  Receipt,
  ScrollText,
  Sun,
  Wallet,
  Menu,
  X,
} from "lucide-react";
import { useState } from "react";
import { EsoLogo } from "@/components/aura/EsoLogo";
import { LogoutOverlay } from "@/components/aura/LogoutOverlay";
import { triggerLogout } from "@/lib/logout-bus";
import { adminSurface } from "@/components/admin/adminTheme";
import { useAdminTheme } from "@/hooks/useAdminTheme";
import type { AdminSession } from "@/services/esopayAdmin";

const NAV = [
  { to: "/admin", label: "Finance", icon: Landmark, exact: true },
  { to: "/admin/transactions", label: "Transactions", icon: ListRestart, exact: false },
  { to: "/admin/wallets", label: "Wallets", icon: Wallet, exact: false },
  { to: "/admin/webhooks", label: "Webhooks", icon: ScrollText, exact: false },
  { to: "/admin/fees", label: "Fees", icon: Receipt, exact: false },
] as const;

export function AdminShell({
  session,
  children,
}: {
  session: AdminSession;
  children: React.ReactNode;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { theme, toggleTheme } = useAdminTheme();
  const [open, setOpen] = useState(false);
  const surface = adminSurface(theme);

  return (
    <div className={`min-h-screen ${surface.canvas}`}>
      <div
        className="pointer-events-none fixed inset-0"
        aria-hidden
        style={{
          background:
            theme === "dark"
              ? "radial-gradient(ellipse 70% 40% at 100% 0%, rgba(212,175,55,0.08), transparent 55%)"
              : "radial-gradient(ellipse 70% 40% at 100% 0%, rgba(212,175,55,0.16), transparent 55%)",
        }}
      />
      <div className="relative z-10 flex min-h-screen">
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-[260px] border-r ${surface.nav} backdrop-blur-xl transition-transform lg:static lg:translate-x-0 ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-16 items-center justify-between px-4">
            <div className="flex items-center gap-3">
              <EsoLogo size="sm" />
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.28em] text-[#D4AF37]">
                  Eso Pay
                </p>
                <p className={`text-xs ${surface.muted}`}>Admin console</p>
              </div>
            </div>
            <button
              type="button"
              className="lg:hidden p-2"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <nav className="space-y-1 px-3 py-4" aria-label="Admin">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = item.exact ? pathname === item.to : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-[#D4AF37]/15 text-[#D4AF37] shadow-[inset_0_0_0_1px_rgba(212,175,55,0.28)]"
                      : `${surface.muted} hover:bg-black/5`
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        {open && (
          <button
            type="button"
            className="fixed inset-0 z-30 bg-black/50 lg:hidden"
            aria-label="Close menu overlay"
            onClick={() => setOpen(false)}
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header
            className={`sticky top-0 z-20 flex h-16 items-center gap-3 border-b px-4 ${surface.nav} backdrop-blur-xl`}
          >
            <button
              type="button"
              className="lg:hidden rounded-lg p-2"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className={`truncate text-sm font-medium ${surface.heading}`}>
                {session.full_name || session.email || "Administrator"}
              </p>
              <p
                className={`truncate text-[11px] font-mono uppercase tracking-wider ${surface.muted}`}
              >
                {session.role}
              </p>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className={`rounded-lg border px-3 py-2 text-xs ${surface.line}`}
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => triggerLogout()}
              className="rounded-lg bg-[#D4AF37] px-3 py-2 text-xs font-medium text-[#080C0C]"
            >
              Sign out
            </button>
          </header>
          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </div>
      </div>
      <LogoutOverlay />
    </div>
  );
}
