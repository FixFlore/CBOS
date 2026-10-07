import { notFound } from "next/navigation";
import type { ComponentProps } from "react";
import { DoorPanel } from "@/components/catalog/door-panel";
import { Gallery } from "@/components/catalog/gallery";
import { SelectionProvider } from "@/components/catalog/selection-context";
import { Breadcrumb, PrototypeBanner } from "@/components/catalog/shared";
import { getDictionary, t, type Locale } from "@/lib/shared/i18n";
import type { Context } from "@/server/context";
import { can } from "@/server/auth/permissions";
import { isAppError } from "@/server/errors";
import { getDoorProduct } from "@/server/usecases/doors";
import { listOffers } from "@/server/usecases/offers";

/** A door from the database (ADR-030): photo, size, handle and hinges with a live price. */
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
      <PrototypeBanner text={t(dict, "catalog.door_banner")} />
      <SelectionProvider>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(20rem,1fr)] lg:gap-12">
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
          <aside className="flex flex-col">
            <p className="eyebrow mb-2">
              {t(dict, "catalog.door_category")} · {door.details.map((x) => x[locale]).join(" · ")}
            </p>
            <h1 className="mb-4 font-[family-name:var(--font-sans)] text-2xl leading-snug">
              {t(dict, "catalog.door_title", { name: door.name })}
            </h1>
            {can(ctx, "products.prices.edit") && (
              <a
                href={`/${locale}/catalog/door/${slug}/prices`}
                className="mb-4 self-start text-xs underline"
              >
                {t(dict, "catalog.change_prices")}
              </a>
            )}
            <DoorPanel
              locale={locale}
              door={{
                sellableId: door.sellableId,
                name: t(dict, "catalog.door_title", { name: door.name }),
                code: door.code,
                priceMinor: door.priceMinor,
                widthCm: door.widthCm ?? 90,
                heightCm: door.heightCm ?? 200,
                currency: door.currency,
              }}
              options={door.options.map((o) => ({ ...o, label: o.label[locale] }))}
              offerTarget={offerTarget}
              labels={{
                code: t(dict, "catalog.code"),
                vatNote: t(dict, "catalog.vat_included"),
                stepSize: t(dict, "doors.step_size"),
                width: t(dict, "doors.width"),
                height: t(dict, "doors.height"),
                sizeRule: t(dict, "doors.size_rule"),
                stepHandle: t(dict, "doors.step_handle"),
                stepHinge: t(dict, "doors.step_hinge"),
                handleExtra: t(dict, "offers.option_handle"),
                hingeExtra: t(dict, "offers.option_hinge"),
                standard: t(dict, "doors.standard"),
                noStandard: t(dict, "doors.no_standard"),
                awaiting: t(dict, "doors.awaiting"),
                doorPrice: t(dict, "doors.door_price"),
                sizeExtra: t(dict, "doors.size_extra"),
                total: t(dict, "doors.total"),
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
          </aside>
        </div>
      </SelectionProvider>
    </>
  );
}
