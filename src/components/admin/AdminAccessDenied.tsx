import { Link } from "@tanstack/react-router";
import { ShieldOff } from "lucide-react";
import { EsoLogo } from "@/components/aura/EsoLogo";

export function AdminAccessDenied({ email }: { email: string | null }) {
  return (
    <div className="min-h-screen bg-[#080A0F] text-white flex items-center justify-center px-5">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#12141C] px-8 py-10 text-center">
        <EsoLogo size="md" variant="display" className="mx-auto" />
        <div className="mx-auto mt-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10">
          <ShieldOff className="h-7 w-7 text-red-400" />
        </div>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Access denied</h1>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          This console is restricted to Eso Energy administrators. No finance, wallet, or webhook
          data is available for this account
          {email ? ` (${email})` : ""}.
        </p>
        <div className="mt-8 flex flex-col gap-3">
          <Link
            to="/dashboard"
            className="rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-medium text-[#080C0C]"
          >
            Return to dashboard
          </Link>
          <Link
            to="/login"
            search={{ product: "esopay", next: "/admin" }}
            className="rounded-xl border border-white/10 px-4 py-3 text-sm font-medium text-white/80"
          >
            Sign in with a different account
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AdminSignInGate() {
  return (
    <div className="min-h-screen bg-[#080A0F] text-white flex items-center justify-center px-5">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#12141C] px-8 py-10 text-center">
        <EsoLogo size="md" variant="display" className="mx-auto" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Admin sign-in required</h1>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          Sign in with an administrator account to open the Eso Pay finance console.
        </p>
        <Link
          to="/login"
          search={{ product: "esopay", next: "/admin" }}
          className="mt-8 inline-flex w-full items-center justify-center rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-medium text-[#080C0C]"
        >
          Sign in
        </Link>
      </div>
    </div>
  );
}
