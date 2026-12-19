export const ADMIN_ROLES = ["SUPER_ADMIN", "ORG_ADMIN"] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export function isAdminRole(role: unknown): role is AdminRole {
  return typeof role === "string" && (ADMIN_ROLES as readonly string[]).includes(role);
}

export function safeAdminNext(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  if (raw === "/admin" || raw.startsWith("/admin/")) return raw;
  return undefined;
}
