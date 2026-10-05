import type { ReactNode } from "react";
import { cx } from "@/components/ui/primitives";
import { AssetThumb } from "@/components/ui/asset-thumb";

/** Always-visible notice that the catalog is a design prototype. */
export function PrototypeBanner({ text }: { text: string }) {
  return (
    <p
      role="note"
      className="mb-8 border border-bronze/40 bg-bronze/10 px-4 py-3 text-xs text-bronze-dark"
    >
      {text}
    </p>
  );
}

export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="breadcrumb" className="eyebrow mb-4 flex flex-wrap gap-2">
      {items.map((it, i) => (
        <span key={i} className="flex gap-2">
          {i > 0 && <span aria-hidden>/</span>}
          {it.href ? (
            <a href={it.href} className="hover:text-ink">
              {it.label}
            </a>
          ) : (
            <span className="text-ink">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

/** Large photo card used on listings (image first, text below — CB2 style). */
export function ProductTile({
  href,
  assetId,
  name,
  portrait = false,
  fit = "cover",
  children,
}: {
  href: string;
  assetId: number | null;
  name: string;
  /** Doors: 320 × 400 (4:5) frame (owner, 2026-10-05). */
  portrait?: boolean;
  /** "contain": whole product centered on a light background (tall door-only photos). */
  fit?: "cover" | "contain";
  children?: ReactNode;
}) {
  return (
    <a href={href} className="group block">
      <div className={cx("overflow-hidden bg-sand", portrait ? "aspect-[4/5]" : "aspect-[4/3]")}>
        {assetId !== null && (
          <AssetThumb
            assetId={assetId}
            alt={name}
            className={cx(
              "transition-transform duration-500 group-hover:scale-[1.03]",
              fit === "contain" ? "bg-paper object-contain p-3" : "object-cover",
            )}
          />
        )}
      </div>
      <p className="mt-3 text-sm tracking-wide group-hover:underline">{name}</p>
      {children}
    </a>
  );
}
