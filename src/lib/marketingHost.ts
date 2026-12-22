import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import {
  faqLd,
  organizationLd,
  seoHead,
  SITE_URL,
  softwareApplicationLd,
  websiteLd,
} from "@/lib/seo";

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

const MARKETING_TITLE = "Eso Energy — Inverter Monitoring, Bill Payments & Power Shield Nigeria";
const MARKETING_DESCRIPTION =
  "Eso Energy by Precious Chinonso Onuorah: monitor solar inverters, pay electricity bills (EEDC, IKEDC, AEDC, EKEDC), and prevent blackouts with Power Shield auto-buy. Free sign-up at app.eso-energy.com.";

const MARKETING_FAQS = [
  {
    q: "What is Eso Energy?",
    a: "Eso Energy (ESO ENERGY TECH LIMITED) is a Nigerian energy and fintech platform founded by Precious Chinonso Onuorah. It lets you monitor solar inverters in real time, pay electricity and utility bills, and use Power Shield to get low-token alerts and optional auto-buy before your prepaid meter runs out.",
  },
  {
    q: "What is Eso Energy Power Shield?",
    a: "Power Shield is Eso Energy's blackout protection for prepaid electricity meters in Nigeria. You get an in-app warning at 10% remaining units, a WhatsApp alert at 5%, and optional auto-buy that purchases electricity units automatically before your token finishes.",
  },
  {
    q: "Who founded Eso Energy?",
    a: "Eso Energy was founded by Precious Chinonso Onuorah, Founder & CEO of ESO ENERGY TECH LIMITED, based in Onitsha, Anambra, Nigeria.",
  },
  {
    q: "Does Eso Energy work with my disco in Nigeria?",
    a: "Yes. Eso Energy supports prepaid meters across Nigeria including EEDC, IKEDC, AEDC, EKEDC, and other discos. Power Shield and bill payments work nationwide.",
  },
  {
    q: "How do I pay electricity bills with Eso Energy?",
    a: "Sign up at app.eso-energy.com, fund your wallet, enter your meter number, choose your amount, and receive your prepaid token instantly with a receipt. You can also enable Power Shield auto-buy so units are purchased for you at 5% remaining.",
  },
  {
    q: "Can Eso Energy monitor my solar inverter?",
    a: "Yes. Eso Energy provides live inverter telemetry — yield, efficiency, battery health, and alerts — so homes, estates, and businesses can monitor solar performance from one dashboard.",
  },
];

export const MARKETING_HEAD = seoHead({
  path: "/",
  title: MARKETING_TITLE,
  description: MARKETING_DESCRIPTION,
  graph: [
    organizationLd(),
    websiteLd(),
    softwareApplicationLd(),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/#webpage`,
      url: `${SITE_URL}/`,
      name: MARKETING_TITLE,
      description: MARKETING_DESCRIPTION,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
    },
    faqLd(MARKETING_FAQS, `${SITE_URL}/`),
  ],
});
