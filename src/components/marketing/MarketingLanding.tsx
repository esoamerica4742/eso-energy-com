import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useInView, useReducedMotion, type Variants } from "framer-motion";
import {
  Activity,
  ArrowRight,
  BatteryCharging,
  Bell,
  CheckCircle2,
  Cpu,
  Gauge,
  LineChart,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Plus,
  Receipt,
  ShieldCheck,
  Sun,
  Wallet,
  Zap,
} from "lucide-react";
import { COMPANY_LEGAL_NAME, COMPANY_RC_LABEL } from "@/lib/company";
import "./marketing.css";

const APP_LOGIN = "https://app.eso-energy.com/login";
const APP_SIGNUP = "https://app.eso-energy.com/login?mode=signup";

const EASE = [0.22, 1, 0.36, 1] as const;

function Reveal({
  children,
  delay = 0,
  y = 22,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const variants: Variants = {
    hidden: reduce ? { opacity: 1, y: 0 } : { opacity: 0, y },
    visible: { opacity: 1, y: 0, transition: { duration: 0.7, delay, ease: EASE } },
  };
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-60px" }}
      variants={variants}
    >
      {children}
    </motion.div>
  );
}

function useCountUp(target: number, active: boolean, decimals: number, duration = 1800) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (!active || reduce) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(2, -10 * p);
      setValue(p >= 1 ? target : target * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setValue(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, target, duration, reduce]);
  return value.toLocaleString("en-NG", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function Metric({
  label,
  target,
  decimals,
  unit,
  color,
  active,
}: {
  label: string;
  target: number;
  decimals: number;
  unit: string;
  color: string;
  active: boolean;
}) {
  const v = useCountUp(target, active, decimals);
  return (
    <div>
      <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[color:var(--eso-text-3)]">
        {label}
      </p>
      <p className="text-xl font-bold tracking-tight tabular-nums" style={{ color }}>
        {v}
        <span className="ml-1 text-[11px] font-medium text-[color:var(--eso-text-3)]">{unit}</span>
      </p>
    </div>
  );
}

function BrandLogo({ size = "nav" }: { size?: "nav" | "footer" }) {
  if (size === "footer") {
    return (
      <img
        src="/eso-wordmark.png"
        alt="Eso Energy"
        width={326}
        height={160}
        className="h-16 w-auto"
        loading="lazy"
        decoding="async"
      />
    );
  }
  return (
    <span className="flex items-center gap-2.5">
      <img
        src="/eso-icon.png"
        alt=""
        width={192}
        height={192}
        className="eso-logo-mark h-9 w-9"
        decoding="async"
      />
      <span className="leading-tight">
        <span className="block text-[14px] font-bold tracking-[0.14em] text-white">ESO ENERGY</span>
        <span className="block font-mono text-[9px] tracking-[0.28em] text-[color:var(--eso-text-3)]">
          TECH · LIMITED
        </span>
      </span>
    </span>
  );
}

function Header() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header className="eso-header" data-scrolled={scrolled}>
      <div className="mx-auto flex h-[4.25rem] max-w-7xl items-center justify-between gap-4 px-4 md:px-8">
        <a href="/" className="group flex shrink-0 items-center" aria-label="Eso Energy home">
          <BrandLogo />
        </a>
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          <a href="#power-shield" className="eso-navlink">
            Power Shield
          </a>
          <a href="#platform" className="eso-navlink">
            Platform
          </a>
          <a href="#faq" className="eso-navlink">
            FAQ
          </a>
          <a href="/inverter-monitoring" className="eso-navlink">
            Inverter Monitoring
          </a>
          <a href="/prepaid-meter" className="eso-navlink">
            Prepaid Tokens
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <a
            href={APP_LOGIN}
            className="eso-btn eso-btn-ghost hidden px-4 py-2 text-xs sm:inline-flex"
          >
            Sign In
          </a>
          <a href={APP_SIGNUP} className="eso-btn eso-btn-gold px-4 py-2.5 text-xs">
            Get Started <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
      </div>
    </header>
  );
}

