import { createContext } from "react";

export type AdminTheme = "dark" | "light";

export const AdminThemeContext = createContext<{
  theme: AdminTheme;
  toggleTheme: () => void;
}>({
  theme: "dark",
  toggleTheme: () => undefined,
});

export const ADMIN_THEME_KEY = "eso-admin-theme";

export function readAdminTheme(): AdminTheme {
  if (typeof window === "undefined") return "dark";
  return window.localStorage.getItem(ADMIN_THEME_KEY) === "light" ? "light" : "dark";
}

export function adminSurface(theme: AdminTheme) {
  if (theme === "light") {
    return {
      canvas: "bg-[#F4F1EA] text-[#1A1A18]",
      panel: "bg-white border-[#E4DDD0] shadow-sm",
      muted: "text-[#6B6458]",
      heading: "text-[#141412]",
      line: "border-[#E4DDD0]",
      input: "bg-white border-[#D9D0C1] text-[#1A1A18]",
      nav: "bg-[#FFFcf7]/95 border-[#E4DDD0]",
      chip: "bg-[#F4F1EA] text-[#3F3A32]",
    };
  }
  return {
    canvas: "bg-[#080A0F] text-[#E8E6E1]",
    panel: "bg-[#12141C] border-white/[0.08] shadow-[0_0_0_1px_rgba(255,255,255,0.02)]",
    muted: "text-zinc-400",
    heading: "text-white",
    line: "border-white/[0.08]",
    input: "bg-[#0C0E14] border-white/10 text-white",
    nav: "bg-[#0D0D0C]/95 border-white/[0.06]",
    chip: "bg-white/[0.04] text-zinc-300",
  };
}
