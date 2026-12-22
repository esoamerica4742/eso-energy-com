import { createFileRoute, Link } from "@tanstack/react-router";
import { Smartphone, Sun, Zap } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { useMonitoringDevices } from "@/hooks/useMonitoringDevices";

export const Route = createFileRoute("/link-device")({
  component: LinkDevicePage,
});

const STEPS = [
  { icon: Smartphone, text: "Open the Eso Energy mobile app and sign in" },
  { icon: Sun, text: "Connect your Solarman account and pick your plant" },
  { icon: Zap, text: "Live power data appears on your dashboard" },
];

function LinkDevicePage() {
  const { data: devices = [] } = useMonitoringDevices();

  return (
    <DashboardShell title="Connect device" subtitle="Inverter monitoring">
      <div className="max-w-xl space-y-6">
        <p className="text-zinc-400">
          Inverter linking is done in the Eso Energy mobile app through Solarman (Solarman Smart and
          Solarman Business). Devices you connect there show up here automatically.
        </p>

        <ul className="space-y-3">
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            return (
              <li key={i} className="glass-card flex items-center gap-3 p-4">
                <span className="h-9 w-9 rounded-lg bg-blue-500/10 grid place-items-center">
                  <Icon className="h-4 w-4 text-blue-400" />
                </span>
                <span className="text-sm text-zinc-200">{step.text}</span>
              </li>
            );
          })}
        </ul>

        {devices.length > 0 ? (
          <p className="text-sm text-emerald-400">
            {devices.length} device{devices.length === 1 ? "" : "s"} connected
          </p>
        ) : null}

        <Link to="/dashboard" className="inline-block text-sm text-[#E8D5A3] hover:underline">
          Back to dashboard
        </Link>
      </div>
    </DashboardShell>
  );
}