function TelemetryPanel() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const wallet = useCountUp(184500, inView, 0, 2000);
  const bars = [42, 58, 50, 66, 60, 74, 68, 82, 76, 88, 80, 94];
  return (
    <div ref={ref} className="relative">
      <div className="eso-panel-glow" aria-hidden />
      <div className="eso-panel p-5 md:p-6">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-[color:var(--eso-text-3)]">
            Inverter · Live
          </span>
        </div>

        <div className="eso-inset mb-4 p-4">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[color:var(--eso-mint)]" aria-hidden />
              <span className="font-mono text-xs uppercase tracking-wider text-[color:var(--eso-text-2)]">
                Array Telemetry
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded border border-[rgba(142,224,194,0.35)] bg-[rgba(142,224,194,0.1)] px-2 py-0.5 font-mono text-[9px] font-semibold text-[color:var(--eso-mint)]">
              <span className="eso-live-dot" style={{ width: 6, height: 6 }} /> STREAMING
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Metric
              label="Yield"
              target={420.5}
              decimals={1}
              unit="kW"
              color="#fff"
              active={inView}
            />
            <Metric
              label="Efficiency"
              target={98.4}
              decimals={1}
              unit="%"
              color="var(--eso-mint)"
              active={inView}
            />
            <Metric
              label="Battery"
              target={87}
              decimals={0}
              unit="%"
              color="#fff"
              active={inView}
            />
          </div>
          <div className="relative mt-4">
            <svg
              viewBox="0 0 100 24"
              className="h-16 w-full"
              preserveAspectRatio="none"
              aria-hidden
            >
              <defs>
                <linearGradient id="esoChartFill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#8EE0C2" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#8EE0C2" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="esoChartStroke" x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0%" stopColor="#0A8A66" />
                  <stop offset="100%" stopColor="#8EE0C2" />
                </linearGradient>
              </defs>
              <path
                className="eso-chart-fill"
                d="M0,18 Q10,8 20,14 T40,12 T60,8 T80,10 T100,6 L100,24 L0,24 Z"
                fill="url(#esoChartFill)"
              />
              <path
                className="eso-chart-line"
                d="M0,18 Q10,8 20,14 T40,12 T60,8 T80,10 T100,6"
                fill="none"
                stroke="url(#esoChartStroke)"
                strokeWidth="1.6"
                pathLength={1}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
          <div className="mt-3 flex h-10 items-end gap-1.5" aria-hidden>
            {bars.map((h, i) => (
              <span
                key={i}
                className="eso-bar flex-1 rounded-sm"
                style={{
                  height: h + "%",
                  animationDelay: 0.6 + i * 0.06 + "s",
                  background:
                    i === bars.length - 1
                      ? "linear-gradient(180deg, #FFD166, #FFB800)"
                      : "linear-gradient(180deg, rgba(142,224,194,0.75), rgba(3,104,76,0.55))",
                }}
              />
            ))}
          </div>
        </div>

        <div className="eso-inset p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[color:var(--eso-gold)]" aria-hidden />
              <span className="font-mono text-xs uppercase tracking-wider text-[color:var(--eso-text-2)]">
                Wallet Balance
              </span>
            </div>
            <ShieldCheck className="h-4 w-4 text-[color:var(--eso-mint)]" aria-hidden />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold tracking-tight tabular-nums">
              ₦{wallet}
              <span className="text-sm text-[color:var(--eso-text-3)]">.00</span>
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[color:var(--eso-mint)]">
              +12.4% MoM
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Hero() {
  const reduce = useReducedMotion();
  return (
    <section className="relative z-10 mx-auto max-w-7xl px-4 pb-14 pt-12 md:px-8 md:pb-20 md:pt-20">
      <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <motion.div
          className="space-y-6"
          initial={reduce ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, ease: EASE }}
        >
          <span className="eso-pill">
            <span className="eso-live-dot" />
            Live Across Nigeria
          </span>
          <h1 className="max-w-xl text-[2.35rem] font-bold leading-[1.06] tracking-[-0.025em] text-white sm:text-5xl lg:text-[3.35rem]">
            Monitor Your Inverter. Pay Your Bills.{" "}
            <span className="bg-gradient-to-r from-[#FFD166] to-[#FFB800] bg-clip-text text-transparent">
              Never Blackout.
            </span>
          </h1>
          <p className="max-w-xl text-base leading-[1.7] text-[color:var(--eso-text-2)] sm:text-lg">
            Eso Energy watches your solar inverter and prepaid meter 24/7. Get a 10% in-app warning,
            5% WhatsApp critical alert, and optional auto-buy so you never lose power.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a href={APP_SIGNUP} className="eso-btn eso-btn-gold px-6 py-3.5 text-sm">
              Get Started Free <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <a href="#power-shield" className="eso-btn eso-btn-ghost px-6 py-3.5 text-sm">
              See Power Shield
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/[0.08] pt-6 text-[13px]">
            <span className="eso-trust">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[color:var(--eso-mint)]" aria-hidden />
              AES-256 encrypted
            </span>
            <span className="eso-trust">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[color:var(--eso-mint)]" aria-hidden />
              CBN-aligned payments
            </span>
            <span className="eso-trust">
              <Zap className="h-4 w-4 shrink-0 text-[color:var(--eso-gold)]" aria-hidden />
              All Discos supported
            </span>
          </div>
        </motion.div>
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 32, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.85, delay: 0.15, ease: EASE }}
        >
          <TelemetryPanel />
        </motion.div>
      </div>
    </section>
  );
}

