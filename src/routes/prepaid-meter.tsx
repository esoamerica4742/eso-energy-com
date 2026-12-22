import { createFileRoute } from "@tanstack/react-router";
import { Clock, History, Receipt, ShieldCheck, Wallet, Zap } from "lucide-react";
import {
  Breadcrumbs,
  CtaBand,
  FaqList,
  FeatureGrid,
  HeroCtas,
  RelatedPages,
  Section,
  SeoPageShell,
  Steps,
} from "@/components/marketing/SeoPage";
import {
  breadcrumbLd,
  faqLd,
  organizationLd,
  seoHead,
  SITE_URL,
  softwareApplicationLd,
  webPageLd,
  websiteLd,
  type Faq,
} from "@/lib/seo";

const PATH = "/prepaid-meter";
const TITLE = "Buy Prepaid Electricity Tokens Online in Nigeria | Eso Energy";
const DESCRIPTION =
  "Buy prepaid electricity tokens online in Nigeria with Eso Energy. Pay for EEDC, IKEDC, EKEDC, AEDC, IBEDC, PHED and other DisCos and get your token with a receipt.";

const DISCOS: [string, string][] = [
  ["EEDC", "Enugu Electricity Distribution Company"],
  ["IKEDC", "Ikeja Electric"],
  ["EKEDC", "Eko Electricity Distribution Company"],
  ["AEDC", "Abuja Electricity Distribution Company"],
  ["IBEDC", "Ibadan Electricity Distribution Company"],
  ["PHED", "Port Harcourt Electricity Distribution Company"],
  ["JED", "Jos Electricity Distribution Company"],
  ["KAEDCO", "Kaduna Electric"],
  ["KEDCO", "Kano Electricity Distribution Company"],
  ["YEDC", "Yola Electricity Distribution Company"],
  ["BEDC", "Benin Electricity Distribution Company"],
];

const FAQS: Faq[] = [
  {
    q: "How do I buy a prepaid electricity token online with Eso Energy?",
    a: "Sign in at app.eso-energy.com, fund your Eso Energy wallet, choose electricity, select your DisCo, enter your meter number, confirm the customer name shown, choose the amount and pay. Your prepaid token is delivered with a receipt you can view again later.",
  },
  {
    q: "Which Nigerian DisCos can I buy tokens for?",
    a: "Eso Energy supports prepaid meters across Nigeria, including EEDC, IKEDC, EKEDC, AEDC, IBEDC, PHED, JED, KAEDCO, KEDCO, YEDC and BEDC. The DisCos available to you are shown in the app when you choose electricity.",
  },
  {
    q: "What should I do if my meter rejects the token?",
    a: "First check that the meter number on your receipt matches the meter you are loading, and re-enter the 20-digit token slowly without spaces. If the meter shows a message such as 'reject' or asks for KCT tokens, the meter may need a key change; contact your DisCo. If you were charged but received no token, contact Eso Energy support with your receipt.",
  },
  {
    q: "Can I find a token I bought earlier?",
    a: "Yes. Every successful purchase is saved with its receipt in your Eso Energy transaction history, so you can look up the token again if you lose the message.",
  },
  {
    q: "Can Eso Energy buy electricity for me before my units finish?",
    a: "Yes, if you turn on Power Shield auto-buy. Power Shield warns you when your estimated remaining units are low and, if you opt in, automatically buys electricity from your wallet at the critical level.",
  },
  {
    q: "Who operates Eso Energy?",
    a: "Eso Energy is operated by ESO ENERGY TECH LIMITED (RC 9571469), founded by Precious Chinonso Onuorah and based in Onitsha, Anambra, Nigeria.",
  },
];

export const Route = createFileRoute("/prepaid-meter")({
  component: PrepaidMeterPage,
  head: () => {
    const url = `${SITE_URL}${PATH}`;
    return seoHead({
      path: PATH,
      title: TITLE,
      description: DESCRIPTION,
      graph: [
        organizationLd(),
        websiteLd(),
        webPageLd({ path: PATH, name: TITLE, description: DESCRIPTION }),
        softwareApplicationLd({
          name: "Eso Energy",
          description:
            "Buy prepaid electricity tokens online for Nigerian DisCos, keep receipts, and protect your meter with Power Shield.",
          featureList: [
            "Prepaid electricity token purchase",
            "Receipts and transaction history",
            "Wallet payments",
            "Power Shield low-unit alerts and auto-buy",
          ],
        }),
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Buy Prepaid Electricity Tokens", path: PATH },
        ]),
        faqLd(FAQS, url),
      ],
    });
  },
});

