"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { addToCart, noSubscribe, readTargetOffer, type CartDoor } from "@/components/offers/cart";
import { AssetThumb } from "@/components/ui/asset-thumb";
import { cx } from "@/components/ui/primitives";
import {
  COLORS,
  MOTIFS,
  colorBlock,
  configProblem,
  coreBlock,
  frameBlock,
  hingeBlock,
  lockBlock,
  normalize,
  optionPriceMinor,
  priceDoor,
  sizeRules,
  standardConfig,
  transomBlock,
  FRAME_STD_CM,
  type DoorConfig,
  type DoorSpec,
} from "@/lib/shared/door-pricing";
import { formatMoney, money } from "@/lib/shared/money";
import { addFromCatalogAction } from "@/server/actions/offers";
import { DoorPreview } from "./door-preview";
import type { PanelOfferTarget } from "./types";

// Door configurator in seven steps, laid out like the ciaoberto.hu configurator (owner,
// 2026-10-07): model, colour, size & opening, installation, core, hinges, handle & lock — with
// "your door" next to the catalogue photo, a summary and the live price. The rules are the
// server's (lib/shared/door-pricing.ts); the server prices the line again when it is added.

export type DoorSummary = {
  slug: string;
  name: string;
  code: string | null;
  priceMinor: number | null;
  spec: DoorSpec;
  coverAssetId: number | null;
};
export type DoorHandle = {
  id: number;
  code: string | null;
  label: string;
  priceMinor: number | null;
  photoAssetId: number | null;
  standard: boolean;
};

type Labels = Record<string, string>;
const FILTERS = ["all", "solid", "insert", "glass", "double", "top", "slide", "entry"] as const;
const inFilter: Record<(typeof FILTERS)[number], (s: DoorSpec) => boolean> = {
  all: () => true,
  solid: (s) => s.glass === 0,
  insert: (s) => s.glass === "i",
  glass: (s) => s.glass === "f",
  double: (s) => s.leaf === 2 || s.leaf === 1.5,
  top: (s) => !!s.top,
  slide: (s) => s.leaf === "s",
  entry: (s) => !!s.entry,
};

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-paper p-5 sm:p-6">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="font-[family-name:var(--font-sans)] text-lg">{title}</h2>
        <span className="text-xs tracking-wide text-stone">{n} / 7</span>
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}

