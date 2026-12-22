import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { ArrowRight, CheckCircle2, Mail, MapPin, Phone, Plus } from "lucide-react";
import { COMPANY_LEGAL_NAME, COMPANY_RC_LABEL } from "@/lib/company";
import { APP_URL, type Faq } from "@/lib/seo";
import "./marketing.css";

const EASE = [0.22, 1, 0.36, 1] as const;
const APP_SIGNUP = `${APP_URL}/login?mode=signup`;
const APP_LOGIN = `${APP_URL}/login`;

export const SEO_PAGES = [
  { path: "/inverter-monitoring", label: "Solar Inverter Monitoring" },
  { path: "/prepaid-meter", label: "Buy Prepaid Electricity Tokens" },
  { path: "/power-shield", label: "Power Shield Low-Unit Protection" },
] as const;

export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const variants: Variants = {
    hidden: reduce ? { opacity: 1, y: 0 } : { opacity: 0, y: 22 },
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

function BrandLogo({ footer = false }: { footer?: boolean }) {
  if (footer) {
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

function Header({ current }: { current: string }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const short = ["Inverter Monitoring", "Prepaid Tokens", "Power Shield"];
  return (
    <header className="eso-header" data-scrolled={scrolled}>
      <div className="mx-auto flex h-[4.25rem] max-w-7xl items-center justify-between gap-4 px-4 md:px-8">
        <a href="/" className="group flex shrink-0 items-center" aria-label="Eso Energy home">
          <BrandLogo />
        </a>
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {SEO_PAGES.map((p, i) => (
            <a
              key={p.path}
              href={p.path}
              className="eso-navlink"
              aria-current={p.path === current ? "page" : undefined}
              style={p.path === current ? { color: "#fff" } : undefined}
            >
              {short[i]}
            </a>
          ))}
          <a href="/about" className="eso-navlink">
            About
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

function Footer() {
  return (
    <footer className="relative z-10 border-t border-white/[0.07] bg-[rgba(0,0,0,0.3)]">
      <div className="mx-auto max-w-7xl px-4 py-14 md:px-8">
        <div className="grid gap-12 md:grid-cols-4">
          <div className="space-y-5 md:col-span-2">
            <div className="flex items-center gap-4">
              <BrandLogo footer />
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
              Solutions
            </p>
            <ul className="space-y-2.5 text-sm text-[color:var(--eso-text-2)]">
              {SEO_PAGES.map((p) => (
                <li key={p.path}>
                  <a className="transition hover:text-white" href={p.path}>
                    {p.label}
                  </a>
                </li>
              ))}
              <li>
                <a className="transition hover:text-white" href="/">
                  Home
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="mb-4 font-mono text-[10px] uppercase tracking-[0.28em] text-[color:var(--eso-text-3)]">
              Company
            </p>
            <ul className="space-y-2.5 text-sm text-[color:var(--eso-text-2)]">
              {[
                ["/about", "About"],
                ["/terms", "Terms of Service"],
                ["/privacy", "Privacy Policy"],
                ["/refunds", "Refund / Cancellation"],
                ["/compliance", "Compliance"],
              ].map(([href, label]) => (
                <li key={href}>
                  <a href={href} className="transition hover:text-white">
                    {label}
                  </a>
                </li>
              ))}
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

export function Breadcrumbs({ label }: { label: string }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 text-[13px] text-[color:var(--eso-text-3)]">
      <ol className="flex flex-wrap items-center gap-2">
        <li>
          <a href="/" className="transition hover:text-white">
            Home
          </a>
        </li>
        <li aria-hidden>/</li>
        <li aria-current="page" className="text-[color:var(--eso-text-2)]">
          {label}
        </li>
      </ol>
    </nav>
  );
}

export function Section({
  id,
  eyebrow,
  title,
  intro,
  children,
  alt = false,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  alt?: boolean;
}) {
  return (
    <section
      id={id}
      className={
        "relative z-10 " +
        (alt ? "border-y border-white/[0.07] bg-[linear-gradient(180deg,#0b120f,#0e1512)]" : "")
      }
    >
      <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
        <Reveal className="max-w-3xl">
          <p className="eso-eyebrow mb-3">{eyebrow}</p>
          <h2 className="text-3xl font-bold leading-[1.12] tracking-[-0.02em] text-white sm:text-4xl">
            {title}
          </h2>
          {intro ? (
            <div className="mt-4 space-y-4 text-base leading-relaxed text-[color:var(--eso-text-2)]">
              {intro}
            </div>
          ) : null}
        </Reveal>
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

export function FeatureGrid({
  items,
  cols = 3,
}: {
  items: {
    Icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
    title: string;
    body: string;
  }[];
  cols?: 2 | 3;
}) {
  return (
    <div className={"grid gap-6 " + (cols === 2 ? "md:grid-cols-2" : "md:grid-cols-3")}>
      {items.map(({ Icon, title, body }, i) => (
        <Reveal key={title} delay={i * 0.08}>
          <article className="eso-card eso-card-hover h-full p-7">
            <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[rgba(255,184,0,0.3)] bg-[rgba(255,184,0,0.1)]">
              <Icon className="h-5 w-5 text-[color:var(--eso-gold)]" aria-hidden />
            </div>
            <h3 className="text-lg font-semibold tracking-tight text-white">{title}</h3>
            <p className="mt-3 text-[15px] leading-[1.65] text-[color:var(--eso-text-2)]">{body}</p>
          </article>
        </Reveal>
      ))}
    </div>
  );
}

export function Steps({ items }: { items: { title: string; body: string }[] }) {
  return (
    <ol className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
      {items.map((s, i) => (
        <li key={s.title}>
          <Reveal delay={i * 0.08} className="h-full">
            <div className="eso-card eso-card-hover h-full p-7">
              <span className="mb-4 grid h-9 w-9 place-items-center rounded-lg border border-[rgba(255,184,0,0.35)] bg-[rgba(255,184,0,0.12)] text-xs font-bold text-[color:var(--eso-gold-soft)]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="mb-2 text-lg font-bold tracking-tight text-white">{s.title}</h3>
              <p className="text-sm leading-relaxed text-[color:var(--eso-text-2)]">{s.body}</p>
            </div>
          </Reveal>
        </li>
      ))}
    </ol>
  );
}

export function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((t) => (
        <li key={t} className="flex items-start gap-2 text-[15px] text-[color:var(--eso-text-2)]">
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--eso-mint)]"
            aria-hidden
          />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function FaqList({ faqs, title }: { faqs: Faq[]; title: string }) {
  return (
    <section id="faq" className="relative z-10 mx-auto max-w-3xl px-4 py-14 md:px-8 md:py-20">
      <Reveal>
        <p className="eso-eyebrow mb-3">FAQ</p>
        <h2 className="text-3xl font-bold leading-[1.12] tracking-[-0.02em] text-white sm:text-4xl">
          {title}
        </h2>
      </Reveal>
      <div className="mt-10 space-y-4">
        {faqs.map(({ q, a }) => (
          <details key={q} className="eso-card eso-faq group">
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
        ))}
      </div>
    </section>
  );
}

export function RelatedPages({ current }: { current: string }) {
  return (
    <section className="relative z-10 mx-auto max-w-7xl px-4 pb-6 md:px-8">
      <Reveal>
        <div className="eso-card p-7 md:p-8">
          <p className="eso-eyebrow mb-4">Explore more from Eso Energy</p>
          <ul className="grid gap-3 sm:grid-cols-3">
            {SEO_PAGES.filter((p) => p.path !== current).map((p) => (
              <li key={p.path}>
                <a
                  href={p.path}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] px-4 py-3.5 text-sm font-semibold text-white transition hover:border-[rgba(255,184,0,0.4)]"
                >
                  {p.label}
                  <ArrowRight className="h-4 w-4 text-[color:var(--eso-gold)]" aria-hidden />
                </a>
              </li>
            ))}
            <li>
              <a
                href="/about"
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] px-4 py-3.5 text-sm font-semibold text-white transition hover:border-[rgba(255,184,0,0.4)]"
              >
                About Eso Energy
                <ArrowRight className="h-4 w-4 text-[color:var(--eso-gold)]" aria-hidden />
              </a>
            </li>
          </ul>
        </div>
      </Reveal>
    </section>
  );
}

export function CtaBand({ title, body, cta }: { title: string; body: string; cta: string }) {
  return (
    <section className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pb-20">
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
          <h2 className="mx-auto max-w-2xl text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl">
            {title}
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-base text-[color:var(--eso-text-2)]">{body}</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a href={APP_URL} className="eso-btn eso-btn-gold px-6 py-3.5 text-sm">
              {cta} <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <a href="/" className="eso-btn eso-btn-ghost px-6 py-3.5 text-sm">
              Back to Eso Energy home
            </a>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

export function HeroCtas({ primary }: { primary: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-1">
      <a href={APP_URL} className="eso-btn eso-btn-gold px-6 py-3.5 text-sm">
        {primary} <ArrowRight className="h-4 w-4" aria-hidden />
      </a>
      <a href="#faq" className="eso-btn eso-btn-ghost px-6 py-3.5 text-sm">
        Read the FAQ
      </a>
    </div>
  );
}

export function SeoPageShell({ current, children }: { current: string; children: ReactNode }) {
  return (
    <div className="eso-site relative min-h-screen w-full scroll-smooth overflow-x-clip antialiased">
      <div className="eso-ambient" aria-hidden>
        <div className="eso-orb eso-orb-green" />
        <div className="eso-orb eso-orb-gold" />
        <div className="eso-orb eso-orb-emerald" />
      </div>
      <Header current={current} />
      <main>{children}</main>
      <Footer />
    </div>
  );
}
