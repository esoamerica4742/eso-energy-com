/**
 * Reconciliation / status-requery worker.
 * Cron: X-Cron-Secret. Admin: Bearer JWT with SUPER_ADMIN or ORG_ADMIN.
 */
import { jsonResponse, optionsResponse } from "../_shared/cors.ts";
import { createServiceClient, resolveEsoPayAuth } from "../_shared/esopay.ts";
import { reconcilePendingPayments } from "../_shared/esopayReconcile.ts";
import { requireAdmin, timingSafeEqualString, writeAdminAudit } from "../_shared/esopayRuntime.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return optionsResponse();
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabase = createServiceClient();
  const cronSecret = req.headers.get("X-Cron-Secret") ?? "";
  const expected = Deno.env.get("ESO_PAY_CRON_SECRET") ?? "";
  const cronOk = Boolean(expected) && timingSafeEqualString(cronSecret, expected);

  let actorId: string | null = null;
  if (!cronOk) {
    const auth = await resolveEsoPayAuth(req);
    if (!auth) return jsonResponse({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    try {
      await requireAdmin(supabase, auth.userId);
    } catch (err) {
      const status = (err as { status?: number }).status ?? 403;
      return jsonResponse({ error: "Admin role required", code: "ADMIN_REQUIRED" }, status);
    }
    actorId = auth.userId;
  }

  const body = (await req.json().catch(() => ({}))) as {
    payment_reference?: string;
    limit?: number;
  };

  const result = await reconcilePendingPayments(supabase, {
    paymentReference: body.payment_reference,
    limit: body.limit,
  });

  await writeAdminAudit(supabase, actorId, "reconcile_pending", "utility_purchases", {
    cron: cronOk,
    ...result,
    payment_reference: body.payment_reference ?? null,
  });

  return jsonResponse({ ok: true, ...result });
});
