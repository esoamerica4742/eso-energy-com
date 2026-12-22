import { createFileRoute, redirect } from "@tanstack/react-router";

/** Legacy device-link callback URL. Device linking now happens in the mobile app. */
export const Route = createFileRoute("/link-device/callback")({
  beforeLoad: () => {
    throw redirect({ to: "/monitor" });
  },
});