function Opt({
  active,
  disabled,
  title,
  desc,
  icon,
  onClick,
  why,
}: {
  active: boolean;
  disabled?: boolean;
  title: string;
  desc?: string;
  icon?: ReactNode;
  onClick: () => void;
  why?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      title={why}
      onClick={onClick}
      className={cx(
        "flex min-h-11 flex-col items-start gap-1 rounded-[var(--radius-card)] border bg-paper p-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        active ? "border-ink ring-1 ring-ink" : "border-line hover:border-bronze",
      )}
    >
      {icon}
      <span className="font-medium">{title}</span>
      {desc && <span className="text-xs text-stone">{desc}</span>}
    </button>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="text-xs leading-relaxed text-stone">{children}</p>
);

const Swatch = ({ hex }: { hex: string | null }) => (
  <svg viewBox="0 0 40 24" className="h-7 w-full" aria-hidden>
    {hex ? (
      <rect width="40" height="24" rx="2" fill={hex} />
    ) : (
      <>
        <rect width="40" height="24" rx="2" fill="#EEEBE6" />
        <path d="M40 0V24H0Z" fill="#8C8278" />
      </>
    )}
  </svg>
);

/** Small drawings of the frame patterns. */
const Motif = ({ m }: { m: (typeof MOTIFS)[number] }) => (
  <svg viewBox="0 0 60 20" className="h-6 w-full" aria-hidden>
    <rect width="60" height="20" rx="2" fill="#E2D9CC" />
    {m === "fluted" &&
      Array.from({ length: 11 }, (_, i) => (
        <line key={i} x1={5 + i * 5} y1="2" x2={5 + i * 5} y2="18" stroke="#B9AD9C" />
      ))}
    {m === "lines" && (
      <>
        <rect x="4" y="4" width="52" height="12" fill="none" stroke="#B9AD9C" />
        <rect x="8" y="7" width="44" height="6" fill="none" stroke="#B9AD9C" />
      </>
    )}
    {m === "diamond" &&
      Array.from({ length: 6 }, (_, i) => (
        <path key={i} d={`M${5 + i * 10} 10l5-6 5 6-5 6z`} fill="none" stroke="#9C8F7C" />
      ))}
  </svg>
);

/** Plan view of the opening: wall, leaf, swing and where "you" stand. */
function OpeningPlan({
  side,
  sliding,
  you,
}: {
  side: "left" | "right";
  sliding: boolean;
  you: string;
}) {
  const flip = side === "right";
  return (
    <svg viewBox="0 0 160 145" className="h-32 w-36" aria-hidden>
      <g transform={flip ? "translate(160 0) scale(-1 1)" : undefined}>
        <rect x="0" y="20" width="35" height="10" fill="#B9AD9C" />
        <rect x="125" y="20" width="35" height="10" fill="#B9AD9C" />
        {sliding ? (
          <>
            <rect x="35" y="14" width="90" height="5" fill="#1F1C19" />
            <path d="M60 8h40m0 0-6-4m6 4-6 4" stroke="#8A6A3C" fill="none" />
          </>
        ) : (
          <>
            <line x1="38" y1="30" x2="38" y2="117" stroke="#1F1C19" strokeWidth="4" />
            <path
              d="M38 117 A87 87 0 0 0 125 30"
              fill="none"
              stroke="#8A6A3C"
              strokeDasharray="4 3"
            />
            <circle cx="38" cy="30" r="4" fill="#8A6A3C" />
          </>
        )}
      </g>
      <text x="80" y="140" textAnchor="middle" fontSize="11" fill="#7A7166">
        ▼ {you}
      </text>
    </svg>
  );
}

const LockIcon = ({ l }: { l: DoorConfig["lock"] }) => (
  <svg viewBox="-12 -12 24 24" className="h-9 w-9" aria-hidden>
    {l === "none" ? (
      <rect
        x="-9"
        y="-9"
        width="18"
        height="18"
        rx="1.2"
        fill="none"
        stroke="#8C8278"
        strokeDasharray="2 1.6"
      />
    ) : (
      <rect x="-9" y="-9" width="18" height="18" rx="1.2" fill="#26262A" />
    )}
    {l === "key" && <path d="M0-3.5a1.9 1.9 0 1 1 0 .1M-1-.6h2l.8 5h-3.6z" fill="#9A9A9A" />}
    {l === "wc" && (
      <>
        <rect x="-5.5" y="-1.3" width="11" height="2.6" rx="1.1" fill="#9A9A9A" />
        <path d="M-3.8 3a3.8 3.8 0 0 0 7.6 0z" fill="#B23A3A" />
      </>
    )}
    {l === "none" && <path d="M-5-5 5 5" stroke="#8C8278" />}
  </svg>
);

export function DoorConfigurator({
  locale,
  currency,
  door,
  doors,
  doorHref,
  offerTarget,
  L,
  common,
}: {
  locale: "sq" | "en";
  currency: string;
  door: {
    sellableId: number;
    slug: string;
    name: string; // "Dera NARA"
    code: string | null;
    priceMinor: number | null;
    std: { widthCm: number; heightCm: number };
    spec: DoorSpec;
    catalogPhoto: { id: number | null; doorOnly: boolean };
    handles: DoorHandle[];
    hingePhotos: { hidden: number | null; visible: number | null };
  };
  doors: DoorSummary[];
  doorHref: string; // base path for a door's page, slug appended
  offerTarget: PanelOfferTarget | null;
  L: Labels;
  common: Labels;
}) {
  const tr = (k: string, v: Record<string, string | number> = {}) =>
    Object.entries(v).reduce((s, [a, b]) => s.replaceAll(`{${a}}`, String(b)), L[k] ?? k);
  const fmt = (minor: number) => formatMoney(money(minor, currency), 2, locale);
  const spec = door.spec;
  const rules = sizeRules(spec, door.std);

  const [cfg, setCfg] = useState<DoorConfig>(() => standardConfig(spec, door.std));
  const set = (patch: Partial<DoorConfig>) => setCfg((c) => normalize(spec, { ...c, ...patch }));
  const [custom, setCustom] = useState(false);
  const stdHandle = door.handles.find((h) => h.standard) ?? null;
  const [handleId, setHandleId] = useState<number | null>(stdHandle?.id ?? null);
  const [ral, setRal] = useState("");
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState<string | null>(null);
  const stored = useSyncExternalStore(noSubscribe, readTargetOffer, () => null);
  const [picked, setTarget] = useState<string | null>(null);
  const target =
    picked ??
    (stored && offerTarget?.drafts.some((d) => d.id === stored) ? String(stored) : "cart");

  // Model step: type filter and price range.
  const prices = doors.map((d) => d.priceMinor).filter((p): p is number => p !== null);
  const [minP, maxP] = [Math.min(...prices), Math.max(...prices)];
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [lo, setLo] = useState(minP);
  const [hi, setHi] = useState(maxP);
  const shown = doors.filter(
    (d) =>
      inFilter[filter](d.spec) &&
      (d.priceMinor === null || (d.priceMinor >= lo && d.priceMinor <= hi)),
  );

  // Price.
  const problem = configProblem(spec, door.std, cfg);
  const priced = door.priceMinor === null ? null : priceDoor(spec, door.std, door.priceMinor, cfg);
  const handle = door.handles.find((h) => h.id === handleId) ?? null;
  const handleMinor = handle
    ? (optionPriceMinor(handle.id, stdHandle?.id ?? null, handle.priceMinor) ?? 0)
    : 0;
  const unit = priced && !problem ? priced.unitMinor + handleMinor : null;

  const hexOf = (c: string) => COLORS.find((x) => x.id === c)?.hex ?? null;
  const colorName = (c: string) =>
    c === "orig" || c === "same"
      ? L.c_orig!
      : c.startsWith("ral:")
        ? tr("c_ral", { code: c.slice(4) })
        : `${L[`c_${c}`]} (≈ RAL ${COLORS.find((x) => x.id === c)?.ral})`;
  const sliding = spec.leaf === "s";
  const two = spec.leaf === 2 || spec.leaf === 1.5;
  const widened = cfg.frameTopCm > FRAME_STD_CM || cfg.frameSideCm > FRAME_STD_CM;
  const cb = colorBlock(spec);
  const fb = frameBlock(spec);

  const doorFields: CartDoor = { ...cfg, handleId };
  const summary: [string, string][] = [
    [L.r_model!, `${door.name}${door.code ? ` (${door.code})` : ""}`],
    [L.step_color!, colorName(cfg.color)],
    ...(cfg.frame !== "same"
      ? ([[L.frame_color!, colorName(cfg.frame)]] as [string, string][])
      : []),
    [L.step_size!, `${cfg.widthCm} × ${cfg.heightCm} cm`],
    ...(!sliding
      ? ([[L.side!, L[`${two ? "side2" : "side"}_${cfg.side}`]!]] as [string, string][])
      : []),
    [L.wall!.replace(/ \(.*/, ""), `${cfg.wallCm} cm`],
    [
      L.ext!,
      widened
        ? `${tr("ext_value", { a: cfg.frameTopCm, b: cfg.frameSideCm })}, ${L[`m_${cfg.motif}`]}`
        : L.ext_std!,
    ],
    [L.transom!, cfg.transom ? `${cfg.transomCm} cm` : L.tr_none!],
    [L.step_core!, L[`core_${cfg.core}`]!],
    [L.step_hinge!, sliding ? L.r_rail! : L[`hinge_${cfg.hinge}`]!],
    [L.handle!, handle ? `${handle.code} — ${handle.label}` : "—"],
    [L.lock!, L[`lock_${cfg.lock}`]!],
  ];

  const num = (v: string, f: (n: number) => void) => {
    const n = Number(v);
    if (Number.isFinite(n)) f(Math.round(n));
  };
  const numInput = (
    label: string,
    value: number,
    onChange: (n: number) => void,
    min: number,
    max: number,
  ) => (
    <label className="flex flex-col gap-1 text-xs text-stone">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => num(e.target.value, onChange)}
        className="min-h-11 w-28 rounded-[var(--radius-card)] border border-line bg-paper px-3 text-sm text-ink"
      />
    </label>
  );
  const sub = (s: string) => <p className="eyebrow">{s}</p>;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        {/* 1. Model */}
        <Step n={1} title={L.step_model!}>
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-xs text-stone">
              <span>{L.price_range}</span>
              <span className="text-ink">
                {fmt(lo)} – {fmt(hi)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="range"
                min={minP}
                max={maxP}
                step={1000}
                value={lo}
                aria-label={L.price_from}
                onChange={(e) => setLo(Math.min(Number(e.target.value), hi))}
                className="accent-bronze"
              />
              <input
                type="range"
                min={minP}
                max={maxP}
                step={1000}
                value={hi}
                aria-label={L.price_to}
                onChange={(e) => setHi(Math.max(Number(e.target.value), lo))}
                className="accent-bronze"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => {
              const n = doors.filter((d) => inFilter[f](d.spec)).length;
              return n ? (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className="min-h-9 rounded-[var(--radius-card)] border border-line px-3 text-xs aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ivory"
                >
                  {L[`f_${f}`]} <span className="opacity-60">{n}</span>
                </button>
              ) : null;
            })}
          </div>
          <ul className="grid max-h-80 grid-cols-4 gap-2 overflow-y-auto pr-1 sm:grid-cols-5 xl:grid-cols-6">
            {shown.map((d) => (
              <li key={d.slug}>
                <a
                  href={`${doorHref}${d.slug}`}
                  aria-current={d.slug === door.slug ? "true" : undefined}
                  className="flex flex-col gap-1 rounded-[var(--radius-card)] border border-line bg-paper p-1 text-center text-[11px] leading-tight hover:border-bronze aria-[current=true]:border-ink aria-[current=true]:ring-1 aria-[current=true]:ring-ink"
                >
                  <span className="block aspect-[1/2] w-full overflow-hidden bg-sand">
                    {d.coverAssetId !== null && (
                      <AssetThumb assetId={d.coverAssetId} alt={d.name} />
                    )}
                  </span>
                  <span className="font-medium">{d.name}</span>
                  <span className="text-stone">{d.code ?? "—"}</span>
                </a>
              </li>
            ))}
          </ul>
        </Step>

        {/* 2. Colour */}
        <Step n={2} title={L.step_color!}>
          {cb ? (
            <Note>{L[`block_${cb}`]}</Note>
          ) : (
            <>
              {(["neutral", "accent"] as const).map((g) => (
                <div key={g} className="flex flex-col gap-2">
                  {sub(L[`c_${g}`]!)}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {g === "neutral" && (
                      <Opt
                        active={cfg.color === "orig"}
                        title={L.c_orig!}
                        desc={L.c_orig_d}
                        icon={<Swatch hex={null} />}
                        onClick={() => set({ color: "orig" })}
                      />
                    )}
                    {COLORS.filter((c) => c.group === g).map((c) => (
                      <Opt
                        key={c.id}
                        active={cfg.color === c.id}
                        title={L[`c_${c.id}`]!}
                        desc={`${L[`c_${c.id}_d`]} · ≈ RAL ${c.ral}`}
                        icon={<Swatch hex={c.hex} />}
                        onClick={() => set({ color: c.id })}
                      />
                    ))}
                  </div>
                </div>
              ))}
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (/^\d{4}$/.test(ral.trim())) set({ color: `ral:${ral.trim()}` });
                }}
              >
                <label className="flex flex-col gap-1 text-xs text-stone">
                  {L.ral_label}
                  <input
                    value={ral}
                    onChange={(e) => setRal(e.target.value)}
                    inputMode="numeric"
                    maxLength={4}
                    placeholder={L.ral_ph}
                    className="min-h-11 w-28 rounded-[var(--radius-card)] border border-line bg-paper px-3 text-sm text-ink"
                  />
                </label>
                <button
                  type="submit"
                  className="min-h-11 rounded-[var(--radius-card)] border border-line px-4 text-sm hover:border-bronze"
                >
                  {L.ral_use}
                </button>
              </form>
              <Note>
                {L.color_hint} {L.ral_note}
              </Note>
            </>
          )}
          <label className="flex flex-col gap-1 text-xs text-stone">
            {L.frame_color}
            <select
              value={cfg.frame}
              disabled={!!fb}
              onChange={(e) => set({ frame: e.target.value })}
              className="min-h-11 rounded-[var(--radius-card)] border border-line bg-paper px-3 text-sm text-ink disabled:opacity-50"
            >
              <option value="same">{L.f_same}</option>
              {COLORS.map((c) => (
                <option key={c.id} value={c.id}>
                  {L[`c_${c.id}`]} (≈ RAL {c.ral})
                </option>
              ))}
            </select>
          </label>
          {fb && !cb && <Note>{L[`block_${fb}`]}</Note>}
        </Step>

        {/* 3. Size and opening */}
        <Step n={3} title={L.step_size!}>
          {(
            [
              ["w", common.width!, rules.w, cfg.widthCm, (n: number) => set({ widthCm: n })],
              ["h", common.height!, rules.h, cfg.heightCm, (n: number) => set({ heightCm: n })],
            ] as const
          ).map(([k, label, list, value, onPick]) => (
            <div key={k} className="flex flex-col gap-2">
              {sub(label)}
              <div className="flex flex-wrap gap-2">
                {list.map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={!custom && value === v}
                    onClick={() => {
                      setCustom(false);
                      onPick(v);
                    }}
                    className="min-h-11 min-w-16 rounded-[var(--radius-card)] border border-line px-3 text-sm aria-pressed:border-ink aria-pressed:ring-1 aria-pressed:ring-ink"
                  >
                    {v} cm
                  </button>
                ))}
              </div>
            </div>
          ))}
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} />
            {L.custom}
          </label>
          {custom && (
            <div className="flex flex-wrap gap-4">
              {numInput(
                common.width!,
                cfg.widthCm,
                (n) => set({ widthCm: n }),
                rules.wMin,
                rules.wMax,
              )}
              {numInput(
                common.height!,
                cfg.heightCm,
                (n) => set({ heightCm: n }),
                rules.hMin,
                rules.hMax,
              )}
            </div>
          )}
          {problem === "size_range" ? (
            <p role="alert" className="text-sm text-rust">
              {tr("size_problem", { a: rules.wMin, b: rules.wMax, c: rules.hMin, d: rules.hMax })}
            </p>
          ) : (
            <Note>
              {tr("size_hint", { a: rules.wMin, b: rules.wMax, c: rules.hMin, d: rules.hMax })}{" "}
              {tr("size_fee", { h: Math.max(200, door.std.heightCm) })}
            </Note>
          )}
          {!sliding && (
            <div className="flex flex-col gap-2">
              {sub(L.side!)}
              <div className="flex flex-wrap items-center gap-4">
                <div className="grid flex-1 grid-cols-2 gap-2">
                  {(["left", "right"] as const).map((s) => (
                    <Opt
                      key={s}
                      active={cfg.side === s}
                      title={L[`${two ? "side2" : "side"}_${s}`]!}
                      desc={L[`${two ? "side2" : "side"}_${s}_d`]}
                      onClick={() => set({ side: s })}
                    />
                  ))}
                </div>
                <OpeningPlan side={cfg.side} sliding={false} you={L.od_you!} />
              </div>
              <Note>{L.od_cap}</Note>
            </div>
          )}
        </Step>

        {/* 4. Installation */}
        <Step n={4} title={L.step_install!}>
          <div className="flex flex-col gap-2">
            {numInput(L.wall!, cfg.wallCm, (n) => set({ wallCm: n }), 8, 50)}
            {problem === "wall_range" && <p className="text-sm text-rust">{L.wall}</p>}
            <Note>{L.wall_hint}</Note>
          </div>
          {!fb && (
            <div className="flex flex-col gap-2">
              {sub(L.ext!)}
              <div className="flex flex-wrap gap-4">
                {numInput(L.ext_top!, cfg.frameTopCm, (n) => set({ frameTopCm: n }), 7, 50)}
                {numInput(L.ext_side!, cfg.frameSideCm, (n) => set({ frameSideCm: n }), 7, 50)}
              </div>
              {problem === "frame_range" && <p className="text-sm text-rust">{L.ext_hint}</p>}
              <Note>{L.ext_hint}</Note>
              {sub(L.motif!)}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {MOTIFS.map((m) => (
                  <Opt
                    key={m}
                    active={cfg.motif === m}
                    disabled={!widened && m !== "plain"}
                    why={L.motif_hint}
                    title={L[`m_${m}`]!}
                    desc={L[`m_${m}_d`]}
                    icon={<Motif m={m} />}
                    onClick={() => set({ motif: m })}
                  />
                ))}
              </div>
              <Note>{L.motif_hint}</Note>
            </div>
          )}
          <div className="flex flex-col gap-2">
            {sub(L.transom!)}
            {transomBlock(spec) ? (
              <Note>{L[`block_${transomBlock(spec)}`]}</Note>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Opt
                    active={!cfg.transom}
                    title={L.tr_none!}
                    desc={L.tr_none_d}
                    onClick={() => set({ transom: false })}
                  />
                  <Opt
                    active={cfg.transom}
                    title={L.tr_yes!}
                    desc={L.tr_yes_d}
                    onClick={() => set({ transom: true })}
                  />
                </div>
                {cfg.transom &&
                  numInput(L.tr_height!, cfg.transomCm, (n) => set({ transomCm: n }), 30, 80)}
                <Note>{L.transom_hint}</Note>
              </>
            )}
          </div>
        </Step>

        {/* 5. Core */}
        <Step n={5} title={L.step_core!}>
          {coreBlock(spec) ? (
            <Note>{L[`block_${coreBlock(spec)}`]}</Note>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {(["honeycomb", "tubular"] as const).map((k) => (
                <Opt
                  key={k}
                  active={cfg.core === k}
                  title={L[`core_${k}`]!}
                  desc={L[`core_${k}_d`]}
                  onClick={() => set({ core: k })}
                />
              ))}
            </div>
          )}
        </Step>

        {/* 6. Hinges */}
        <Step n={6} title={L.step_hinge!}>
          {sliding ? (
            <Note>{L.block_slide_hinge}</Note>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {(["hidden", "visible"] as const).map((h) => {
                const why = hingeBlock(h, spec);
                const photo = door.hingePhotos[h];
                return (
                  <Opt
                    key={h}
                    active={cfg.hinge === h}
                    disabled={!!why}
                    why={why ? L[`block_${why}`] : undefined}
                    title={L[`hinge_${h}`]!}
                    desc={why ? L[`block_${why}`] : L[`hinge_${h}_d`]}
                    icon={
                      photo !== null ? (
                        <span className="block h-20 w-full">
                          <AssetThumb assetId={photo} alt={L[`hinge_${h}`]!} />
                        </span>
                      ) : undefined
                    }
                    onClick={() => set({ hinge: h })}
                  />
                );
              })}
            </div>
          )}
        </Step>

        {/* 7. Handle and lock */}
        <Step n={7} title={L.step_handle!}>
          {sub(L.handle!)}
          {!stdHandle && <Note>{common.noStandard}</Note>}
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {door.handles.map((h) => {
              const add = optionPriceMinor(h.id, stdHandle?.id ?? null, h.priceMinor);
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    disabled={add === null}
                    aria-pressed={handleId === h.id}
                    title={h.label}
                    onClick={() =>
                      setHandleId((c) => (c === h.id ? (stdHandle?.id ?? null) : h.id))
                    }
                    className="flex w-full flex-col items-center gap-1 rounded-[var(--radius-card)] border border-line bg-paper p-1.5 text-center text-[11px] leading-tight disabled:opacity-50 aria-pressed:border-ink aria-pressed:ring-1 aria-pressed:ring-ink"
                  >
                    <span className="block aspect-square w-full">
                      {h.photoAssetId !== null && (
                        <AssetThumb assetId={h.photoAssetId} alt={h.label} />
                      )}
                    </span>
                    <span className="font-medium">{h.code}</span>
                    <span className="text-stone">
                      {h.standard
                        ? common.standard
                        : add === null
                          ? common.awaiting
                          : `+${fmt(add)}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {sub(L.lock!)}
          <div className="grid grid-cols-3 gap-2">
            {(["key", "none", "wc"] as const).map((l) => {
              const why = lockBlock(l, spec);
              return (
                <Opt
                  key={l}
                  active={cfg.lock === l}
                  disabled={!!why}
                  why={why ? L[`block_${why}`] : undefined}
                  title={L[`lock_${l}`]!}
                  desc={L[`lock_${l}_d`]}
                  icon={<LockIcon l={l} />}
                  onClick={() => set({ lock: l })}
                />
              );
            })}
          </div>
        </Step>
      </div>

      {/* Preview, summary, price, add */}
      <aside className="lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto">
        <div className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-paper p-5">
          <div>
            <h2 className="font-[family-name:var(--font-sans)] text-xl tracking-wide uppercase">
              {door.name}
            </h2>
            {door.code && (
              <p className="text-xs text-stone">
                {common.code}: {door.code}
              </p>
            )}
          </div>
          {door.catalogPhoto.id !== null && (
            <div className="grid grid-cols-2 items-end gap-3 rounded-[var(--radius-card)] bg-sand/50 p-3">
              <figure className="flex flex-col items-center gap-2">
                <span className="block h-64 w-full">
                  <AssetThumb
                    assetId={door.catalogPhoto.id}
                    kind="preview"
                    alt={door.name}
                    className="bg-transparent"
                  />
                </span>
                <figcaption className="eyebrow">{L.pv_orig}</figcaption>
              </figure>
              <figure className="flex flex-col items-center gap-2">
                {door.catalogPhoto.doorOnly ? (
                  <DoorPreview
                    photoUrl={`/api/media/${door.catalogPhoto.id}/preview`}
                    config={cfg}
                    leafHex={cb ? null : hexOf(cfg.color)}
                    frameHex={cfg.frame === "same" ? null : hexOf(cfg.frame)}
                    mirrored={(spec.nat === "right") !== (cfg.side === "right")}
                    labels={{ width: common.width!, height: common.height! }}
                  />
                ) : (
                  <p className="text-xs text-stone">{L.pv_no_recolor}</p>
                )}
                <figcaption className="eyebrow">{L.pv_new}</figcaption>
              </figure>
            </div>
          )}
          <p className="text-xs text-stone">{L.pv_cap}</p>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
            {summary.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-stone">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>

          {priced ? (
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-line pt-3 text-sm">
              {priced.lines.map((l) => (
                <div key={l.key} className="contents">
                  <dt>{tr(`p_${l.key}`, { n: l.n ?? "" })}</dt>
                  <dd className="text-right tabular-nums">
                    {l.key === "base"
                      ? fmt(l.minor)
                      : l.minor < 0
                        ? `−${fmt(-l.minor)}`
                        : `+${fmt(l.minor)}`}
                  </dd>
                </div>
              ))}
              {handleMinor > 0 && (
                <>
                  <dt>{L.p_handle}</dt>
                  <dd className="text-right tabular-nums">+{fmt(handleMinor)}</dd>
                </>
              )}
              <dt className="border-t border-line pt-2 font-medium">{L.unit}</dt>
              <dd className="border-t border-line pt-2 text-right font-[family-name:var(--font-sans)] text-xl tabular-nums">
                {unit !== null ? fmt(unit) : "—"}
              </dd>
            </dl>
          ) : (
            <p className="text-sm text-stone">{common.priceAwaiting}</p>
          )}
          <p className="text-xs text-stone">{common.vatNote}</p>

          <div className="flex items-center justify-between gap-4 border-t border-line pt-3">
            <div className="flex items-center" role="group" aria-label={common.quantity}>
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label={common.decrease}
                className="size-11 text-lg"
              >
                −
              </button>
              <span className="flex size-11 items-center justify-center border border-line bg-paper text-sm">
                {qty}
              </span>
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                aria-label={common.increase}
                className="size-11 text-lg"
              >
                +
              </button>
            </div>
            <p className="text-right text-sm tabular-nums">
              {unit !== null
                ? qty > 1
                  ? `${qty} × ${fmt(unit)} = ${fmt(qty * unit)}`
                  : fmt(unit)
                : ""}
            </p>
          </div>

          {offerTarget && (
            <form action={addFromCatalogAction} className="flex flex-col gap-2">
              <input type="hidden" name="locale" value={offerTarget.locale} />
              <input type="hidden" name="sellableId" value={door.sellableId} />
              <input type="hidden" name="door" value={JSON.stringify(doorFields)} />
              <input type="hidden" name="qty" value={qty} />
              <label className="flex items-center gap-2 text-xs text-stone">
                {common.chooseOffer}
                <select
                  name="offerId"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  className="min-h-11 min-w-0 flex-1 border border-line bg-paper px-2 text-sm text-ink"
                >
                  <option value="cart">{common.cartOption}</option>
                  {offerTarget.drafts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type={target === "cart" ? "button" : "submit"}
                disabled={unit === null}
                onClick={
                  target === "cart"
                    ? () => {
                        const name = `${door.name} — ${cfg.widthCm} × ${cfg.heightCm} cm${cfg.color !== "orig" ? `, ${colorName(cfg.color)}` : ""}`;
                        addToCart({
                          sellableId: door.sellableId,
                          material: null,
                          materialText: "",
                          door: doorFields,
                          qty,
                          name,
                          price: unit === null ? null : fmt(unit),
                        });
                        setAdded(common.addedToCart!.replace("{name}", name));
                      }
                    : undefined
                }
                className="min-h-12 w-full bg-ink text-sm tracking-widest text-ivory hover:bg-bronze-dark disabled:opacity-50"
              >
                {common.addToOffer}
              </button>
              {added && (
                <p role="status" className="text-center text-sm text-moss">
                  {added}{" "}
                  <a href={offerTarget.cartHref} className="text-ink underline">
                    {common.goToCart}
                  </a>
                </p>
              )}
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}
