import { notFound } from "next/navigation";
import { KitchenConfigurator } from "@/components/catalog/kitchen-configurator";
import { Breadcrumb, PrototypeBanner } from "@/components/catalog/shared";
import { getDictionary, isLocale, t, type Locale } from "@/lib/shared/i18n";
import { requirePrincipal } from "@/server/auth/request-context";
import { isAppError } from "@/server/errors";
import { getKitchenDesign } from "@/server/usecases/kitchens";

/** Kitchen 3D configurator: a catalogue of designs to adjust roughly, not an offer (2026-11-25). */
export default async function KitchenConfiguratorPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ design?: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "sq";
  const { ctx } = await requirePrincipal(locale);
  const dict = getDictionary(locale);
  let design;
  try {
    design = getKitchenDesign(ctx, (await searchParams).design ?? "showroom");
  } catch (e) {
    if (isAppError(e) && e.code === "not_found") notFound();
    throw e;
  }
  return (
    <>
      <Breadcrumb
        items={[
          { label: t(dict, "catalog.title"), href: `/${locale}/catalog` },
          { label: t(dict, "kitchens.title") },
        ]}
      />
      <h1 className="display mb-4 text-3xl">
        {t(dict, "kitchens.title")} — {design.name}
      </h1>
      <PrototypeBanner text={t(dict, "kitchens.banner")} />
      <KitchenConfigurator name={design.name} views={design.views} L={dict.kitchens} />
    </>
  );
}
