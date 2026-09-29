"use client";

import { useState } from "react";
import { AssetThumb } from "@/components/ui/asset-thumb";
import { cx } from "@/components/ui/primitives";

/** Large photo with a thumbnail strip underneath (CB2-style product gallery). */
export function Gallery({
  photoIds,
  name,
  labels,
}: {
  photoIds: number[];
  name: string;
  labels: { gallery: string; photo: string };
}) {
  const [active, setActive] = useState(photoIds[0]);
  if (active === undefined) return <div className="aspect-[4/3] bg-sand" />;
  return (
    <section aria-label={labels.gallery} className="flex flex-col gap-3">
      <div className="aspect-[4/3] overflow-hidden bg-sand">
        <AssetThumb
          key={active}
          assetId={active}
          kind="preview"
          alt={name}
          className="object-contain"
        />
      </div>
      {photoIds.length > 1 && (
        <ul className="grid grid-cols-5 gap-2 sm:grid-cols-6">
          {photoIds.map((id, i) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => setActive(id)}
                aria-label={labels.photo.replace("{n}", String(i + 1))}
                aria-pressed={id === active}
                className={cx(
                  "block aspect-square w-full overflow-hidden border-2 transition-colors",
                  id === active ? "border-ink" : "border-transparent hover:border-line",
                )}
              >
                <AssetThumb assetId={id} alt="" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