function PrepaidMeterPage() {
  return (
    <SeoPageShell current={PATH}>
      <section className="relative z-10 mx-auto max-w-7xl px-4 pb-14 pt-10 md:px-8 md:pb-20 md:pt-16">
        <Breadcrumbs label="Buy Prepaid Electricity Tokens" />
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="space-y-6">
            <span className="eso-pill">
              <span className="eso-live-dot" />
              Prepaid meter tokens · All major DisCos
            </span>
            <h1 className="max-w-xl text-[2.25rem] font-bold leading-[1.08] tracking-[-0.025em] text-white sm:text-5xl">
              Buy Prepaid Electricity Tokens{" "}
              <span className="bg-gradient-to-r from-[#FFD166] to-[#FFB800] bg-clip-text text-transparent">
                Online in Nigeria
              </span>
            </h1>
            <p className="max-w-xl text-base leading-[1.7] text-[color:var(--eso-text-2)] sm:text-lg">
              Recharge your prepaid meter from your phone without visiting a vendor. Eso Energy
              delivers your electricity token with a receipt, keeps every purchase in your history,
              and can warn you before your units run out.
            </p>
            <HeroCtas primary="Buy a token on Eso Energy" />
          </div>
          <div className="eso-card p-6 md:p-8">
            <p className="mb-5 font-mono text-[10px] uppercase tracking-[0.3em] text-[color:var(--eso-text-3)]">
              Supported DisCos
            </p>
            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {DISCOS.map(([code]) => (
                <li
                  key={code}
                  className="eso-inset px-2 py-3 text-center text-sm font-bold tracking-wide text-white"
                >
                  {code}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[13px] text-[color:var(--eso-text-3)]">
              Plus other DisCos across Nigeria.
            </p>
          </div>
        </div>
      </section>

      <Section
        alt
        eyebrow="How to recharge"
        title="How to buy a prepaid meter token online"
        intro={
          <p>Buying electricity on Eso Energy takes a few steps from your phone or computer.</p>
        }
      >
        <Steps
          items={[
            {
              title: "Sign in and fund your wallet",
              body: "Create an account or sign in at app.eso-energy.com, then fund your Eso Energy wallet.",
            },
            {
              title: "Enter your meter details",
              body: "Choose electricity, select your DisCo, and type your meter number exactly as printed on the meter.",
            },
            {
              title: "Confirm the name and amount",
              body: "Check that the customer name shown matches your meter, then choose how much electricity to buy.",
            },
            {
              title: "Get your token and receipt",
              body: "Your 20-digit token is delivered with a receipt and saved in your transaction history.",
            },
          ]}
        />
      </Section>

      <Section
        eyebrow="DisCo coverage"
        title="Prepaid tokens for Nigeria's major DisCos"
        intro={
          <p>
            Eso Energy is built for prepaid meters nationwide. These are the distribution companies
            customers commonly buy for:
          </p>
        }
      >
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DISCOS.map(([code, name]) => (
            <li key={code} className="eso-card flex items-center gap-4 px-5 py-4">
              <span className="w-[4.5rem] shrink-0 font-mono text-sm font-bold text-[color:var(--eso-gold-soft)]">
                {code}
              </span>
              <span className="text-sm text-[color:var(--eso-text-2)]">{name}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        alt
        eyebrow="Troubleshooting"
        title="Common prepaid token problems and how to fix them"
      >
        <FeatureGrid
          cols={2}
          items={[
            {
              Icon: Zap,
              title: "Meter says “Reject” or “Error”",
              body: "Check the meter number on your receipt matches the meter, then re-enter the full 20 digits slowly. Tokens only work on the meter they were bought for.",
            },
            {
              Icon: Clock,
              title: "Meter asks for KCT or shows “Old”",
              body: "Some meters need key change tokens (KCT 1 and KCT 2) from the DisCo before a new credit token is accepted. Contact your DisCo for the key change tokens.",
            },
            {
              Icon: Receipt,
              title: "Paid but no token received",
              body: "Open your Eso Energy transaction history to check the purchase status. If you were debited and no token was issued, contact support with the receipt reference.",
            },
            {
              Icon: History,
              title: "Lost your token",
              body: "Every successful purchase keeps its token and receipt in your Eso Energy history, so you can find it again later.",
            },
          ]}
        />
      </Section>

      <Section eyebrow="Why Eso Energy" title="More than a token vendor">
        <FeatureGrid
          items={[
            {
              Icon: Wallet,
              title: "Wallet payments",
              body: "Fund your Eso Energy wallet once and pay for electricity and other bills from your balance.",
            },
            {
              Icon: Receipt,
              title: "Receipts for every purchase",
              body: "Each token comes with a receipt, useful for tenants, landlords, estates and business records.",
            },
            {
              Icon: ShieldCheck,
              title: "Power Shield protection",
              body: "Turn on low-unit alerts and optional auto-buy so your meter does not run out unexpectedly.",
            },
          ]}
        />
      </Section>

      <FaqList faqs={FAQS} title="Prepaid electricity token FAQ" />
      <RelatedPages current={PATH} />
      <CtaBand
        title="Recharge your prepaid meter in minutes"
        body="Open Eso Energy, enter your meter number and get your electricity token with a receipt."
        cta="Buy a token on Eso Energy"
      />
    </SeoPageShell>
  );
}
