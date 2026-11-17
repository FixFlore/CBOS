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
import { type DoorLayout } from "@/lib/shared/door-layouts";
import { DoorPreview } from "./door-preview";
import { LayeredDoor } from "./layered-door";
import { OpeningFilm } from "./opening-film";
import type { PanelOfferTarget } from "./types";

// Door configurator in seven steps, laid out like the ciaoberto.hu configurator (owner,
// 2026-10-07): model, colour, size & opening, installation, core, hinges, handle & lock — with
// "your door" next to the catalogue photo, a summary and the live price. The rules are the
// server's (lib/shared/door-pricing.ts); the server prices the line again when it is added.

/** 3D renders of the door as stacked transparent layers (see doorLayers on the server). */
export type DoorLayers = {
  leaf: Record<string, number>; // colour id → asset
  frame: Record<string, number>;
  handle: number | null; // the door's own handle, shown while no catalogue handle is chosen
  handles: Record<string, number>; // catalogue handle code → its layer on this door
  hinges: number | null;
  shadow: number | null;
  hingeSide: "left" | "right"; // as rendered
  layout?: DoorLayout | null; // where the layers may stretch for other sizes
  opening?: number[]; // frames of the 3D opening film
  room?: number | null; // ambient room plate behind the door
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

/** One step as a quiet row: title and current choice; only the open one shows its options. */
function Row({
  title,
  value,
  open,
  onToggle,
  children,
}: {
  title: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-16 w-full items-center gap-4 text-left"
      >
        <span className="w-40 shrink-0 font-[family-name:var(--font-sans)] text-[0.95rem] tracking-wide">
          {title}
        </span>
        <span className="flex-1 truncate text-sm text-stone">{value}</span>
        <svg
          viewBox="0 0 12 12"
          aria-hidden
          className={cx("size-3 transition-transform", open && "rotate-180")}
        >
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </button>
      {open && <div className="flex flex-col gap-5 pb-6">{children}</div>}
    </section>
  );
}

/** A pill in a segmented choice. */
function Pill({
  active,
  disabled,
  why,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  why?: string;
  onClick: () => void;
  children: ReactNode;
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
        "min-h-11 rounded-full border px-4 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-35",
        active ? "border-ink bg-ink text-ivory" : "border-line bg-paper hover:border-ink",
      )}
    >
      {children}
    </button>
  );
}

/** A visual choice (handle photo, hinge photo, motif): a tile with a caption. */
function Tile({
  active,
  disabled,
  why,
  title,
  sub,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  why?: string;
  title: string;
  sub?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      title={why ?? title}
      onClick={onClick}
      className="group/t flex flex-col items-center gap-1.5 text-center text-xs disabled:cursor-not-allowed disabled:opacity-35"
    >
      <span
        className={cx(
          "flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-paper p-1 transition",
          active ? "ring-2 ring-ink" : "ring-1 ring-line group-hover/t:ring-stone",
        )}
      >
        {children}
      </span>
      <span className="font-medium leading-tight">{title}</span>
      {sub && <span className="leading-tight text-stone">{sub}</span>}
    </button>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="text-xs leading-relaxed text-stone">{children}</p>
);

/** A colour as a round dot; the original finish is half light, half dark. */
function Dot({
  hex,
  active,
  label,
  onClick,
}: {
  hex: string | null;
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cx(
        "size-11 rounded-full p-[3px] transition",
        active ? "ring-2 ring-ink" : "ring-1 ring-line hover:ring-stone",
      )}
    >
      <svg viewBox="0 0 20 20" className="size-full" aria-hidden>
        {hex ? (
          <circle cx="10" cy="10" r="10" fill={hex} />
        ) : (
          <>
            <circle cx="10" cy="10" r="10" fill="#EEEBE6" />
            <path d="M17.07 2.93A10 10 0 0 1 2.93 17.07Z" fill="#8C8278" />
          </>
        )}
      </svg>
    </button>
  );
}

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

