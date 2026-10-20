import { cx } from "./primitives";

// Renditions come from an authenticated route handler; next/image optimisation is neither needed
// nor wanted (it would add a second copy/cache of images).
export function AssetThumb({
  assetId,
  alt,
  kind = "thumb",
  className,
  eager = false,
}: {
  assetId: number;
  alt: string;
  kind?: "thumb" | "preview";
  className?: string;
  /** Printouts: lazy images below the fold may be missing from the PDF. */
  eager?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/media/${assetId}/${kind}`}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={cx("h-full w-full bg-sand object-contain", className)}
    />
  );
}
