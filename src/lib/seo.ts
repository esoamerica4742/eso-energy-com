/**
 * Technical SEO helpers for the public marketing site (eso-energy.com).
 * Builds canonical / Open Graph / Twitter meta and JSON-LD structured data.
 * Keep every claim factual — no invented ratings, reviews, or customer counts.
 */
import { COMPANY_LEGAL_NAME, COMPANY_RC_NUMBER } from "@/lib/company";

export const SITE_URL = "https://eso-energy.com";
export const SITE_NAME = "Eso Energy";
export const APP_URL = "https://app.eso-energy.com";
export const OG_IMAGE = `${SITE_URL}/og-image.png`;

export const ORG_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const APP_ID = `${SITE_URL}/#app`;

const ADDRESS = {
  "@type": "PostalAddress",
  streetAddress: "6 Uche Step by Step Street, off St. Christopher Road, Oyolu 33",
  addressLocality: "Onitsha",
  addressRegion: "Anambra",
  addressCountry: "NG",
};

export function organizationLd() {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE_NAME,
    legalName: COMPANY_LEGAL_NAME,
    url: `${SITE_URL}/`,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/icon-512.png`,
      width: 512,
      height: 512,
    },
    image: OG_IMAGE,
    identifier: {
      "@type": "PropertyValue",
      propertyID: "CAC RC Number",
      value: COMPANY_RC_NUMBER,
    },
    founder: { "@type": "Person", name: "Precious Chinonso Onuorah", jobTitle: "Founder & CEO" },
    foundingLocation: { "@type": "Place", address: ADDRESS },
    address: ADDRESS,
    email: "info@eso-energy.com",
    telephone: "+2348068670809",
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: "info@eso-energy.com",
      telephone: "+2348068670809",
      areaServed: "NG",
      availableLanguage: "English",
    },
    areaServed: { "@type": "Country", name: "Nigeria" },
  };
}

export function websiteLd() {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: `${SITE_URL}/`,
    name: SITE_NAME,
    alternateName: COMPANY_LEGAL_NAME,
    inLanguage: "en-NG",
    publisher: { "@id": ORG_ID },
  };
}

export function softwareApplicationLd(opts?: {
  name?: string;
  description?: string;
  featureList?: string[];
}) {
  return {
    "@type": "SoftwareApplication",
    "@id": APP_ID,
    name: opts?.name ?? "Eso Energy",
    url: APP_URL,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Android, Web",
    description:
      opts?.description ??
      "Eso Energy lets Nigerian households and businesses monitor solar inverters, buy prepaid electricity tokens, and use Power Shield low-unit alerts and auto-buy.",
    ...(opts?.featureList ? { featureList: opts.featureList } : {}),
    publisher: { "@id": ORG_ID },
    provider: { "@id": ORG_ID },
    countriesSupported: "NG",
  };
}

export type Faq = { q: string; a: string };

export function faqLd(faqs: Faq[], pageUrl: string) {
  return {
    "@type": "FAQPage",
    "@id": `${pageUrl}#faq`,
    mainEntity: faqs.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

export function webPageLd(opts: {
  path: string;
  name: string;
  description: string;
  type?: "WebPage" | "AboutPage";
}) {
  const url = `${SITE_URL}${opts.path}`;
  return {
    "@type": opts.type ?? "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: opts.name,
    description: opts.description,
    inLanguage: "en-NG",
    isPartOf: { "@id": WEBSITE_ID },
    about: { "@id": ORG_ID },
    primaryImageOfPage: { "@type": "ImageObject", url: OG_IMAGE },
  };
}

export function jsonLdScript(graph: Record<string, unknown>[]) {
  return {
    type: "application/ld+json",
    children: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(
      /</g,
      "\\u003c",
    ),
  };
}

export function seoHead(opts: {
  path: string;
  title: string;
  description: string;
  ogType?: "website" | "article";
  ogTitle?: string;
  graph: Record<string, unknown>[];
}) {
  const url = `${SITE_URL}${opts.path}`;
  const ogTitle = opts.ogTitle ?? opts.title;
  return {
    meta: [
      { title: opts.title },
      { name: "description", content: opts.description },
      { name: "robots", content: "index, follow, max-image-preview:large, max-snippet:-1" },
      { property: "og:title", content: ogTitle },
      { property: "og:description", content: opts.description },
      { property: "og:url", content: url },
      { property: "og:type", content: opts.ogType ?? "website" },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content: "Eso Energy — inverter monitoring, prepaid tokens and Power Shield in Nigeria",
      },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:locale", content: "en_NG" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: ogTitle },
      { name: "twitter:description", content: opts.description },
      { name: "twitter:image", content: OG_IMAGE },
    ],
    links: [{ rel: "canonical", href: url }],
    scripts: [jsonLdScript(opts.graph)],
  };
}
