import { createFileRoute } from "@tanstack/react-router";
import { Activity, BatteryCharging, Bell, Gauge, Plug, Sun, Wifi } from "lucide-react";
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

const PATH = "/inverter-monitoring";
const TITLE = "Solar Inverter Monitoring App in Nigeria | Eso Energy";
const DESCRIPTION =
  "Monitor your solar inverter in Nigeria with Eso Energy: battery state of charge, load, solar yield and grid status in one app, with alerts when your system needs attention.";

const FAQS: Faq[] = [
  {
    q: "What is a solar inverter monitoring app?",
    a: "It is an app that reads live data from your solar inverter — such as battery state of charge, the load your home or business is drawing, solar panel yield and whether you are on grid, battery or solar — and shows it on your phone or computer, with alerts when something changes.",
  },
  {
    q: "Which inverter brands can Eso Energy monitor?",
    a: "Eso Energy connects inverters through Solarman (Solarman Smart and Solarman Business), which is used by brands such as Deye and Sofar, and through Enode, which links devices by signing in with your inverter vendor account. Many inverters sold in Nigeria by brands such as Felicity, Growatt, Must and Luminous ship with a Wi-Fi monitoring dongle and app; whether a specific model can be linked depends on the monitoring platform it reports to, so check in the Eso Energy app or contact us before relying on it.",
  },
  {
    q: "What can I see on the Eso Energy monitoring dashboard?",
    a: "The dashboard shows live inverter telemetry including solar yield, efficiency and battery level, plus battery health and thermal alerts, so you can see how your solar system is performing from one place.",
  },
  {
    q: "Will I get an alert if my inverter goes offline or has a fault?",
    a: "Eso Energy includes thermal alerts and battery lifespan monitoring, and shows the latest synced status of each linked device. Data is synced from the inverter's monitoring platform, so readings reflect the most recent successful sync.",
  },
  {
    q: "Can I monitor more than one inverter or site?",
    a: "Yes. Eso Energy is built for homes, estates and businesses, and linked inverters are organised by site so you can review each one from a single account.",
  },
  {
    q: "Is my inverter login safe with Eso Energy?",
    a: "Monitoring credentials are handled on Eso Energy's servers, not stored in the mobile app, and connections use encrypted transport. Eso Energy is operated by ESO ENERGY TECH LIMITED (RC 9571469), Onitsha, Anambra, Nigeria.",
  },
];

export const Route = createFileRoute("/inverter-monitoring")({
  component: InverterMonitoringPage,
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
          name: "Eso Energy Inverter Monitoring",
          description:
            "Solar inverter monitoring for Nigeria: live solar yield, efficiency, battery level, battery health and thermal alerts.",
          featureList: [
            "Live solar yield and efficiency",
            "Battery state of charge and battery health",
            "Thermal alerts",
            "Multi-site monitoring",
            "Solarman and Enode inverter linking",
          ],
        }),
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Solar Inverter Monitoring", path: PATH },
        ]),
        faqLd(FAQS, url),
      ],
    });
  },
});