export function DoorConfigurator({
  locale,
  currency,
  door,
  doorsHref,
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
    layers?: DoorLayers | null;
  };
  doorsHref: string; // the door catalog (where another model is chosen)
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
  // Handles are sold separately (2026-10-30): none by default; a picked one is its own offer line.
  const [handleId, setHandleId] = useState<number | null>(null);
  const [ral, setRal] = useState("");
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState<string | null>(null);
  const stored = useSyncExternalStore(noSubscribe, readTargetOffer, () => null);
  const [picked, setTarget] = useState<string | null>(null);
  const target =
    picked ??
    (stored && offerTarget?.drafts.some((d) => d.id === stored) ? String(stored) : "cart");

  // Price.
  const problem = configProblem(spec, door.std, cfg);
  const priced = door.priceMinor === null ? null : priceDoor(spec, door.std, door.priceMinor, cfg);
  const handle = door.handles.find((h) => h.id === handleId) ?? null;
  const handleMinor = handle?.priceMinor ?? 0;
  const unit = priced && !problem ? priced.unitMinor : null; // the door alone
  const each = unit === null ? null : unit + handleMinor; // door + its handle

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

  const doorFields: CartDoor = { ...cfg };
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
    [L.handle!, handle ? `${handle.code} — ${handle.label} (${L.handle_separate})` : "—"],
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
  const [open, setOpen] = useState<string | null>("color");
  const toggle = (k: string) => setOpen((o) => (o === k ? null : k));
  const [view, setView] = useState<"new" | "orig">("new");
  const kinds =
    FILTERS.filter((f) => f !== "all" && inFilter[f](spec))
      .map((f) => L[`f_${f}`])
      .join(" · ") || L.f_solid;
  // The 3D layers show exactly this configuration when they have its colours and it has no
  // transom or widened casing; otherwise the recoloured catalogue photo stands in.
  const L3 = door.layers;
  // The chosen catalogue handle's layer, else the door's own handle; none when it has no render.
  const handleLayer = L3 && (handle ? (L3.handles[handle.code ?? ""] ?? null) : L3.handle);
  const frameColor = cfg.frame === "same" ? cfg.color : cfg.frame;
  // A glass leaf is rendered once (one layer) and fits every paint colour of its frame.
  const leafIds = L3 ? Object.values(L3.leaf) : [];
  const leafLayer = L3
    ? (L3.leaf[cfg.color] ?? (leafIds.length === 1 ? leafIds[0] : undefined))
    : undefined;
  const layered =
    !!L3 &&
    leafLayer !== undefined &&
    L3.frame[frameColor] !== undefined &&
    !cfg.transom &&
    !widened;
  const recolor = layered || (door.catalogPhoto.id !== null && door.catalogPhoto.doorOnly);
  const shownView = recolor ? view : "orig";
  const sideLabel = (sd: "left" | "right") => L[`${two ? "side2" : "side"}_${sd}`]!;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:gap-16">
      {/* The door, large: your door (recoloured, with its sizes) or the catalogue photo. */}
      <div className="lg:sticky lg:top-6 lg:self-start">
        <div className="relative flex h-[min(78vh,760px)] items-center justify-center rounded-[1.25rem] bg-sand/60 px-8 pt-16 pb-8">
          {shownView === "new" && layered && L3 ? (
            L3.layout ? (
              <LayeredDoor
                layout={L3.layout}
                urls={[
                  L3.shadow,
                  L3.frame[frameColor],
                  leafLayer,
                  cfg.hinge === "visible" && !sliding ? L3.hinges : null,
                ]
                  .filter((id): id is number => !!id)
                  .map((id) => `/api/media/${id}/preview`)}
                handleUrl={handleLayer ? `/api/media/${handleLayer}/preview` : null}
                widthCm={cfg.widthCm}
                heightCm={cfg.heightCm}
                stdWidthCm={door.std.widthCm}
                stdHeightCm={door.std.heightCm}
                mirrored={cfg.side !== L3.hingeSide}
                label={`${door.name} — ${cfg.widthCm} × ${cfg.heightCm} cm`}
                roomUrl={L3.room ? `/api/media/${L3.room}/preview` : null}
              />
            ) : (
              <div
                className={cx(
                  "relative aspect-[1/2] h-full max-w-full",
                  cfg.side !== L3.hingeSide && "-scale-x-100",
                )}
              >
                {[
                  L3.shadow,
                  L3.frame[frameColor],
                  leafLayer,
                  cfg.hinge === "visible" && !sliding ? L3.hinges : null,
                  handleLayer,
                ].map((id, i) =>
                  id ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={i}
                      src={`/api/media/${id}/preview`}
                      alt={i === 2 ? door.name : ""}
                      className="absolute inset-0 h-full w-full object-contain"
                    />
                  ) : null,
                )}
              </div>
            )
          ) : (
            door.catalogPhoto.id !== null &&
            (shownView === "new" ? (
              <div className="h-full w-full max-w-md">
                <DoorPreview
                  photoUrl={`/api/media/${door.catalogPhoto.id}/preview`}
                  config={cfg}
                  leafHex={cb ? null : hexOf(cfg.color)}
                  frameHex={cfg.frame === "same" ? null : hexOf(cfg.frame)}
                  mirrored={(spec.nat === "right") !== (cfg.side === "right")}
                  labels={{ width: common.width!, height: common.height! }}
                />
              </div>
            ) : (
              <span className="block h-full w-full">
                <AssetThumb
                  assetId={door.catalogPhoto.id}
                  kind="preview"
                  alt={door.name}
                  className="bg-transparent"
                />
              </span>
            ))
          )}
          {!!L3?.opening?.length && (
            <OpeningFilm frames={L3.opening} play={L.play_opening!} close={L.close!} />
          )}
          {recolor && (
            <div
              role="radiogroup"
              className="absolute top-4 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-paper/90 p-1 text-xs shadow-sm"
            >
              {(["new", "orig"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  onClick={() => setView(v)}
                  className={cx(
                    "min-h-9 rounded-full px-4 tracking-wide transition-colors",
                    view === v ? "bg-ink text-ivory" : "text-stone hover:text-ink",
                  )}
                >
                  {v === "new" ? L.pv_new : L.pv_orig}
                </button>
              ))}
            </div>
          )}
        </div>
        {!recolor && <p className="mt-3 text-xs text-stone">{L.pv_no_recolor}</p>}
      </div>

      <div className="flex flex-col">
        {/* Model and price */}
        <header className="pb-6">
          <a href={doorsHref} className="text-xs tracking-wide text-stone hover:text-ink">
            {L.back_list}
          </a>
          <h2 className="mt-3 font-[family-name:var(--font-sans)] text-3xl tracking-[0.08em] uppercase">
            {door.name}
          </h2>
          <p className="mt-1 text-sm text-stone">
            {[
              door.code && `${common.code} ${door.code}`,
              `${door.std.widthCm} × ${door.std.heightCm} cm`,
              kinds,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-5 font-[family-name:var(--font-sans)] text-4xl tabular-nums">
            {unit !== null ? fmt(unit) : door.priceMinor !== null ? "—" : common.priceAwaiting}
          </p>
          <p className="mt-1 text-xs text-stone">{common.vatNote}</p>
        </header>

        <div className="border-t border-line">
          {/* Colour */}
          <Row
            title={L.step_color!}
            value={colorName(cfg.color)}
            open={open === "color"}
            onToggle={() => toggle("color")}
          >
            {cb ? (
              <Note>{L[`block_${cb}`]}</Note>
            ) : (
              <>
                {(["neutral", "accent"] as const).map((g) => (
                  <div key={g} className="flex flex-col gap-3">
                    {sub(L[`c_${g}`]!)}
                    <div role="radiogroup" className="flex flex-wrap gap-3">
                      {g === "neutral" && (
                        <Dot
                          hex={null}
                          active={cfg.color === "orig"}
                          label={L.c_orig!}
                          onClick={() => set({ color: "orig" })}
                        />
                      )}
                      {COLORS.filter((c) => c.group === g).map((c) => (
                        <Dot
                          key={c.id}
                          hex={c.hex}
                          active={cfg.color === c.id}
                          label={`${L[`c_${c.id}`]} — ${L[`c_${c.id}_d`]} · ≈ RAL ${c.ral}`}
                          onClick={() => set({ color: c.id })}
                        />
                      ))}
                    </div>
                  </div>
                ))}
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (/^\d{4}$/.test(ral.trim())) set({ color: `ral:${ral.trim()}` });
                  }}
                >
                  <input
                    value={ral}
                    onChange={(e) => setRal(e.target.value)}
                    inputMode="numeric"
                    maxLength={4}
                    aria-label={L.ral_label}
                    placeholder={`${L.ral_label} · ${L.ral_ph}`}
                    className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-paper px-4 text-sm text-ink"
                  />
                  <button
                    type="submit"
                    className="min-h-11 rounded-full border border-line px-5 text-sm hover:border-ink"
                  >
                    {L.ral_use}
                  </button>
                </form>
              </>
            )}
            {!fb && (
              <div className="flex flex-col gap-3">
                <p className="eyebrow">
                  {L.frame_color} ·{" "}
                  <span className="tracking-normal normal-case">
                    {cfg.frame === "same" ? L.f_same : colorName(cfg.frame)}
                  </span>
                </p>
                <div role="radiogroup" className="flex flex-wrap gap-3">
                  {/* "Same as the leaf" shows the leaf's colour. */}
                  <Dot
                    hex={cfg.color.startsWith("ral:") ? null : hexOf(cfg.color)}
                    active={cfg.frame === "same"}
                    label={L.f_same!}
                    onClick={() => set({ frame: "same" })}
                  />
                  {COLORS.map((c) => (
                    <Dot
                      key={c.id}
                      hex={c.hex}
                      active={cfg.frame === c.id}
                      label={`${L[`c_${c.id}`]} — ${L[`c_${c.id}_d`]} · ≈ RAL ${c.ral}`}
                      onClick={() => set({ frame: c.id })}
                    />
                  ))}
                </div>
              </div>
            )}
            {fb && !cb && <Note>{L[`block_${fb}`]}</Note>}
            {!cb && <Note>{L.ral_note}</Note>}
          </Row>

          {/* Size and opening */}
          <Row
            title={L.step_size!}
            value={`${cfg.widthCm} × ${cfg.heightCm} cm${sliding ? "" : ` · ${sideLabel(cfg.side)}`}`}
            open={open === "size"}
            onToggle={() => toggle("size")}
          >
            {(
              [
                ["w", common.width!, rules.w, cfg.widthCm, (n: number) => set({ widthCm: n })],
                ["h", common.height!, rules.h, cfg.heightCm, (n: number) => set({ heightCm: n })],
              ] as const
            ).map(([k, label, list, value, onPick]) => (
              <div key={k} className="flex flex-col gap-2">
                {sub(label)}
                <div role="radiogroup" className="flex flex-wrap gap-2">
                  {list.map((v) => (
                    <Pill
                      key={v}
                      active={!custom && value === v}
                      onClick={() => {
                        setCustom(false);
                        onPick(v);
                      }}
                    >
                      {v}
                    </Pill>
                  ))}
                </div>
              </div>
            ))}
            <div role="radiogroup" className="flex flex-wrap gap-2">
              <Pill active={custom} onClick={() => setCustom((c) => !c)}>
                {L.custom}
              </Pill>
            </div>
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
              <Note>{tr("size_fee", { h: Math.max(200, door.std.heightCm) })}</Note>
            )}
            {!sliding && (
              <div className="flex items-center gap-6">
                <div className="flex flex-1 flex-col gap-2">
                  {sub(L.side!)}
                  <div role="radiogroup" className="flex flex-wrap gap-2">
                    {(["left", "right"] as const).map((sd) => (
                      <Pill key={sd} active={cfg.side === sd} onClick={() => set({ side: sd })}>
                        {sideLabel(sd)}
                      </Pill>
                    ))}
                  </div>
                  <Note>{L[`${two ? "side2" : "side"}_${cfg.side}_d`]}</Note>
                </div>
                <OpeningPlan side={cfg.side} sliding={false} you={L.od_you!} />
              </div>
            )}
          </Row>

          {/* Installation */}
          <Row
            title={L.step_install!}
            value={[
              `${cfg.wallCm} cm`,
              widened ? tr("ext_value", { a: cfg.frameTopCm, b: cfg.frameSideCm }) : L.ext_std,
              cfg.transom ? `${L.tr_yes} ${cfg.transomCm} cm` : L.tr_none,
            ].join(" · ")}
            open={open === "install"}
            onToggle={() => toggle("install")}
          >
            <div className="flex flex-wrap gap-4">
              {numInput(L.wall!, cfg.wallCm, (n) => set({ wallCm: n }), 8, 50)}
              {!fb && numInput(L.ext_top!, cfg.frameTopCm, (n) => set({ frameTopCm: n }), 7, 50)}
              {!fb && numInput(L.ext_side!, cfg.frameSideCm, (n) => set({ frameSideCm: n }), 7, 50)}
            </div>
            {problem === "wall_range" && <p className="text-sm text-rust">{L.wall}</p>}
            {problem === "frame_range" && <p className="text-sm text-rust">{L.ext_hint}</p>}
            <Note>
              {L.wall_hint} {!fb && L.ext_hint}
            </Note>
            {!fb && (
              <div className="flex flex-col gap-2">
                {sub(L.motif!)}
                <div role="radiogroup" className="grid grid-cols-4 gap-3">
                  {MOTIFS.map((m) => (
                    <Tile
                      key={m}
                      active={cfg.motif === m}
                      disabled={!widened && m !== "plain"}
                      why={L.motif_hint}
                      title={L[`m_${m}`]!}
                      onClick={() => set({ motif: m })}
                    >
                      <Motif m={m} />
                    </Tile>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2">
              {sub(L.transom!)}
              {transomBlock(spec) ? (
                <Note>{L[`block_${transomBlock(spec)}`]}</Note>
              ) : (
                <>
                  <div role="radiogroup" className="flex flex-wrap items-center gap-2">
                    <Pill active={!cfg.transom} onClick={() => set({ transom: false })}>
                      {L.tr_none}
                    </Pill>
                    <Pill active={cfg.transom} onClick={() => set({ transom: true })}>
                      {L.tr_yes}
                    </Pill>
                  </div>
                  {cfg.transom &&
                    numInput(L.tr_height!, cfg.transomCm, (n) => set({ transomCm: n }), 30, 80)}
                  <Note>{L.transom_hint}</Note>
                </>
              )}
            </div>
          </Row>

          {/* Core */}
          <Row
            title={L.step_core!}
            value={L[`core_${cfg.core}`]!}
            open={open === "core"}
            onToggle={() => toggle("core")}
          >
            {coreBlock(spec) ? (
              <Note>{L[`block_${coreBlock(spec)}`]}</Note>
            ) : (
              <>
                <div role="radiogroup" className="flex flex-wrap gap-2">
                  {(["honeycomb", "tubular"] as const).map((k) => (
                    <Pill key={k} active={cfg.core === k} onClick={() => set({ core: k })}>
                      {L[`core_${k}`]}
                    </Pill>
                  ))}
                </div>
                <Note>{L[`core_${cfg.core}_d`]}</Note>
              </>
            )}
          </Row>

          {/* Hinges */}
          <Row
            title={L.step_hinge!}
            value={sliding ? L.r_rail! : L[`hinge_${cfg.hinge}`]!}
            open={open === "hinge"}
            onToggle={() => toggle("hinge")}
          >
            {sliding ? (
              <Note>{L.block_slide_hinge}</Note>
            ) : (
              <>
                <div role="radiogroup" className="grid grid-cols-2 gap-4 sm:w-2/3">
                  {(["hidden", "visible"] as const).map((h) => {
                    const why = hingeBlock(h, spec);
                    const photo = door.hingePhotos[h];
                    return (
                      <Tile
                        key={h}
                        active={cfg.hinge === h}
                        disabled={!!why}
                        why={why ? L[`block_${why}`] : undefined}
                        title={L[`hinge_${h}`]!}
                        onClick={() => set({ hinge: h })}
                      >
                        {photo !== null && (
                          <AssetThumb
                            assetId={photo}
                            alt={L[`hinge_${h}`]!}
                            className="bg-transparent"
                          />
                        )}
                      </Tile>
                    );
                  })}
                </div>
                <Note>{L[`hinge_${cfg.hinge}_d`]}</Note>
              </>
            )}
          </Row>

          {/* Handle and lock */}
          <Row
            title={L.step_handle!}
            value={[handle ? handle.code : "—", L[`lock_${cfg.lock}`]].join(" · ")}
            open={open === "handle"}
            onToggle={() => toggle("handle")}
          >
            {sub(L.handle!)}
            <Note>{L.handle_separate_d}</Note>
            {/* The chosen handle, large enough to see its shape. */}
            {handle && (
              <div className="flex items-center gap-5 rounded-xl bg-paper p-4 ring-1 ring-line">
                <div className="aspect-square w-44 shrink-0 sm:w-56">
                  {handle.photoAssetId !== null && (
                    <AssetThumb
                      assetId={handle.photoAssetId}
                      alt={handle.label}
                      kind="preview"
                      className="bg-transparent"
                    />
                  )}
                </div>
                <div className="text-sm">
                  <p className="font-medium">{handle.code}</p>
                  <p className="text-stone">{handle.label}</p>
                  <p className="mt-2 tabular-nums">{fmt(handleMinor)}</p>
                </div>
              </div>
            )}
            <div role="radiogroup" className="grid grid-cols-4 gap-3 sm:grid-cols-5">
              {door.handles.map((h) => {
                return (
                  <Tile
                    key={h.id}
                    active={handleId === h.id}
                    disabled={h.priceMinor === null}
                    title={h.code ?? h.label}
                    sub={h.priceMinor === null ? common.awaiting : fmt(h.priceMinor)}
                    onClick={() => setHandleId((c) => (c === h.id ? null : h.id))}
                  >
                    {h.photoAssetId !== null && (
                      <AssetThumb
                        assetId={h.photoAssetId}
                        alt={h.label}
                        className="bg-transparent"
                      />
                    )}
                  </Tile>
                );
              })}
            </div>
            {sub(L.lock!)}
            <div role="radiogroup" className="flex flex-wrap gap-2">
              {(["key", "none", "wc"] as const).map((l) => {
                const why = lockBlock(l, spec);
                return (
                  <Pill
                    key={l}
                    active={cfg.lock === l}
                    disabled={!!why}
                    why={why ? L[`block_${why}`] : undefined}
                    onClick={() => set({ lock: l })}
                  >
                    {L[`lock_${l}`]}
                  </Pill>
                );
              })}
            </div>
            <Note>{L[`lock_${cfg.lock}_d`]}</Note>
          </Row>
        </div>

        {/* Price breakdown and the whole selection, folded */}
        {priced && (
          <details className="group border-b border-line">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-sm [&::-webkit-details-marker]:hidden">
              <span className="text-stone">{L.price_detail}</span>
              <span className="tabular-nums">{unit !== null ? fmt(unit) : "—"}</span>
            </summary>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 pb-5 text-sm">
              {priced.lines.map((l) => (
                <div key={l.key} className="contents">
                  <dt className="text-stone">{tr(`p_${l.key}`, { n: l.n ?? "" })}</dt>
                  <dd className="text-right tabular-nums">
                    {l.key === "base"
                      ? fmt(l.minor)
                      : l.minor < 0
                        ? `−${fmt(-l.minor)}`
                        : `+${fmt(l.minor)}`}
                  </dd>
                </div>
              ))}
              {handle && (
                <>
                  <dt className="text-stone">
                    {L.p_handle} {handle.code} ({L.handle_separate})
                  </dt>
                  <dd className="text-right tabular-nums">+{fmt(handleMinor)}</dd>
                </>
              )}
            </dl>
          </details>
        )}
        <details className="group border-b border-line">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-sm text-stone [&::-webkit-details-marker]:hidden">
            {L.summary}
            <span
              aria-hidden
              className="text-lg leading-none transition-transform group-open:rotate-45"
            >
              +
            </span>
          </summary>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 pb-5 text-sm">
            {summary.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-stone">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </details>

        {/* Quantity, total and add — stays in reach at the bottom of the screen. */}
        <div className="sticky bottom-0 z-10 mt-6 flex flex-col gap-3 bg-ivory/95 py-4 backdrop-blur">
          <div className="flex items-center justify-between gap-4">
            <div
              className="flex items-center rounded-full border border-line bg-paper"
              role="group"
              aria-label={common.quantity}
            >
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label={common.decrease}
                className="size-11 text-lg"
              >
                −
              </button>
              <span className="w-8 text-center text-sm tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                aria-label={common.increase}
                className="size-11 text-lg"
              >
                +
              </button>
            </div>
            <p className="text-right font-[family-name:var(--font-sans)] text-lg tabular-nums">
              {each !== null
                ? qty > 1
                  ? `${qty} × ${fmt(each)} = ${fmt(qty * each)}`
                  : fmt(each)
                : ""}
            </p>
          </div>
          {offerTarget && (
            <form action={addFromCatalogAction} className="flex flex-col gap-2">
              <input type="hidden" name="locale" value={offerTarget.locale} />
              <input type="hidden" name="sellableId" value={door.sellableId} />
              <input type="hidden" name="door" value={JSON.stringify(doorFields)} />
              <input type="hidden" name="qty" value={qty} />
              {handle && <input type="hidden" name="handleSellableId" value={handle.id} />}
              <div className="flex gap-2">
                <select
                  name="offerId"
                  value={target}
                  aria-label={common.chooseOffer}
                  onChange={(e) => setTarget(e.target.value)}
                  className="min-h-12 max-w-[45%] min-w-0 rounded-full border border-line bg-paper px-4 text-sm text-ink"
                >
                  <option value="cart">{common.cartOption}</option>
                  {offerTarget.drafts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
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
                          if (handle)
                            addToCart({
                              sellableId: handle.id,
                              material: null,
                              materialText: "",
                              qty,
                              name: `${L.handle} ${handle.code} — ${handle.label}`,
                              price: fmt(handleMinor),
                            });
                          setAdded(common.addedToCart!.replace("{name}", name));
                        }
                      : undefined
                  }
                  className="min-h-12 flex-1 rounded-full bg-ink text-sm tracking-widest text-ivory hover:bg-bronze-dark disabled:opacity-50"
                >
                  {common.addToOffer}
                </button>
              </div>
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
      </div>
    </div>
  );
}
