import { createFileRoute } from "@tanstack/react-router";
import { Bell, Gauge, MessageCircle, Moon, Settings2, ShieldCheck } from "lucide-react";
import {
  Breadcrumbs,
  CheckList,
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

const PATH = "/power-shield";
const TITLE = "Power Shield: Low-Unit Alerts & Auto-Buy for Prepaid Meters | Eso Energy";
const DESCRIPTION =
  "Power Shield by Eso Energy tracks your prepaid meter balance in Nigeria, warns you at 10% and 5% remaining units, and can auto-buy electricity so you avoid unexpected blackouts.";

const FAQS: Faq[] = [
  {
    q: "What is Eso Energy Power Shield?",
    a: "Power Shield is Eso Energy's low-unit protection for prepaid electricity meters in Nigeria. It estimates how much of your last electricity purchase is left, warns you at 10% remaining, sends a critical alert at 5%, and can automatically buy electricity for you if you opt in.",
  },
  {
    q: "How does Power Shield know how many units I have left?",
    a: "Power Shield estimates the remaining units as a percentage of the units from your last electricity purchase, based on your usage pattern. For smart meters, live unit readings can be used where available. The estimate is shown in the app so you can see how it is trending.",
  },
  {
    q: "When will I receive alerts?",
    a: "You get an early warning when about 10% of your units remain, and a critical alert at about 5% remaining, so you have time to top up before the meter runs out.",
  },
  {
    q: "How does auto-buy work?",
    a: "Auto-buy is optional. If you turn it on, Power Shield buys electricity for your meter at the 5% critical level using your Eso Energy wallet balance, and saves the new token with a receipt. You can turn auto-buy off at any time in the app.",
  },
  {
    q: "Does Power Shield work with my DisCo?",
    a: "Power Shield is designed for prepaid meters across Nigeria, including EEDC, IKEDC, AEDC, EKEDC and other DisCos.",
  },
  {
    q: "What happens if my wallet is empty when auto-buy runs?",
    a: "Auto-buy needs enough wallet balance to buy electricity. Keep your wallet funded, and treat the 10% and 5% alerts as a reminder to top up your wallet.",
  },
];

export const Route = createFileRoute("/power-shield")({
  component: PowerShieldPage,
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
          name: "Eso Energy Power Shield",
          description:
            "Low-unit protection for Nigerian prepaid electricity meters: 10% and 5% alerts and optional auto-buy.",
          featureList: [
            "Estimated prepaid units remaining",
            "10% early warning alert",
            "5% critical alert",
            "Optional auto-buy at 5%",
          ],
        }),
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Power Shield", path: PATH },
        ]),
        faqLd(FAQS, url),
      ],
    });
  },
});