const SHIELD_CARDS = [
  {
    Icon: Bell,
    title: "10% Early Warning",
    body: "Instant in-app ping the moment your meter hits 10%. No SMS spam. You get time to top up.",
  },
  {
    Icon: MessageCircle,
    title: "5% Critical Save",
    body: "WhatsApp message hits your phone at 5%, even when app is closed. This is your last chance before your light goes off.",
    featured: true,
  },
  {
    Icon: Moon,
    title: "Auto-Buy While You Sleep",
    body: "Turn it on once. We automatically buy ₦2,000, ₦5,000 or your custom amount at 5%. Your freezer, WiFi and customers never know your token finished.",
  },
];

function PowerShield() {
  return (
    <section
      id="power-shield"
      className="relative z-10 w-full border-y border-white/[0.07] bg-[linear-gradient(180deg,#0b120f,#0e1512)] py-16 md:py-20"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[rgba(255,184,0,0.45)] to-transparent"
        aria-hidden
      />
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <Reveal className="mx-auto max-w-3xl text-center">
          <p className="eso-eyebrow mb-4">Flagship protection</p>
          <h2 className="text-4xl font-bold leading-[1.08] tracking-[-0.02em] text-white sm:text-5xl">
            Power Shield
          </h2>
          <p className="eso-balance mx-auto mt-5 max-w-[620px] text-base leading-relaxed text-[color:var(--eso-text-2)] sm:text-lg">
            The only system in Nigeria that buys electricity units for you before your{"\u00a0"}
            token{"\u00a0"}finishes
          </p>
          <p className="mt-6 inline-block rounded-full border border-[rgba(255,184,0,0.45)] bg-[rgba(255,184,0,0.08)] px-4 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--eso-gold-soft)] sm:text-[11px] sm:tracking-[0.2em]">
            Live across Nigeria • All Discos supported
          </p>
        </Reveal>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {SHIELD_CARDS.map(({ Icon, title, body, featured }, i) => (
            <Reveal key={title} delay={i * 0.1}>
              <article
                className={
                  "eso-card eso-card-hover eso-card-gold h-full p-7 md:p-8 " +
                  (featured
                    ? "border-[rgba(255,184,0,0.32)] shadow-[0_0_60px_-20px_rgba(255,184,0,0.45)]"
                    : "")
                }
              >
                <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-[rgba(255,184,0,0.32)] bg-[rgba(255,184,0,0.1)]">
                  <Icon className="h-6 w-6 text-[color:var(--eso-gold)]" aria-hidden />
                </div>
                <h3 className="text-xl font-semibold tracking-tight text-white">{title}</h3>
                <p className="mt-3 text-[15px] leading-[1.65] text-[color:var(--eso-text-2)]">
                  {body}
                </p>
              </article>
            </Reveal>
          ))}
        </div>
        <Reveal>
          <ul className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row sm:flex-wrap sm:gap-x-10">
            {[
              "Works with all prepaid meters in Nigeria (EEDC, IKEDC, AEDC, EKEDC, etc.)",
              "You set the auto-buy limit",
              "Cancel anytime in app",
            ].map((t) => (
              <li
                key={t}
                className="flex items-center gap-2 text-sm text-[color:var(--eso-text-2)]"
              >
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[color:var(--eso-mint)]"
                  aria-hidden
                />
                <span>{t}</span>
              </li>
            ))}
          </ul>
          <div className="mt-10 text-center">
            <a href={APP_SIGNUP} className="eso-btn eso-btn-gold px-6 py-3.5 text-sm">
              Activate Power Shield Free <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <p className="mt-4 text-sm text-[color:var(--eso-text-3)]">
              First 3 auto-buys are free. No card needed to try.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function TrustStrip() {
  return (
    <section className="relative z-10 border-b border-white/[0.06] py-9">
      <div className="mx-auto max-w-7xl px-4 md:px-8">
        <p className="mb-5 text-center font-mono text-[10px] uppercase tracking-[0.32em] text-[color:var(--eso-text-3)]">
          Built on bank-grade infrastructure
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {[
            "Monnify payments",
            "NDPC registered",
            "TLS 1.3",
            "PCI-DSS processors",
            "24/7 monitoring",
          ].map((t) => (
            <span key={t} className="eso-chip">
              {t}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function SectionHead({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  return (
    <Reveal className="max-w-2xl">
      <p className="eso-eyebrow mb-3">{eyebrow}</p>
      <h2 className="text-3xl font-bold leading-[1.12] tracking-[-0.02em] text-white sm:text-4xl">
        {title}
      </h2>
      <p className="mt-4 text-base leading-relaxed text-[color:var(--eso-text-2)]">{body}</p>
    </Reveal>
  );
}

function Platform() {
  const modules = [
    {
      Icon: Sun,
      accent: "var(--eso-mint)",
      glow: "rgba(10,138,102,0.55)",
      eyebrow: "Real-time telemetry",
      title: "Eso Inverter Monitoring",
      body: "Live yield, efficiency, battery health, thermal load and per-string diagnostics across every site in your fleet.",
      items: [
        [Gauge, "Per-string monitoring"],
        [BatteryCharging, "Battery lifespan guard"],
        [Activity, "Thermal alerts"],
      ] as const,
    },
    {
      Icon: Receipt,
      accent: "var(--eso-gold)",
      glow: "rgba(255,184,0,0.4)",
      eyebrow: "Utility payments",
      title: "Eso Pay Bills",
      body: "Pay electricity, water, and government utility bills with instant tokens, audit-grade receipts, and zero hidden fees.",
      items: [
        [Zap, "Instant token delivery"],
        [Receipt, "Verified receipts"],
        [Wallet, "Wallet auto-reload"],
      ] as const,
    },
  ];
  return (
    <section id="platform" className="relative z-10 mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-20">
      <SectionHead
        eyebrow="The Dashboard"
        title="Two modules. One transparent platform."
        body="Monitor your inverters and pay every bill from a single secure account — built for homes, estates, and businesses."
      />
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {modules.map((m, i) => (
          <Reveal key={m.title} delay={i * 0.1}>
            <div className="eso-card eso-card-hover group h-full overflow-hidden p-7 md:p-9">
              <div
                className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full opacity-25 blur-3xl transition group-hover:opacity-45"
                style={{ background: m.glow }}
                aria-hidden
              />
              <div className="relative">
                <div
                  className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl border"
                  style={{
                    borderColor: "rgba(255,255,255,0.14)",
                    background: "rgba(255,255,255,0.04)",
                  }}
                >
                  <m.Icon className="h-5 w-5" style={{ color: m.accent }} aria-hidden />
                </div>
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.28em] text-[color:var(--eso-text-3)]">
                  {m.eyebrow}
                </p>
                <h3 className="mb-3 text-2xl font-bold tracking-tight text-white">{m.title}</h3>
                <p className="mb-5 text-[15px] leading-relaxed text-[color:var(--eso-text-2)]">
                  {m.body}
                </p>
                <ul className="space-y-2.5">
                  {m.items.map(([Icon, label]) => (
                    <li
                      key={label}
                      className="flex items-center gap-2 text-sm text-[color:var(--eso-text-2)]"
                    >
                      <CheckCircle2 className="h-4 w-4 text-[color:var(--eso-mint)]" aria-hidden />
                      {label}
                    </li>
                  ))}
                </ul>
                <a
                  href={APP_SIGNUP}
                  className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold transition-[gap] hover:gap-2.5"
                  style={{ color: m.accent }}
                >
                  Open in app <ArrowRight className="h-4 w-4" aria-hidden />
                </a>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  {
    n: "01",
    Icon: ShieldCheck,
    title: "Verify & Onboard",
    body: "Create your account with corporate or personal credentials. Identity-verified through licensed KYC partners.",
  },
  {
    n: "02",
    Icon: Cpu,
    title: "Connect Your Assets",
    body: "Pair inverters, meters, and bank wallets. We never resell your data — telemetry stays in your tenant.",
  },
  {
    n: "03",
    Icon: LineChart,
    title: "Pay & Monitor",
    body: "Settle utility bills instantly and watch energy flow in real time. Every transaction issues an audit receipt.",
  },
];

function HowItWorks() {
  return (
    <section id="how" className="relative z-10 mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-20">
      <SectionHead
        eyebrow="How it works"
        title="Up and running in minutes."
        body="No gatekeeping. Every fee, flow, and partner is published — for you and regulators alike."
      />
      <div className="relative mt-10 grid gap-6 md:grid-cols-3">
        <div
          className="pointer-events-none absolute left-[16.5%] right-[16.5%] top-9 hidden h-px md:block"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(255,184,0,0.35), transparent)",
          }}
          aria-hidden
        />
        {STEPS.map((s, i) => (
          <Reveal key={s.n} delay={i * 0.1}>
            <div className="eso-card eso-card-hover h-full p-7">
              <div className="mb-4 flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-lg border border-[rgba(255,184,0,0.35)] bg-[rgba(255,184,0,0.12)] text-xs font-bold text-[color:var(--eso-gold-soft)]">
                  {s.n}
                </span>
                <s.Icon className="h-5 w-5 text-[color:var(--eso-mint)]" aria-hidden />
              </div>
              <h3 className="mb-2 text-lg font-bold tracking-tight text-white">{s.title}</h3>
              <p className="text-sm leading-relaxed text-[color:var(--eso-text-2)]">{s.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

const LEDGER = [
  ["Electricity Token", "2 min ago", "EKEDC · 0413-XXXX", "₦25,000", "Delivered"],
  ["Inverter Sync", "12 min ago", "Site · Lekki Phase 1", "—", "Healthy"],
  ["Wallet Top-up", "1 hr ago", "Moniepoint · ****91", "₦150,000", "Settled"],
  ["Water Bill", "Yesterday", "LSWC · Acct 88123", "₦8,400", "Delivered"],
];

function History() {
  return (
    <section className="relative z-10 mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-20">
      <SectionHead
        eyebrow="Transaction history"
        title="Every move, on the record."
        body="A glance-friendly ledger your finance team and regulators will both trust."
      />
      <Reveal className="mt-10">
        <div className="eso-card overflow-hidden">
          <div className="hidden grid-cols-12 gap-4 border-b border-white/[0.08] px-6 py-3 font-mono text-[10px] uppercase tracking-[0.24em] text-[color:var(--eso-text-3)] md:grid">
            <div className="col-span-4">Type</div>
            <div className="col-span-4">Reference</div>
            <div className="col-span-2">Amount</div>
            <div className="col-span-2 text-right">Status</div>
          </div>
          {LEDGER.map(([type, when, ref, amount, status]) => (
            <div
              key={type}
              className="grid grid-cols-2 gap-x-4 gap-y-1 border-b border-white/[0.06] px-5 py-4 transition last:border-b-0 hover:bg-white/[0.03] md:grid-cols-12 md:px-6"
            >
              <div className="md:col-span-4">
                <p className="text-sm font-semibold text-white">{type}</p>
                <p className="mt-0.5 font-mono text-[11px] text-[color:var(--eso-text-3)]">
                  {when}
                </p>
              </div>
              <div className="text-right md:col-span-4 md:text-left">
                <p className="font-mono text-xs text-[color:var(--eso-text-2)]">{ref}</p>
              </div>
              <div className="font-mono text-sm font-semibold text-white md:col-span-2">
                {amount}
              </div>
              <div className="text-right md:col-span-2">
                <span className="inline-flex items-center gap-1 rounded border border-[rgba(142,224,194,0.35)] bg-[rgba(142,224,194,0.1)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[color:var(--eso-mint)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--eso-mint)]" />
                  {status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  );
}

const FAQS = [
  [
    "What is Eso Energy?",
    "Eso Energy (ESO ENERGY TECH LIMITED) is a Nigerian energy and fintech platform founded by Precious Chinonso Onuorah. It lets you monitor solar inverters in real time, pay electricity and utility bills, and use Power Shield to get low-token alerts and optional auto-buy before your prepaid meter runs out.",
  ],
  [
    "What is Eso Energy Power Shield?",
    "Power Shield is Eso Energy's blackout protection for prepaid electricity meters in Nigeria. You get an in-app warning at 10% remaining units, a WhatsApp alert at 5%, and optional auto-buy that purchases electricity units automatically before your token finishes.",
  ],
  [
    "Who founded Eso Energy?",
    "Eso Energy was founded by Precious Chinonso Onuorah, Founder & CEO of ESO ENERGY TECH LIMITED, based in Onitsha, Anambra, Nigeria.",
  ],
  [
    "Does Eso Energy work with my disco in Nigeria?",
    "Yes. Eso Energy supports prepaid meters across Nigeria including EEDC, IKEDC, AEDC, EKEDC, and other discos. Power Shield and bill payments work nationwide.",
  ],
  [
    "How do I pay electricity bills with Eso Energy?",
    "Sign up at app.eso-energy.com, fund your wallet, enter your meter number, choose your amount, and receive your prepaid token instantly with a receipt. You can also enable Power Shield auto-buy so units are purchased for you at 5% remaining.",
  ],
  [
    "Can Eso Energy monitor my solar inverter?",
    "Yes. Eso Energy provides live inverter telemetry — yield, efficiency, battery health, and alerts — so homes, estates, and businesses can monitor solar performance from one dashboard.",
  ],
];

function Faq() {
  return (
    <section id="faq" className="relative z-10 mx-auto max-w-3xl px-4 py-16 md:px-8 md:py-20">
      <SectionHead
        eyebrow="FAQ"
        title="Questions about Eso Energy"
        body="Clear answers for customers, search engines, and anyone researching Power Shield or inverter monitoring in Nigeria."
      />
      <div className="mt-10 space-y-4">
        {FAQS.map(([q, a], i) => (
          <Reveal key={q} delay={Math.min(i, 3) * 0.05} y={14}>
            <details className="eso-card eso-faq group">
              <summary className="flex cursor-pointer items-center justify-between gap-4 px-6 py-5 text-base font-semibold text-white">
                {q}
                <Plus
                  className="eso-faq-icon h-4 w-4 shrink-0 text-[color:var(--eso-gold)]"
                  aria-hidden
                />
              </summary>
              <p className="border-t border-white/[0.08] px-6 pb-5 pt-4 text-[15px] leading-relaxed text-[color:var(--eso-text-2)]">
                {a}
              </p>
            </details>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-6 md:px-8 md:pb-20">
      <Reveal>
        <div
          className="relative overflow-hidden rounded-[1.75rem] border border-[rgba(255,184,0,0.22)] px-6 py-12 text-center md:px-12 md:py-16"
          style={{
            background:
              "radial-gradient(ellipse 80% 70% at 50% 0%, rgba(255,184,0,0.14), transparent 60%), radial-gradient(ellipse 60% 60% at 50% 110%, rgba(10,138,102,0.35), transparent 65%), linear-gradient(180deg, #17211c, #0e1512)",
          }}
        >
          <img
            src="/eso-icon.png"
            alt=""
            width={192}
            height={192}
            className="eso-logo-mark mx-auto mb-6 h-14 w-14"
            loading="lazy"
          />
          <p className="eso-eyebrow">Start free today</p>
          <h2 className="mx-auto mt-4 max-w-2xl text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
            Ready to monitor smarter and never lose power again?
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-base text-[color:var(--eso-text-2)]">
            Join households and businesses across Nigeria using Eso Energy for inverter
            intelligence, bill payments, and Power Shield protection.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a href={APP_SIGNUP} className="eso-btn eso-btn-gold px-6 py-3.5 text-sm">
              Create free account <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <a href="#power-shield" className="eso-btn eso-btn-ghost px-6 py-3.5 text-sm">
              Explore Power Shield
            </a>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="relative z-10 border-t border-white/[0.07] bg-[rgba(0,0,0,0.3)]">
      <div className="mx-auto max-w-7xl px-4 py-14 md:px-8">
        <div className="grid gap-12 md:grid-cols-4">
          <div className="space-y-5 md:col-span-2">
            <div className="flex items-center gap-4">
              <BrandLogo size="footer" />
              <div className="leading-tight">
                <p className="text-[13px] font-bold tracking-[0.16em] text-white">
                  {COMPANY_LEGAL_NAME}
                </p>
                <p className="mt-1 font-mono text-[10px] tracking-[0.26em] text-[color:var(--eso-text-3)]">
                  {COMPANY_RC_LABEL}
                </p>
              </div>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[color:var(--eso-text-2)]">
              Nigeria&apos;s platform for solar inverter monitoring, prepaid meter alerts, and
              instant utility payments — founded by Precious Chinonso Onuorah.
            </p>
            <div className="space-y-2.5 text-sm">
              <p className="flex items-start gap-2 text-[color:var(--eso-text-2)]">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--eso-gold)]"
                  aria-hidden
                />
                6 Uche Step by Step Street, off St. Christopher Road, Oyolu 33, Onitsha, Anambra,
                Nigeria.
              </p>
              <p className="flex items-center gap-2 text-[color:var(--eso-text-2)]">
                <Phone className="h-4 w-4 shrink-0 text-[color:var(--eso-gold)]" aria-hidden />
                <a href="tel:+2348068670809" className="transition hover:text-white">
                  +234 806 867 0809
                </a>
              </p>
              <p className="flex items-center gap-2 text-[color:var(--eso-text-2)]">
                <Mail className="h-4 w-4 shrink-0 text-[color:var(--eso-gold)]" aria-hidden />
                <a href="mailto:info@eso-energy.com" className="transition hover:text-white">
                  info@eso-energy.com
                </a>
              </p>
            </div>
          </div>
          <div>
            <p className="mb-4 font-mono text-[10px] uppercase tracking-[0.28em] text-[color:var(--eso-text-3)]">
              Platform
            </p>
            <ul className="space-y-2.5 text-sm text-[color:var(--eso-text-2)]">
              <li>
                <a className="transition hover:text-white" href="/power-shield">
                  Power Shield
                </a>
              </li>
              <li>
                <a className="transition hover:text-white" href="/inverter-monitoring">
                  Inverter Monitoring
                </a>
              </li>
              <li>
                <a className="transition hover:text-white" href="/prepaid-meter">
                  Buy Prepaid Tokens
                </a>
              </li>
              <li>
                <a className="transition hover:text-white" href={APP_LOGIN}>
                  Pay Bills
                </a>
              </li>
              <li>
                <a className="transition hover:text-white" href="#how">
                  How it works
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="mb-4 font-mono text-[10px] uppercase tracking-[0.28em] text-[color:var(--eso-text-3)]">
              Legal
            </p>
            <ul className="space-y-2.5 text-sm text-[color:var(--eso-text-2)]">
              <li>
                <a href="/about" className="transition hover:text-white">
                  About
                </a>
              </li>
              <li>
                <a href="/terms" className="transition hover:text-white">
                  Terms of Service
                </a>
              </li>
              <li>
                <a href="/privacy" className="transition hover:text-white">
                  Privacy Policy
                </a>
              </li>
              <li>
                <a href="/refunds" className="transition hover:text-white">
                  Refund / Cancellation
                </a>
              </li>
              <li>
                <a href="/compliance" className="transition hover:text-white">
                  Compliance
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-white/[0.07] pt-6 font-mono text-[11px] tracking-wider text-[color:var(--eso-text-3)] md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} ESO ENERGY TECH LIMITED. Founded by Precious Chinonso
            Onuorah
          </p>
          <p className="uppercase">Operated from Onitsha, Anambra · Nigeria</p>
        </div>
      </div>
    </footer>
  );
}

export default function MarketingLanding() {
  return (
    <div className="eso-site relative min-h-screen w-full scroll-smooth overflow-x-clip antialiased">
      <div className="eso-ambient" aria-hidden>
        <div className="eso-orb eso-orb-green" />
        <div className="eso-orb eso-orb-gold" />
        <div className="eso-orb eso-orb-emerald" />
      </div>
      <Header />
      <main>
        <Hero />
        <PowerShield />
        <TrustStrip />
        <Platform />
        <HowItWorks />
        <History />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
}
