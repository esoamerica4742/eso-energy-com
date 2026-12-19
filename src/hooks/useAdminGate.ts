import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { isAdminRole } from "@/lib/admin/roles";
import { supabase } from "@/integrations/supabase/client";
import { EsoPayAdminError, fetchAdminSession, type AdminSession } from "@/services/esopayAdmin";

export type AdminGateState =
  | { status: "loading" }
  | { status: "unauthenticated" }
  | { status: "denied"; email: string | null }
  | { status: "allowed"; session: AdminSession };

export function useAdminGate(): AdminGateState {
  const { session, user, loading } = useAuth();

  const profileQuery = useQuery({
    queryKey: ["admin-profile-role", user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("role, email")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data as { role?: string | null; email?: string | null } | null;
    },
  });

  const sessionQuery = useQuery({
    queryKey: ["admin-session", user?.id],
    enabled: Boolean(user?.id) && isAdminRole(profileQuery.data?.role),
    retry: false,
    queryFn: fetchAdminSession,
  });

  if (loading || (user && profileQuery.isLoading)) return { status: "loading" };
  if (!session || !user) return { status: "unauthenticated" };
  if (profileQuery.isError || !isAdminRole(profileQuery.data?.role)) {
    return { status: "denied", email: profileQuery.data?.email ?? user.email ?? null };
  }
  if (sessionQuery.isLoading) return { status: "loading" };
  if (sessionQuery.error) {
    const err = sessionQuery.error;
    if (err instanceof EsoPayAdminError && (err.status === 401 || err.status === 403)) {
      return { status: "denied", email: profileQuery.data?.email ?? user.email ?? null };
    }
    return { status: "denied", email: profileQuery.data?.email ?? user.email ?? null };
  }
  if (!sessionQuery.data) return { status: "loading" };
  return { status: "allowed", session: sessionQuery.data };
}
