import { notFound } from "next/navigation";
import type { ComponentProps } from "react";
import { DoorConfigurator } from "@/components/catalog/door-configurator";
import { Gallery } from "@/components/catalog/gallery";
import { SelectionProvider } from "@/components/catalog/selection-context";
import { Breadcrumb } from "@/components/catalog/shared";
import { getDictionary, t, type Locale } from "@/lib/shared/i18n";
import type { Context } from "@/server/context";
import { can } from "@/server/auth/permissions";
import { isAppError } from "@/server/errors";
import { getDoorProduct, listDoorCatalog } from "@/server/usecases/doors";
import { listOffers } from "@/server/usecases/offers";

/** A door from the database (ADR-030): the seven-step configurator with a live price. */
export async function DoorView({
  ctx,
  locale,
  slug,
  coverFor,
}: {
  ctx: Context;
  locale: Locale;
  slug: string;
  coverFor: (currentId: number | null) => ComponentProps<typeof Gallery>["cover"];
}) {
  const dict = getDictionary(locale);
  let door;
  try {
    door = getDoorProduct(ctx, slug);
  } catch (e) {
    if (isAppError(e) && e.code === "not_found") notFound();
    throw e;
  }
  const role = ctx.principal?.role;
  const offerTarget = can(ctx, "offers.edit")
    ? {
        locale,
        newOfferHref: `/${locale}/offers/cart`,
        cartHref: `/${locale}/offers/cart`,
        productName: door.name,
        drafts: listOffers(ctx)
          .filter((o) => o.status === "draft" && (o.mine || role === "owner"))
          .map((o) => ({
            id: o.id,
            label: `${o.number ?? t(dict, "offers.draft_label", { id: o.id })} — ${o.clientName}`,
          })),
      }
    : null;

  return (
    <>
      <Breadcrumb
        items={[
          { label: t(dict, "catalog.title"), href: `/${locale}/catalog` },
          { label: t(dict, "catalog.door_category"), href: `/${locale}/catalog/door` },
          { label: door.name },
        ]}
      />
      <header className="mb-8 max-w-3xl">
        <p className="eyebrow mb-2">{t(dict, "doors.eyebrow")}</p>
        <h1 className="mb-3 font-[family-name:var(--font-sans)] text-3xl tracking-wide uppercase">
          {t(dict, "catalog.door_title", { name: door.name })}
        </h1>
        <p className="text-sm leading-relaxed text-stone">{t(dict, "doors.intro")}</p>
        {can(ctx, "products.prices.edit") && (
          <a
            href={`/${locale}/catalog/door/${slug}/prices`}
            className="mt-3 inline-block text-xs underline"
          >
            {t(dict, "catalog.change_prices")}
          </a>
        )}
      </header>
      <DoorConfigurator
        locale={locale}
        currency={door.currency}
        door={{
          sellableId: door.sellableId,
          slug: door.slug,
          name: t(dict, "catalog.door_title", { name: door.name }),
          code: door.code,
          priceMinor: door.priceMinor,
          std: { widthCm: door.widthCm ?? 90, heightCm: door.heightCm ?? 200 },
          spec: door.spec,
          catalogPhoto: door.catalogPhoto,
          handles: door.handles.map((h) => ({ ...h, label: h.label[locale] })),
          hingePhotos: door.hingePhotos,
        }}
        doors={listDoorCatalog(ctx).map((d) => ({
          slug: d.slug,
          name: d.name,
          code: d.code,
          priceMinor: d.priceMinor,
          spec: d.spec,
          coverAssetId: d.coverAssetId,
        }))}
        doorHref={`/${locale}/catalog/door/`}
        offerTarget={offerTarget}
        L={dict.doors}
        common={{
          code: t(dict, "catalog.code"),
          vatNote: t(dict, "catalog.vat_included"),
          width: t(dict, "doors.width"),
          height: t(dict, "doors.height"),
          standard: t(dict, "doors.standard"),
          noStandard: t(dict, "doors.no_standard"),
          awaiting: t(dict, "doors.awaiting"),
          quantity: t(dict, "catalog.quantity"),
          decrease: t(dict, "catalog.decrease"),
          increase: t(dict, "catalog.increase"),
          chooseOffer: t(dict, "catalog.choose_offer"),
          cartOption: t(dict, "catalog.cart_option"),
          addToOffer: t(dict, "catalog.add_to_offer"),
          addedToCart: t(dict, "catalog.added_to_cart"),
          goToCart: t(dict, "catalog.go_to_cart"),
          priceAwaiting: t(dict, "catalog.price_awaiting"),
        }}
      />
      {/* All photos of the door (and the owner's cover choice). */}
      {door.photoIds.length > 0 && (
        <section className="mt-12 border-t border-line pt-8 lg:max-w-4xl">
          <h2 className="eyebrow mb-4">{t(dict, "catalog.gallery")}</h2>
          <SelectionProvider>
            <Gallery
              name={door.name}
              photoIds={door.photoIds}
              spins={[]}
              variants={[]}
              upholstery={[]}
              cover={coverFor(door.chosenCoverId)}
              labels={{
                gallery: t(dict, "catalog.gallery"),
                photo: t(dict, "catalog.photo"),
                dims: t(dict, "catalog.dimensions"),
                spin: t(dict, "catalog.spin_title"),
                sketchNote: t(dict, "catalog.sketch_note"),
                spinHint: t(dict, "catalog.spin_hint"),
                spinRotate: t(dict, "catalog.spin_rotate"),
                spinLeft: t(dict, "catalog.spin_left"),
                spinRight: t(dict, "catalog.spin_right"),
                colorPreview: t(dict, "catalog.color_preview"),
              }}
            />
          </SelectionProvider>
        </section>
      )}
    </>
  );
}
