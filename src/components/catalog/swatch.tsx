import { useId } from "react";
import { AssetThumb } from "@/components/ui/asset-thumb";

export type SwatchArt =
  | { color: string; texture: "velvet" | "boucle" | "weave" | "chenille" | "leather" }
  | { assetId: number };

/**
 * A fabric swatch: the real sample photo when there is one, otherwise a drawn placeholder
 * (colour + texture). SVG attributes are used for colour — inline styles are blocked by the CSP.
 */
export function Swatch({ art, alt }: { art: SwatchArt; alt: string }) {
  const id = `sw${useId().replace(/[^\w-]/g, "")}`; // safe inside url(#…)
  if ("assetId" in art)
    return <AssetThumb assetId={art.assetId} alt={alt} className="object-cover" />;
  const { color, texture } = art;
  return (
    <svg viewBox="0 0 40 40" role="img" aria-label={alt} className="block h-full w-full">
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={texture === "velvet" ? 0.35 : 0.12} />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity={texture === "leather" ? 0.25 : 0.18} />
        </linearGradient>
        <pattern id={`${id}p`} width="4" height="4" patternUnits="userSpaceOnUse">
          {texture === "boucle" && (
            <>
              <circle cx="1" cy="1" r="1.1" fill="#fff" fillOpacity="0.28" />
              <circle cx="3" cy="3" r="0.9" fill="#000" fillOpacity="0.12" />
            </>
          )}
          {texture === "chenille" && (
            <path d="M0 2h4" stroke="#fff" strokeOpacity="0.18" strokeWidth="1.2" />
          )}
          {texture === "weave" && (
            <>
              <path d="M0 1h4" stroke="#000" strokeOpacity="0.14" strokeWidth="0.8" />
              <path d="M1 0v4" stroke="#fff" strokeOpacity="0.16" strokeWidth="0.8" />
            </>
          )}
        </pattern>
      </defs>
      <rect width="40" height="40" fill={color} />
      <rect width="40" height="40" fill={`url(#${id}p)`} />
      <rect width="40" height="40" fill={`url(#${id}s)`} />
    </svg>
  );
}
