import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { sanitizeProviderResponse } from "./monnifyBillTokenCore.ts";

export async function persistPurchaseProviderResponse(
  supabase: SupabaseClient,
  paymentReference: string,
  raw: unknown,
): Promise<void> {
  await supabase
    .from("utility_purchases")
    .update({
      provider_response: sanitizeProviderResponse(raw),
      provider_response_at: new Date().toISOString(),
    })
    .eq("monnify_payment_reference", paymentReference);
}
