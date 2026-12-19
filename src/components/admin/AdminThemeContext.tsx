import { useEffect, useMemo, useState } from "react";
import {
  ADMIN_THEME_KEY,
  AdminThemeContext,
  readAdminTheme,
  type AdminTheme,
} from "@/components/admin/adminTheme";

export function AdminThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<AdminTheme>("dark");

  useEffect(() => {
    setTheme(readAdminTheme());
  }, []);

  const value = useMemo(
    () => ({
      theme,
      toggleTheme: () => {
        setTheme((current) => {
          const next = current === "dark" ? "light" : "dark";
          window.localStorage.setItem(ADMIN_THEME_KEY, next);
          return next;
        });
      },
    }),
    [theme],
  );

  return <AdminThemeContext.Provider value={value}>{children}</AdminThemeContext.Provider>;
}
