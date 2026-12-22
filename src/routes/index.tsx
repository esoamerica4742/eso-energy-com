import { createFileRoute } from "@tanstack/react-router";
import SovereignLandingPage from "@/app/page";
import MarketingLanding from "@/components/marketing/MarketingLanding";
import { detectMarketingHost, MARKETING_HEAD } from "@/lib/marketingHost";

export const Route = createFileRoute("/")({
  loader: () => detectMarketingHost(),
  component: HomeRoute,
  head: ({ loaderData }) =>
    loaderData
      ? MARKETING_HEAD
      : {
          meta: [
            { title: "Eso Energy · Sovereign Infrastructure" },
            {
              name: "description",
              content:
                "Orchestrate solar, grid, and fuel assets in one place — built for African enterprises.",
            },
          ],
        },
});

function HomeRoute() {
  const marketing = Route.useLoaderData();
  return marketing ? <MarketingLanding /> : <SovereignLandingPage />;
}
