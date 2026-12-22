import { createAPIFileRoute } from "@tanstack/react-start/api";
import { handleMonitoringApiRequest } from "@/lib/monitoring-server/router";

export const APIRoute = createAPIFileRoute("/api/monitoring/$")({
  GET: ({ request }) => handleMonitoringApiRequest(request),
  POST: ({ request }) => handleMonitoringApiRequest(request),
  OPTIONS: ({ request }) => handleMonitoringApiRequest(request),
});
