import type { ComponentProps, ReactNode } from "react";
import { formatDay } from "@/lib/shared/dates";
import { WORDMARK_PATHS, WORDMARK_VIEWBOX } from "./wordmark-paths";

// Shared UI primitives (Tailwind only). Touch targets ≥ 44px for showroom tablets.

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/**
 * The Ciao Berto logo (brand restyling); its height follows the font size of `className`.
 * `light`: the restyling's version for dark backgrounds.
 */
export function Wordmark({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={cx("inline-block leading-none", className)}>
      <svg
        viewBox={WORDMARK_VIEWBOX}
        role="img"
        aria-label="Ciao Berto"
        className="block h-[1.25em] w-auto"
      >
        {WORDMARK_PATHS.map((p, i) => (
          <path
            key={i}
            d={p.d}
            fill={p.gold ? (light ? "#BDA47F" : "#A88D66") : light ? "#E6E7E8" : "#5C5C5C"}
            fillRule={p.evenOdd ? "evenodd" : "nonzero"}
          />
        ))}
      </svg>
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="display text-2xl md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-stone">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cx("rounded-[var(--radius-card)] border border-line bg-paper p-5", className)}
      {...props}
    />
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="eyebrow mb-4">{children}</h2>;
}

const buttonStyles = {
  primary: "bg-ink text-ivory hover:bg-bronze-dark",
  secondary: "border border-line bg-paper text-ink hover:border-bronze hover:text-bronze-dark",
  ghost: "text-stone hover:text-ink",
  danger: "border border-rust/40 text-rust hover:bg-rust hover:text-ivory",
};

export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof buttonStyles }) {
  return (
    <button
      className={cx(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-card)] px-5 text-sm tracking-wide transition-colors disabled:opacity-50",
        buttonStyles[variant],
        className,
      )}
      {...props}
    />
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="eyebrow">{label}</span>
      {children}
    </label>
  );
}

export const inputClass =
  "min-h-11 rounded-[var(--radius-card)] border border-line bg-paper px-3 text-sm text-ink placeholder:text-stone/70 focus:border-bronze focus:outline-none";

/** A date typed as 05.10.2026 (browsers' pickers would show MM/DD/YYYY); value is ISO. */
export function DayInput({
  value,
  className,
  ...props
}: Omit<ComponentProps<"input">, "value" | "defaultValue" | "type"> & { value?: string | null }) {
  return (
    <input
      {...props}
      type="text"
      defaultValue={formatDay(value)}
      placeholder="dd.mm.yyyy"
      pattern="\d{1,2}[./\-]\d{1,2}[./\-]\d{4}"
      inputMode="decimal"
      autoComplete="off"
      className={cx(inputClass, className)}
    />
  );
}

const badgeTones = {
  neutral: "bg-sand text-stone",
  good: "bg-moss/15 text-moss",
  warn: "bg-amber/15 text-amber",
  bad: "bg-rust/15 text-rust",
  accent: "bg-bronze/15 text-bronze-dark",
};

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof badgeTones;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs",
        badgeTones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Stat({
  label,
  value,
  href,
}: {
  label: string;
  value: number | string;
  href?: string;
}) {
  const body = (
    <>
      <p className="eyebrow">{label}</p>
      <p className="mt-3 font-[family-name:var(--font-sans)] text-4xl font-light">{value}</p>
    </>
  );
  return href ? (
    <a
      href={href}
      className="block rounded-[var(--radius-card)] border border-line bg-paper p-5 transition-colors hover:border-bronze"
    >
      {body}
    </a>
  ) : (
    <Card>{body}</Card>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-line px-6 py-16 text-center">
      <p className="display text-sm">{title}</p>
      {hint && <p className="mt-3 text-sm text-stone">{hint}</p>}
    </div>
  );
}
