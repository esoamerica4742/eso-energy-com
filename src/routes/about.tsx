import { createFileRoute } from "@tanstack/react-router";
import { breadcrumbLd, organizationLd, seoHead, webPageLd, websiteLd } from "@/lib/seo";
import { LegalLayout, LegalSection } from "@/components/aura/LegalLayout";

export const Route = createFileRoute("/about")({
  component: AboutPage,
  head: () =>
    seoHead({
      path: "/about",
      title: "About Eso Energy | ESO ENERGY TECH LIMITED, Onitsha",
      description:
        "About Eso Energy (ESO ENERGY TECH LIMITED, RC 9571469), founded by Precious Chinonso Onuorah in Onitsha, Anambra: solar inverter monitoring, prepaid meter alerts and bill payments.",
      graph: [
        organizationLd(),
        websiteLd(),
        webPageLd({
          path: "/about",
          name: "About Eso Energy | ESO ENERGY TECH LIMITED, Onitsha",
          description:
            "About Eso Energy (ESO ENERGY TECH LIMITED, RC 9571469), founded by Precious Chinonso Onuorah in Onitsha, Anambra: solar inverter monitoring, prepaid meter alerts and bill payments.",
          type: "AboutPage",
        }),
        breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "About", path: "/about" },
        ]),
      ],
    }),
});

function AboutPage() {
  return (
    <LegalLayout eyebrow="About · Eso Energy" title="About Eso Energy" updated="June 2026">
      <p>
        Eso Energy was founded by Precious Chinonso Onuorah to solve blackouts and manual bill
        payments in Nigeria.
      </p>
      <LegalSection heading="What we do">
        <p>
          ESO ENERGY TECH LIMITED builds software for solar inverter monitoring, prepaid meter
          alerts, and instant utility bill payments — including Power Shield, which warns you at 10%
          and 5% remaining units and can auto-buy electricity before you lose power.
        </p>
      </LegalSection>
      <LegalSection heading="Leadership">
        <p>
          <strong>Precious Chinonso Onuorah</strong> is Founder &amp; CEO of Eso Energy, leading
          product and operations from Onitsha, Anambra, Nigeria.
        </p>
        <p>
          6 Uche Step by Step Street, off St. Christopher Road, Oyolu 33, Onitsha, Anambra, Nigeria.
        </p>
        <p>+234 806 867 0809 · info@eso-energy.com</p>
      </LegalSection>
    </LegalLayout>
  );
}
