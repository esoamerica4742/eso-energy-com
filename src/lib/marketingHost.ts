import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

/**
 * The public marketing site (eso-energy.com / www.eso-energy.com) and the web app
 * (app.eso-energy.com) share this codebase. Marketing hosts get the premium
 * marketing landing; the app host keeps its existing Sovereign landing.
 *
 * MARKETING_PREVIEW_ALL_HOSTS: flip to true to preview the marketing landing on
 * every host (e.g. a workers.dev / localhost preview) without a custom domain.
 */
export const MARKETING_PREVIEW_ALL_HOSTS = false;

const MARKETING_HOSTS = new Set(["eso-energy.com", "www.eso-energy.com"]);

export const detectMarketingHost = createServerFn({ method: "GET" }).handler(async () => {
  if (MARKETING_PREVIEW_ALL_HOSTS) return true;
  try {
    const host = new URL(getRequest().url).hostname.toLowerCase();
    return MARKETING_HOSTS.has(host);
  } catch {
    return false;
  }
});

export const MARKETING_HEAD = {
  meta: [
    { title: "Eso Energy — Inverter Monitoring, Bill Payments & Power Shield Nigeria" },
    {
      name: "description",
      content:
        "Eso Energy by Precious Chinonso Onuorah: monitor solar inverters, pay electricity bills (EEDC, IKEDC, AEDC, EKEDC), and prevent blackouts with Power Shield auto-buy. Free sign-up at app.eso-energy.com.",
    },
  ],
};
