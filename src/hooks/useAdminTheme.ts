import { useContext } from "react";
import { AdminThemeContext } from "@/components/admin/adminTheme";

export function useAdminTheme() {
  return useContext(AdminThemeContext);
}