function PowerShieldPage() {
  return (
    <SeoPageShell current={PATH}>
      <section className="relative z-10 mx-auto max-w-7xl px-4 pb-14 pt-10 md:px-8 md:pb-20 md:pt-16">
        <Breadcrumbs label="Power Shield" />
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="space-y-6">
            <span className="eso-pill">
              <span className="eso-live-dot" />
              Flagship protection · Prepaid meters
            </span>
            <h1 className="max-w-xl text-[2.25rem] font-bold leading-[1.08] tracking-[-0.025em] text-white sm:text-5xl">
              Power Shield: Automatic Low-Unit Protection{" "}
              <span className="bg-gradient-to-r from-[#FFD166] to-[#FFB800] bg-clip-text text-transparent">
                &amp; Outage Prevention
              </span>
            </h1>
            <p className="max-w-xl text-base leading-[1.7] text-[color:var(--eso-text-2)] sm:text-lg">
              Running out of prepaid units at night is one of the most common surprise blackouts in
              Nigerian homes and shops. Power Shield watches your meter balance, warns you before
              units finish, and can buy electricity for you automatically.
            </p>
            <HeroCtas primary="Activate Power Shield" />
          </div>
          <div className="eso-card p-6 md:p-8">
            <p className="mb-5 font-mono text-[10px] uppercase tracking-[0.3em] text-[color:var(--eso-text-3)]">
              Protection levels
            </p>
            <ol className="space-y-3">
              {[
                ["10%", "Early warning", "Time to plan your next top-up."],
                ["5%", "Critical alert", "Your last call before units run out."],
                ["5%", "Optional auto-buy", "Electricity bought from your wallet if enabled."],
              ].map(([pct, t, d], i) => (
                <li key={t} className="eso-inset flex items-center gap-4 p-4">
                  <span
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-sm font-bold"
                    style={{
                      background: i === 0 ? "rgba(142,224,194,0.12)" : "rgba(255,184,0,0.12)",
                      color: i === 0 ? "var(--eso-mint)" : "var(--eso-gold-soft)",
                    }}
                  >
                    {pct}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-white">{t}</span>
                    <span className="block text-[13px] text-[color:var(--eso-text-2)]">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <Section
        alt
        eyebrow="How it protects you"
        title="Alerts and auto-buy before your token finishes"
      >
        <FeatureGrid
          items={[
            {
              Icon: Gauge,
              title: "Meter balance monitoring",
              body: "Power Shield estimates the units left from your last purchase as a percentage, so you can see how close you are to running out.",
            },
            {
              Icon: Bell,
              title: "10% early warning",
              body: "An early alert when about 10% of your units remain gives you time to top up on your own schedule.",
            },
            {
              Icon: MessageCircle,
              title: "5% critical alert",
              body: "A critical alert at about 5% remaining tells you the meter is close to cutting off, even if you have not opened the app.",
            },
            {
              Icon: Moon,
              title: "Optional auto-buy",
              body: "Turn on auto-buy and Power Shield purchases electricity from your wallet at the critical level, then saves the token and receipt.",
            },
            {
              Icon: Settings2,
              title: "You stay in control",
              body: "Auto-buy is opt-in. Choose your amount and switch it off whenever you like in the app.",
            },
            {
              Icon: ShieldCheck,
              title: "Works alongside payments",
              body: "Buy tokens manually any time from the same Eso Energy account, with receipts kept in your history.",
            },
          ]}
        />
      </Section>

      <Section alt={false} eyebrow="Setup" title="How to set up Power Shield">
        <Steps
          items={[
            {
              title: "Create your account",
              body: "Sign up at app.eso-energy.com and add your prepaid meter number and DisCo.",
            },
            {
              title: "Buy electricity as usual",
              body: "Purchase a token through Eso Energy so Power Shield can track the units from your purchase.",
            },
            {
              title: "Turn on alerts",
              body: "Keep the 10% and 5% alerts enabled so you are warned before units run low.",
            },
            {
              title: "Optionally enable auto-buy",
              body: "Fund your wallet and turn on auto-buy if you want electricity purchased automatically at 5%.",
            },
          ]}
        />
      </Section>

      <Section
        alt
        eyebrow="Who it helps"
        title="Built for homes, shops and estates"
        intro={
          <p>Power Shield is useful anywhere an unexpected meter cut-off causes real problems.</p>
        }
      >
        <CheckList
          items={[
            "Families who do not want lights and fans to go off at night",
            "Shops and businesses that rely on freezers, POS and Wi-Fi",
            "Landlords and estate managers tracking several meters",
            "Travellers and busy people who forget to check units",
            "Prepaid meter users across Nigerian DisCos",
            "Solar homes that also use prepaid grid supply",
          ]}
        />
      </Section>

      <FaqList faqs={FAQS} title="Power Shield FAQ" />
      <RelatedPages current={PATH} />
      <CtaBand
        title="Stop unexpected meter blackouts"
        body="Open Eso Energy to turn on Power Shield alerts and optional auto-buy for your prepaid meter."
        cta="Activate Power Shield"
      />
    </SeoPageShell>
  );
}