function InverterMonitoringPage() {
  return (
    <SeoPageShell current={PATH}>
      <section className="relative z-10 mx-auto max-w-7xl px-4 pb-14 pt-10 md:px-8 md:pb-20 md:pt-16">
        <Breadcrumbs label="Solar Inverter Monitoring" />
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="space-y-6">
            <span className="eso-pill">
              <span className="eso-live-dot" />
              Inverter monitoring · Nigeria
            </span>
            <h1 className="max-w-xl text-[2.25rem] font-bold leading-[1.08] tracking-[-0.025em] text-white sm:text-5xl">
              Solar Inverter Monitoring App{" "}
              <span className="bg-gradient-to-r from-[#FFD166] to-[#FFB800] bg-clip-text text-transparent">
                in Nigeria
              </span>
            </h1>
            <p className="max-w-xl text-base leading-[1.7] text-[color:var(--eso-text-2)] sm:text-lg">
              See what your solar system is doing right now — battery state of charge, household or
              business load, solar yield and power source — from your phone. Eso Energy brings
              inverter monitoring, prepaid electricity and Power Shield together in one account.
            </p>
            <HeroCtas primary="Open the Eso Energy app" />
          </div>
          <div className="eso-card p-6 md:p-8">
            <p className="mb-5 font-mono text-[10px] uppercase tracking-[0.3em] text-[color:var(--eso-text-3)]">
              What monitoring shows you
            </p>
            <dl className="grid grid-cols-2 gap-4">
              {[
                ["Battery SOC", "How full your battery bank is"],
                ["Load", "Power your appliances are drawing"],
                ["Solar yield", "Energy your panels are producing"],
                ["Power source", "Solar, battery or grid supply"],
              ].map(([k, v]) => (
                <div key={k} className="eso-inset p-4">
                  <dt className="text-sm font-semibold text-[color:var(--eso-gold-soft)]">{k}</dt>
                  <dd className="mt-1 text-[13px] leading-relaxed text-[color:var(--eso-text-2)]">
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <Section
        alt
        eyebrow="Live telemetry"
        title="Know your inverter before it surprises you"
        intro={
          <p>
            Guessing from blinking lights on the inverter is slow. Live monitoring shows trends, so
            you can spot a battery that drains too fast, panels that underperform, or a system
            running hot.
          </p>
        }
      >
        <FeatureGrid
          items={[
            {
              Icon: BatteryCharging,
              title: "Battery state of charge",
              body: "Track battery level and battery health over time so you know how much backup you really have for the night.",
            },
            {
              Icon: Gauge,
              title: "Load and consumption",
              body: "See how much power your home, shop or office is drawing and which habits drain the battery fastest.",
            },
            {
              Icon: Sun,
              title: "Solar yield",
              body: "Follow how much energy your panels produce through the day and notice when yield drops because of dust, shading or faults.",
            },
            {
              Icon: Plug,
              title: "Grid and power source",
              body: "Understand when your system is running on solar, battery or grid supply, and plan around outages.",
            },
            {
              Icon: Activity,
              title: "Thermal alerts",
              body: "Get alerted when the system runs hot, helping you protect the inverter and batteries from heat stress.",
            },
            {
              Icon: Wifi,
              title: "One dashboard, every site",
              body: "Review linked inverters by site from one account — useful for estates, shops and businesses with several systems.",
            },
          ]}
        />
      </Section>

      <Section
        eyebrow="Compatibility"
        title="Compatible inverter brands and platforms"
        intro={
          <p>
            Eso Energy links inverters through <strong className="text-white">Solarman</strong>{" "}
            (Solarman Smart and Solarman Business), used by brands such as Deye and Sofar, and
            through <strong className="text-white">Enode</strong>, which connects devices by
            authorising with your inverter vendor. Many inverters popular in Nigeria — including
            Felicity, Growatt, Must and Luminous — come with their own Wi-Fi dongle and monitoring
            app. Whether your exact model can be linked depends on the platform it reports to.
          </p>
        }
      >
        <div className="flex flex-wrap gap-3">
          {["Deye", "Sofar", "Felicity", "Growatt", "Must", "Luminous", "Solarman", "Enode"].map(
            (b) => (
              <span key={b} className="eso-chip">
                {b}
              </span>
            ),
          )}
        </div>
        <p className="mt-6 max-w-3xl text-sm leading-relaxed text-[color:var(--eso-text-3)]">
          Not sure about your inverter? Email{" "}
          <a
            href="mailto:info@eso-energy.com"
            className="text-[color:var(--eso-gold-soft)] underline"
          >
            info@eso-energy.com
          </a>{" "}
          with the brand and model and we will tell you whether it can be connected.
        </p>
      </Section>

      <Section alt eyebrow="Setup" title="How to start monitoring your inverter">
        <Steps
          items={[
            {
              title: "Create your account",
              body: "Sign up free at app.eso-energy.com and set up your profile.",
            },
            {
              title: "Link your inverter",
              body: "Connect through Solarman with your Solarman account, or through Enode with your inverter vendor login.",
            },
            {
              title: "Watch live data",
              body: "Open the dashboard to see yield, efficiency, battery level and alerts for each linked site.",
            },
            {
              title: "Add bill protection",
              body: "Pair monitoring with prepaid token purchases and Power Shield so your meter never runs out unnoticed.",
            },
          ]}
        />
      </Section>

      <Section
        eyebrow="Why Eso Energy"
        title="Monitoring plus payments in one place"
        intro={
          <p>
            Most monitoring apps stop at the inverter. Eso Energy also lets you buy prepaid
            electricity tokens and use Power Shield, so your solar system and your prepaid meter are
            managed from the same account.
          </p>
        }
      >
        <CheckList
          items={[
            "Live inverter telemetry: yield, efficiency and battery level",
            "Battery health and thermal alerts",
            "Prepaid electricity token purchases with receipts",
            "Power Shield low-unit alerts and optional auto-buy",
            "Built by ESO ENERGY TECH LIMITED, RC 9571469, Onitsha",
            "Support by email and phone from our Nigerian team",
          ]}
        />
        <p className="mt-8 flex items-center gap-2 text-sm text-[color:var(--eso-text-2)]">
          <Bell className="h-4 w-4 text-[color:var(--eso-gold)]" aria-hidden />
          Also see{" "}
          <a href="/power-shield" className="text-[color:var(--eso-gold-soft)] underline">
            Power Shield low-unit protection
          </a>{" "}
          and{" "}
          <a href="/prepaid-meter" className="text-[color:var(--eso-gold-soft)] underline">
            buying prepaid tokens online
          </a>
          .
        </p>
      </Section>

      <FaqList faqs={FAQS} title="Solar inverter monitoring FAQ" />
      <RelatedPages current={PATH} />
      <CtaBand
        title="Start monitoring your solar inverter today"
        body="Create a free Eso Energy account and link your inverter to see live battery, load and solar data."
        cta="Open the Eso Energy app"
      />
    </SeoPageShell>
  );
}
